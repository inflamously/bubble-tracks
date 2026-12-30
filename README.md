<div>

<h1>
  <picture>
    <source media="(prefers-color-scheme: dark)" srcset="assets/logo-dark.svg">
    <img src="assets/logo.svg" alt="bubble-tracks" height="56">
  </picture>
</h1>

Planning for coding agents, with fog of war.

bubble-tracks keeps a coding agent on a plan you can see: one track of task bubbles from start to
finish. The agent builds the bubbles that are planned and stops at the ones that are not. Those are
fog, and only you plan fog.

```text
Fix generation   S ●──●──❓──○ F   Read logs ‹ ❓ needs you › Write failing test
```

`●` done · `◐` active · `○` todo · `❓` fog · `prev ‹ active › next` shows where you are

**[Live demo](https://inflamously.github.io/bubble-tracks/demo/)**: the real CLI playing a full session in your browser ([data policy](https://inflamously.github.io/bubble-tracks/data-policy.html)).

</div>

## Overview

- **Plan only as far as you can see.** 
  - A step nobody can describe yet stays fog until the agent reaches it.
- **The agent never plans fog.** 
  - At a fog bubble it stops and asks. You say what the bubble is, or how the agent should find out.
- **You steer between bubbles.** 
  - The agent shows you each bubble's result and waits for your yes, so you can move, insert, remove or fog bubbles before it goes on.
- **A goal and guards frame the track.** 
  - The goal is the one result every bubble serves. Guards say what not to do or touch, and the agent reads them before it acts.
- **You choose who does the work.** 
  - The agent does every bubble by default. You can take single bubbles, or all of them, and the agent then hints and checks instead.
- **One idea per track.** 
  - Work that goes deeper becomes a fork, and work that goes elsewhere becomes a side track.

A skill plus small CLI. Running on plain Node.js with no dependencies, and the tracks are JSON files in `.bubble-tracks/`.

## Example

You ask for a todo app. The agent proposes a track, and two steps are unclear, so they become fog:

```text
Todo app   S ◐──❓──○──❓ F   ◐ Project setup › ???
```

You say go. The agent builds the first bubble and shows you the result. <br>
You say yes, and it stops there, because the next one is fog:

```text
Todo app   S ●──❓──○──❓ F   Project setup ‹ ❓ needs you › Item list
```

You answer "add items and delete them". The fog becomes two bubbles, and the agent waits for your go:

```text
Todo app   S ●──◐──○──○──❓ F   Project setup ‹ ◐ Add items › Delete items
```

The [live demo](https://inflamously.github.io/bubble-tracks/demo/) plays this session to the end.

## Install

Requires Node.js 20.x (20.15 or later) or Node.js 22.2+.<br>
Nothing to `npm install`: the skill, the hooks and the installer use only Node built-ins.

| Agent | Command | Fog gate | Status line |
|---|---|---|---|
| Claude Code | `/bubble` | hook | yes |
| Codex CLI | `$bubble` | hook | no |
| Gemini CLI | `/bubble` | hook | no |
| `AGENTS.md` readers | instructions | soft | no |

- **Fog gate:** a hook that blocks edits.
  - Claude Code: a `PreToolUse` hook.
  - Codex CLI: a `PreToolUse` hook on `apply_patch`, `Edit` and `Write`.
  - Gemini CLI: a `BeforeTool` hook.
- **Soft:** anything that reads `AGENTS.md` gets instructions only, so the model is told to stop.
- **No status line:** use `bubble show`.

### Claude Code

1. Install the plugin. Inside Claude Code, run:

```text
/plugin marketplace add inflamously/bubble-tracks
/plugin install bubble-tracks@bubble-tracks
```

- From a local checkout, use `/plugin marketplace add /path/to/bubble-tracks`.

2. Add the status line. Plugins can't set it themselves.<br>
   Ask Claude itself, or add this to `~/.claude/settings.json`:

```json
"statusLine": {
  "type": "command",
  "command": "node ~/.claude/plugins/data/bubble-tracks-bubble-tracks/statusline.js",
  "padding": 0
}
```

   - The plugin writes that file when a session starts.<br>
     The status line stays empty until the first session after the install.
   - The file runs the status line of the installed plugin version.<br>
     The entry stays the same after a plugin update.
   - From a local checkout, `node install.js claude --apply-statusline` writes an entry for you.<br>
     It points at the checkout instead.

### Codex CLI, Gemini CLI and AGENTS.md

Run the installer from a checkout of this repo, in one of three ways:

- One repo:

```sh
node install.js codex gemini agents-md --project /path/to/your/repo
```

- All repos (`~/.agents`, `~/.codex`, `~/.gemini`):

```sh
node install.js codex gemini --user
```

- Preview only:

```sh
node install.js all --project . --dry-run
```

The installer:

- upgrades older tracks in the selected project's `.bubble-tracks/` folder,
- copies the skill to `.agents/skills/bubble/`,
- merges the fog gate into `.codex/hooks.json` and `.gemini/settings.json`,
- writes `.gemini/commands/bubble.toml`,
- inserts a marked block into `AGENTS.md`.

Project installs fill in missing bubble IDs and move existing inline Git UUIDs into
`extensions.git.bubbles`. Plain tracks keep Git disabled. Closed tracks stay read-only.
Preview with `--dry-run`. Each changed track gets a `.json.bak` copy, and a second run
leaves the upgraded tracks alone. User-wide installs skip track migration.<br>
Codex and Gemini ask you to trust the new hook the first time.

> [!NOTE]
> Hook paths are absolute.<br>
> If you commit `.codex/` or `.gemini/` to a shared repo, teammates need to re-run the installer.

## Usage

Start or resume a track in chat:

```text
/bubble switch fix-generation
```

In a Git working tree, the CLI suggests `bubble git enable` when you start or resume an open track.
For drafts, the tip waits until approval. You can ignore it or enable stable UUIDs for that track.
Once enabled, the tip disappears.

**Working on a branch** is optional. If you enable Git while planning a draft, approval
creates and checks out `bubble/<track>` at the current commit. For example, on `release`:

```sh
bubble create shipping --draft
bubble add "Print label"
bubble git enable
bubble approve
```

Only the last command switches from `release` to `bubble/shipping`. If you enable Git
after approval, the CLI offers `bubble git branch` once. Skip it to keep working on your
current branch with UUIDs. You can still run it later.

Start from a local branch with a commit. Resolve conflicts and set aside unrelated staged,
unstaged and untracked changes first. An existing branch with the target name blocks creation.
Forks share their parent's branch and keep their own choice of whether to enable UUIDs.
When you resume with `bubble switch shipping`, the CLI checks the checkout and saved base.
If you're on a different branch, check out `bubble/shipping` yourself and retry.
Branch creation makes no commits. You control when to commit and merge.

**Saving a checkpoint.** Once you accept the label changes, name the files to commit
when completing the bubble on its Git branch.

```sh
bubble done --commit labels.txt "templates/order label.txt"
```

Paths are individual files relative to the project containing `.bubble-tracks/`.
Git commits their working copies. Stage new files first. The CLI refuses directories,
track metadata and files with both staged and unstaged edits. Unrelated changes stay
where they are. Plain `bubble done` keeps the existing workflow without creating a commit.

The CLI skips empty commits. If Git rejects a commit, the bubble stays open.
If saving stops after the commit, repeat the same command to finish recording it. Check
`bubble show` before continuing. A Git-enabled fork records its own checkpoint on
the shared branch. Automatic parent completion creates no second commit.

**A new track** starts with a short plan in chat:

1. The agent asks for the goal, and drafts the guards and the bubbles.
2. It proposes them in one fixed shape.
   - A TL;DR first, then the track, goal, guards, ownership and bubbles.
   - Each bubble has its `[Boundary: …]` (what it may touch).
   - A flow gets a diagram when it needs one.
   - It saves the plan as a draft. No work starts on a draft.
3. Change anything and it shows you only the lines that changed. A question or a change is not a go.
4. Only when you say go does it approve the draft, which makes it a normal track.
5. It has the plan checked once for gaps, and you decide on each change it suggests.
6. It asks you about each fog bubble, then waits for your go to start.
7. It walks the track one bubble at a time, and shows you each result before it moves on.

**An existing track** is picked up where it stopped:

- Hints on the bubbles and a handoff note carry the context between chats.
- A fresh chat needs nothing else.

You steer with the same short commands in three ways:

| Where | Example |
|---|---|
| In chat | `bubble move 2 to 3` (the agent runs it word for word and shows the track) |
| As a command | `/bubble insert at 3 ?` (Claude Code, Gemini CLI) · `$bubble insert at 3 ?` (Codex) |
| Without an agent | `node skills/bubble/scripts/cli/bubble.js fog 4:8` |

### Fog

When the agent reaches a fog bubble, you answer it with one of four replies:

| Reply | Who writes the bubble | Command |
|---|---|---|
| `N: <your idea>` | You: your words are the bubble. | `fill N` |
| `N: <what you know so far>` | The agent and you: it stays fog. | `answer N`, then `predict N` |
| `N: predict` | The agent: you accept or rewrite it. | `next N predict` |
| `N: research` | Nobody yet: the agent researches first. | `next N research` |

- **Your idea:** your words are the bubble. `fill N` takes a short title, the detail goes in a `hint`, and `boundary N` names what it may touch.
- **What you know so far:** your words give a direction, so it stays fog.
  - `answer N <your words>` keeps them.
  - The agent reads the code, asks you a few questions, then stores its proposal: `predict N <title>`.
- **Predict:** the agent proposes the bubble from the track and the code, and stores it.<br>
  You accept it with `fill N`, or rewrite it.
- **Research:** the agent researches, you guide, and then you reply again.

Only predict and research are stored on the fog.<br>
The listing shows them as `[predict]` and `[research]`, and a stored prediction as `[predicted]`.<br>
A fog without a reply is valid: it stays plain fog until you pick one.

### Ownership

Every track has an ownership mode.<br>
It says who does the work of its bubbles, whether that work is code, a spreadsheet or a text:

| Mode | Who does the work |
|---|---|
| `agent` (default) | The agent does every bubble. |
| `hybrid` | You choose for each bubble. The agent recommends this mode for new plans. |
| `user` | You do every bubble. |

On a hybrid track a new bubble has no owner. When you reach it, the agent asks how you want to work on it:

| Choice | Who does this bubble | Command |
|---|---|---|
| Manual | You. The agent helps when you ask. | `own N user` |
| Hybrid (pair) | You lead, and the agent does the parts you hand over. | `own N user+agent` |
| Agentic | The agent, within the boundary. You review the result. | `own N agent` |

- Set the mode when the track is planned: `/bubble switch fix-generation --ownership hybrid`.
- On a hybrid track you can choose an owner ahead of time, and change it until the bubble is done.<br>
  `own 4` is short for `own 4 user`, and `own 4 -` for `own 4 agent`.

The bubbles you do yourself or lead are diamonds on the line:

```text
Todo app   S ●──●──●──◈──❓ F   Item list ‹ ◈ Delete items › ???
```

The hook blocks the agent's file edits on a bubble without an owner, and on one you do alone.<br>
As a pair they are open: the agent is told to do only the parts you hand over, but nothing forces it to.

On a hybrid track no bubble is done until you accept the result, whoever did the work.<br>
On a `user` track the agent hints at the steps, waits, and checks your work once you say it is done.<br>
Planning, fog and guards are the same in every mode.

The mode is meant to be chosen once:

- `agent` and `user` swap freely until the first bubble is done. After that they only move into `hybrid`.
- A hybrid track stays hybrid for good.
- On an `agent` or `user` track, giving a bubble a different owner switches the track to hybrid.
- A different mode is a new track.

### Tracks

Each track is one idea, stored as one `.json` file in `.bubble-tracks/`.

- The file `current` names the active track: every command, the status line and the fog gate act on it.
- Tracks change only through the CLI: the hook that gates fog also refuses hand edits to a track file.
- **`fork`** builds on a bubble in a child track. The bubble waits until the fork is finished.
- **`diverge`** goes a different direction from a bubble, in a side track. Nothing waits for it.
- **A finished track closes itself** on its last `done`, and `close` ends one early.<br>
  A closed track is read-only for good. A follow-up is a `diverge` or a new track.

### Research

Say "let's research" or `research 4` when a bubble needs information nobody has yet.

- The agent looks things up for that one bubble.<br>
  It notes each guide or tip on it, with its source, as a `finding`.
- Then it proposes new bubbles or a fork, and you decide.
- Research only adds: it never renames a bubble, rewrites your hints or fills fog.

### Abilities

An ability is a reusable workflow that you apply to the active bubble or the whole track.

Put a `<name>.md` file in `.bubble-tracks/abilities/` (project) or `~/.bubble-tracks/abilities/` (user):

```markdown
---
name: ready
description: Check the active bubble is ready to build
type: bubble
---
Restate the bubble's task in one line, and list the files it will touch.
Flag anything its hints leave open as a question for the human.
```

- When both places have an ability with the same name, the project one wins.
- Write `bubble:ready` in chat, plus any extra words to steer it.
- The agent runs the workflow once, reports back and stops.<br>
  It runs against the active bubble (`type: bubble`) or the whole track (`type: track`).
- `abilities` lists the ones it can find.

## Reference

<details>
<summary><b>CLI reference</b></summary>

```text
node skills/bubble/scripts/cli/bubble.js <command> [--dir <repo>] [--ascii] [--force]
```

A leading `bubble` word is optional, and a whole phrase can be passed as one quoted argument.<br>
Exit codes: `0` ok, `1` error, `3` (`show` only) the active bubble is fog.

#### Tracks

| Command | Effect |
|---|---|
| `show` | Render the track and list its bubbles (exit 3 = active bubble is fog). Ends with a notice when the active bubble is yours to do, shared, or has no owner yet |
| `switch [name] [title]` | Resume a track, or create it (no name: the current one). Refuses a new name close to an open track (`flow` for `flow-analysis`); `create` makes it. Names ignore case (`Dev` resumes `dev`) |
| `create <name> [title]` | Create a new track (refuses if it exists) |
| `create <name> [title] --draft` | Save a plan as a draft: you can change it, but no work starts on it until `approve` |
| `approve` | Turn a nonempty draft into a track. A Git-enabled draft starts its branch here. |
| `git enable` | Give existing and future bubbles stable UUIDs in a Git working tree. On an approved track, offer a branch without switching. |
| `git branch` | Create and switch to `bubble/<track>` for an already approved Git track. |
| `done --commit <file>...` | Complete the accepted bubble and save a local Git checkpoint for the named files. |
| `switch <name> --ownership <MODE>` | Set who does the bubbles' work: `agent` · `hybrid` · `user` (`create` and `init` take it too). A hybrid track stays hybrid; after the first `done`, `agent` and `user` only move into `hybrid` |
| `tracks` · `--closed` · `--all` | List tracks, current marked `→`; closed ones are hidden unless `--closed` (only closed) or `--all` |
| `close <name> --force` | Finish a track for good: read-only, closes its forks, pops its parent bubble |
| `delete <name> --force` | Delete a track (not the current one, unless it is a draft) |
| `fork [N] <name>` | Build on bubble N in a child track; the bubble waits for it |
| `diverge [N] <name> [title]` | Go a different direction from bubble N in a side track; nothing waits |
| `init <title>` | Create the default track (`.bubble-tracks/track.json`) |
| `title <text>` | Rename the track itself |
| `goal <text>` | Set the one end result every bubble serves, once (a new goal is a new track; `--force` rewords it) |
| `guard <text>` · `guard N <text>` · `guard show` | Add a rule of what not to do, rewrite guard N, or list them |
| `guard drop N` · `guard drop --all` | Drop guard N, or all of them (`--all` needs `--force`) |
| `handoff <note>` · `handoff -` | Save (or clear) the note a fresh chat resumes from |

#### Bubbles

| Command | Effect |
|---|---|
| `add <title>` · `add ? <why>` | Append a todo (or fog) bubble; a fog says why it's unclear |
| `insert at N <title>` · `insert at N ? <why>` | Insert a todo (or fog) bubble at position N |
| `remove N` · `remove N:M` | Delete a bubble or a range (not while its fork or side track is open) |
| `move N to M` · `move N:M to M` | Move a bubble or block so it starts at position M |
| `move N --to <track>` · `move N:M --to <track>` | Move a bubble or block to the end of another track |
| `rename N <title>` | Retitle a planned bubble |
| `hint N <text>` | Add a note for that bubble, three at most |
| `hint N M <text> --force` · `hint N M - --force` · `hint N - --force` | Overwrite note M, drop it, or drop them all |
| `boundary N <places>` · `boundary N - --force` | Set (or clear) the places that bubble's work may touch. Replacing them needs `--force` too |
| `own [N \| N:M] <OWNER>` | Set who does these bubbles (not done ones): `user` · `user+agent` · `agent`. Without an owner it means `user`, and `-` means `agent`. On an `agent` or `user` track, a different owner switches it to hybrid for good, so it needs `--force` |
| `review` | Print the review workflow and the active bubble's context, to run once when its work is finished: the agent shows you the result and waits |
| `done` | Pop the active bubble, after your yes to its review; the last one closes the track |

#### Fog

| Command | Effect |
|---|---|
| `fog [N \| N:M] [predict \| research]` | Turn bubbles into fog, and with a word say what they wait for (done bubbles need `--force`; not while its fork is open) |
| `why [N] <text>` · `why [N] -` | Say (or clear) why a fog bubble is unclear |
| `next [N] predict` · `next [N] research` | Say what a fog waits for: the agent's prediction or its research. It stays fog |
| `answer [N] <text>` · `answer [N] -` | Keep (or clear) your own words on a fog that stays fog |
| `fill [N] <title>` | Plan a fog bubble with your content: fog → todo |

#### Workflows

| Command | Effect |
|---|---|
| `research [N] [focus]` | Print the research workflow and bubble N's context, to run once |
| `predict [N] [title]` | Print the predict workflow and fog N's context, to run once. With a title, store it as the prediction on fog N: the agent proposes the bubble, you decide |
| `verify` | Print the verify workflow and the whole track, to run once after `approve`: the agent reports the plan's gaps, you decide on each |
| `finding N <text>` · `finding N M -` · `finding N -` | Note (or drop) what research found for bubble N |
| `abilities` | List the abilities: name, type, project or user, description |
| `bubble:<name> [text]` | Print an ability's workflow and its context, to run once |

#### Notes

- `N` is the Nth bubble on the track. Omitted, it means the active bubble.<br>
  `N:M` is N through M, inclusive.
- `--to <track>` (or `--to=<track>`) on `add`, `insert`, `hint` and `boundary` writes into another existing track.<br>
  The current track stays current.
- A word that starts with `-` is an option. Put text like that after `--`: `hint 2 -- use -v for verbose`.
- Options go before or after the text, each once. An option in the middle of the text is refused.
- `--force` confirms the steps that can't be undone: `close`, `delete`, `guard drop --all`, a reworded `goal`,<br>
  fog on a done bubble, an overwritten or dropped hint, a replaced or cleared boundary,<br>
  and an `own` that turns a track hybrid. On a draft, the goal, hints and boundaries change without it.

</details>

<details>
<summary><b>Track file format</b></summary>

```json
{
  "title": "Fix generation",
  "goal": "Generation no longer fails on empty input",
  "guards": ["No changes to the public API"],
  "bubbles": [
    { "title": "Repro", "state": "done", "owner": "agent", "id": 1 },
    { "title": "???", "state": "fog", "owner": null, "mark": "research", "why": "the cause is unknown", "id": 2 },
    { "title": "Patch", "state": "todo", "owner": "agent", "hints": ["Fix the cause, not the symptom"], "boundary": "src/generate/", "id": 3 }
  ],
  "nextId": 4
}
```

The active bubble is the first one that isn't done.<br>
Each bubble keeps a stable `id`, so links survive a move.<br>
In a Git working tree, including a linked worktree, `bubble git enable` creates `extensions.git` on the current track.
Git stores each UUID at `extensions.git.bubbles[id].uuid`. Running the command again keeps those UUIDs.
When a track starts a branch, `extensions.git.branch` records its `name`, starting branch `base`
and full starting commit `baseCommit`. The two branches can advance independently.
Each checkpoint stores the full hash at `extensions.git.bubbles[id].commit`.
The commit carries a `Bubble-UUID` trailer. The local ref `refs/bubble-tracks/checkpoints/<uuid>`
keeps that commit reachable even if the branch moves.
Tracks with the older inline UUIDs switch to this layout on their next save.
Moving a bubble between enabled tracks preserves its UUID while the destination assigns a local numeric ID.
Moving from a Git-enabled track to an ordinary track pauses before either file changes.
To keep the UUID, switch to the destination, run `bubble git enable`, switch back and retry.
To discard the UUID, repeat the move with `--force`. Enabling Git later assigns a new UUID.

A bubble can also carry `answer` (your words on a fog), `findings` (from research),<br>
`fork` and `sides` (its child and side tracks).<br>
The track can carry a `handoff` note, a `parent` or `origin` link, and `closed`.<br>
A track that isn't the agent's has `"ownership": "hybrid"` or `"user"`.<br>
A bubble's `owner` is `"user"`, `"user+agent"` or `"agent"`, and `null` until someone has it.

Change tracks through the CLI, not by hand: the hook refuses edits to a track file.<br>
A file that no longer parses is the exception, because a hand edit is its only repair.

</details>

<details>
<summary><b>Colors and symbols</b></summary>

In the status line and the terminal, the track title is green, the track is blue,<br>
and `prev ‹ active › next` is yellow.<br>
A bubble you do yourself or lead as a pair is a diamond (`◆` done, `◈` active, `◇` todo), in red.

Other marks: `⚑` the goal · `¦` the guards (the status line ends with their count, `¦ 2 guards`) ·<br>
`⑂` a bubble's fork · `↗` a side track · `🔒` a closed track · `…` a label cut to 20 characters.

- The CLI colors its output on a terminal and prints plain text when an agent reads it.<br>
  `BUBBLES_COLOR=1` forces colors on, and `BUBBLES_COLOR=0` forces them off.
- `NO_COLOR=1` (or `--no-color` on `statusline.js`) turns colors off everywhere.
- `BUBBLES_ASCII=1` swaps the symbols for plain ASCII: `S *--@--?--o F`<br>
  (your bubbles: `+` done, `H` active, `h` todo).<br>
  In Claude Code, set it with `"env": { "BUBBLES_ASCII": "1" }` in settings.

</details>

## Limits

The hook has three gates: fog, ownership, and hand edits to track files.<br>
They block file-edit tools only.<br>
Work that is not a file edit, like a data pull, is held back by the skill's rules alone.<br>
It is a guardrail, not a security boundary: writes made through shell commands are not blocked,<br>
and no hook can stop every way an agent might write a file.

## Development

The source is TypeScript in `src/`.<br>
It builds into `skills/bubble/scripts/` and `skill-install/`.<br>
That JavaScript is committed, because it is what users run without a build step.

```sh
npm install     # dev only
npm run build   # src/ -> skills/bubble/scripts/ and skill-install/
npm test        # fails if the committed JS drifts from src/
npm run check   # type-check the site's source in src/site/
npm run site    # build the landing page and the demo; preview with: python3 -m http.server -d dist/pages
```

Edit `src/`, never the generated JavaScript, and commit both together.<br>
[`docs/`](docs/1-big-picture-map.md) walks through the code, and [`AGENTS.md`](AGENTS.md) has the rules for contributors and coding agents.

### Release

Claude Code keeps an installed plugin on its cached copy until the plugin's version changes,<br>
so a push alone reaches nobody.

1. Run `npm run bump` (or `npm run bump minor`, `npm run bump major`).<br>
   It raises the version in `package.json`, `package-lock.json`<br>
   and `skills/.claude-plugin/plugin.json` together.<br>
   `npm test` fails when they differ.
2. Commit and push to `master`.
3. Wherever the plugin is installed, run `claude plugin update bubble-tracks@bubble-tracks`<br>
   and restart Claude Code.

## License

MIT, see [LICENSE](LICENSE).
