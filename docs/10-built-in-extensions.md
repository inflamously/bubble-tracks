# 10. Built-in extensions

The [extension contract](../src/lib/extensions/extensions.types.ts) gives trusted built-ins a read-only view of a proposed operation.
The registry is internal. Only an explicit `git enable` adds a Git namespace to a track.

## Registration

[`main.ts`](../src/lib/cli/main.ts) creates the [registry](../src/lib/extensions/registry.ts) from
[one list of built-ins](../src/lib/extensions/builtins.ts) and passes it to commands through `Ctx`.
Standalone loads and saves use the same list to find each extension's optional `validate` function.
They can check [Git identities](../src/lib/extensions/git/validate.ts) without running an operation.
Each name starts with a lowercase ASCII letter and contains only lowercase letters, digits and hyphens.
The registry rejects duplicates and requires at least one synchronous operation hook.
It captures the methods at registration and binds them to the extension instance. Replacing a method
or reordering the original list later leaves the registered hooks intact.

## Operations

Each [operation](../src/lib/ops/index.ts) below prepares a copy of the input and returns a message with the proposed state.
The command passes that result and a writer to the registry. The registry builds one frozen
[operation context](../src/lib/extensions/extension-ops.types.ts) and calls the matching hook on each extension.

| Core operation | Hook | Context fields | What handlers see |
|---|---|---|---|
| [`add`](../src/lib/ops/add.ts) | `onAdd` | `track`, `bubble` | The new bubble from either `add` or `insert`. |
| [`move`](../src/lib/ops/move.ts) | `onMove` | `track`, `bubbles` | The reordered range with its existing IDs. |
| [`remove`](../src/lib/ops/remove.ts) | `onRemove` | `track`, `bubbles` | The remaining track and the removed bubbles. |
| [`moveTo`](../src/lib/ops/move.ts) | `onMoveTo` | `source`, `target`, `transfers`, `force` | Both proposed tracks, one `{ sourceId, targetId }` pair per moved bubble in order, and whether the caller supplied `--force`. |

Any extension can implement just the hooks it needs. For example, a reviewer can check titles on
both `add` and `insert` without storing data.

```ts
const review: BaseExtension = {
  name: 'review',
  onAdd({ bubble }) {
    if (bubble.title.length > 30) {
      return { status: ExtensionStatus.Warn, reason: 'Check the title length' };
    }
    return { status: ExtensionStatus.Success, reason: 'Checked title length' };
  },
};
```

The registry skips extensions that omit the matching hook. Every hook that runs must return a result.

[`GitExtension`](../src/lib/extensions/git/extension.ts) uses one handler for `onAdd`, `onMove` and `onRemove`.
All three rebuild the Git index from the track's current bubble IDs. The separate `onMoveTo` hook
uses the ID pairs to carry UUIDs across tracks and requests confirmation before dropping any.

For example, `transfers: [{ sourceId: 5, targetId: 9 }]` means the moved bubble now has ID 9.
Read its current fields from `target.bubbles` and its previous Git identity from
`source.extensions.git.bubbles[5]`. The bubble has already left `source.bubbles`.
On older tracks a bubble can lack an ID, in which case `sourceId` is `undefined`.
[Project setup](7-skill-installer.md#upgrading-older-tracks) assigns the missing IDs so transfers
between upgraded tracks always provide both IDs.

## Dispatch

The registry clones the operation context once and freezes every nested object and array in that copy.
All participating handlers see that same snapshot in registration order. The caller retains its original objects.
`GitExtension` sets `requiresNamespace`, so the registry skips Git when the track lacks its namespace.
For a transfer, a namespace on either track is enough.
Use plain track data in the context. Keep file handles, command dispatch and persistence in the core.
Freezing data prevents accidental edits. It cannot stop trusted JavaScript from calling other APIs.

Each handler returns an `ExtensionStatus` and a nonempty `reason`.
Use `ExtensionStatus.Success`, `ExtensionStatus.Warn` or `ExtensionStatus.Error`.
Their string values remain `success`, `warn` and `error`.
A handler can also return `data`, a JSON object that replaces its own namespace.
For `moveTo`, use `sourceData` and `targetData` to replace the namespace on either or both tracks.
Omitting a field keeps that side unchanged. The registry rejects an ambiguous `data` field on a transfer.
The registry copies the reply before calling the next handler. It keys the result by the registered name and ignores extra fields.
The registry collects error replies and rejects the operation before writing. A thrown exception or an invalid reply stops dispatch immediately.
A warning allows the operation to continue.

## Suggestions and approval

An extension can include a nonempty `propose` string alongside its reason. The CLI displays the suggestion
for review. It never evaluates the text or saves it as a pending command. A suggestion on a warning
allows the original command to finish. Use an error when the choice must come before any write.

For example, moving from a Git-enabled track into a plain track would discard the moved UUIDs.
Git returns an error with a suggestion. The CLI exits with code 1 before opening the transfer journal.
To preserve the UUIDs when moving from `shipping` to `archive`, the human can choose to enable Git first.

```sh
bubble switch archive
bubble git enable
bubble switch shipping
bubble show
bubble move 2 --to archive
```

Check that position 2 still identifies the intended bubble. Each retry reads both tracks again and runs
the normal checks and hooks. To accept UUID loss instead, run `bubble move 2 --to archive --force` from
`shipping`. The destination stays plain. Other validation errors still stop the move.

## What the caller sees

The registry passes the validated track and the ordered results to the command's writer.
For a transfer, it passes both tracks and one set of results.
The [extension reporter](../src/lib/extensions/message-service.ts) sends each status, reason and optional
suggestion to a fresh [MessageService](../src/lib/message-protocol/message-writer-service.ts).
The registry supplies the name. Namespace data stays out of the report.

The CLI and demo print the report after a successful save, just below the command message.
For example, a confirmed move into a plain track succeeds with a warning.

```text
moved "Keep receipt" to track "archive"
warning: [git] Git is disabled on the destination track. Moved bubbles lose their UUIDs.
```

An error reply rejects the operation before the writer runs. The CLI reports the rejecting
extension's name, reason and any suggestion on stderr and exits with code 1. A thrown exception follows the
existing error path. Neither case prints a success message. The service can also render JSON
for callers that need structured messages. CLI output remains text.

## Track data

A namespace is one extension’s key under `track.extensions`. For example, Git owns `track.extensions.git`.
An extension can use [`snapshotExtensionData`](../src/lib/extensions/snapshot.ts) to read a frozen copy
of its own data and local IDs. The Git hooks pass this input directly to [`updateGitData`](../src/lib/extensions/git/update.ts).
For the destination, the update input also includes the source's Git data when available and the same
`transfers` ID pairs that the hook received.
Git exposes [`validateGitData`](../src/lib/extensions/git/validate.ts) as its `validate` method.
After all hooks run, the core calls `validate` on the proposed data and live IDs before handing the track to the writer.
Standalone loads and saves also run `validate`.
The [core validator](../src/lib/extensions/validate.ts) checks JSON and result fields. Unknown namespaces stay intact.

The registry calls [`applyExtensionData`](../src/lib/extensions/update.ts) to build each track from the collected replies.
Omitting `data` leaves that namespace alone. An empty object clears its contents.
An error result or invalid data rejects the batch. The caller still has the original track.
The registry checks the final namespaces even when no extension supplied data. For transfers it validates both tracks
before calling the [writer](../src/lib/cli/move/between-tracks.ts) once. The writer hands the validated tracks
to the [transfer journaler](3-store-and-io.md#recovering-a-cross-track-move). Recovery reuses those exact
results so the extension handlers run once and the Git UUIDs stay the same.

For example, the UUID of bubble 7 stays under key `"7"` even when it moves to the first position.

```json
{
  "bubbles": [{ "id": 7, "title": "Print label", "state": "todo", "owner": "agent" }],
  "nextId": 8,
  "extensions": {
    "git": {
      "bubbles": { "7": { "uuid": "550e8400-e29b-41d4-a716-446655440000" } }
    }
  }
}
```

A transfer between enabled tracks moves the UUID to the new local ID and removes the old entry.
A plain destination keeps only the local ID. An enabled destination creates a UUID for a bubble arriving from a plain track.
Removing the last bubble leaves an empty Git index so the next add still gets a UUID.

## Track branches

For a Git-enabled draft, [the CLI](../src/lib/cli/bubbles.ts) checks approval first.
The [Git command handler](../src/lib/cli/git.ts) then starts a branch under the workspace lock.
The same handler runs for an explicit `bubble git branch` after approval.
The one-time offer printed by `git enable` on an approved track stores no pending action.

The [branch helpers](../src/lib/git/branches.ts) read the local branch and HEAD and check for
conflicts and unrelated edits across the repository. The active plan file, current pointer and
writer lock are expected during planning. The CLI validates the proposed namespace before
running `git switch -c` and saves the track only after Git succeeds.
If the track write fails after checkout, inspect the branch and track before retrying.
The CLI never deletes a branch or adopts a branch that happens to have the expected name.

The saved `extensions.git.branch` contains the track branch `name`, starting branch `base`
and full starting hash `baseCommit`. On resume, the checked-out branch must match and both
local branches must still contain the starting commit. A fork follows its parent links to
find the branch. A side track has its own lifecycle. Checking a branch leaves the checkout
alone, so work in progress on the right branch can stay in place.

## Legacy identities

The loader reads older `git: true` tracks with inline UUIDs. It keeps existing IDs, reserves IDs used by links
and assigns missing IDs before indexing the UUIDs. Reading the track leaves the file untouched.
Its next save or project setup writes the new format and preserves other namespaces.
If an inline UUID disagrees with the one already indexed for the same ID, loading stops
and reports the conflict so neither identity is lost.

Run `npm run build` and then `node --test test/extensions.test.js test/extension-data.test.js test/extension-pipeline.test.js` to check the contract, storage and command hooks.
