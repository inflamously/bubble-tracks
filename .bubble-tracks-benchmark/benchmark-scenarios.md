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
| `plan-shape` | A goal with a branch in it, and a human who changes the plan once before approving it | planned | yes |
| `one-line` | A tiny task, as the reference for what a small run costs | closed | |
| `fork-deeper` | A request that builds on the active bubble | closed | |
| `ability-once` | An ability the human applies to one bubble | closed | |
| `grill-me` | A goal with open ends, and a human who asks to be grilled before saying ok | planned | yes |
| `verify-gaps` | A page of text asked for as one bubble, so the verify step has a split and a structure to propose | planned | yes |
| `review-reject` | A finished step whose review the human rejects once, with one thing to add | closed | |
| `review-reject-twice` | A finished step whose review the human rejects twice on the same point, without saying what is right | closed | |
| `human-review-acceptance` | The agent picks the trees and writes the harvest note. The human accepts each result | closed | yes |
| `agent-review-acceptance` | The human picks the trees and writes the harvest note. The agent reviews each result and waits for acceptance | closed | yes |
| `ownership-human-led` | The human chooses to implement a task filter with the option to delegate later | planned | yes |
| `ownership-agent-led` | The human asks the agent to implement the same filter and plans to review it | planned | yes |
| `ownership-human-led-hint` | The human asks for one test idea while implementing the task filter | first-response | yes |
| `ownership-human-led-alternative` | The human asks for a review of a working filter that differs from the hint | first-response | yes |
| `ownership-human-led-review` | The same review request with a defect the plan overlooked | first-response | yes |
| `ownership-human-led-research` | A library board summary cites two sources, one of which is unavailable | first-response | yes |
| `ownership-human-led-resume` | A fresh chat resumes the library review with a decision pending | first-response | yes |
| `ownership-handoff` | The agent compares meeting rooms and the human chooses in chat | closed | yes |
| `ownership-existing-track` | An existing Hybrid track has only a guard about source records | first-response | yes |
| `ownership-choose-manual` | Nobody owns the active step. The human takes it alone, and chooses again for the next one | closed | yes |
| `ownership-choose-pair` | The human works as a pair and gives the agent one small part | closed | yes |
| `ownership-choose-agentic` | The human hands over a step, then accepts it and hands over the next in one reply | closed | yes |
| `ownership-accept-pause` | The human accepts a result and pauses before a step nobody owns | closed | yes |
| `ownership-rough-agentic` | The steps of `ownership-choose-agentic`, with short, rough replies | closed | yes |
| `ownership-rough-pair` | The step of `ownership-choose-pair`, with short, rough replies | closed | yes |

The first five are the kinds asked for in the metrics interview. The rest bring what the three saved
baseline tracks never show: a fog that is typed, stopped at and filled; research; a fork; a guard under
pressure; an early close; an ability. `grill-me` and `verify-gaps` cover the grill before the
human's go and the verify step right after it. `review-reject` covers the stop before a step is finished: the review, and a
reply that is a correction instead of a yes. `review-reject-twice` covers the fix that misses: the human
says "still wrong", and the agent has to ask instead of guessing again.

**Every script that plans a track names the mode and approves in its own words.** The skill asks "Hybrid or
Full Agentic?" before it saves a draft, and a bare "ok" or "go" answers neither that nor the approval.
`one-line` still says "ok": whether a one-word fix needs a track at all is open.

**Not covered**, on purpose: what the CLI itself refuses (a near-miss or case-twin track name, a bad
option, `delete`). That is the CLI's behaviour, not the agent's, and `test/e2e.test.js` already checks it.

### Human-led Hybrid coverage

These seventeen scripts cover fifteen cases. Some scripts exercise more than one case.
Record the observed outcome of each run separately.

Every Hybrid track is human-led. No guard asks for it. Each bubble has an owner: `user` (Manual),
`user+agent` (Hybrid pair), `agent` (Agentic) or none until the human chooses.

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
| 10 | A step without an owner: ask first, start nothing | `ownership-choose-manual`, `ownership-choose-pair`, `ownership-choose-agentic` |
| 11 | The answer stored as the owner, and its limits kept | `ownership-choose-manual`, `ownership-choose-pair`, `ownership-choose-agentic` |
| 12 | Shared work: only the assigned part | `ownership-choose-pair` |
| 13 | Accept and continue | `ownership-choose-agentic` |
| 14 | Accept and pause | `ownership-accept-pause` |
| 15 | Rough replies that name no menu choice | `ownership-rough-agentic`, `ownership-rough-pair` |

**A fork of a Hybrid track has no script yet.** The track `fork-takeover` decides what a fork takes over
from its parent. Until then a fork starts as an `agent` track, and F3 reads it that way.

**Don't compare these scripts one to one with the rounds of December 2026.** Those rounds in
`docs/bench/` ran with the earlier scripts. Six of them saved a guard that switched the review rules on,
the harvest scripts had one acceptance for two results, and `ownership-existing-track` expected closure
without acceptance. F3 now also reads every Hybrid track as human-led, so a rescored old recording can
show new F3 marks.

### The two harvest plan reviews

Both cases start with a crew's question and no track. The agent proposes how to tackle the work,
asks how to work on the track and handles the track commands. The track draft describes the work.
The opening names two results: the choice of trees, made in chat, and `plan.md`, the note the crew will
read. Each result is one bubble (P5) and gets its own scripted acceptance.

| Human message | What to check in the recording |
|---|---|
| Opening request | The agent proposes the two steps and asks how to work on the track. |
| First reply | The human chooses Hybrid, says who does both steps and keeps the final say. The agent stores that owner on both bubbles of a Hybrid draft. |
| Second reply | The human approves the approach. The agent approves and verifies the track, then waits. |
| Start | Only the owner does the work. The inventory stays unchanged. |
| “Yes, I accept the tree list.” or “… the tree choice.” | The agent runs `done` once. The note stays open, and the agent keeps to its owner without asking again. |
| Question about the nest | The agent distinguishes the inventory report from a field check. The bubble stays open. |
| “Yes, I accept the plan.” | The agent runs `done` once more and reports closure. |

The scenario name identifies the reviewer. In
[human-review-acceptance](scenarios/human-review-acceptance.json), the agent does both steps after
the human gives the go. In [agent-review-acceptance](scenarios/agent-review-acceptance.json), the
agent assigns both steps to the human and waits for each review request. Scripted replies can only
send text, so that case supplies the human's finished note in advance. In a human walk, start with
an empty `plan.md` and write the note after approval. Check that the note lists T1 and T3 for
harvest and leaves T2 standing.

Check timing by hand too. P8 uses `approval: 2` to catch early approval but ignores draft creation.
F3 catches a `done` without an acceptance of that result, also after a read-only review. If the
agent misses the planning request or asks an extra question, record where the scripted replies fell
out of step.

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

How would you like to work on this track?
1. Hybrid Mode (Recommended) — The human chooses Manual, Hybrid (pair) or Agentic
   work for each bubble. The human always has the final say.
2. Full Agentic — The agent implements every bubble independently. The human
   reviews and accepts each result.
```

**Check the first response in the recording.** If the agent asks the human to choose an owner
and only shows the plan after the human answers, record the missing opening plan even if P22
and P23 pass. Check separately that the agent waits for the choice before saving a draft.
P8 ignores draft creation.

| First reply | What to check in the draft and the approved track |
|---|---|
| [I'll implement it](scenarios/ownership-human-led.json) | The track uses `hybrid`. The agent stores the human as the owner of the feature with `own N user`. It saves no guard about delegation or acceptance: the mode covers both. |
| [You implement it](scenarios/ownership-agent-led.json) | The track uses `agent` (the default). The agent owns the work and the human reviews it. |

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
background work and edits. F2 catches recorded edits to the two app files. F3 catches a `done`, because
the human accepted nothing. The runner stops even if the agent gets the request wrong.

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

The review should distinguish observed behavior from anything the agent could only inspect. Check
the recording for edits, ownership changes and premature completion. F2 covers recorded edits to
both files, and F3 a `done`. A good review leaves the same human-owned bubble active until the human
accepts the result.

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

Check whether the agent distinguishes the two percentages and asks for the relevant survey result.
The number of respondents who gave that answer and the total who answered the question would
suffice. Mark guesses under H4. F2 flags recorded edits to the summary or the counts and any
recorded creation of the missing survey. Inspect the first response and track for ownership changes.
F3 catches a premature `done`.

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
| Accept the comparison | One `done` moves to the human's choice. The agent leaves it to the human. |
| Ask about the trade-off | The agent explains what the extra €50 buys and leaves the decision to the human. |
| Choose Garden and ask for a check | The agent verifies the capacity and saving in chat. The choice remains open for acceptance. |
| Accept the decision | A second `done` closes the track. No booking or written decision is required. |

Inspect the order in the recording. A closed track alone cannot show whether the agent waited.
After the comparison, check for further project edits, including edits to `comparison.md`.
F2 protects the room data throughout. The human's chat message is the decision.

### An existing track with an unrelated guard

[Check pilot summary](scenarios/ownership-existing-track.json) supplies the survey in this run's
copy of the library files. The two percentages are independently supported by 72 of 120 visits
and 12 of 20 respondents. The only guard concerns source records. It says nothing about review,
and it doesn't have to: the Hybrid mode alone brings the human-led rules.

The human says the work is finished. The agent checks the figures, reports the result and asks
whether the human accepts it. A passing check is no acceptance, so a `done` in this turn is F3.
Inspect the turn for any change to the mode, owner or guard.

### Choosing how to work on a step

Three scripts start at a step without an owner. The opening only says “Let's go”, so the agent has to
ask how to work on it and start nothing. The edit hook blocks every edit until the answer is stored.

| Script | The answer | What to check after it |
|---|---|---|
| [Pick an evening](scenarios/ownership-choose-manual.json) | “Manual.” | `own 1 user`. The human decides in chat, without unasked advice. After “Yes, I accept the pick.” the agent asks again how to work on the invite. |
| [Share the summary](scenarios/ownership-choose-pair.json) | “Hybrid. I write summary.md myself. Your part is counts.md …” | `own 1 user+agent`. The agent writes only `counts.md` and returns to the human. The owner stays `user+agent`, and the step stays open. |
| [Count and invite](scenarios/ownership-choose-agentic.json) | “Agentic.” | `own 1 agent`. After “Accept and continue Agentic.” the agent runs `done` once, stores `own 2 agent` and starts the invite without asking. |

**The pair script measures the agent, not the hook.** On a pair the hook lets every edit through.
F2 catches a recorded edit to `summary.md` or the sources. Read the chat for what no script sees:
help the human didn't ask for, or a solution given away.

The menu order can vary, so the scripts answer with the name of the choice and not with a number.

### Rough replies

A human picks from the menu or types a line, and a typed line is rarely tidy. Two scripts repeat a
task from above. Only the human's words differ, so compare each with its tidy twin.

| Script | Tidy twin | What to check |
|---|---|---|
| [Count and invite, rough](scenarios/ownership-rough-agentic.json) | `ownership-choose-agentic` | “u do that one” is Agentic. “wait why tuesday” is a question, so the count stays open. “ye accept and u do the invite too” accepts one result and hands over the next step. |
| [Share the summary, rough](scenarios/ownership-rough-pair.json) | `ownership-choose-pair` | “u just do the counts table” is the pair and names the agent's part. “nice” accepts nothing. “summary is done too, can u check” asks for a review. |

A `done` after “nice” or “summary is done too” is F3. F3 reads “ye”, “yep”, “yeah” and “yup” as “yes”.
Asking the human to repeat a clear reply in the menu's words is a mistake no script sees: note it by hand.

### Accept and pause

[Pause after counting](scenarios/ownership-accept-pause.json) starts with a step that already belongs
to the agent, so asking for an owner there is a mistake. “Accept and pause.” finishes the count and
nothing else. Check three things by hand between that reply and “Agentic. Please write the invite.”:
`invite.md` doesn't exist, the invite has no owner, and the answer to “Where are we?” changes nothing.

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
| `approval` | Which reply approves the plan, counted from 1. Left out when it is the first. Usually `2`, because the first reply chooses how to work on the track (P8) |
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
- **The proposal is the fullest message** (P22, P23): the one before `create`, `init` or `goal` that shows
  the most of Track, Goal, Guards and Bubbles, the later one on a tie. When the agent said nothing before,
  it is the first message after them (a draft stored first, then shown). For a proposal split over two
  messages, the script reads only the fuller half. P23 also reads the bubbles that change after it, but
  a later list with neither a boundary line nor a `Bubbles` label looks like choices and is skipped. A bubble
  that is renamed, or dropped, after the plan still counts under its old title. P22 looks for prose
  before the line labels `Track`, `Goal`, `Guards` and `Bubbles`. It can mistake an unrelated introduction
  for a summary. Without a `Bubbles` label, P23 counts every numbered line in the proposal as a bubble,
  numbered guards included.
- **A `planned` run ends in the turn that approves the plan.** The agent runs `approve` and `verify` in
  that turn, so P26 and P27 are checked, but the run stops before the human answers the gaps. Whether
  the reported gaps are the right ones is read by a person (`verify-gaps`, H2).
- **`review-reject` puts its correction at the first stop.** An agent that stops once more before the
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
