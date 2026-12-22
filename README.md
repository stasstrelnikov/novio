# novio

A clickable design for a desktop app that runs several coding agents at once, each in its own worktree. It shows who needs a decision and keeps review next to the change.

This is the interface only. Agents, git, the terminal and the preview are scripted sample data, and a reload starts over.

```bash
npm install
npm run dev        # http://localhost:5173
npm run build      # typecheck and production build
npm run test:e2e   # core loop in Chrome
```

## Open a state directly

| State | Address |
| --- | --- |
| Needs you, command | `#/parcel/webhook-retries` |
| Needs you, edit to a protected file | `#/parcel/pin-actions` |
| Running, turns into "needs you" after about 40 seconds | `#/parcel/address-validation` |
| Running, long command | `#/parcel/cache-rates` |
| Ready for review | `#/parcel/saved-filters` |
| Failed | `#/parcel/postgres-18` |
| Merged | `#/parcel/refund-rounding` |
| Empty project | `#/storefront` |
| Remote host over SSH | `#/rate-engine` |

## Rules the design follows

- **Marigold means one thing:** an agent is waiting for you. It appears on the count, the row, the state in the top bar and the request itself, and nowhere decorative.
- **Rows never reorder.** The count at the top finds the next session, so the list stays where you left it.
- **The window follows the state.** A session ready for review gives the diff 60% of the space and folds the terminal. A failed one opens the terminal taller. Dragging a divider overrides this for that session.
- **State never relies on color alone.** Each one has its own icon shape and a label.
- **An open pull request leaves the "to review" count,** because it now waits on teammates.
- **Replying to a pending request denies it.** The composer says so before you send.

## Shortcuts

`⌘J` next session that needs you, `⌘↵` allow, `⌘⌫` deny, `C` new task, `⌘B` task list. Use `Ctrl` outside macOS. In a focused diff, arrow keys move between lines and `Enter` comments.

## Where things are

- `src/styles/tokens.css`: color, type and spacing for both themes
- `src/data/`: projects, sessions, diffs and the scripted agent turns
- `src/store.ts`: state and every action the interface can take
- `src/components/`: one file per region of the window
