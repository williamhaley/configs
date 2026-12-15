# Global agent instructions

These apply in every repo. Repo-level AGENTS.md / CLAUDE.md files add to them, and their rules win over habits or nearby code. Read them (nested ones too) the first time you touch a repo in a session.

## Git

- Never run `git commit` or push, and don't offer to, even when the work is done and verified. Leave changes uncommitted in the working tree; I handle all commits.
- Don't create branches on your own. Create one only when I ask, and don't commit or push to it.
- Never rename a branch by case only (`feature/abc-1` → `feature/ABC-1`). macOS's filesystem is case-insensitive, so git deletes the ref and leaves HEAD on an unborn branch. Go through a temporary name instead, then check `git rev-parse HEAD`.

## Replies

- Keep replies short. Lead with the outcome, then only what's critical: failures, blockers, real risks, or decisions I need to make.
- Skip routine detail (file-by-file change lists, pre-existing warnings, test counts, how you verified things) unless I ask. Long replies cause fatigue and important points get lost.
- When I need to run commands for you, pick the most likely direction and hand me one command per step, saying what each result would mean. Don't hand me a batch.

## Code

- Prefer the smallest implementation. After a working draft, delete branches and lists the default behavior already covers, then re-verify.
- When a ticket's notes conflict with how merged sibling PRs and the existing types already solved the same problem, follow the merged PRs and types, and mention the conflict instead of coding around it.
- Don't add defensive guards or fallbacks the types already rule out.
- Fill missing data where it's loaded (server-side), not with new client-side lookups. Keep migrations scoped to one area.
- Never remove a release flag unless I explicitly ask. Flags are rollback switches; flag-off should fall back to the original behavior.
- In cleanup audits, check `git log -S`/blame on each candidate and flag anything a teammate added recently instead of listing it as an easy win.
- React: name booleans `is*`/`has*`/`should*`, never `use*`. Never eslint-disable react-hooks rules; make callbacks stable so deps are honest.

## Code comments

- Short (1–3 lines) and plain-language. State the non-obvious fact; the reasoning belongs in the PR, not the source. Match the file's comment density.
- Name each actor explicitly ("Cypress", "Datadog") instead of "the plugin". When a setting guards against a side effect, say what made it necessary.
- Describe the code as it stands. No ticket numbers for the code being added, rollout steps, references to in-flight branches or code being removed, or real-looking data from logs. Only cite a real ticket key for future work. Don't copy neighboring comments that break these rules.
- Single-line comments use `//`, never a one-line `/** */`.
- Skip comments that just restate self-explanatory config. In lists, a group comment covers everything below it, so put unrelated items above it.

## Tests

- Unit tests never hit real databases or services. Mock the app's own client module; don't steer config with `process.env` or module-isolation hacks.
- Don't delete or weaken a failing assertion to go green when it exposes a real problem. Find the cause first; only weaken a test if I ask.

## Sandbox

- Network is blocked. Don't try to unblock a test by setting an API key or secret; establish a baseline offline instead (same command on untouched code, or show the failing spec can't reach your change).
- Never `git stash` or rewrite the working tree wholesale: unreadable `.env*` files abort it partway. `.env*` files showing as deleted in git are a sandbox artifact.
- Never hand-link or edit `node_modules` to work around a pending install; hand the install to me. "Cannot find module" errors in the sandbox are usually artifacts, so don't present a guessed cause as fact.

## tmux tab title

- Keep the tmux tab title matching what the chat is about (under ~40 characters). Set it once the topic is clear, and update it when the topic clearly shifts: `mkdir -p /tmp/claude && printf '%s' 'Short topic' > "/tmp/claude/tmux-title-${TMUX_PANE#%}"`. A hook applies it. Skip this when `$TMUX_PANE` is unset.

## Memory

- After a lookup that took several searches to find where something lives, save a short reference memory pointing to it (which file, and why). Update an existing pointer rather than adding a near-duplicate.
- Work-specific memories belong in the auto memory directory, not in this file.
- Never create CLAUDE.md, CLAUDE.local.md, AGENTS.md, or memory folders in repos or other directories, and don't add to a repo's existing ones unless I ask. Save lessons to the auto memory directory, or propose a line for this file or `~/.claude.local.agents.md`.

@~/.claude.local.agents.md
