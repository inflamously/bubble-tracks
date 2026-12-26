# Demo story

One run of the real CLI in a throwaway repo. Lines starting with `>` are captions: what the human
types to their agent, or what the agent says. They are not model output. Every `bubble …` line is a
real CLI call, and its output is shown as the CLI prints it. The demo page plays these scenes in
order, and `test/web.test.js` replays them on the real CLI.

## 1. A first plan

> human: Let's make a todo app.

> agent: A first plan, before I write anything down: set up the project, then build what the app does.

> human: Also include a list for the items.

> agent: Added to the plan: an item list. Say when to start.

## 2. The track, with a goal

> human: Let's start.

```
bubble create todo "Todo app"
bubble goal "A todo app that keeps a list of items"
bubble add "Project setup"
bubble add "Item list"
```

> agent: The track is up, and every bubble on it serves that goal. Is there anything I should stay away from?

## 3. Guards

> human: I just want a minimalistic MVP: a basic design, nothing fancy.

```
bubble guard "No fancy design: a basic, minimal look"
bubble guard "MVP only: nothing the goal does not need"
```

> agent: Two guards, so I keep it small.

## 4. Fog

```
bubble insert at 2 ? "Nobody has said which functions the app has"
bubble add ? "What counts as finished for the MVP is unsaid"
```

> agent: Two things I cannot see yet. I don't guess them: they are fog. When I reach one, I stop and you plan it. The plan is ready: say go.

> human: Go.

## 5. The agent stops at fog

> agent: Starting with the project setup.

```
bubble review
```

> agent: Created the project: one page, one script, one stylesheet. It opens in the browser and shows an empty app. Is this the setup you want?

> human: Yes.

```
bubble done
```

> agent: I stop here. What comes next is fog: nobody has said which functions the app has, and only you plan fog. What should it do?

> human: Add items, delete them, and show the list.

```
bubble fill 2 "Add items"
bubble insert at 3 "Delete items"
```

> agent: The fog is gone. Adding and deleting are bubbles now, and showing the list was already planned. Say go.

> human: Go.

## 6. The human steers

> agent: Starting on adding items.

```
bubble review
```

> agent: You can add an item now: type it, press Enter, and it is kept. Empty input is ignored. Is this how adding should work?

> human: Show the list before deleting.

```
bubble move 4 to 3
```

> agent: Moved: the item list comes before deleting now. That was a change to the plan, not a yes. Is adding items right as it is?

> human: Yes.

```
bubble done
```

> agent: The item list is next, and the last bubble is still fog.

> human: The list is more than one step: show the items, and say something when it is empty.

> agent: That builds on Item list. Fork it into its own track? The bubble waits here until the fork is finished.

> human: Fork it.

## 7. A fork goes deeper

```
bubble fork 3 item-list
bubble add "Show items"
bubble add "Empty list"
```

> agent: Item list has its own track now, with two steps. Its bubble on the main track waits for it. Say go.

> human: Go.

## 8. The fork finishes

> agent: Starting with showing the items.

```
bubble review
```

> agent: The list shows every item, newest first. Is this the list you want?

> human: Yes.

```
bubble done
```

> agent: Your yes covers the next step too, so I went on: what the list says when it is empty.

```
bubble review
```

> agent: An empty list now says "Nothing to do yet". Is that the right message?

> human: Yes.

```
bubble done
bubble switch todo
```

> agent: The fork is finished, so it closed itself and popped Item list on the main track. Delete items is next.

> human: Could it also sync to the cloud?

> agent: That goes against guard 2, MVP only, so not on this track. Diverge it into a side track? The idea is kept, and nothing here waits for it.

> human: Yes, diverge.

## 9. A side track goes elsewhere

```
bubble diverge 4 cloud-sync "Cloud sync"
bubble add ? "Nobody has picked where the items would be stored"
bubble switch todo
```

> agent: Cloud sync is its own track now, in fog until you plan it. Todo app is untouched: Delete items is next, and the last bubble is still fog. Say go.

## 10. The human takes a bubble

> human: Go. But I want to write Delete items myself.

> agent: Then this track turns hybrid: you choose who does each bubble, and nothing is done until you accept it. A hybrid track stays hybrid. Go ahead?

> human: Yes.

```
bubble own 4 --force
```

> agent: Delete items is yours now, so I keep my hands off it. Ask me if you want a hint, and tell me when it is done.

> human: Done, have a look.

```
bubble review
```

> agent: I read the code: it removes only the item you pick, and the look stays minimal. I have not run it. Do you accept it, or should something change?

> human: I tried it, and it works. I accept it.

```
bubble done
```

> agent: Delete items is done. The last bubble is fog: what counts as finished for the MVP is unsaid, and only you plan fog.

## 11. The fog waits for research

> human: I don't know yet what finished means. Research it first.

```
bubble next 5 research
```

> agent: The fog now waits for research. I look into it and you guide me. It stays fog until you say what it is.

## 12. The fog waits for a prediction

> human: The research can wait. You know the track and the code: predict what finished means.

```
bubble next 5 predict
```

> agent: The fog now waits for my prediction. I propose the bubble from the track and the code, and it stays fog until you approve or rewrite it.

## 13. A planned bubble turns back into fog

> human: Before the MVP is finished, I want an undo for deleted items.

```
bubble insert at 5 "Undo delete"
```

> agent: Undo delete is on the track, before the last fog. How do you want to work on it: Manual, as a pair, or Agentic?

> human: Hm, I can't say yet what an undo should cover. Make it fog and predict it from what the app does.

```
bubble fog 5 predict
bubble why 5 "Unsaid what an undo covers"
```

> agent: Undo delete is fog again and waits for my prediction, in one step. It stays fog until you approve or rewrite what I propose.

## 14. The agent predicts the fog

> human: Go on, predict it.

```
bubble predict 5
```

> agent: My proposal: Undo delete brings back the last deleted item, from the list view. [Boundary: the item list] It is only a proposal, so the bubble stays fog until you approve or rewrite it.

## 15. The agent stores its prediction

> human: Keep that, and store it on the fog.

```
bubble predict 5 Undo delete from the list
```

> agent: Stored. The fog keeps my proposal until you approve it or rewrite it.

## 16. The human accepts the prediction

> human: That is what I meant. Accept it.

```
bubble fill 5
```

> agent: Undo delete is todo now, with my proposed title. Nobody owns it yet. How do you want to work on it: Manual, as a pair, or Agentic?

## 17. The human chooses who does it

> human: Agentic. You do this one.

```
bubble own 5 agent
```

> agent: Undo delete is mine now. I build it, show you the result, and wait until you accept it.
