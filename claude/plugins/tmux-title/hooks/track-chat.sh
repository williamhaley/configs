#!/usr/bin/env bash
# SessionStart and Stop hook: when a Claude chat starts or resumes, and after each reply,
# records its tmux pane, folder and name so the ctrl+k menu can list it under "Recent"
# once it's no longer open.
[ -n "$TMUX_PANE" ] || exit 0
input=$(cat)
id=$(jq -r .session_id <<<"$input")
cwd=$(jq -r .cwd <<<"$input")
dir="${XDG_STATE_HOME:-$HOME/.local/state}/claude-tmux"
mkdir -p "$dir"

# The tmux server pid tells panes apart across tmux restarts, since pane ids get reused.
# The chat's name: the title set for this pane (@title), else Claude's own title.
IFS=$'\t' read -r server host name < <(tmux display -p -t "$TMUX_PANE" $'#{pid}\t#{host}\t#{?@title,#{@title},#{pane_title}}')

# Starting or resuming only moves an existing record to this pane; it never adds one.
[ "$(jq -r .hook_event_name <<<"$input")" = SessionStart ] && [ ! -f "$dir/$id" ] && exit 0
# Skip chats Claude hasn't given a real title yet: placeholder titles (optionally after a
# status symbol), or tmux's default pane title, which is the hostname.
# A recorded chat keeps its saved title instead (e.g. right after resuming).
case "${name#* }" in
  "Claude Code"|claude|""|"$host")
    [ -f "$dir/$id" ] || exit 0
    name=$(cut -f3 "$dir/$id")
    ;;
esac

printf '%s\t%s\t%s\t%s\n' "$TMUX_PANE" "$cwd" "$name" "$server" > "$dir/$id"

# Keep the 10 most recent.
ls -t "$dir" | tail -n +11 | while read -r old; do rm -f "$dir/$old"; done
exit 0
