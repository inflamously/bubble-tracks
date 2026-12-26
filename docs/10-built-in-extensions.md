# 10. Built-in extensions

The [extension contract](../src/lib/extensions/extensions.types.ts) gives trusted built-ins a read-only view of a proposed operation.
The registry is internal. The CLI still calls the Git identity helpers directly.

## Registration

The core creates an [`ExtensionRegistry`](../src/lib/extensions/registry.ts) with an ordered list of built-ins.
Each name starts with a lowercase ASCII letter and contains only lowercase letters, digits and hyphens.
The registry rejects duplicates and requires a synchronous `main(context)` function.
Each registry keeps its own names and functions. Changing the original list has no effect on dispatch.

## Operations

Use `context.operation` to identify the function in [ops](../src/lib/ops/index.ts).
The context contains the proposed state after that function runs and before saving.

| Core operation | Context | Example |
|---|---|---|
| [`add`](../src/lib/ops/add.ts) | `track`, `bubble` | Both `add` and `insert` call this operation. |
| [`move`](../src/lib/ops/move.ts) | `track`, `bubbles` | Reorder a range within one track. Local IDs stay the same. |
| [`moveTo`](../src/lib/ops/move.ts) | `source`, `target`, `transfers` | `move --to` moves a range across tracks. Each pair links an `original` to its destination `copy`. |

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
The registry copies the reply before calling the next handler. It keys the result by the registered name and ignores extra fields.
Returning an error reports a result. Throwing or returning an invalid response stops dispatch.
The core decides how to present the results and must reject failed operations before saving.

## Track data

A namespace is one extension’s key under `track.extensions`. For example, Git owns `track.extensions.git`.
Each built-in supplies two [storage handlers](../src/lib/extensions/builtins.ts).
Its `update` function computes replacement data from a frozen copy of its own data and the local IDs.
For transfers it can also read its own source data and the pairs of old and new IDs.
Its `validate` function checks that the proposed data matches the live IDs. It runs on load and before saving too.
The [core validator](../src/lib/extensions/validate.ts) checks JSON and result fields. Unknown namespaces stay intact.

The core calls [`applyExtensionData(track, results)`](../src/lib/extensions/update.ts) to build a new track from the collected replies.
Omitting `data` leaves that namespace alone. An empty object clears its contents.
An error result or invalid data rejects the batch. The caller still has the original track.
Only the core decides when to save. The CLI still uses the Git helpers directly until the operation pipeline is connected.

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

Run `npm run build` and then `node --test test/extensions.test.js test/extension-data.test.js` to check the contract and storage.
