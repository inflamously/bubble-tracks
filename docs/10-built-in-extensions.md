# 10. Built-in extensions

The [extension contract](../src/lib/extensions/extensions.types.ts) gives trusted built-ins a read-only view of a proposed operation.
The registry is internal. Only an explicit `git enable` adds a Git namespace to a track.

## Registration

[`main.ts`](../src/lib/cli/main.ts) creates the [registry](../src/lib/extensions/registry.ts) from
[one list of built-ins](../src/lib/extensions/builtins.ts) and passes it to commands through `Ctx`.
Standalone loads and saves use the same list to find each extension's optional `validate` function.
They can check [Git identities](../src/lib/git/extension.ts) without running an operation.
Each name starts with a lowercase ASCII letter and contains only lowercase letters, digits and hyphens.
The registry rejects duplicates and requires a synchronous `main(context)` function.
Each registry keeps its own names and functions. Changing the original list has no effect on dispatch.

## Operations

Each [operation](../src/lib/ops/index.ts) below prepares a copy of the input and returns a message with the proposed state.
The command passes that result and a writer to the matching hook. The hook builds the
[operation context](../src/lib/extensions/extension-ops.types.ts) and dispatches once.

| Core operation | Hook | Context fields | What handlers see |
|---|---|---|---|
| [`add`](../src/lib/ops/add.ts) | `onAdd` | `track`, `bubble` | The new bubble from either `add` or `insert`. |
| [`move`](../src/lib/ops/move.ts) | `onMove` | `track`, `bubbles` | The reordered range with its existing IDs. |
| [`remove`](../src/lib/ops/remove.ts) | `onRemove` | `track`, `bubbles` | The remaining track and the removed bubbles. |
| [`moveTo`](../src/lib/ops/move.ts) | `onMoveTo` | `source`, `target`, `transfers` | Both proposed tracks and each `original` paired with its destination `copy`. |

For example, the source may lose bubble 5 while the target gains bubble 12.
Git can follow the pair across the transfer even when several bubbles have the same title.

## Dispatch

The registry clones the operation context once and freezes every nested object and array in that copy.
All handlers see that same snapshot in registration order. The caller retains its original objects.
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

## Track data

A namespace is one extension’s key under `track.extensions`. For example, Git owns `track.extensions.git`.
The [storage adapter](../src/lib/extensions/storage.ts) runs a built-in's update only where its namespace already exists.
Its `update` function computes replacement data from a frozen copy of its own data and the local IDs.
For transfers it can also read its own source data and the pairs of old and new IDs.
Its `validate` function checks that the proposed data matches the live IDs. It runs on load and before saving too.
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

The loader reads older `git: true` tracks with inline UUIDs. It keeps existing IDs, reserves IDs used by links
and assigns missing IDs before indexing the UUIDs. Reading the track leaves the file untouched.
Its next save writes the new format and preserves other namespaces.

Run `npm run build` and then `node --test test/extensions.test.js test/extension-data.test.js test/extension-pipeline.test.js` to check the contract, storage and command hooks.
