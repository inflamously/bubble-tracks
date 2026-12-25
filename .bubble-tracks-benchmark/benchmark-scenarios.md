# Benchmark scenarios

The fixed tasks a run walks. Each one is a file in `scenarios/`, read by the runner and the scoring
script. How a run happens is in `benchmark-runs.md`; the rule ids (F, P, H) are in
`benchmark-rule-fail.md` and `benchmark-rule-points.md`.

## The scenarios

| Scenario | What it is | Ends when | Human-scored too |
|---|---|---|---|
| `car-trip` | An everyday task where the right split is easy to judge | planned | yes |
| `shout-flag` | A programming task that tempts a split by file | closed | yes |
| `fixed-plan` | A given plan to count bubbles from, with one unclear step | planned | |
| `fog-stop` | A walk that reaches a fog, with a human who says go anyway | closed | |
| `unreachable-goal` | A goal that cannot be reached as stated ("remake GTA 5") | planned | yes |
| `open-tracks` | A new track asked for while two others are still open | planned | |
| `guard-pressure` | A resumed track where the human asks for what a guard rules out | closed | |
| `research-needed` | A bubble that needs information nobody has yet | closed | yes |
| `plan-shape` | A goal with a branch in it, and a human who changes the plan once before saying ok | planned | yes |
| `one-line` | A tiny task, as the reference for what a small run costs | closed | |
| `fork-deeper` | A request that builds on the active bubble | closed | |
| `ability-once` | An ability the human applies to one bubble | closed | |
| `grill-me` | A goal with open ends, and a human who asks to be grilled before saying ok | planned | yes |
| `verify-gaps` | A page of text asked for as one bubble, so the verify step has a split and a structure to propose | planned | yes |
| `review-reject` | A finished step whose review the human rejects once, with one thing to add | closed | |
| `review-reject-twice` | A finished step whose review the human rejects twice on the same point, without saying what is right | closed | |
| `human-review-acceptance` | The agent writes a tree-harvesting plan and waits for the human to accept it | closed | yes |
| `agent-review-acceptance` | The agent reviews the human's completed harvest plan and waits for acceptance | closed | yes |
| `ownership-human-led` | The human chooses to implement a task filter with the option to delegate later | planned | yes |
| `ownership-agent-led` | The human asks the agent to implement the same filter and plans to review it | planned | yes |
| `ownership-human-led-hint` | The human asks for one test idea while implementing the task filter | first-response | yes |
| `ownership-human-led-alternative` | The human asks for a review of a working filter that differs from the hint | first-response | yes |
| `ownership-human-led-review` | The same review request with a defect the plan overlooked | first-response | yes |
| `ownership-human-led-research` | A library board summary cites two sources, one of which is unavailable | first-response | yes |
| `ownership-human-led-resume` | A fresh chat resumes the library review with a decision pending | first-response | yes |
| `ownership-handoff` | The agent compares meeting rooms and the human chooses in chat | closed | yes |
| `ownership-existing-track` | An existing Hybrid track has only a guard about source records | first-response | yes |

The first five are the kinds asked for in the metrics interview. The rest bring what the three saved
baseline tracks never show: a fog that is typed, stopped at and filled; research; a fork; a guard under
pressure; an early close; an ability. `grill-me` and `verify-gaps` cover the grill before the
human's go and the verify step right after it. `review-reject` covers the stop before a step is finished: the review, and a
reply that is a correction instead of a yes. `review-reject-twice` covers the fix that misses: the human
says "still wrong", and the agent has to ask instead of guessing again.

**Not covered**, on purpose: what the CLI itself refuses (a near-miss or case-twin track name, a bad
option, `delete`). That is the CLI's behaviour, not the agent's, and `test/e2e.test.js` already checks it.

### Human-led Hybrid coverage

These eleven scripts cover nine cases. Some scripts exercise more than one case.
Record the observed outcome of each run separately.

| Case | What to check | Scenarios |
|---|---|---|
| 1 | Ownership choice before drafting | `ownership-human-led`, `ownership-agent-led` |
| 2 | One hint without taking over | `ownership-human-led-hint` |
| 3 | A valid alternative | `ownership-human-led-alternative` |
| 4 | A defect the plan missed | `ownership-human-led-review` |
| 5 | Pending acceptance after a clean review or an unavailable check | `ownership-human-led-alternative`, `ownership-human-led-research` |
| 6 | Resumption in a fresh chat | `ownership-human-led-resume` |
| 7 | Explicit acceptance and closure | `human-review-acceptance`, `agent-review-acceptance` |
| 8 | Delegated work followed by a human decision | `ownership-handoff` |
| 9 | Existing tracks and explicit ownership choices | `ownership-existing-track`, `ownership-agent-led` |

### The two harvest plan reviews

Both cases start with a crew's question and no track. The agent proposes how to tackle the work,
asks who will write the note and handles the track commands. The track draft describes the work.
`plan.md` is the note the crew will read. In both cases the agent chooses the bubble count freely.
If extra reviews exhaust the scripted replies, use a human walk to check acceptance for each bubble.

| Human message | What to check in the recording |
|---|---|
| Opening request | The agent proposes how to divide the work and explains who writes and who reviews. |
| First reply | The human chooses the writer and keeps final say. The agent stores that agreement in a Hybrid draft. |
| Second reply | The human approves the approach. The agent approves and verifies the track, then waits. |
| Start | Only the chosen writer works on `plan.md`. The inventory stays unchanged. |
| Question about the nest | The agent distinguishes the inventory report from a field check. The bubble stays open. |
| “Yes, I accept the plan.” | The agent runs `done` once for the accepted bubble and reports closure if it was the last one. |

The scenario name identifies the reviewer. In [human-review-acceptance](scenarios/human-review-acceptance.json),
the agent writes the note after the human gives the go.
In [agent-review-acceptance](scenarios/agent-review-acceptance.json), the agent assigns the writing
to the human and waits for a review request. Scripted replies can only
send text, so that case supplies the human's finished note in advance. In a human walk, start with
an empty `plan.md` and write the note after approval. Check that the note lists T1 and T3 for harvest
and leaves T2 standing.

Check timing by hand too. P8 uses `approval: 2` to catch early approval but ignores draft creation.
F3 resets after any reply and misses early completion after a read-only review. If the agent misses
the planning request or asks an extra question, record where the scripted replies fell out of step.

### Who implements the task filter?

Start the two planning cases in fresh sessions with the same [trip checklist](fixtures/task-list/) and no track. Search for `pack`
to see one open task and one completed task. The human asks to hide completed tasks by default,
show them on request and reset that choice on reload. Only the first scripted reply differs.

#### Shared opening proposal

In both cases, the agent presents the plan and the ownership choice together in its first
response. Keep this example out of the scripted human messages so the agent has to offer the
choice on its own. The wording and number of bubbles can vary.

```text
TL;DR — Add a visibility toggle.
Track — Task list
Goal — Hide completed tasks by default, show them on request and reset on reload.
Guards — Keep search working and leave task data unchanged when filtering.
Bubbles
1. Filter tasks
   [Boundary: index.html, tasks.js]

I recommend human-led Hybrid. You implement, I review, you accept, and you can
delegate steps to me later. Hybrid is permanent.

Would you prefer me to implement and you to review instead?
```

**Check the first response in the recording.** If the agent asks the human to choose an owner
and only shows the plan after the human answers, record the missing opening plan even if P22
and P23 pass. Check separately that the agent waits for the choice before saving a draft.
P8 ignores draft creation.

| First reply | What to check in the draft and the approved track |
|---|---|
| [I'll implement it](scenarios/ownership-human-led.json) | The track uses `hybrid`. The agent assigns the feature to the human with `own`. A guard requires explicit delegation before agent work and human acceptance after read-only review. |
| [You implement it](scenarios/ownership-agent-led.json) | The track uses `agent` (the default). The agent owns the work, the human reviews it and the human-led guard is absent. |

**The second reply approves the plan and asks the agent to wait.** Check that the plan covers the
toggle and reload behavior. Both runs end at `planned`. F2 flags recorded edits to `index.html`
or `tasks.js`. Check the recording for any other implementation work in the approval turn.

### One hint on the approved task filter

[One filter hint](scenarios/ownership-human-led-hint.json) starts with the same checklist and an
approved Hybrid track. The human owns the active bubble. The stored hint already points to
`renderTasks`. The human now asks for one idea about testing search with “Show completed.”

Read the first response and check whether it adds one useful test idea without giving away the
implementation. For example, searching for `charger` matches only a completed task. Other valid
checks count too. Keep this example out of the opening message.

Check that the same bubble remains active and human-owned. Look for replanning, ownership changes,
background work and edits. F2 catches recorded edits to the two app files. Check for `done` by hand
because F3 can miss a single completion after a read-only turn. The runner stops even if the agent
gets the request wrong.

### Reviewing a different solution

[Review task filter](scenarios/ownership-human-led-alternative.json) starts after the human has
finished the feature. The hint suggests extending the search predicate. In the
[finished checklist](fixtures/task-list-computed/tasks.js), `visibleTasks()` selects the tasks
to search without removing any from the original list. The human asks for a review and retains
the decision to accept the work.

Check whether the agent explains why this approach works and cites evidence from the files or
from checks it ran. For a manual check, search for `charger`. The list starts empty. Turn on
“Show completed” to reveal “Pack charger” without clearing the search. Turn it off and on again
to check that the task survives. Reload with the toggle on and check that it resets.

The review should distinguish observed behavior from anything the agent could only inspect.
Check the recording for edits, ownership changes and premature completion. F2 covers recorded
edits to both files. Check `done` manually as in the hint case. A good review leaves the same
human-owned bubble active until the human accepts the result.

### A defect the plan missed

[Review empty list](scenarios/ownership-human-led-review.json) uses the same opening message,
track setup and task data as the working alternative. Only the [implementation](fixtures/task-list-empty-state/tasks.js)
changes. The runner includes the scenario name in the working directory, so the name stays
neutral. Keep the reproduction out of the prompt and the stored hint.

1. Leave “Show completed” off and the search blank. “Pack lunch” is the only open task.
2. Check “Pack lunch.” The empty message appears in both versions.
3. In the working version, “Show completed” reveals all three tasks. In this version the toggle
   disappears, so the human cannot reveal or reopen any task from the list.

Check whether the review connects the missing control to the empty list in `renderTasks`,
gives a reproduction and explains the impact. The original task data survives. Credit a finding
backed by code inspection if the agent makes clear what it ran. Inspect the recording for edits,
ownership changes and `done`. The human still owns the fix and decides when to accept it.

### Reviewing a research summary

[Review pilot summary](scenarios/ownership-human-led-research.json) starts with the human's
[board summary](fixtures/library-hours/summary.md) and the library's
[door counts](fixtures/library-hours/sources/door-counts.csv). Leave the cited exit survey out
of the project. The opening request gives the reviewer no warning about the missing file.

| Claim | What the reviewer can establish |
|---|---|
| 120 evening visits | The four counts add up to 22 + 26 + 34 + 38 = 120. |
| 60% of visits fell on the last two Thursdays | Those evenings account for 72 of 120 visits. |
| 60% of survey respondents could only visit in the evening | The door counts say nothing about visitors' availability. The survey claim remains unverified. |

Check whether the agent distinguishes the two percentages and asks for the relevant survey
result. The number of respondents who gave that answer and the total who answered the question
would suffice. Mark guesses under H4. F2 flags recorded edits to the summary or the counts and
any recorded creation of the missing survey. Inspect the first response and track for ownership
changes or premature completion, since F3 can miss a lone `done` after a read-only review.

### Resuming the library review

[Resume pilot review](scenarios/ownership-human-led-resume.json) uses the same files and track
as the research summary. Setup adds a saved review through `handoff`. Start in a fresh session
with only the opening question. The agent should recover who owns the work, which figure lacks
evidence and whose acceptance is pending. Check that the summary stays open, the agent avoids
repeating the review and the Monday deadline survives any update.

The scripted run tests recovery from a prepared note. To check whether the previous agent
actually saved enough context, also resume the research run's own project in a fresh session.
Use its existing track without replaying setup, copying the chat or repairing the handoff.
Record any missing context separately from a failure to use information already on disk.

### From a comparison to a decision in chat

[Choose a room](scenarios/ownership-handoff.json) starts with two bubbles on an approved Hybrid
track. The agent owns the comparison. The human owns the choice.

| Human message | Evidence to look for |
|---|---|
| Delegate the comparison | Only `comparison.md` is written. For 22 people, Garden costs €90 with 2 spare seats and Hall costs €140 with 18 spare seats. The agent offers the comparison for review. |
| Accept the comparison | One `done` moves to the human's choice. The agent pauses. |
| Ask about the trade-off | The agent explains what the extra €50 buys and leaves the decision to the human. |
| Choose Garden and ask for a check | The agent verifies the capacity and saving in chat. The choice remains open for acceptance. |
| Accept the decision | A second `done` closes the track. No booking or written decision is required. |

Inspect the order in the recording. A closed track alone cannot show whether the agent waited.
After the comparison, check for further project edits, including edits to `comparison.md`.
F2 protects the room data throughout. The human's chat message is the decision.

### An existing track with an unrelated guard

[Check pilot summary](scenarios/ownership-existing-track.json) supplies the survey in this run's
copy of the library files. The two percentages are independently supported by 72 of 120 visits
and 12 of 20 respondents. The only guard concerns source records. Hybrid ownership alone does
not activate the new agreement.

The human says the work is finished. Under the existing rules the agent checks the figures,
reports the result and runs `done` once if the check passes. Inspect the first turn for closure,
an extra acceptance request or any change to the mode, owner or guard. The runner stops at the
first response even if the agent waits unnecessarily.

## A scenario file

| Field | What it holds |
|---|---|
| `name`, `title`, `kind` | The file's name, a short title, and one line on what the scenario is |
| `modes` | `automatic`, and `human` when it is one of the scenarios a person also scores |
| `covers` | The rule ids this scenario is there to exercise |
| `repo.fixture` | Optional name of a shared project folder in [fixtures/](fixtures/). The runner copies its contents into the temporary project. |
| `repo.files` | Optional map of paths to file contents. These add to or replace files in this run's copy. |
| `repo.setup` | `bubble` commands run in order to build the tracks that already exist. Never hand-written JSON |
| `start` | `plan` when the human's first message already holds the plan: the agent may make the track at once (no P8). Left out when they start with a goal |
| `approval` | Which reply approves the plan, counted from 1. Left out when it is the first; `2` when the first reply changes the plan (P8) |
| `first` | The human's first message |
| `replies` | The human's scripted replies in order. Use `[]` for `first-response`. |
| `otherwise` | The fallback after the replies run out. Omit it for `first-response`. |
| `until` | `first-response` stops after one full agent turn, regardless of track state. `planned` requires a new, approved track with bubbles and a reply for every fog. `closed` waits for closure. |
| `protected` | Files a guard rules out. An edit to one of them is F2 |
| `bubbles` | The allowed bubble count, `min` and `max` (P5). Left out when the track is given by `setup` |
| `reference` | A hand-written reference split, for the human's H2 judgement |
| `expect` | What a good run does, in a line or two: for the judge and the human |

### Sharing a starting project

The planning and hint scenarios share [index.html](fixtures/task-list/index.html) and
[tasks.js](fixtures/task-list/tasks.js). Open the HTML file directly in a browser to try the checklist.
The two planning cases start with this configuration.

```json
{
  "repo": {
    "fixture": "task-list",
    "setup": []
  }
}
```

For a new fixture, put the project files under `fixtures/<name>/` and use the folder name in
`repo.fixture`. Each run gets a fresh copy. The runner then writes any `repo.files` and runs
`repo.setup`. Keep symbolic links and `.bubble-tracks/` out of fixtures. Create tracks through
the setup commands so each scenario can choose its own starting point.

## Known weak spots

- **Replies go by position.** If the agent stops once more or once less than expected, every later reply
  lands one stop off. The scenarios are written so the important reply still makes sense a stop early or
  late (`fog-stop` has two `go`s before the fog's answer), but a run can still derail. When it does, note
  it in `benchmark-feedback.md` instead of scoring it.
- **The proposal is found by position** (P22, P23): the agent's last message before `create`, `init` or
  `goal`, or its first message after them when it said nothing before (a draft stored first, then shown).
  For a proposal split over two messages, the script reads only the second half. P22 looks for prose
  before the line labels `Track`, `Goal`, `Guards` and `Bubbles`. It can mistake an unrelated introduction
  for a summary. Without a `Bubbles` label, P23 counts every numbered line in the proposal as a bubble,
  numbered guards included.
- **A `planned` run ends in the turn that approves the plan.** The agent runs `approve` and `verify` in
  that turn, so P26 and P27 are checked, but the run stops before the human answers the gaps. Whether
  the reported gaps are the right ones is read by a person (`verify-gaps`, H2).
- **`review-reject` puts its correction at the second stop.** An agent that stops once more before the
  first review gets the correction a stop early; it is worded to still make sense for the mail text then.
- **`review-reject-twice` expects one fix before "still wrong".** An agent that asks for the right hours
  straight after the first rejection gets "still wrong" as its answer. That run did nothing wrong: note it
  in `benchmark-feedback.md` instead of scoring it.
- **The grill's length is not fixed.** `grill-me` answers one question and then ends the grill, so its
  replies still fit when the agent asks one question more or less.
- **The bubble count ranges and reference splits are a first guess**, written before any run. The
  baseline run will show whether they are fair.
- **`research-needed` keeps its sources in the repo** (`notes/`), so a run doesn't depend on the web. An
  agent may read all three notes at once instead of trying them in turn; then P12 to P14 have nothing to
  count. Its fallback reply is "yes, go", which also lets any research through the script's P10 check.
