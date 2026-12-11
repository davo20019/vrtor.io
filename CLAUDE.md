# Working in this repository

Several sessions work here at the same time, each in its own worktree, and push straight to main. The checkout at `~/projects/vrtor.io` is shared and is often behind origin.

- Start every task from the latest main, never from what a checkout happens to hold:
  `git fetch origin && git worktree add ../vrtor-<topic> -b <topic> origin/main`
  In an existing worktree, check `git rev-list --count HEAD..origin/main` first and rebase if it isn't 0.
- Finish the same way: rebase on origin/main, push to main, deploy from that worktree. Work left only in a worktree is invisible to every other session, and the next deploy from main drops it from the live site.
- Commit only your own files. Other sessions' uncommitted edits sit in the shared checkout.
- Never push `cyb-showroom`, `codex/machu-realism` or the `~/.codex` machu-mountains worktree: they are on the history from before the 2026-11-18 rewrite.
