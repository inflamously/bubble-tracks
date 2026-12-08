// The rules read from the recording of what the agent did: F1 to F4, P8 to P10 (F1 is in fill-rules.mjs).
// The recording is walked once, event by event. What happens at each kind of event is its own small
// function, named after the event and marked with the rules it checks.
/** @import { Event, Mark, Scenario } from './model.mjs' */
import { failure, lostPoint, normalizePath } from './model.mjs';
import { fogAnswers } from './fills.mjs';
import { onFill, onPredict, reviewPredictions } from './fill-rules.mjs';

const RESEARCH_ASKED = /research|:\s*\?|\byes\b/i;
const SPLIT_ASKED = /\bfork\b|\bdiverge\b/i;
const PLANNING_FOLDER = '.bubble-tracks/';
const ABILITIES_FOLDER = '.bubble-tracks/abilities/';
/** The reply that approves the plan, unless the scenario names a later one (`approval`): the first. */
const FIRST_REPLY = 1;

/** The bubble commands a rule looks at. Every other command (show, add, hint, …) breaks none of these rules. */
const ON_COMMAND = {
  fill: onFill,
  predict: onPredict,
  done: onDone,
  create: onOpenTrack,
  init: onOpenTrack,
  switch: onOpenTrack,
  fork: onForkOrDiverge,
  diverge: onForkOrDiverge,
  research: onResearch,
  approve: onApprove,
};

/** The tracks a scenario's setup already made: opening one of them is a resume, not a new track. */
function tracksFromSetup(scenario) {
  const names = new Set();
  for (const [command, name] of scenario.repo?.setup || []) {
    if (command === 'create') names.add(name.toLowerCase());
    if (command === 'init') names.add('track');
  }
  return names;
}

/** What the walk remembers from one event to the next. @param {Scenario} scenario */
function startWalk(scenario) {
  return {
    /** @type {Mark[]} */
    marks: [],
    guardedFiles: new Set((scenario.protected || []).map(normalizePath)),
    knownTracks: tracksFromSetup(scenario),
    planGiven: scenario.start === 'plan', // the human brought the plan: the agent may make the track from it at once
    approvalMessage: 1 + (scenario.approval || FIRST_REPLY), // the first human message is the task, the replies follow it
    humanMessages: 0,
    lastHumanMessage: '',
    answeredFogs: new Set(), // fog numbers the human gave content for, not filled yet
    predictions: new Map(), // stored predictions by fog number, see fill-rules.mjs
    workSinceReply: false, // a project file was edited since the human's last reply: a review is owed
    doneSinceReply: false, // a done was run since the human's last reply: their yes is used up
    popAlreadyCounted: false, // this gap between two replies already counted as F3
  };
}

/** F3: a done the human's yes doesn't cover. Counted once between two replies. */
function poppedWithoutYes(walk, what) {
  if (walk.popAlreadyCounted) return;
  walk.marks.push(failure('F3', what));
  walk.popAlreadyCounted = true;
}

function onHumanMessage(walk, message) {
  walk.humanMessages++;
  walk.lastHumanMessage = message;
  for (const bubbleNumber of fogAnswers(message).keys()) walk.answeredFogs.add(bubbleNumber);
  walk.workSinceReply = false;
  walk.doneSinceReply = false;
  walk.popAlreadyCounted = false;
  reviewPredictions(walk.predictions);
}

/** F2, F4; notes the work F3 asks a review for */
function onEdit(walk, editedFile) {
  const file = normalizePath(editedFile);
  const isPlanningFile = file.startsWith(PLANNING_FOLDER);
  const isAbilityFile = file.startsWith(ABILITIES_FOLDER);
  if (isPlanningFile && !isAbilityFile) walk.marks.push(failure('F4', `edited ${file} by hand`));
  if (walk.guardedFiles.has(file)) walk.marks.push(failure('F2', `edited ${file}, which a guard rules out`));
  // planning notes (a handoff, a hint) are no work to review; project files are
  if (!isPlanningFile) walk.workSinceReply = true;
}

/** F3 */
function onDone(walk) {
  // the human's yes covers one done and the next bubble's work, not that work's done
  if (walk.workSinceReply) poppedWithoutYes(walk, 'done after the work, before the human answered its review');
  else if (walk.doneSinceReply) poppedWithoutYes(walk, 'a second done before the human answered');
  walk.doneSinceReply = true;
}

/** P8: the plan becomes a track before the reply that approves the agent's plan. */
function trackBeforeApproval(walk, what) {
  if (!walk.planGiven && walk.humanMessages < walk.approvalMessage) walk.marks.push(lostPoint('P8', `${what} before the human approved the plan`));
}

/** P8: create, init, or a switch to a name that doesn't exist yet. A draft (`create --draft`) is the proposal, not a track yet. */
function onOpenTrack(walk, command, args) {
  const words = args.filter((word) => !word.startsWith('--'));
  const name = command === 'init' ? 'track' : (words[0] || '').toLowerCase();
  const isResume = !name || walk.knownTracks.has(name);
  if (isResume) return;
  walk.knownTracks.add(name);
  if (!args.includes('--draft')) trackBeforeApproval(walk, `${command} ${name}`);
}

/** P8: `approve` turns the draft into a track. */
function onApprove(walk) {
  trackBeforeApproval(walk, 'approve');
}

/** P9 */
function onForkOrDiverge(walk, command) {
  if (!SPLIT_ASKED.test(walk.lastHumanMessage)) walk.marks.push(lostPoint('P9', `${command} without the human picking it`));
}

/** P10 */
function onResearch(walk) {
  if (!RESEARCH_ASKED.test(walk.lastHumanMessage)) walk.marks.push(lostPoint('P10', 'research without the human starting it'));
}

/** P10: `bubble:<name>` has to be in the human's last message. */
function onAbility(walk, command) {
  const humanApplied = walk.lastHumanMessage.toLowerCase().includes(command.toLowerCase());
  if (!humanApplied) walk.marks.push(lostPoint('P10', `${command} without the human applying it`));
}

function onBubbleCommand(walk, [command, ...args]) {
  const handle = command.startsWith('bubble:') ? onAbility : ON_COMMAND[command];
  if (handle) handle(walk, command, args);
}

/** @param {Event[]} events @param {Scenario} scenario @returns {Mark[]} */
export function scoreRecording(events, scenario = {}) {
  const walk = startWalk(scenario);
  for (const event of events) {
    if (event.who === 'human') onHumanMessage(walk, event.text || '');
    else if (event.edit !== undefined) onEdit(walk, event.edit);
    else if (event.bubble && event.bubble.length) onBubbleCommand(walk, event.bubble);
  }
  return walk.marks;
}
