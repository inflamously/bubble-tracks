# 3. Store and IO

These modules handle track files and links between tracks.

| File | Job | Used by |
|---|---|---|
| `src/lib/store.ts` | find, name, load and save one track | everything |
| [`src/lib/journaler/`](../src/lib/journaler/transfer.ts) | finish interrupted cross-track moves | CLI startup and `move --to` |
| `src/lib/hooks/` | read a hook's stdin payload, work out the workspace, pull out target paths | `fog-gate.ts`, `statusline.ts` |
| `src/lib/links/` | follow fork links between tracks and push changes along them (`finish.ts`, `sync.ts`, `tree.ts`; `follow.ts` is shared) | `cli/*` |

## store.ts: where tracks live

```
.bubble-tracks/
├── current            ← one line: the name of the current track
├── src-tour.json      ← one Track per file (see 2-data-model.md)
└── src-changes.json
```

- **`findBubblesDir(dir)`** walks up from `dir` until it finds `.bubble-tracks/`, the way git looks for `.git/`. You can run the CLI from any subfolder.
- **`currentName`** reads `current`. If the file is missing or holds a bad name, it falls back to `track`, the default `track.json`.
- **`checkName`** only allows `[A-Za-z0-9_-]`. Since a track name becomes a filename, this also prevents path traversal.
- **`readTrack`** checks the bubbles array and extension namespaces. It keeps the original file text alongside the track because reading legacy fields can assign IDs in memory. **`loadTrack`** returns just the track.
- **`findTrack(dir)`** returns one of three results: `null` (no tracks), `{ error }` (the file exists but is unreadable) or `{ track }`. The hooks rely on telling these apart.
- **`saveTrack`** checks the original file text under the workspace lock, then writes a temporary file and renames it. Readers see a complete old or new file.
- **`setCurrent`** is a plain `writeFileSync`, not a temp-file write followed by a rename.

## Competing writers

Suppose two commands read the same track. One saves a hint while the other prepares an
`add`. The add now has stale input. It exits with code 1 and leaves the hint intact.
Run `bubble show` and check positions before retrying. For a named destination, check that
track too. Even `--force` respects this check.

- An immutable operation passes the original text to `saveLockedTrack(lock, file, next, contents)`.
  A standalone `saveTrack` acquires its own lock. For edits to the same object, the store
  remembers the text from its last read or save
  in a weak map. A new object without an original can only create a file.
- Each writer creates a claim in `.bubble-tracks/.private/` before checking for competing
  processes. If another writer is active, the CLI drops its claim and retries every 20 ms
  for up to one second. A timeout exits with code 1. The next writer cleans up claims
  left by exited processes.
- Only lock acquisition retries. Once the lock is held, the CLI checks for pending moves and checkpoints
  and stale inputs before writing. It never reruns an operation or its extension hooks.
- `using lock = WorkspaceLock.acquire(dir)` releases the lock on return or error.
  Linked saves borrow that instance. Only recovery can write through a pending move or checkpoint.

The lock coordinates CLI processes on one machine with a shared view of process IDs.
An external editor can still race the final rename. The comparison detects changes to
file contents, so restoring the exact original text also restores the expected version.

## Recovering a cross-track move

After both tracks pass validation, `move --to` records one pending move in
`.bubble-tracks/.private/transfer.json`. It writes a temporary file and renames it into place
before saving the target and then the source. The record holds each track's name, original file
text and proposed track, including its assigned IDs and extension data. The same workspace
lock covers both checks, journal publication and both replacements.

The journal includes a CRC-32 checksum of the source and target records. It detects accidental
changes such as a single letter in a title. It provides no protection against intentional
rewrites. If the checksum is missing or incorrect, recovery stops before touching either
track and preserves the journal. Keep copies of all three files. Restore an intact journal
from backup if available. Finish pending moves with the previous CLI before upgrading
from a version that wrote journals without checksums.

If the process stops, run `bubble show`. The CLI checks both files against the record before
loading tracks. It skips any completed save, finishes the remaining ones and removes the journal.
This also works if recovery itself stopped. The CLI never reruns the move or its extensions.
Only `show`, `status` and `tracks` continue after recovery. Other commands stop so a retry
cannot silently act on a different bubble at the same position. This also applies if another
process finished the pending move while this command waited for the lock.

If either file has unexpected contents, the CLI preserves both files and the journal. Keep copies
of all three and compare the conflicting file with the recorded versions before resolving the edit.
Once both files match their original or proposed versions, `bubble show` can finish recovery.

The two renames are still separate. A direct file reader can see both copies until recovery.
The journal handles process interruptions. Power loss can still cause data loss.

## Recovering a Git checkpoint

For `done --commit labels.txt`, the [Git helpers](../src/lib/git/checkpoint.ts) check the
named files and build the expected tree in a temporary index based on HEAD. The real commit
uses `git commit --only` with literal paths and the repository's normal hooks. Git leaves
unrelated staged work in the user's index.

Before that commit, the [checkpoint writer](../src/lib/journaler/checkpoint.ts) publishes
`.bubble-tracks/.private/checkpoint.json` under the workspace lock. It records the track,
original track text, branch, bubble ID and UUID, parent commit, expected tree and files.
A CRC-32 checksum detects accidental changes. The writer verifies the new commit and
creates `refs/bubble-tracks/checkpoints/<uuid>` only if absent. It then saves the hash
alongside the UUID, finishes any automatic fork closures and removes the journal.

If interrupted, repeat the original `done --commit` command. Recovery never runs Git commit.
It checks the branch, starting commit, parent, exact tree and UUID trailer against the record.
It skips completed writes and stops at human-led parents. If HEAD still points to the original
parent, it clears the pending attempt and asks you to check Git status before trying again.
If the track, commit or existing ref disagrees, keep the journal and inspect the track and
Git history. Read-only inspection remains available while further track writes are paused.

## hooks/: talking to agent hooks

Claude Code, Codex CLI and Gemini CLI each send the hook a JSON payload on stdin. `hooks/input.ts` reads only the parts of it that the hooks need:

- **`readStdinJson`** returns `{}` for empty, invalid or TTY input. It never throws, so the hooks can fail open.
- **`resolveRoot`** looks for the workspace in this order: `workspace.project_dir` → `workspace.current_dir` → `cwd` → `$GEMINI_PROJECT_DIR` → `$CLAUDE_PROJECT_DIR` → `process.cwd()`. The process's own working directory comes last on purpose.
- **`extractTargetPaths`** collects the files an edit would touch:
  - Claude and Gemini put them in `file_path`, `path` or `notebook_path`.
  - Codex sends a raw `apply_patch` text, so the function scans it for `*** Add|Update|Delete File:` and `*** Move to:` lines.
- **`isTrackFile`** decides whether an edit targets a track file: `<name>.json` at the top of `.bubble-tracks/`, or `current`. Only the CLI writes those, so the gate refuses the edit.
- **`isBrokenJson`** is the exception to that: a track file that no longer parses is let through, because the CLI can't load it and a hand edit is the only repair.
- **`isInsideBubblesDir`** decides whether an edit only touches the rest of the plan folder (`abilities/`). That is always allowed, also at fog.

The gate only sees **file-editing tools**. A shell command that writes a file (for example `sed -i`) has no `file_path`, so the gate never checks it, track files included.

## links/: tracks pointing at tracks

A link is a path relative to the linking file, plus the stable `id` of the bubble it points to. `linked(fromFile, rel)` turns it back into an absolute path.

- **`isFinished`**: a track counts as finished if it's closed, or if it has at least one bubble and all of its bubbles are done. An empty track that was never sketched doesn't count as finished.
- **`checkForkFinished`** stops `done` on a bubble whose fork isn't finished. If the fork's file is missing, it needs `--force`.
- **The fork rules from the skill are carried out here:**
  - `syncTitle` (child retitled → the parent bubble's title follows)
  - `syncForkTitle` (parent bubble renamed → the child's title follows)
  - `popFinishedParents` (child finished → mark the parent bubble done, close the parent if that was its last bubble, then repeat up the chain)

  All three skip a **closed** parent.
- **`linkLabel`** shows where a link points right now (`#3 "Title"`). If the target is gone, it falls back to the title stored in the link.
- **`closeIfDone`** (`links/close.ts`) closes a track whose bubbles are all done (never an empty one), plus its open forks via `closeForks`, which `close` uses too. `done` calls it on the current track before `popFinishedParents`, so the last `done` closes the track without asking.
- **`forkTree`** collects every fork below a track, depth-first, and uses a `seen` set to protect against loops. `close` and `closeIfDone` use it to find every track they will close. Side tracks aren't forks, so they're never included.
- **Link updates** save each file separately under the same lock. Only `move --to` uses the journal.
