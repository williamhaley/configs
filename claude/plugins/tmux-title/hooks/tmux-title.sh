#!/bin/sh
# Claude's sandbox can't reach the tmux socket, so Claude leaves a tab title in a file
# and this PostToolUse hook (which runs outside the sandbox) applies it, then deletes it.
[ -n "$TMUX_PANE" ] || exit 0
f="/tmp/claude/tmux-title-${TMUX_PANE#%}"
[ -f "$f" ] || exit 0
title=$(head -c 80 "$f" | tr -d '\000-\037#')
rm -f "$f"
# Per pane (@title), since one tmux window can hold several chats.
[ -n "$title" ] && tmux set -p -t "$TMUX_PANE" @title "$title"
exit 0
