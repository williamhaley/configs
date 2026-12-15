#!/usr/bin/env bash
# Claude chats live as panes in one "Claude" window per tmux session (window option @claude),
# zoomed so one chat fills the window at a time. ctrl+k opens this menu to switch chats,
# start a new one, or resume a recent one.
# Recent chats come from the tmux-title Claude plugin (hooks/track-chat.sh), one file per
# session id holding: pane, cwd, name, tmux server pid.
# Usage: claude-menu.sh [new | resume <id> | focus <pane> | rezoom]
claude_re='^[0-9]+\.[0-9]+\.[0-9]+$'
state="${XDG_STATE_HOME:-$HOME/.local/state}/claude-tmux"
server=$(tmux display -p '#{pid}')
claude_window=$(tmux list-windows -F '#{window_id} #{@claude}' | awk '$2 == 1 { print $1; exit }')

# Zoom a Claude window pane when there are other chats behind it.
zoom() {
  tmux if -F -t "$1" '#{&&:#{>:#{window_panes},1},#{!:#{window_zoomed_flag}}}' "resize-pane -Z -t $1"
}

# Switch to a chat and show it alone.
focus() {
  tmux select-window -t "$1" \; select-pane -t "$1"
  zoom "$1"
}

# Start a chat in the Claude window (creating it if needed). Args: cwd, command, title.
open_chat() {
  local pane
  if [[ -n $claude_window ]]; then
    if ! pane=$(tmux split-window -t "$claude_window" -P -F '#{pane_id}' -c "$1" "$2"); then
      tmux display-message "No room for another chat; close one first"
      return
    fi
    tmux select-layout -t "$claude_window" tiled
  else
    pane=$(tmux new-window -P -F '#{pane_id}' -c "$1" "$2")
    tmux set -w -t "$pane" @claude 1
  fi
  [[ -n $3 ]] && tmux set -p -t "$pane" @title "$3"
  focus "$pane"
  echo "$pane"
}

case $1 in
  new)
    open_chat "$HOME/src/alltrails" "zsh -ic claude" "" > /dev/null
    exit 0
    ;;
  resume)
    # cut, because read with a tab IFS collapses an empty field and shifts the rest.
    cwd=$(cut -f2 "$state/$2")
    name=$(cut -f3 "$state/$2")
    pane=$(open_chat "$cwd" "zsh -ic 'claude --resume $2'" "$name")
    [[ -n $pane ]] && printf '%s\t%s\t%s\t%s\n' "$pane" "$cwd" "$name" "$server" > "$state/$2"
    exit 0
    ;;
  focus)
    focus "$2"
    exit 0
    ;;
  rezoom)
    # Zoom only; switching windows here would pull you away when any pane closes.
    [[ -n $claude_window ]] && zoom "$(tmux display -p -t "$claude_window" '#{pane_id}')"
    exit 0
    ;;
esac

# Move chats that sit alone in their own window into the Claude window (the first one
# found becomes the Claude window). Windows where Claude shares space with other panes stay put.
while read -r win pane command panes flag; do
  [[ $command =~ $claude_re && $panes == 1 && $flag != 1 ]] || continue
  if [[ -z $claude_window ]]; then
    tmux set -w -t "$win" @claude 1
    claude_window=$win
  elif tmux join-pane -d -s "$pane" -t "$claude_window" 2>/dev/null; then
    tmux select-layout -t "$claude_window" tiled
  fi
done < <(tmux list-panes -s -F '#{window_id} #{pane_id} #{pane_current_command} #{window_panes} #{@claude}')
[[ -n $claude_window ]] && zoom "$(tmux display -p -t "$claude_window" '#{pane_id}')"

items=("New chat" "n" "run-shell \"bash '$0' new\"")

# Open chats: panes in the Claude window
if [[ -n $claude_window ]]; then
  while IFS=$'\t' read -r id index title; do
    key=""
    [[ ${#index} -eq 1 ]] && key="$index"
    # tmux treats # in menu labels as formatting, so escape it.
    items+=("$index  ${title//#/##}" "$key" "run-shell \"bash '$0' focus $id\"")
  done < <(tmux list-panes -t "$claude_window" -F $'#{pane_id}\t#{pane_index}\t#{?@title,#{@title},#{pane_title}}')
fi

# Recent chats, newest first: recorded chats that aren't open anymore, however they ended.
# (list-panes, because `display -t` on a missing pane silently reports the current one.)
panes=$(tmux list-panes -a -F '#{pane_id} #{pane_current_command}')
recent=()
for f in $(ls -t "$state" 2>/dev/null); do
  IFS=$'\t' read -r pane _ name srv < "$state/$f"
  command=$(awk -v p="$pane" '$1 == p { print $2 }' <<<"$panes")
  [[ $srv == "$server" && $command =~ $claude_re ]] && continue
  recent+=("   ${name//#/##}" "" "run-shell \"bash '$0' resume $f\"")
  [[ ${#recent[@]} -ge 15 ]] && break
done
if [[ ${#recent[@]} -gt 0 ]]; then
  items+=("" "-Recent" "" "" "${recent[@]}")
fi

tmux display-menu -T " Claude " -x C -y C "${items[@]}"
