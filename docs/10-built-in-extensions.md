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
The registry collects those fields in a map keyed by the registered name. It ignores extra fields.
Returning an error reports a result. Throwing or returning an invalid response stops dispatch.
The core decides how to present the results and must reject failed operations before saving.

Run `npm run build` and then `node --test test/extensions.test.js` to check the contract.
