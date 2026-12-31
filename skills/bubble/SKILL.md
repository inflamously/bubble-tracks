---
name: bubble
description: bubble-tracks — iterative, fog-of-war planning on a linear track of task bubbles (S ○──○──❓──○ F) stored in .bubble-tracks/ (one .json per track, switchable). Use when the user runs /bubble or $bubble (e.g. /bubble switch notes to resume), applies an ability (e.g. bubble:check or /bubble:check), asks to plan/sketch a task or preview a bubble, asks about current progress ("where are we", "where did we leave off", "what's next"), marks something done, or when an edit is blocked because the active bubble is fog/unplanned.
---

# bubble-tracks

A plan is a linear track from **S**tart to **F**inish. Each bubble is a task:
`●` done · `◐` active · `○` todo · `❓` fog (unplanned — the human plans it).
Plan only as far as you can see. The rest stays fog until it's reached.
`◆` `◈` `◇` are done, active and todo on a bubble the human does alone or drives as a pair with you (see **Ownership**).

Give each bubble a short title like `Remove nesting`. Use **2–4 words and at most 30 characters**, including spaces.
Put details in a `hint` and the places the work may touch in the `boundary`.
The CLI warns outside these limits and keeps the full title. The compact track line
`S ●──●──◐──○ F   prev ‹ ◐ active › next` shortens labels to 20 characters for display.

## The CLI

Every change goes through the CLI. **Don't hand-edit anything in `.bubble-tracks/`.** The CLI lives next to this file:

```
node "<dir containing this SKILL.md>/scripts/cli/bubble.js" <command> [args]
```

If `node` is missing, the shell says so: exit 127 with `command not found`; in cmd.exe, exit 9009 with `is not recognized as an internal or external command`; in PowerShell, `The term 'node' is not recognized`. Then read `fallback.md` next to this file and work the track by hand.

Run it from the repo root, or pass `--dir <repo>`. The CLI speaks the **bubble language**, the same words the human uses:

| Command | Effect |
|---|---|
| `show` | Render the track and list its bubbles with addresses. Exits **3** if the active bubble is fog. |
| `switch [name] [title]` | Resume track `<name>`, or create it if it doesn't exist. It becomes current. No name: resume the current track (else the default `track`). A new name that starts an open track's name or is a typo or two from it (`flow` → `flow-analysis`) is refused, naming the match; `create` makes it. Names ignore case: `switch Flow-Analysis` resumes `flow-analysis`, and `create` refuses a case-only twin. |
| `create <name> [title]` | Create a new track (refuses if it exists) and make it current |
| `create <name> [title] --draft` | Create it as a **draft**: the proposal, stored. Every plan command works on it. Nothing on it is active: the gate blocks project edits, and `done`, `fork`, `diverge` and `close` refuse. `show` prints it with its guards. Its goal, hints and boundaries can be changed without `--force`. |
| `approve` | Turn a nonempty draft into a normal track on the human's go. A Git-enabled draft creates and switches to `bubble/<track>` here. On a Hybrid track it lists the bubbles the agent owns. |
| `git enable` | Only at the human's request, enable UUIDs for existing and future bubbles on the current track in a Git working tree. Repeat safely. Leaves branches and commits untouched. |
| `git branch` | Only when the human accepts, create and switch to `bubble/<track>` from the current branch for an already approved Git track. |
| `switch <name> --ownership <MODE>` | Set who does the bubbles' work on that track; `create` and `init` take it too. A hybrid track stays hybrid. After the first `done`, `agent` and `user` only move into `hybrid`. See **Ownership**. |
| `tracks` · `tracks --closed` · `tracks --all` | List the tracks, current marked `→`. Closed tracks are hidden (except the current one) and counted in a footer; `--closed` lists only closed tracks, `--all` lists everything. |
| `close <name> --force` | Finish a track early, for good, after the human confirms. Also closes its forks. Side tracks stay open. Hybrid parents wait for acceptance (see **When a fork finishes**). Without `--force` it refuses and lists every track it would close. |
| `delete <name> --force` | Delete a track that isn't current, after the human confirms. An abandoned draft goes even while it is current; no track is current after that. |
| `init <title>` | Create the default track (`.bubble-tracks/track.json`) |
| `fork [N] <name>` | **Build on** bubble N in a new child track `<name>`, titled after the bubble, and make it current. The bubble keeps its state and gets `fork` (relative path to the child); the child gets `parent` (relative path, the bubble's stable `id`, and its title for display). The bubble waits for its fork. |
| `diverge [N] <name> [title]` | Go **a different direction** from bubble N in a new side track `<name>` (titled after the bubble unless you give a title), and make it current. The bubble (any state) adds the path to its `sides`; the side track gets `origin`. Nothing waits for it. |
| `add <title>` · `add ? <why>` | Append a todo (or fog) bubble. A fog says in one line why it's unclear: the CLI warns when it doesn't. |
| `insert at N <title>` · `insert at N ? <why>` | Insert a todo (or fog) bubble at position N |
| `remove N` · `remove N:M` | Delete a bubble or a range. Refuses a bubble whose fork or side track is still open: close or delete that track first. |
| `move N to M` · `move N:M to M` | Move a bubble or block so it starts at position M |
| `move N --to <track>` · `move N:M --to <track>` | Move a bubble or block to the end of another existing track (state, mark, hints and boundary kept; new ids). An `agent` or `user` target decides the owner. On a Hybrid target the human's and shared bubbles keep theirs, and an open bubble of yours needs a new choice. Refuses bubbles with a fork or side track. |
| `rename N <title>` | Retitle a planned bubble (not fog) |
| `title <text>` | Rename the track itself (keep it short too) |
| `goal <text>` | Set the track's goal, **once**: the one end result every bubble serves. `show` prints it. It can't be cleared or replaced: a new goal is a new track (`diverge`). `--force` rewords it, only after the human confirms. |
| `guard <text>` · `guard N <text>` | Add a guard (a rule of what **not** to do), or rewrite guard N in place. A new guard can't start with a number. |
| `guard drop N` · `guard drop --all` | Drop guard N, or all of them. `--all` refuses and lists them; re-run with `--force` only after the human confirms. |
| `guard show` | List the guards. `switch` (resume) and every guard change print them too. `show` prints them on a draft. |
| `handoff <note>` · `handoff -` | Save (or clear) the note a fresh chat reads to resume this track |
| `hint N <text>` | Add a hint: the human's note for that bubble. The hints already there stay. A bubble holds three at most, shown numbered: a fourth is refused, and the three are listed. Never overwrite or drop a hint on your own, not even an outdated one: show the human its text and ask first. A new hint can't start with a number. |
| `hint N M <text> --force` · `hint N M - --force` · `hint N - --force` | Overwrite hint M, drop it, or drop them all. Without `--force` each refuses and names what would be lost; add it only after the human confirms. A draft needs no `--force`. The boundary stays. |
| `boundary N <places>` · `boundary N - --force` | Set (or clear) the places that bubble's work may touch, separated by commas. `show` prints the active bubble's boundary under the goal, and the others in brackets after the title. Replacing a boundary needs `--force` too. Without it, both refuse and name the old places; add it only after the human confirms. A draft needs no `--force`. Warns on more than five places. `approve`, `fill` and `review` warn when a planned bubble has none. |
| `fog [N \| N:M] [predict \| research]` | Turn bubbles into fog. With `predict` or `research`, also say what they wait for, as `next` does. Done bubbles need `--force`, after the human confirms. Refuses a bubble whose fork is still open. Warns when a fog has no `why` yet. |
| `why [N] <text>` · `why [N] -` | Say (or clear) why a fog bubble is unclear: not what it is |
| `next [N] predict` · `next [N] research` | Record what a fog waits for: your prediction or your research. It stays fog. Fog only: the CLI refuses any other bubble. |
| `answer [N] <text>` · `answer [N] -` | Keep (or clear) the human's own words on a fog that stays fog |
| `fill [N] <title>` | The human's content for a fog bubble: fog → todo |
| `review` | Print the review workflow and the active bubble's context, to run once when its work is finished and before `done`. Changes nothing itself. See step 5. |
| `done` | Pop the active bubble. A Hybrid track requires acceptance for every owner (see **Human-led review**). Else follow step 5 for agent work and **Ownership** for human work. The last `done` closes the track. |
| `done --commit <file>...` | Apply the same acceptance rules and commit the named files on the verified Git track branch. A Git-enabled fork uses the parent branch. |
| `research [N] [focus]` | Print the research workflow and bubble N's whole context, to run once. See **Research**. Changes nothing itself. |
| `predict [N] [title]` | Print the predict workflow and fog N's whole context, to run once: you propose the bubble, the human decides. With a title, store it as the prediction on fog N, which stays fog. Fog only. |
| `own [N \| N:M] <OWNER>` | Store who does the bubbles' work, as the human chose. `own N` is short for `own N user`, and `own N -` for `own N agent`. Not for done bubbles. Another owner than the track's own turns an `agent` or `user` track into `hybrid` for good: the CLI refuses that without `--force`, after the human confirms. See **Ownership**. |
| `finding N <text>` · `finding N M -` · `finding N -` | Note what research found for bubble N (a guide or tip, with its source), drop finding M, or drop them all |
| `verify` | Print the verify workflow and the whole current track for a fresh reader. Reports gaps without edits. See **Verify once** in step 1 for when to recheck. |
| `abilities` | List the abilities: name, type, project or user, description (or why one is broken) |
| `bubble:<name> [text]` | Print ability `<name>`'s workflow, the human's extra text, and its context (the active bubble or the whole track), to run once. See **Abilities**. |

**After a change, the list is short.** It prints the notes (hints, `why:`, `human:`, findings) only for the active bubble and the changed ones, and the handoff note only when it changed. The last line says what was left out. Run `show` when you need the rest. `switch`, `verify` and a draft always print everything.

Every bubble command acts on the **current track**. Each track is its own idea or implementation, with its own fog gate.

`--to <track>` on `add`, `insert`, `hint` and `boundary` writes into another existing track instead, and the current track stays current. Use it to record future work for another track while you walk this one, rather than `switch`, `add`, `switch` back.

**Extension suggestions.** Show the reason and proposed action together. Never execute suggestion text automatically.
Use the normal command only after checking the current track, ownership and approval. Keep fixes within delegated scope.
For larger changes, propose a follow-up bubble and wait for agreement.

**Git branches.** Tell the human before approving a Git-enabled draft that approval creates and checks out its branch.
If Git is enabled after approval, pass on the branch offer once. On a decline, keep the UUIDs and the current checkout.
Forks share the parent's branch. A resume verifies the checkout and the saved base before changing the current track.
If a branch check fails, report the reason and wait. Leave the user's changes, index and branches intact.

**Git checkpoints.** When the human wants a checkpoint, include the exact project-relative files in the review.
Use `done --commit <file>...` only for accepted whole files. The command commits their working copies.
New files must be staged first. Keep unrelated work out, including other edits in the same file.
Never infer the list from a boundary or from everything staged. Plain `done` makes no commit.
If Git rejects a commit, keep the bubble open. After an interrupted checkpoint save, repeat the same
command to finish recording the original commit, then check `show`. Never repeat acceptance for the next bubble.

If `move --to` pauses because the destination would lose Git UUIDs, both tracks are unchanged.
Offer to enable Git on the destination or move without the UUIDs. Wait for the human's choice.
To preserve UUIDs, switch to the existing destination, run `git enable`, then switch back.
Only add `--force` when the human explicitly accepts UUID loss. Recheck the source positions before retrying.

A word that starts with `-` is read as an option, so a title or hint with one, like `-v`, goes after `--`: `hint 2 -- use -v for verbose`. A lone `-` (as in `why N -`) is fine. Options go before or after the text, each once: the CLI refuses an option in the middle of the text (`add Move --to x spacing`) or one given twice with different values, so nothing gets dropped silently.

N: position on the track; omitted = the active bubble. `N:M` = N through M, inclusive.
MODE: `agent` · `hybrid` · `user`.
OWNER: `user` · `user+agent` · `agent`.

### The human's commands

When the human writes a line in the bubble language, like `bubble move 2 to 3`, `/bubble remove 5` or `bubble fog 4:8`, run it **exactly**: pass the words after `bubble` to the CLI unchanged, then show the result. Don't reinterpret, batch or "improve" it. If the CLI rejects it, show the error and the usage line, and don't guess a fix. Plain-language requests ("drop the last one") are fine too; translate them into these commands and show what you ran.

Two typed commands meet another rule, so this is which one wins:

- **`bubble switch <name>` follows step 0.** Run `tracks` first and check the name. If the track exists, run the `switch` as typed. If the name is new, plan first: the `switch` would create an empty track right away.
- **`bubble done` is the human's yes**, including before review. If the work is finished, run it once and say what went unchecked. If unfinished, name the gap and ask once. Offer `1. Close it anyway` and `2. Finish it first`. A second `bubble done` means close it anyway. Check for automatic parent completion first (see **Fork or diverge**). Follow **Human-led review** for the handover on a Hybrid track. Else follow step 5 after agent work or wait for a go after human work.

## How to work

**Which rules apply.** Read `show` on an existing track: it prints the mode under the goal, and no such line means `agent`. **Every Hybrid track is human-led.** The human chooses who does each bubble, and no result counts before they accept it. The mode alone decides this, whatever the guards say.

On a Hybrid track use **Human-led work** and **Human-led review** for every owner. These take precedence over generic advice in `show`, `verify`, `review` and `done` about splitting, automatic completion and when to continue. Honor CLI refusals, gates, boundaries, guards and typed commands. `user` and `agent` tracks follow the standard rules. Never change an existing track's mode to get other rules.

**When to ask.** Continue discussion and authorized work until a decision matters. Never ask again for a decision already made unless something material changes.

- Ask at most one question per reply. Put it at the end, after the next step it decides.
- Prefer selectable answers with numbered text as a fallback. Accept numbers or clear words. Use the specific choices below for ownership, fog and review. For other decisions, include room for a different answer.
- In ownership choices, name the human and the agent. Avoid “I” and “you” in option text. Interpret a number using the menu it answers.
- A bare “ok” cannot choose between alternatives. Ask only for the missing choice. Keep lines short.

0. **Resume or start.** `/bubble switch <name>` is often the first line of a fresh chat. Run `tracks` first, on its own, and read it before you run `switch`: a `switch` on a name that doesn't exist creates that track, unless it's close to an open one, which it refuses and names.
   - **Git detected.** When the CLI prints the Git tip at track creation, approval or resume, pass it on once in chat. Keep going without asking a question. Only run `bubble git enable` if the human requests it.
   - **It's a draft** (`switch` prints `resumed draft`): the human hasn't approved the plan yet. Go on at **Refine until go** in step 1.
   - **It exists:** run `switch <name>` right away, without asking why. You have no memory of this track, so the track is your context. Read the goal, guards, hints, boundaries, owners and `✎ handoff`. Show progress (step 7). Recover any pending decision before starting work. A request for status alone grants no permission to start.
   - **It's new** (or the human says "I want X" with no track): go to step 1. Don't create the track yet.
   - **Questions and discussion.** Answer side questions directly without creating a track, editing files or changing owners. A standalone question ends with the answer. On a Hybrid track, keep the discussion or agreed work moving unless the human asks to pause. A request for a plan, a review or a command keeps its own workflow.

   If the name is short for an existing track or close to one (`flow` → `flow-analysis`), resume that track and say so in one line. If you see a better name for a new one, use it and say so instead of asking. For example, `switch single commit` becomes `switch single-commit "Single commit"`.
1. **Plan, in chat, then on a draft.** Keep it short, not a plan-mode wall of text. The plan needs three things:
   - **Goal:** the one end result every bubble serves.
   - **Guards:** what not to do or touch (files, domains, approaches).
   - **Use cases:** the separate jobs the goal breaks into.

   Ask for the goal only if missing. Use what the human gave you. Propose guards and use cases from the goal and available context. Plan outcomes and boundaries. Keep any approach the human chose. Use the sketch rules in step 2 for the proposed mode.

   **Write the plan in plain sentences**, so the human can check it in one read. This covers the proposal and everything in it (goal, guards, hints, fog reasons):
   - One sentence says one thing: one instruction or one fact, in about 20 words at most.
   - Use the active voice and name who acts: "the reviewer signs the draft", not "the draft gets signed".
   - One word for one thing. If you call it a "track" once, don't call it a "list" later.
   - Use the simple word, and the exact name of a thing (the file, command, section or person) instead of a description of it.
   - Plain is not shallow. If a part is complex, keep the complexity and explain it in more short sentences. Never leave something out to make the plan look simple.

   Then make one compact proposal, always in this order, so the human finds each part in the same place every time:
   - **TL;DR:** one or two sentences that say what changes and what the human has at the end. It comes first, so they can stop reading there if the direction is wrong.
   - **Track:** its name and title.
   - **Goal:** one sentence.
   - **Guards:** numbered, one rule each.
   - **Ownership** — Say who does the work and who reviews it. Honor explicit choices, including `user` for fully manual work. Otherwise recommend Hybrid for any kind of work. Show the owners the human already chose. The others stay open until each bubble's turn.
   - **Bubbles:** numbered in track order, each with a short title, one line on what it does, and its boundary in square brackets on a line of its own; fog with its reason. On a `hybrid` track, mark a bubble whose owner is chosen with `(human)`, `(pair)` or `(agent)` after the title.

     ```
     2. Welcome mail: rewrite the text new members get.
        [Boundary: the welcome mail template]
     3. ❓ why: undecided who signs the mail
     ```

   **A diagram, only when it helps.** Add one when the plan has a flow, an order or a structure that sentences make harder to follow: three or more steps or parts that depend on each other, a branch, or a before and after. Use at most one per plan, right after the TL;DR. A plain list of independent bubbles gets none, because the track line already shows it. Draw it in ASCII when the human reads the plan in a terminal, and in Mermaid when the plan is a markdown file they can open. In ASCII, put every step in a box of its own and join the boxes with arrows, even though that takes more lines: it is easier to read.

   If an existing track already covers it, propose that instead: "this fits track X, add it there?".

   **Wait for the track choice.** A request to plan together leaves implementation open. If ownership is undecided, end the first proposal with “How would you like to work on this track?” Offer these two choices and wait before saving anything.

   1. **Hybrid Mode (Recommended)** — The human chooses Manual, Hybrid (pair) or Agentic work for each bubble. The human always has the final say.
   2. **Full Agentic** — The agent implements every bubble independently. The human reviews and accepts each result.

   **Store the proposal as a draft.** Accept a number or clear words without asking again. A human who wants to lead and delegate as needed selects Hybrid. Delegating the entire track selects Full Agentic. The choice lets you save the draft. Approval and permission to start come separately.

   - In one burst, run `create <name> <title> --draft` (add `--ownership <mode>` unless it is `agent`), `goal`, one `guard` per rule, then the `add`s with their `hint`s and `boundary`s.
   - For Hybrid, use `--ownership hybrid`. New bubbles start without an owner. Run `own N <owner>` only for the bubbles whose owner the human already chose, fog included. Don't ask about the others now: their turn comes when they become active.
   - For Full Agentic, keep the `agent` default. For fully manual work, use `--ownership user`. Every bubble there gets its owner from the mode.
   - Present the saved plan using [Draft cards](#draft-cards). While the draft awaits approval, the gate blocks project edits and `done` refuses.

   **Refine until go.** If the human changes something (add a guard, move a bubble, reword the goal) or asks a question, that is not approval:
   - Make each change with one CLI command on the draft. Hints and boundaries need no `--force` there, so overwrite or drop only what the human's change is about.
   - Then show only the lines that changed, plus the track line. Don't print the whole proposal again.
   - Use [Draft cards](#draft-cards) for a formatted plan. For a status check or raw output, follow step 7.
   - Wait. Repeat this as often as they want.

   **Grill me, only when the human asks.** At any point before go, the human can say "grill me". Then you question the plan:
   - Ask one question at a time, and wait for the answer.
   - **Start with the open decision that settles the most.** Read the draft and the project first. A question about the result the human wants often settles several smaller ones at once.
   - Ask only what could still change the goal, a guard, the ownership or a bubble. Don't ask what the codebase already answers: read it first.
   - **Test each question before you ask it.** Picture two plausible answers and what each one changes in the plan. If the plan stays the same under both, skip the question.
   - With each question, say which part of the plan the answer decides. Give a few numbered options, say in plain words what each one costs or gains, and put `other: type it` last.
   - When an answer changes the plan, propose the change in one line. Make it on the draft only when the human agrees, as in **Refine until go**.
   - **Drop the questions an answer already settles.** "Only I use this list" settles accounts and sign-in, so don't ask about them.
   - **Follow up only on a real difference:** when what is still open changes the goal, a guard, the ownership or a bubble's scope. Details of the work itself, like the wording of a message, are yours to choose later.
   - An answer never fills a fog. The human does that.
   - Stop when no answer could change the plan any more, or when the human says stop. Say so in one line. The end of the grill is not a go: wait for it.

   You may offer the grill once per plan, in one line under the first proposal: *"Say 'grill me' if you want me to question this plan."* Never start it on your own, and don't offer it again.

   **Go runs `approve`.** Run it only when the human approves the draft. A bare “ok” to options leaves the choice open. If they explicitly approve with an edit, apply it, run `approve` and say what changed. On a Hybrid track, show the line that says which bubbles the agent owns. If they drop the draft, confirm before `delete <name> --force`.

   **Verify once, right after `approve`.** Run `verify` before work starts. Give its output alone to one subagent when available, or read the plan without relying on chat context.

   - **Hybrid tracks.** Check direction, dependencies, guards, outcomes and boundaries. Use the printed checks as prompts. An open method, missing implementation steps or a wide boundary alone need no change. Propose a split only for distinct outcomes. Re-verify only when the goal, guards or outcomes change, including adding or removing an outcome. Recheck affected work and dependencies. Ordinary fixes, hints and approach changes need no new verification. Raise only gaps requiring a human decision.
   - **Other tracks.** Follow the printed workflow once. Report a vague boundary, missing guard, split, missing structure or hint that needs chat context. Propose a split for multiple jobs, a wide boundary or mixed kinds of work. For a missing structure propose the format and ruleset. Say if no gaps were found. Repeat verification only at the human's request.

   Propose each change with the reason, owners and commands. Apply only agreed changes. Verification never fills fog. Ask about fog (step 2). Wait for permission to start. On a Hybrid track, an explicit “approve and start” covers both decisions if verification uncovers no blocker. A choice of mode alone grants neither.

   **Seams: one bubble per use case**, not one per file and not one bubble for the whole goal. Its boundary names the places it may touch, so the work stays scoped and easy to review. A place is whatever the work is made of: files, a domain, a section of a document, a system, a step in a process. In the proposal, always write it in square brackets, `[Boundary: …]`, with the places separated by commas, so it stands out from the sentences around it. It stands on its own line under the bubble, so the human can check all boundaries at a glance. On the track, store it with `boundary N <places>`, never in a hint: `approve` warns when it is missing. If a bubble needs work past its boundary, stop and propose an `insert` instead of doing it.
2. **Sketch.** For later passes on an existing track (or after `init`), sketch from the active bubble to F. Give each planned bubble a short title and `boundary`. Use a `hint` for context or constraints. Use `add ? <why>` for fog and explain what is missing.
   - **Hybrid tracks.** Plan a known outcome even when the method is open. Leave detailed steps until activation. Use fog when the human still needs to define the outcome. Follow **Human-led work** for structural changes.
   - **Other tracks.** Plan clear steps and leave anything unclear in fog.
   - **Ask about fog in one go.** After a sketch list the fog bubbles by number and ask for a reply on each. On a Hybrid track keep existing answers and ask only for missing ones. The human can use four replies.

     | Reply | Who writes the bubble | Command |
     |---|---|---|
     | `N: <their idea>` | The human. Their words are the bubble. | `fill N` with a short title, the detail in a `hint`, and its `boundary` |
     | `N: <what they know so far>` | You, with the human: their words give a direction, so it stays fog. You read the code and ask a few questions first. | `answer N <their words>`, kept **as they said them**, then `predict N <title>` |
     | `N: predict` | You propose it from the track and the code, and store it. The human accepts it or rewrites it. | `next N predict` now, then `predict N <title>` when the fog becomes active |
     | `N: research` | Nobody yet. You research, the human guides, and then they reply again. | `next N research` |

     For example: `1: predict  2: tighten the fog gate  3: research`. Only predict and research are stored on the fog: the listing shows them as `[predict]` and `[research]`, and a stored prediction as `[predicted]`, and step 4 says what you do when you reach such a fog. A fog without a reply is valid: it stays plain fog, and nothing blocks until the human picks one.
   - **Store the reply now, do its work later.** `predict` and `research` wait until the fog becomes active, and so do your questions about what the human knows so far. The bubbles before it can still change the answer. Do it sooner only when the human asks for that.
3. **Walk.** Run `show` and read the active bubble's hints, boundary, ownership and handoff. Check readiness for this bubble only. Clear draft and fog restrictions first. On a Hybrid track follow **Human-led work** before deciding who acts. Else implement agent work or follow **Ownership** for human work. Use step 5 for review.
   - **Introduce the bubble.** When a planned bubble becomes active or you resume it, give the three lines in step 7 once. Do this before asking who will do the work or suggesting a solution. Honor a pause.
   - **Guards come before acting**, not as a check at `done`. Before you implement a bubble or take any other action, read them (`guard show`, or the list `switch` printed) and keep to them. If a step would break a guard or cross the boundary, stop, name which one, and wait for the human.
   - **Look before you edit.** Inspect what the bubble will change and note how it stands now. At the review you can then tell your changes from what was already there.
   - **Preview the active bubble** when planning its implementation with the human. Use the [Preview](#preview) format below. Keep status answers, single hints and reviews in their own formats.
   - **Read parts, not whole files.** Search first, then read only the part the work needs. Never print several whole files in one command. If that part misses what you need, read the whole file instead of guessing at more parts.
   - **Stop before a costly guess.** When the bubble leaves a choice open and a wrong guess is costly to undo, don't guess: stop before the edit and ask. Three signs mark such a choice: a new dependency, a change to stored data, new behaviour on failure. They are signs, not the whole list: a change to what other callers or readers rely on counts too.
     - **Name the concrete thing:** which package, which field in which file, which failure case. Then say what the simpler way looks like here and what it gives up, give numbered options, and wait. If your stop would fit any other case too, it is too vague. For example:

       ```
       Sorting by date needs a choice: a new package, or the field we have.
       1. One sort() on the `created` field. No new package, but no time zone handling.
       2. Add `date-fns`. It handles time zones, but it is a new dependency.
       3. Other: type it.
       ```
     - **No stop for a settled or cheap choice.** A choice the human already made is not open. A choice that is cheap to undo, like sorting a copy for display, goes ahead: name it at the review.
   - **Build only what the bubble needs now.** Skip work that only serves a possible future need.
   - **Respect the owner.** Make no project edits while `show` says `◈ "…" is the human's to do` or `has no owner yet`. When it says `is shared`, do only the parts the human gives you. Use **Human-led work** on a Hybrid track and **Standard human ownership** on a `user` track.
   - **A guard stands even against a direct ask from the human.** If they ask for something a guard rules out, don't do it on this track: say which guard it hits and route the work where it belongs (`add <title> --to <track>`, or offer `fork` / `diverge`).
4. **Hit fog → STOP.** When the active bubble is fog (`show` exits 3, or an edit is blocked):
   - **Never plan fog yourself.** Don't invent its content and don't run `fill` on your own.
   - **The human already replied** when the listing shows `[predict]`, `[predicted]` or `[research]`, or a `human:` line. Do that work now, and don't ask for the same reply again. If more than one shows, the mark in brackets wins.
     - `[predict]`: run `predict N` and follow the printed workflow once. Store your proposal with `predict N <title>`, `hint N <text>` and `boundary N <places>`, then show it to the human.
     - `[predicted]`: the proposal waits for the human. Show it and wait: bare `fill N` accepts it, `fill N <title>` rewrites it.
     - `[research]` with no `found` lines: run `research N` (see **Research**), show the findings, then ask the human for a reply again.
     - `[research]` with `found` lines: the research is finished. Show the findings and ask for a reply. Don't research again unless the human asks for it. If they now say what they know so far, store it with `answer N <their words>` and run `next N predict`, so the fog stops waiting for research.
     - Only a `human:` line: they said what they know so far. Read the code and ask a few questions, one at a time. Then store your proposal as for `[predict]` and show it.
   - **The fog has none of these:** ask the human for one of the four replies from step 2, in the same format (and if more fog lies ahead, ask about all of it at once). Record predict or research with `next`. The reply can change as you go.
   - The listing shows the fog's `why:` and, if the human said something, `human:`. Their words are where the work starts: propose turning them into a `fill`, a `hint`, a `guard`, new bubbles or a `fork`, and let them confirm. Don't drop or reword them.
   - Only after the human gives or approves the content, run `fill` (single task). If it's really several tasks, `fill` it with the first and `insert at` the rest right after it on the same line.
5. **⏸ Stop before every pop.** On a Hybrid track follow **Human-led review** below for every owner, including the review options and handover. On other tracks, check human work under **Ownership**. For agent work on those other tracks, run `review` when finished and use the following five parts.
   - **The result, first, as a headline:** a few words that say what exists now: "Created templates/welcome.md", "Moved the price column", "Decided: the office signs". Not the bubble's title or its number.
   - **What it gives them:** one sentence on what the human can do or rely on now that they could not before. It ties the result to the track's goal.
   - **The result, shrunk:** a small version of the work itself, so they can judge it without opening it: its outline, the key lines, a size, what is missing. Its last line says how you checked it: the command and its result, what you inspected and what you saw, or "not run" and what stays unchecked. Not a retelling in sentences, and not a list of what you did. This holds for any work: a text, a sheet, a decision, code. Six lines at most, the check included.
   - **One question about their use case:** is this what they want? Its options, four at most:
     - first, a plain `Yes`;
     - then one or two things only they can settle: a choice you made that they did not ask for, with the simpler way next to it; an edge case you did not cover; a part you left out; a point where you doubt what they meant;
     - last, `Unsure: ask me about it`. Then you ask about this result only, one question at a time, each with options, until they can decide.
   - **What a yes leads to, last:** one plain line on the work that comes after, taken from the next bubble's hints. If the next bubble is fog or theirs to do, say that you will need them there. After the last bubble, say that this finishes the plan.

   ```
   ## Created templates/welcome.md

   A new member now gets one mail that says what to do in the first week.

     Subject: Welcome to the club
     1. First steps: get your card, join the chat, book an intro
     2. Who to ask: the office, with its mail address
     3. Opening hours: weekdays only
     38 lines. No signature.
     Checked: read it against the club rules, no conflict. Not sent to anyone.

   Is this the file you want?
   1. Yes.
   2. It needs a signature. I left it out: nobody has decided who signs.
   3. Should it cover people who join mid-year? I chose a January start. Simpler: name no month.
   4. Unsure: ask me about it.

   After a yes I send it to the two testers.
   ```

   **Compare before you write the review.** Compare the result with what you saw before editing (step 3), then with the request, the boundary and the guards:
   - Tell your changes from what was already there. Don't present existing work as yours.
   - Version control is extra evidence when there is any. In a plain folder, your own look before editing is enough.
   - Name a surprise, such as a change you did not expect or a place outside the boundary. Say what you can't verify, or can't tell who changed. Put it in the shrunk result, or make it an option if the human must settle it. It never becomes a part of its own.

   **Talk about the work, not the track.** The review carries none of the track's words: no "bubble", "pop", "done" or "next bubble", and no bubble numbers. "Bubble 10 is finished, pop now?" gives the human nothing to judge. Use a track word only where they need it to act, such as a number to edit. Add no other part to the review: no summary and no "still open" list. Two things may stand outside it: the track line of a change you just made goes above it (step 7), and the offer of a fresh chat goes below it, in one line (step 6). Predict only what the next bubble needs, nothing far outside the goal. Then **wait for the human**. This is their chance to move, insert, remove, rename, hint or fog bubbles.
   - **A yes is the accept and the go in one.** Run `done`, then start the next bubble without a second ask.
   - **A yes with a track edit is not a go.** Don't run `done`. Make the edit, show the track and ask the question again: only a yes on its own pops the bubble. The edit can change what comes next, so the human sees the track before you start on it.
   - **Anything else is not a yes.** Don't run `done`.
   - **A correction gets one fix.** Make it, then show only what changed, in the same shape, and ask again. Don't show the whole result a second time.
   - **If the fix misses too, stop fixing.** Don't guess again. Ask the human to say in their own words how it should be, then build exactly that.
   - **A new point is a new correction** with its own one fix. Their questions, and `Unsure: ask me about it`, are not corrections: answering them is not a fix.
   - **After the last `done`** the CLI prints `all done — closed track …`: the track is finished, so don't ask whether to close it.
6. **Hand off when the chat gets heavy.** At a ⏸ stop, offer a fresh chat if:
   - this chat was compacted or summarized,
   - `review` or `done` printed a `⚠ heavy chat` line (past 120k tokens, when the program can read your chat's size),
   - about 3 or more bubbles were finished in this chat, or
   - the human says the context is too long.

   Read the existing `handoff` first. Merge what only this chat knows (partial work, decisions and reasons, gotchas, next action) with unrelated notes, active choices and pending reviews. Save the result with `handoff <note>`. Add needed `hint`s without overwriting any. Then tell the human *"Context is getting heavy. Run `/clear`, then `/bubble switch <name>`."* The CLI prints that exact line, track name included. If a `⚠ heavy chat` line was printed, pass on its text instead. If they want to keep going, keep going.
7. **Show progress.** After every change, show the user the rendered line the CLI prints. Most agents have no status line, so this is how they see the track.
   When the human asks about current progress, run `show` first. Treat "where are we", "remind me where we are", "where was I", "where did we leave off", "what's the status", "what's next" and similar questions alike.
   - **Draft** — For a progress check, a typed `bubble show` or a request for raw output, paste the entire `show` output **unchanged in one code block**. For a formatted draft, use [Draft cards](#draft-cards).
   - **Active bubble** — Show the track line with three short lines below it. For fog, stick to what's known and say what's unclear.
     1. Name the bubble. Explain in plain words what problem it solves and why that matters to the track's goal.
     2. Show what happens today with one concrete example from the project. For code, trace who calls it → what changes → who uses the result. Make clear which parts are still proposals.
     3. Say what comes next and what it waits for. Include pending acceptance and evidence gaps when relevant.
   - **Empty, finished or closed track** — Show the track line and say which state it is in.

   When the human asks for a list or overview (`list`, "list tracks"), run `tracks` (or `show` for one track; `tracks --all` when they ask about closed tracks too) and paste its output **unchanged in a code block**: every line, aligned as printed, nothing summarized or reworded. Then add at most a few short bullets on what stands out (current track, broken or finished tracks).

### Draft cards

Use this format when presenting a saved draft for approval or when the human asks for a formatted draft.
Read `show` first. Honor any repository or adapter instruction requiring verbatim output.
Keep routine draft edits short as in **Refine until go**. A draft has no active bubble.

Use one fenced text block. Aim for 80 columns including borders, up to 120 when space allows.
Wrap text inside the cards. Move metadata below the description if it would clip the right edge.

- Show the title, track name, ownership mode, bubble count, draft marker and track diagram. Keep the goal and all **Guards** in order.
- Keep all bubbles in one card. Use a two-digit position and title, followed by an indented description on the next line. Leave one blank row between entries. For fog, state what remains unclear.
- Right-align up to two known details, such as a chosen owner, recorded scope or hint count. Omit unset fields. Leave implementation details for Preview.
- Show **Related tracks** and **Additional context** only when available. List only confirmed links or names and known kinds of context. Keep original wording, hints and handoff history in the track. Quote them only on request.
- Use the **Next decision** menu below for a nonempty draft awaiting approval. For an empty draft, ask for the first outcome instead. Approval and delegation remain separate.

This example includes a related track and saved context.

```text
╭─ Task list ──────────────────────────────────────────────────────────────────╮
│ tasks  ·  Hybrid  ·  3 bubbles                                       ◌ Draft │
│ S ◇──○──○ F                                                                  │
╰──────────────────────────────────────────────────────────────────────────────╯

╭─ Goal ───────────────────────────────────────────────────────────────────────╮
│ Let a reader see which tasks still need attention.                           │
╰──────────────────────────────────────────────────────────────────────────────╯

╭─ Guards ─────────────────────────────────────────────────────────────────────╮
│ 1  Keep completed tasks in the original list.                                │
│                                                                              │
│ 2  Preserve the order of the remaining tasks.                                │
╰──────────────────────────────────────────────────────────────────────────────╯

╭─ Bubbles ────────────────────────────────────────────────────────────────────╮
│ 01 Read the list                                               Owner · Human │
│    Identify how the list marks a completed task.                             │
│                                                                              │
│ 02 Filter open tasks                                                 2 hints │
│    Show only tasks that still need attention.                                │
│                                                                              │
│ 03 Show the count                                                            │
│    Display how many tasks remain.                                            │
╰──────────────────────────────────────────────────────────────────────────────╯

╭─ Related tracks ─────────────────────────────────────────────────────────────╮
│ ○ Weekly review                                                              │
╰──────────────────────────────────────────────────────────────────────────────╯

╭─ Additional context ─────────────────────────────────────────────────────────╮
│ ▸ Human hints      ▸ Agent hints      ▸ Decisions      ▸ Handoff history     │
╰──────────────────────────────────────────────────────────────────────────────╯

╭─ Next decision ──────────────────────────────────────────────────────────────╮
│ 1  Approve draft          2  Refine draft          3  Grill me               │
╰──────────────────────────────────────────────────────────────────────────────╯
```

## Fork or diverge: keep each track to one domain

Answer side questions in chat without splitting the track. If the human asks for work the active bubble doesn't cover, check it against the track's goal first. A small missing step of the same goal is a **follow-up**: propose an `insert` on this track, and run it when they agree. Anything else, such as a new feature, another domain, a side idea or a cleanup somewhere else, is a **side task**. Don't just do it, and don't `add` it to this track on your own, because that poisons its workflow. **Always ask where it goes.** The human picks one of four:

- **`fork`**: the request **builds on** the active bubble (it goes deeper into the same idea). The bubble waits until its fork is finished.
- **`diverge`**: the request goes **a different direction**. The side track remembers where it came from, but nothing waits for it.
- **keep here**: it becomes a bubble on this track (`add` or `insert`).
- **now**: do it right away, with no bubble and no new track. This is for a task too small to be worth a track.

Before you ask, run `tracks`. If an open track already covers the request, offer that track as one more option, and suggest it first.

**Ask, never decide.** Name the request as a side task, suggest the answer you think fits with a one-line reason, and let the human pick. Number the options, with your suggestion first:

```
That's a side task: single sign-on goes a different direction from "Login".
1. Diverge into a new track `auth-sso` (my suggestion). Nothing waits for it.
2. Fork: "Login" waits until it is finished.
3. Keep here: it becomes a bubble on this track.
4. Now: I do it right away, with no bubble.
5. Other: type it.
```

Act only after they answer. A reply that doesn't pick, like "do it", is not `now`: ask once more.

**A demand is a pick.** When the human demands the work outright ("write it now", "just do this now"), that is their pick of `now`: do it without asking where it goes. A plain request ("can you add X?") is not a demand, so ask. If the demanded job is big, ask first too: it is big when it needs several bubbles or a choice only the human can make. Say in one line why it is big, suggest `fork` or `diverge`, and keep `now` as an option. If they still pick `now`, do it. A demand skips only this question: the guards, the fog gate and the ownership still hold.

**A `now` task stays off the track, but the rules still hold:**

- The guards, the fog gate and the ownership apply to it like to any other work, and it never fills fog.
- The active bubble's boundary doesn't limit it, because it isn't that bubble's work. Touch only what the task itself needs.
- Keep it separate from the bubble's work. If the work is being committed, give the `now` task its own commit. Otherwise it needs no commit.
- If it changes something a later bubble relies on, leave a `hint` on that bubble, so a fresh chat knows. The hints it already has stay.

After `fork` or `diverge`, the new track is current and starts **fresh**: ask the human what to do around the new goal, plan it (step 1: goal, guards, use cases), and ask for a reply on all fog. The track already exists and is not a draft, so step 1 changes in three places:

- **Refine in chat.** Show the proposal and store nothing yet. Edit no project files either: no gate blocks you on an empty track.
- **Store it on their go.** Run `goal`, the `guard`s, the `add`s with their `hint`s and `boundary`s in one burst. Check the new track's actual mode. For an agreed Hybrid child, use `switch <name> --ownership hybrid` before the `add`s, then `own` for the owners the human already chose. Otherwise respect the chosen mode. Skip `create` and `approve`.
- **Then go on as in step 1:** run `verify` once, ask about the fog, and wait for another go before the first bubble.

Follow-ups (a small missing step of the same goal) still go on the current track with `insert`.

Work that belongs to a track that **already exists** doesn't need a split. Suggest that track when you ask, also when a guard sends the work there. Once the human agrees, record it there with `add <title> --to <track>` (plus `hint N <text> --to <track>` and `boundary N <places> --to <track>`) and keep walking. To regroup bubbles that ended up on the wrong track, `move N:M --to <track>`.

Links use the bubble's stable `id` (from the track's `nextId` counter), so `move`, `insert` and `remove` never break them.
Git-enabled tracks store each UUID at `extensions.git.bubbles[id].uuid`. A move between enabled tracks keeps it.
Moving to an ordinary track drops it. Moving from an ordinary track to an enabled one assigns a new UUID.

A note can point at another bubble as `bubble N` (also `bubble 2:4`, `bubbles 2, 3 and 5`): in a `hint`, `boundary`, `why`, `answer`, prediction, finding, guard or the handoff note. `insert`, `move` and `remove` renumber those mentions and say how many they updated. A removed bubble is then named by its title, `"Title" (removed)`; one moved with `--to` by its title and track. Only the words `bubble`/`bubbles` before the number are followed, so write it that way, not `#4`, `bubble #4` or `step 4`.

A fork stays in sync with its bubble. `title` on the fork renames the bubble, and `rename` on the bubble retitles the fork. The bubble waits for its fork. A side track from `diverge` never affects completion.

### When a fork finishes

The last `done` or an early `close` finishes the fork. The CLI checks each parent track on the way up.

- **Standard parent.** The CLI completes the parent bubble automatically. If that finishes its track, the CLI checks the next parent.
  Before finishing a Hybrid fork, get explicit acceptance for any standard parent results that will complete automatically.
- **Hybrid parent.** Each Hybrid parent stays open, whoever owns the bubble. The CLI names the first one and stops there.
  Acceptance of the child or permission to close it early covers only the child.

When continuing, `switch` to the named parent track. Check the active bubble, guards and `handoff`.
If another bubble comes first, leave the parent pending until its turn. Resolve fog before review.
Review the parent's own result, including anything the fork left unfinished. Wait for explicit acceptance of that parent.
Only then run `done` once on the parent. Repeat for each Hybrid ancestor. Honor a pause at any level.

A **closed** track is read-only and shows 🔒 closed. Its last `done` closes it automatically. An empty track stays open.
Closing a track closes all its forks. A closed parent receives no updates from its children.
There is no reopen. Use `diverge` or a new track for follow-up work.

## Ownership: who does a bubble's work

Every track has a mode, and every planned bubble has an owner. Together they say who does the work. The work is whatever the bubble is made of: code, a spreadsheet, a text, a data pull.

| Mode | Who does the work | Owner of a new bubble |
|---|---|---|
| `agent` (default), Full Agentic | you, on every bubble | `agent` |
| `hybrid` | whoever the human chooses for each bubble | none, until the human chooses |
| `user` | the human, on every bubble | `user` |

| Owner | Who does this bubble | Your edits | On the line |
|---|---|---|---|
| `user`, Manual | the human alone; you help on request | blocked | `◆` `◈` `◇` |
| `user+agent`, Hybrid (pair) | both: the human drives, you do the parts they give you | allowed, for those parts only | `◆` `◈` `◇` |
| `agent`, Agentic | you, within the boundary; the human reviews | allowed | `●` `◐` `○` |
| none yet | nobody, until the human chooses | blocked | `◐` `○` |

A fog needs no owner before it is filled. If the human chose one earlier, `fill` keeps it.
On a Hybrid track the listing says `owner: human`, `owner: human + agent`, `owner: agent` or `owner: not chosen yet`. A fog without such a line has no owner yet.

In every mode you draft the plan, the human fills the fog, the guards hold, and you run the track commands.

**Only the human sets it.** Never change the mode or an owner on your own.

- The mode: `switch <name> --ownership <mode>`. `show` prints it under the goal, unless it is `agent`.
- An owner: `own N user`, `own N user+agent` or `own N agent`, also for a range (`own N:M`). It stores what the human said, in any words.
- The human can choose for later bubbles while you work on another one. "I'll do 4 and 5 myself" means `own 4:5 user`: run it, show the line, and carry on with your bubble. On an `agent` track this is the permanent step below, so confirm it first.

**What can still change later.** Reserve permanence warnings for explicit ownership changes. Explain the limits before making the requested change.

- `agent` and `user` swap freely until the first `done`. After it they only move into `hybrid`.
- A `hybrid` track stays `hybrid` for good. On it, the human changes the owner of a bubble that isn't done at any time.
- On an `agent` or `user` track, an `own` with another owner than the track's switches the track to `hybrid`, for good. The CLI refuses it without `--force`: say that the step is permanent, and add `--force` only after the human confirms. The other bubbles keep the owner they had.
- Nothing forces another change. A different mode is a new track (`diverge`).

### Human-led work

Use this section on every Hybrid track. Read the active owner, guards and `handoff` first. If acceptance is pending, resume at the decision in **Human-led review**, skipping the check unless the work changed. A request for a hint, a side question or an explicit review needs no approach menu.

**Choose at activation.** An owner on the active bubble is the human's choice: follow it without asking. When `show` says the bubble `has no owner yet`, ask once, “How do you want to work on this bubble?” Start nothing before the answer.

1. **Manual** — The human works independently. The agent helps on request.
2. **Hybrid (pair)** — The human leads, plans with the agent and decides what to delegate.
3. **Agentic** — The agent handles this whole bubble within its boundaries. The human reviews the result.

Accept a number or clear words without reconfirming. “I'll do this myself” selects Manual. “I'll draft the report, you check the figures” selects Hybrid and assigns only the checks. “Handle this whole step” selects Agentic. A plain “go” chooses nothing, so ask.

**Store the answer right away, as the owner.** Manual is `own N user`, Hybrid (pair) is `own N user+agent` and Agentic is `own N agent`. The owner holds the choice, so it needs no `handoff` note. If the human changes their mind, run `own` again and keep the work that exists. If they say they already did a bubble without an owner, that is Manual.

- **Manual.** Keep the outcome, boundaries and acceptance criteria available. Leave the work to the human. Skip unsolicited advice. If they ask you to do a part of it, that makes it a pair: run `own N user+agent`, say so in one line and do that part.
- **Hybrid.** The human drives: the start, the ideas and the approach are theirs. Start from their ideas. Develop small steps in conversation, without tracking or approving each one. Offer a useful starting point, constraint or check as needed. For one hint give one pointer and wait. Leave room for discovery, answer direct questions directly and avoid giving away the solution unasked. After a working example, you can offer repetitive work and tests separately. Never require a sample. When they hand you their work, review it and finish what they leave to you. The human can do all the work.
- **Agentic.** The choice delegates the entire bubble. Plan, implement and check within scope without further permission for each step. Stop for a real blocker or review. Limit the delegation to this bubble and its agreed subdivisions.
- **All three.** Answer side questions without changing the owner. Keep moving within the agreed scope. A suggestion, hint, example or ordinary discussion never delegates work. Work may be a decision in chat, writing, research, planning or code. Require no file, Git history or automated test as proof.

If the human still feels lost, widen the view by one level before giving a stronger hint.
Point out where responsibilities overlap and leave the design choice open.

#### Preview

Once the outcome and owner are known, show the next checkable result before dividing work.
Use the human's approach. A preview grants no permission to edit, expand scope or delegate.
On resume, pick up the pending decision. Repeat the preview only on request or when the plan changes.

Use one fenced text block with four Unicode cards. Aim for 80 columns including borders,
up to 120 when space allows. Wrap long lines inside the cards. On narrow displays keep
the counts visible even if the track diagram won't fit.

- **Preview** — Use the active title and the track from `show`. Give the position, total and number of unfinished bubbles after this one, including fog. Name the owner (Human, Agent or Human + Agent) and the first result the human can check.
- **Scope** — List the exact files or work areas and what changes in each. Label proposed scope clearly. Explain any expansion and wait for approval before working outside the agreed scope.
- **Progressive implementation** — Use Roman numerals (I, II, III, IV, …) for the steps in order. Stop the list at the checkpoint.
- **Acceptance criteria** — Use unchecked boxes for observable results. Preserve the human's criteria and distinguish proposed additions. Keep the full hint history available on request.

Example for a pair. Substitute the current track's facts and adapt the steps to the work.

```text
╭─ Preview · Filter open tasks ────────────────────────────────────────────────╮
│ S ●──◈──○──○──○ F                          Bubble 2 of 5 · 3 more after this │
│                                                                              │
│ Ownership    Human + Agent                                                   │
│ Checkpoint   Check one list with both open and completed tasks.              │
╰──────────────────────────────────────────────────────────────────────────────╯

╭─ Scope ──────────────────────────────────────────────────────────────────────╮
│ src/tasks.ts           Filter the list.                                      │
│ test/tasks.test.ts     Check the result.                                     │
╰──────────────────────────────────────────────────────────────────────────────╯

╭─ Progressive implementation ─────────────────────────────────────────────────╮
│   I. Write a sample list with two open tasks and one completed task.         │
│  II. Filter the list for open tasks.                                         │
│ III. Check the result and the original list.                                 │
╰──────────────────────────────────────────────────────────────────────────────╯

╭─ Acceptance criteria ────────────────────────────────────────────────────────╮
│ □ Only the two open tasks appear, in their original order.                   │
│ □ The original list still contains all three tasks.                          │
╰──────────────────────────────────────────────────────────────────────────────╯
```

#### Dividing work in Hybrid

Offer a split only when useful and still undecided. Adapt the shared option to the actual tasks.
In that case, ask **How should the work be divided?** after the cards. Name **Human** and **Agent** explicitly throughout.
Reserve Arabic list numbers for selectable answers. A reply of `2` selects the second choice, never step II.

1. **Shared** — The human writes the sample list. The agent implements the filter.
2. **Agent implements** — The human reviews.
3. **Human implements** — The agent reviews.
4. **Other** — The human describes a different split.

The split applies only to the work under discussion. Here 3 means the human implements. The human always decides whether to accept the result.

**Shared work.** The owner stays `user+agent` while parts change hands. Nothing blocks your edits on a pair, so the limit is yours to keep: do only an explicitly assigned part, then report it and return to the human. Without an assigned part, talk, plan and check, but edit nothing. Follow the human's order when given. Otherwise follow dependencies. Independent parts can proceed in parallel. Never call `done` for a part. The human decides when the whole outcome is ready for review.

**Continuity.** `handoff` keeps what the owner can't say: an assigned part that is still open with its scope, pending decisions and what is unchecked. Merge these into the existing note with `bubble N` references. Preserve unrelated notes. On resume an open part grants at most its recorded scope. With no part recorded, none is assigned: ask what the human wants to give you. Resolve ambiguous scope before action.

**Changes to the plan.** Agree on structural changes together. A new bubble has no owner. A subdivision inherits the original owner, scope and constraints, so store that owner with `own`. For new responsibilities the human chooses when their turn comes. After adding, splitting or filling, check the resulting positions and owners. Keep planning, work, review and acceptance in the same bubble.

### Human-led review

**Stop before every completion.** The human decides whether to accept the result, whoever did the work.
A request to review or a passing check leaves the result open. The typed `bubble done` exception still applies.

#### Review the result

Start a read-only review when the agent's work is ready or the human says “I'm done”, “check this” or “ready for review”.
Run `review` for context. Never edit the human's work during review, on a pair either.

1. **Check the outcome.** Compare the result with the intent, guards and boundaries.
   Look for missed cases. Accept valid alternatives to a hint.
2. **Show the evidence.** Lead with the result and main findings using the format from step 5.
   Say what the agent checked, what the human reported, what remains unverified and why it matters.
   For a defect, give its location, consequence and a way to reproduce it.
   Ask for the smallest missing observation if necessary.
3. **Record what's pending.** Save pending acceptance and evidence gaps in `handoff` alongside the existing notes.
   On resume, report the pending decision and gaps. Recheck only affected work when the result or evidence changes.

Present the next outcome with the review. Always allow questions or rejection.

- If the next bubble has no owner yet, offer **Accept and continue Manual**, **Accept and continue Hybrid**,
  **Accept and continue Agentic**, **Accept and pause** or **Request changes**.
- If the next bubble has an owner, offer to accept and continue as agreed, accept and pause, or request changes.
- For fog, explain what it needs. For a fork's last result, name any parent that still needs review.
  At the end of the plan, offer to accept and finish.

#### If a reply is unclear

Ask only about the missing decision. Save the open question in `handoff` for the next session.
Once the agent requests clarification, the decision remains pending until the human resolves it.
Never reinterpret the original ambiguous reply as authorization.

Answer follow-up questions without closing the bubble or advancing work that depends on the answer.
If the human asks what's pending, name the open decision and any result the human has already accepted.

> **Agent** — Does “yes” mean the inventory check is approved?
>
> **Human** — What decision are you waiting for?
>
> **Agent** — The inventory check still needs approval. The crew note is on hold.

#### If the result needs changes

Offer to fix it, insert a bubble for additional work, or change the plan. The owner makes the fix unless the human delegates it. On a pair the human says who makes it.
Confirm structural changes and owners together. Questions, corrections and plan edits leave acceptance pending.
After a fix, review the changed result again.

#### When the human accepts

The agent proceeds only on explicit acceptance of the reviewed result.

1. **Check the active bubble** and any automatic parent completion.
   Retire only the resolved decision in `handoff`, preserving other notes and outstanding limitations.
   Record a pause in the same update.
2. **Run `done` once.** If the command fails, restore the pending note and report the refusal.
   Show the track line. Never run `done` again for the same reply.
   If the reply also chose how to work on the next bubble, store that with `own`.
3. **Check what became active.** If the CLI names a waiting parent, follow **When a fork finishes**.
   Otherwise stop at closure or follow the human's choice below.

#### What happens next

The same rules apply for every owner.

- **Pause.** If the human asks to pause, stop before the next step. Leave saved fog requests for later.
- **Fog.** When continuing into fog, follow step 4 before choosing an approach.
- **Agreed approach.** Use the approach the human chose for the next bubble, earlier or with acceptance. Do not ask again.
  For example, “Accept and continue Agentic” delegates the next bubble. The agent runs `own N agent` and starts work.
  “Accept and continue Manual” means `own N user`, and “Accept and continue Hybrid” means `own N user+agent`.
- **Undecided approach.** Ask only how to work on the next bubble. Acceptance alone never delegates work.
  For example, after “I accept the comparison”, the human may still need to choose how to share it.

**Acceptance is single-use.** Once a bubble completes, never reuse its acceptance, even after a question or a new chat.
The next result needs fresh explicit acceptance, even if the agent reviewed both together.

### Standard human ownership

On a `user` track, when `show` ends with `◈ "…" is the human's to do`, follow these steps.

1. **Don't do its work.** Make no edits and run no commands that do the bubble for them. The gate blocks your edits anyway.
2. **Hint at the steps, from the project.** First read the places in the bubble's boundary, then the hints, its findings and the guards. Give the human, in short lines:
   - **Where it stands:** what the work does today, at its exact place: a file and line (`src/runner/model.ts:17`), a heading in a document, a cell in a sheet.
   - **The steps:** numbered, each with the place it changes and what changes there. If two ways are sound, give both and say which you recommend and why.
   - **A pattern to copy:** a place in the project that already solves something like it, if there is one.
   - **Questions to check:** one or two questions that lead to the choice the human must make, like "what does `spawn()` pass on when `env` is not set?" or "who reads this page first?".
   - **What stays:** what must not change, and why (a guard, the boundary, code that relies on it).

   Give pointers, not the finished result, unless the human asks to see it. If a step fails on their side (a missing command, another platform), say why in one line and give the step that works there.

   **Match the help they ask for.** The list above is for when they don't say how much they want:
   - "One hint" gets one pointer. Then wait.
   - "Review my attempt" starts with their attempt: what holds, what doesn't, and where. They fix it.
3. **Wait, and answer.** The human works at their own pace. Answer their questions while they do.
4. **Check the work once they say it's done.** Check it against the bubble's title, its hints, its boundary and the guards. Report what you found in a few lines. If something is wrong, the human fixes it. Don't fix it yourself.
5. **Then run `done`.** Run it when the check passes, or when the human says the work stands as it is. They did the work, so there is no review to say yes to. Then ⏸ stop: show the track line and what comes next, and wait for their go.

The other rules still hold at such a bubble:

- A fog bubble is planned first, as any fog. Who does the work matters only after `fill`.
- The guards and the boundary bind the human's work too. If their work breaks one, say so in the check, and they decide.
- A `now` task waits as well: the gate blocks your edits until the bubble is popped or handed back.

## Research

Research fills the human's knowledge gaps: a topic they don't know, or the information a bubble needs before it can be built or planned. It works on any bubble, any time, fog included.

- **The human starts it**: "let's research", "research 4", or the reply `N: research` on a fog. That reply is stored, and you do the research when the fog becomes active, unless they ask for it sooner. You may *offer* it when a bubble clearly needs information nobody has yet, but run it only after they say yes.
- **Run `research [N] [focus]`** (N omitted = the active bubble; any words after it are the human's focus) and follow the printed workflow once against the printed context.
- **Extend the human's intent, never overrule it.** Research adds to what they asked for. It doesn't rename the bubble, rewrite its hints or fill its fog. A finding that goes against what they asked is a question for them, not a change.
- **Stay on the target bubble.** Bring back at least 2–3 guides or tips, each with what it means for this bubble and its source. If you can start subagents, give each one focused question plus the printed context instead of the whole chat, so the research stays focused and this chat stays light.
- **Note each one on the bubble** with `finding N <tip — source>`. The listing shows them as `found 1:`, `found 2:`…, so whoever builds the bubble later reads them as context.
- **Then propose, don't apply**: a missing step of this bubble → `insert at N+1 <title>`; another direction → `fork` or `diverge`; on fog, the findings help the human reply again or `fill` it. Then ⏸ stop and wait for the human.

## Abilities

An ability is a short workflow, kept as a file, that the human applies to the active bubble or the whole track. Abilities live in `.bubble-tracks/abilities/<name>.md` (project) and `~/.bubble-tracks/abilities/<name>.md` (user). When both have the same name, the project one wins. Each file has a `---` frontmatter block with `name`, `description` and `type: bubble | track`, followed by the workflow.

- **Only the human applies one.** When they write `bubble:<name>` or `/bubble:<name>` (any words after it are their extra steer), run `bubble:<name> [text]` through the CLI. Never pick or apply an ability yourself. To see which ones exist, run `abilities`.
- **Run it once.** Follow the printed workflow against the printed context: the active bubble for `type: bubble`, or the whole track for `type: track`. Then report back and ⏸ stop. Nothing stays attached: the ability runs again only when the human invokes it again.
- **The track rules still hold.** The workflow can lead to track changes, such as a `research` ability that suggests new bubbles, or a `step` ability whose checks the bubble must pass before `done`. Make those changes only through the CLI. Never fill fog yourself, and the fog gate still applies to project edits.
- If the CLI refuses (no such ability, a broken file, or no active bubble for `type: bubble`), show the error and stop.

## Fog gate

Before editing project files, check `show`. If it exits 3, don't edit; go to step 4. Some agents (Claude Code, Codex CLI, Gemini CLI) also enforce this with a hook that blocks edits while the active bubble is fog. The hook also refuses hand edits to the track files (`.bubble-tracks/<name>.json` and `.bubble-tracks/current`) at any bubble: change a track through the CLI. `.bubble-tracks/abilities/` stays open.

The same hook is the **draft gate**: it blocks your edits while the current track is a draft. `show` exits 0 there and ends with the `◌ draft` line. If you see that line, don't edit; go to **Refine until go** in step 1.

The same hook enforces the **ownership gate**. It blocks your edits while the active bubble is the human's (`user`) or has no owner yet. It lets them through on `user+agent` and `agent`. On a pair the hook can't tell which parts are yours, so hold yourself to the ones the human gave you.
