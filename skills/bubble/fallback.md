# bubble-tracks without Node

Read this only when the CLI can't run because `node` is missing (exit 127, 9009 in cmd.exe, or a command-not-found error in PowerShell). Follow SKILL.md, including the review stop and the human's choice of what follows. Only in this case may you edit the track files by hand.

Tell the human once: *"Node isn't available here, so I'm editing the track by hand. Fork, diverge, close, delete and move --to need Node."*

## The fog gate is on you

Without Node, no hook blocks your edits. Before editing a project file, read the current track, guards and handoff. A draft blocks edits until approval. Active fog blocks edits until the human supplies or approves the outcome (SKILL.md step 4). Track bookkeeping still follows the command rules below.

The track files are the one exception to the hook's other rule. With Node, the hook refuses every hand edit to `.bubble-tracks/<name>.json` and `.bubble-tracks/current`, because the CLI writes them. Here nothing writes them but you.

The ownership gate is on you too. While `ownership` is `user`, or `hybrid` with `owner` set on the active bubble, make no project edits. Use the standard human workflow in SKILL.md unless the human-led agreement below applies.

## Human-led Hybrid by hand

Use the first proposal in SKILL.md. Name the human and the agent in ownership choices. Interpret a number using the menu it answers. Honor explicit preferences. Otherwise ask “How would you like to work on this track?” Wait for the choice before writing a draft or changing `current`. Keep approval and permission to start separate.

1. **Hybrid Mode (Recommended)** — The human chooses Manual, Hybrid (pair) or Agentic work for each bubble. The human always has the final say.
2. **Full Agentic** — The agent implements every bubble independently. The human reviews and accepts each result.

For the recommended choice set `ownership` to `hybrid`, store the following exact agreement as one string in `guards`, and set `owner` to `user` on every bubble except those explicitly delegated in full.

> Do not implement unless I delegate the bubble. Do not close my work after review until I accept it.

Only a Hybrid track with that exact guard uses the following rules. Leave existing tracks and unrelated guards alone. Full Agentic tracks keep the default with no `ownership` field.

- Plan outcomes and boundaries. Use fog for an unknown outcome. Leave an open method for activation. Verify direction, dependencies and constraints after approval. Recheck affected work only when the goal, guards or outcomes change. Agree on changes and owners together. Subdivisions inherit constraints and ownership. New responsibilities default to the human.
- Read saved decisions first. For an undecided active bubble ask once, “How do you want to work on this bubble?” Honor clear words without reconfirming. Answer side questions or one hint directly without spoilers or changes of owner.
  1. **Manual** — The human works independently. The agent helps on request.
  2. **Hybrid (pair)** — The human leads, plans with the agent and decides what to delegate.
  3. **Agentic** — The agent handles this whole bubble within its boundaries. The human reviews the result.
- In Hybrid, offer a split only when useful and still undecided. Adapt the shared option to the actual tasks. The split applies only to the work under discussion.
  1. **Shared** — The human drafts the report. The agent checks the figures.
  2. **Agent implements** — The human reviews.
  3. **Human implements** — The agent reviews.
- Keep `owner` set to `user` for Manual and Hybrid. For a part explicitly delegated in Hybrid, record its scope and return in `handoff`, remove `owner` only during that assignment and restore it immediately on finishing or stopping. Never complete the bubble for a part. For Agentic remove `owner` for this bubble. Never add a new mode or field.
- Merge choices, scoped assignments, pending decisions and evidence gaps into `handoff.note` using `bubble N` references. Preserve unrelated notes and update `at`. On resume respect the saved scope and pending decision. Never infer acceptance or repeat a review on resume. Recheck changed work.
- Once the agent requests clarification, the decision remains pending until the human resolves it. Save the open question in `handoff.note` for the next session. Answer follow-up questions without closing the bubble or advancing work that depends on the answer. Never reinterpret the original ambiguous reply as authorization.
- Stop for read-only review before completion for either owner. Check the actual outcome against the goal, boundaries and guards. Allow valid alternatives. Report missed cases, evidence and gaps. Readiness or a clean check leaves the bubble open. On rejection fix within delegation, insert a bubble or revise the plan with the human. Keep the result open in all three cases.
- Wait for explicit acceptance. Apply the typed `bubble done` exception and unfinished-work check in SKILL.md. Only then mark the accepted bubble `done` once and retire its pending decision. Respect forks and the no-Node closure limits below.
- A fork's last `done` covers only the child. Leave all parents untouched until Node is available. Each human-led parent stays open for either owner. Review it when active and wait for explicit acceptance of that parent. Repeat for each human-led ancestor. Early `close` needs Node.
- After either owner's work, record a pause or the chosen approach in `handoff.note`. If the human asks to pause, stop before the next step. Handle fog before choosing an approach.
- Use the approach the human chose for the next bubble, earlier or with acceptance. Do not ask again. If undecided, ask only how to work on the next bubble. Acceptance alone never delegates work.
- Once a bubble completes, never reuse its acceptance, even after a question or a new chat. The next result needs fresh explicit acceptance, even if you reviewed both together.

## The checks are on you

With Node, the CLI checks these rules on every command. Without it, check each one yourself before you save the file:

- **Bubble titles use 2–4 words and at most 30 characters**, including spaces. Check titles on `add`, `insert`, `predict`, `fill` and `rename`. Put details in `hints` and the places the work may touch in the `boundary`. Warn if either limit is missed and keep the human's full title. Only the compact track line shortens labels to 20 characters.
- **Every fog has a `why`.** It says in one line why the bubble is unclear: what is missing or undecided, never what the bubble is. When you make a fog with `add ?` or `fog` and have no reason yet, ask the human for it or write it, then set `why`.
- **A todo bubble has a boundary.** Its `boundary` names the places the bubble may touch, separated by commas. More than about five places often means two bubbles. Check this before you `approve`, after you `fill`, and at the `review`. A fog bubble and a done bubble need none.
- **A bubble has three hints at most.** Never overwrite or drop a hint on your own, not even an outdated one: show the human its text and ask first.
- **Only a fog bubble gets a `mark`.** Don't set `mark` on a todo or done bubble. If the human wants a planned bubble predicted or researched, it has to become fog first. A filled bubble keeps the `mark` it got as fog.
- **Turning a track `hybrid` is permanent.** Reserve permanence warnings for explicit ownership changes. `own` on a track with no `ownership`, and `own … -` on a `user` track, both do it. Say that there is no way back, and make the edit only after the human confirms. On a track that is already `hybrid`, `own` needs no confirmation.

## Where tracks live

- `.bubble-tracks/` sits at the repo root. Look for it in the working directory, then in each parent.
- Each track is `.bubble-tracks/<name>.json`. Names use only letters, digits, `-` and `_`.
- `.bubble-tracks/current` holds the current track's name plus a newline. With no `current` file, the current track is `track` (`track.json`).

## A track file

```json
{
  "title": "Fix generation",
  "bubbles": [
    { "title": "Reproduce the bug", "state": "done", "id": 1 },
    { "title": "???", "state": "fog", "id": 2, "mark": "predict", "why": "unclear which inputs break the generator" },
    { "title": "Patch the generator", "state": "todo", "id": 3, "hints": ["Fix the off-by-one in the loop."], "boundary": "gen.py" }
  ],
  "nextId": 4,
  "handoff": { "note": "The repro is in test_gen.py. Next: ask the human about bubble 2.", "at": "2026-10-20 18:10 UTC" }
}
```

Track fields:

- `title`: the track's name, kept short.
- `goal`: the one end result every bubble serves.
- `guards`: rules of what not to do, as an array of strings. Read them before acting, not as a check at `done`.
- `ownership`: who does the bubbles' work: `hybrid` (the human does the bubbles they pick) or `user` (the human does every bubble, you hint and check it). Missing means `agent`: you do all of it. Change it only when the human asks, and only as the `switch` row below allows.
- `draft`: `true` while the track is a draft: the proposal the human hasn't approved yet. Missing means a normal track. Only `create --draft` sets it and only `approve` deletes it.
- `bubbles`: the bubbles in order, S to F. Required, even when empty (`[]`).
- `nextId`: the id the next new bubble gets. Missing means 1.
- `handoff`: `{ "note", "at" }`, where `at` is UTC as `YYYY-MM-DD HH:MM UTC`.
- `parent`, `origin`, `closed`: set by fork, diverge and close. Never add or change them by hand.

Bubble fields:

- `title` holds the full bubble title. Aim for 2–4 words and at most 30 characters. New fog bubbles have `???` until filled.
- `state`: `todo`, `fog` or `done`. Never store `active`: the **active bubble is the first one that isn't `done`**.
- `id`: stable and never reused. Take it from `nextId`, then add 1 to `nextId`.
- `fogtype`: only in old files: the fog classification `known-known`, `known-unknown`, `unknown-known` or `unknown-unknown`. Never set it. A still older file calls this field `type`: read it the same way.
- `mark`: what a fog waits for: `predict` (the agent predicts the bubble, the human confirms) or `research` (the agent researches, the human guides). Set it only while the bubble is fog, and delete `fogtype` when you set it. A fog without `mark` is valid: it waits for the human. In an old file, read `fogtype` `unknown-known` as `predict` and `unknown-unknown` as `research`; the other two mean no mark.
- `prediction`: only while fog: the title the agent proposed for it, stored by `predict N <title>`. The fog stays fog until the human fills it. The listing shows it as `[predicted]` and prints it under the fog. Bare `fill N` accepts it as the title and removes it. Never set it on a todo or done bubble.
- `hints`: the human's notes for this bubble, as an array of strings, three at most.
- `boundary`: the places this bubble's work may touch, separated by commas. Every todo bubble has one.
- `owner`: `user` when the human does this bubble's work. Only on a `hybrid` track. Never change it on a `done` bubble.
- `why`: set while fog: one line on why it's unclear (not what it is).
- `answer`: set while fog: the human's own words on it, kept as they said them while it stays fog.
- Both stay after `fill`, as the trail of how the bubble was planned.
- `findings`: what research found for this bubble, as an array of strings (a guide or tip, with its source).
- `fork`, `sides`: links to other tracks. Leave them as they are.

Keep valid JSON with 2-space indentation and a final newline. Change only the fields a command touches, and leave unknown fields alone.

## Doing the commands by hand

N is a 1-based position on the track. When N is left out, it means the active bubble.

| Command | Edit |
|---|---|
| `show` | Read the file and draw the line: `<title>   S ●──◐──○ F   prev ‹ ◐ active › next`. `●` is done, `◐` is the active bubble, `○` is todo and `❓` is fog. A bubble the human does (see the gate above) is `◆`, `◈` or `◇` instead. If the active bubble is fog, its label is `❓ needs you`; with every bubble done it's `all done`, and with no bubbles at all it's `empty` (not done). Then list the bubbles by number with their hints. An active fog bubble is the gate (step 4). |
| `switch <name>` | If `<name>.json` exists, or one that differs only in case (names ignore case), write the stored name to `current` and resume it. Otherwise, if an open track's name starts with `<name>` or is a typo or two from it (ignoring case; none for names of 3 characters or less, 1 at 4, 2 from 5), don't create it: name that track and ask. Else create it (below). |
| `switch <name> --ownership <mode>` | Set `ownership` (delete the field for `agent`), but never change `hybrid`. `agent` and `user` swap only while no bubble is `done`; after that they only become `hybrid`. When `user` becomes `hybrid`, set `owner` to `user` on every bubble. A refused change is a new track. |
| `create <name> [title]` · `init <title>` | Write `{ "title": "<title or name>", "bubbles": [] }` to `<name>.json`, then write `<name>` to `current`. `init` creates `track`. |
| `create <name> [title] --draft` | Like `create`, but also set `draft` to `true`. Every plan edit below works on a draft. Nothing on it is active: make no project edits and don't run `done`. Its line ends in `◌ draft`. For `show` or a progress question, render the full draft in one code block. Include the track line, goal, ownership, guards, every bubble with its boundary, hints and fog details, and any handoff. The `goal`, `hints` and `boundary` of a draft can still be changed freely. To drop an abandoned draft, the human deletes its file. |
| `approve` | Only on the human's go, and only when the draft has a bubble: delete `draft`. The track is a normal track from then on. |
| `add <title>` · `add ? <why>` | Append `{ "title", "state": "todo", "id" }`, or `{ "title": "???", "state": "fog", "id", "why" }` for fog. Take the id from `nextId`. |
| `insert at N …` | Like `add`, but put the bubble at position N. |
| `fill [N] [title]` | Only for a fog bubble: set `title`, and set `state` to `todo`. Bare, the title is the stored `prediction`, which is then removed. Without a `title` and without a `prediction`, refuse. Never fill fog yourself. |
| `next [N] predict` · `next [N] research` | Only for a fog bubble: set `mark`, and delete `fogtype`. It stays fog. |
| `why [N] <text>` · `answer [N] <text>` | Only for a fog bubble: set `why` or `answer`, or delete the field with `-`. |
| `hint N <text>` · `hint N M <text> --force` · `hint N M - --force` · `hint N - --force` | Append to `hints` (three at most), overwrite hint M, drop hint M, or delete `hints`. All but the first only after the human confirms, except on a draft. Delete the field when it ends up empty. The `boundary` stays. `show` lists them as `↳ 1`, `↳ 2`… |
| `boundary N <places>` · `boundary N - --force` | Set `boundary`, or delete the field with `-`. Replace or delete one only after the human confirms (with Node, `--force`), except on a draft. The `hints` stay. |
| `own [N \| N:M]` · `own [N \| N:M] -` | Only when the human asks, and only for bubbles that aren't `done`: set `owner` to `user`, or delete the field with `-`. On a track with no `ownership`, `own` first sets `ownership` to `hybrid`; `own … -` has nothing to hand back there. On a `user` track, `own` changes nothing; `own … -` first makes the track `hybrid` as the `switch` row says, then deletes `owner` on those bubbles. Both steps into `hybrid` are permanent: make them only after the human confirms (with Node, `--force`). |
| `handoff <note>` · `handoff -` | Set `handoff` to `{ "note", "at" }`, or delete it with `-`. |
| `finding N <text>` · `finding N M -` · `finding N -` | Append to `findings`, drop finding M, or delete `findings` with `-`. Delete the field when it ends up empty. `show` lists them as `found 1:`, `found 2:`… |
| `research [N] [focus]` | Changes nothing. Follow SKILL.md's **Research** section on bubble N, with its context: the track's `goal` and `guards`, the bubble's `title`, `state`, `mark`, `why`, `answer`, `hints`, `boundary` and `findings`, and the bubbles before and after it. Not on a closed track. |
| `predict [N] [title]` | Bare: changes nothing; print the workflow for a fog `N`. If the fog has an `answer` (a rough idea), ask the human a few questions, one at a time, first. Read the track and the code in reach, propose a `title`, a hint and a `boundary`. With a `title`: set `prediction` to it on fog `N`, and keep it fog. The human approves or rewrites the proposal; then fill it. |
| `verify` | Changes nothing. Follow **Verify once** in SKILL.md with the track, goal, guards, outcomes, hints and boundaries. For human-led Hybrid use the scope above. On other tracks also check for missing structure, splits and hints that depend on the chat. Propose changes for approval. Skip closed or empty tracks. |
| `goal <text>` | Set `goal` if the track has none. It's set once: never delete it, and change its wording only after the human confirms (`--force`). A new goal is a new track. |
| `guard <text>` · `guard N <text>` · `guard drop N` · `guard drop --all` · `guard show` | Append to `guards`, or replace guard N in place. `drop` removes guard N; `drop --all` deletes `guards`, only after the human confirms. Delete the field when it ends up empty. `guard show` and `switch` list the guards. `show` lists them on a draft. |
| `review` | Read the goal, guards, active outcome, hints, boundary, owner and what comes next. Follow SKILL.md step 5 for this track. A draft, fog or closed track cannot be reviewed. Review leaves the active state unchanged. |
| `done` | Follow the acceptance and ownership rules for this track first. Never finish a draft, fog or a bubble waiting on a fork. Set the active bubble's `state` to `done` once, then follow the agreed handover. On the last bubble leave `closed` unset (closure needs Node), report completion and treat the track as closed. Never update a fork's parent by hand. |
| `rename N` · `title` · `remove` · `move N to M` · `fog` | Edit `title`, delete bubbles, reorder the array, or set `state` to `fog`. `fog N predict` and `fog N research` also set `mark`, as `next` does. Done bubbles turn into fog only after the human confirms. Don't remove a bubble whose `fork` or `sides` track is still open (exists and isn't `closed`), or fog one whose `fork` is. After `insert at N`, `move` or `remove`, positions have shifted: renumber every `bubble N` mention in the other bubbles' `hints`, `boundary`, `why`, `answer`, `prediction` and `findings`, in `guards` and in the `handoff` note; a removed bubble becomes `"Title" (removed)`. |
| `tracks` · `--closed` · `--all` | List the `*.json` files and mark the current one with `→`. Skip tracks that have `closed` (unless current) and say how many you skipped; `--closed` lists only those, `--all` lists everything. |

If a track has `closed`, it's read-only, so don't change it. `fork`, `diverge`, `close`, `delete` and `move … --to` keep links between tracks in sync. Leave them for when Node is available and tell the human that.

## Abilities by hand

An ability is a workflow the human applies with `bubble:<name>` (or `/bubble:<name>`). Reading them needs no Node:

- **Where:** `<name>.md` in `.bubble-tracks/abilities/` (project) and `~/.bubble-tracks/abilities/` (user). When both have the same name, the project one wins.
- **The file:** a `---` frontmatter block with `name` (default: the filename without `.md`), `description` (one line) and `type` (`bubble` or `track`), then the body: the workflow. A file is broken if it has no frontmatter, a `type` that isn't one of those two, a name with characters other than letters, digits, `-` and `_`, or an empty body.
- **`abilities`:** list every ability by name with its type, `project` or `user`, and its description. Mark broken ones `broken`, with the reason.
- **`bubble:<name> [text]`:** read the file and run its body **once**. Any words after the name are the human's extra steer. The context is the active bubble (number, title, state, type, hints, boundary) for `type: bubble`, or the whole track, as `show` gives it, for `type: track`. A `type: bubble` ability needs an active bubble. If the track is all done or closed, say so and don't run it. Afterwards, report back to the human. Change the track only with the edits above, and never fill fog yourself. Nothing stays attached: the ability runs again only when the human invokes it.
