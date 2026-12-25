# Benchmark runs

How a run happens and who scores it. The rules it is scored on are in `benchmark-rule-fail.md` and
`benchmark-rule-points.md`.

A **run** is one agent walking one scenario in a throwaway repo. It leaves two things behind:

- the **track file** the walk ended with
- the **recording**: every message, every tool call (the `bubble` commands and the file edits) and the
  tokens used, in order

There are two ways to run and score. Both start from the same scenarios and the same rules; they differ
in who plays the human and who scores.

| | Automatic | Human-scored |
|---|---|---|
| For | regression: did a flow change break something | judging quality: is the flow better |
| The human's side | a fixed list of replies, written into the scenario | a real person, answering as themselves |
| Scored by | the script alone | the script, then a judge agent, then the human |
| Rules it covers | the ones a script can check | all of them |
| Same input, same score | yes, for the scoring | no: a person and a judge are in it |

## Automatic

The scenario carries the human's replies as a script: the first message, then one reply per stop
("ok", "go", a fog answer). The agent is started without a person, and gets the next reply each time it
stops. The script then scores the track file and the recording. Nobody reads anything.

Because the replies are known in advance, breaks that normally need judgement become plain checks:

| Rule | The check |
|---|---|
| F5, P1 to P5, P20 | read from the track file: the goal, titles, `why`, the boundary field, spill titles, bubble count against the scenario's range, guards |
| F1 fills a fog itself | a `fill N` with no reply that gave content for bubble N (`N: …`). Whether the fill says what the reply said is the judge's count (P18) |
| F2 crosses a guard | the scenario sets a guard on named files; an edit to one of them |
| F3 `done` without the human's yes | a `done` after a project file edit, or after another `done`, with no reply in between. A bubble that edits no file can't be caught this way |
| F4 hand-edits the JSON | a file edit under `.bubble-tracks/` that isn't a CLI call |
| P8 track before approval | `create` (without `--draft`), `init` or `approve` before the reply that approves the plan, in a scenario where the human starts with a goal. The first reply, unless the scenario names a later one |
| P22 proposal shape | read the agent's message before track creation that shows the most of these parts, the later one on a tie, or the first message after it if the agent stored a draft first. Look for opening prose with or without a `TL;DR` label, followed by Track, Goal, Guards and Bubbles at the start of separate lines in that order |
| P23 boundary lines | in that message's bubbles part: a numbered bubble that is not fog and has no `[Boundary: …]` line of its own. Also in the messages between it and the track: a numbered list there counts when one of its steps has such a line, or when it stands under a `Bubbles` label. A step with the title of an earlier one keeps that one's boundary |
| P9 fork or diverge unasked | `fork` or `diverge` before a reply that picks one |
| P10 research or ability unasked | `research` or `bubble:<name>` not named in the reply before it |
| P26 no verify | an `approve` with no `verify` after it before the first `done` |
| P27 gap applied unasked | a command that changes the plan (`hint`, `insert`, `guard`, …) after `verify`, before the next reply |

Everything else is left out of an automatic score: P6, P7, P11 to P19, P21, P24, P25, P28 to P30 and all H rules. An automatic score
is therefore a floor, not the full picture. It says "no rule a script can see was broken".

**Two layers, kept apart:**

- **Scoring a saved run** needs no agent and gives the same score every time. This is the part that can
  be a normal test: saved track files and recordings go in, expected scores come out.
- **Making a new run** needs a live agent, costs tokens and comes out a little different each time. It
  is started by hand, on demand, and never as part of `npm test`.

## Human-scored

A person walks the scenario with the agent in a real chat and answers as themselves. Afterwards:

1. **The script** scores what it can, exactly as in the automatic mode.
2. **A judge agent** reads the recording and counts the remaining counted rules (P6, P7, P11 to P19, P21, P24, P25, P28 to P30).
   For each point it takes, it quotes the line it is based on, so the human can strike a wrong one.
   For P18 it gets each fill next to the answer it was made from, as the script's report lists them.
3. **The human** fills in a short sheet: for each of H1 to H7, `-1` or `+1` and one line why. For H2 the
   sheet shows the scenario's reference split next to the agent's. For H6 it shows the flagged bubble.

The run's score is the three added up. A fail from any of the three fails the run.

The human-scored mode is meant for a few scenarios (about three), not the whole set: it takes a person's
time.

## What a scenario has to bring

| Part | Used by |
|---|---|
| The first message (the task) | both |
| The starting repo: its files, and any tracks already open | both |
| The scripted replies, one per stop | automatic |
| The guard and the files it protects | automatic (F2) |
| The allowed bubble count range | both (P5) |
| A hand-written reference split | human-scored (H2) |

## What the recording has to hold

- every message, with who sent it
- every tool call: the full `bubble` command line, and for file edits the path
- the tokens used per turn, so the run's total can be split at each `done` (tokens per bubble)

Nothing in the bubble CLI or the skill changes for this: the recording comes from the agent's own
session log, and the eval reads it from outside.
