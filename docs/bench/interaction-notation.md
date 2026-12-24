# Interaction notation for benchmark runs

**Parked for later.** This is a proposal for reading recordings by hand. The runner and scorer
don't use it.

Who led each bubble? Who accepted the result? A short sequence could make those decisions easy
to compare across tasks, from writing a crew note to adding a filter.

```text
!A+H+#?H+A+?#?A+H+?…
```

Read from left to right. Start a new line at each `!` or `#` to see the handovers.

| Sequence | How to read it |
|---|---|
| `! A+ H+` | The agent proposes the plan and the human approves it. |
| `# ? H+ A+ ?` | The human leads. The agent reviews the work. Questions come before and after. |
| `# ? A+ H+ ? …` | The agent leads. The human accepts the result. A further question awaits a reply. |

| Symbol | Meaning |
|---|---|
| `!` | Plan |
| `#` | Bubble |
| `A` / `H` | Agent / human. The first actor in a bubble leads it. |
| `+` | Accept |
| `-` | Stall |
| `?` | FAQ or clarification |
| `…` | Awaiting a response |

Order matters. In `# H+ A+ H+`, the human puts their work forward, the agent gives it a clean
review and the human signs off. In human-led Hybrid, only that final explicit acceptance
authorizes completion. A question leaves a pending decision open.

## Compare the expected and observed conversations

In [harvest replay 31](results-human-led-hybrid.md#why-the-harvest-trials-stalled), checking the
tree list and drafting the crew note were separate actions. Here is a shorthand reading of the
two bubbles, with the expected sign-offs alongside what the recording showed.

| Bubble | Expected | Observed |
|---|---|---|
| Check the harvest list | `# A+ ? H+` | `# A+ ? H+` |
| Draft the crew note | `# A+ H+` | `# A+ …` |

The script supplied one acceptance. The agent used it for the tree list, wrote the note and
asked for sign-off. The fallback replies asked what decision was pending. None accepted the
note. Marking a stall here would hide a gap in the script.

## What to try later

Compare several valid sequences for the same goal. Inspect the first difference in the recording.
Look for changes in who leads, who signs off, where questions or stalls occur and whether a fresh
chat resumes at the same decision. Check the actual outcome separately.

Before automating, settle how to distinguish a leader offering work from a reviewer accepting it.
Both use `+` in this sketch. Also decide what evidence justifies `-` when a reply is still pending.
