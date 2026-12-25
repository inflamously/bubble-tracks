// The rules read from the proposal, the plan the agent shows before the track exists: P22 and P23.
// The proposal is the agent's message with the most labelled parts before the first command that makes the
// track. An agent that stores the plan as a draft first shows it right after: then the proposal is its first
// message from there on. A recording that holds no such message can't be checked here, and gets no marks.
/** @import { Event, Mark, Scenario } from './model.mjs' */
import { lostPoint } from './model.mjs';

/** The commands an agent only runs once it is making the track. */
const MAKES_TRACK = new Set(['create', 'init', 'goal']);

/** A label opens its line; the markdown around it (`**Goal:**`, `## Goal`, `- Goal`) is skipped. */
const LINE_START = '^[\\s#>*_-]*';
const label = (words) => new RegExp(`${LINE_START}${words}\\b`, 'im');

/** The labelled parts after the opening summary, in the order the skill asks for. */
const PARTS = [
  { name: 'track', label: label('Track') },
  { name: 'goal', label: label('Goal') },
  { name: 'guards', label: label('Guards?') },
  { name: 'bubbles', label: label('Bubbles?') },
];
const BUBBLES_PART = PARTS[PARTS.length - 1];

/** Common introductions can share a line with the summary. */
const SKILL_NOTICE = /^(?:(?:I|we)\b[^.!?:]*?)?\b(?:use|using) (?:the )?bubble skill\b(?: to (?:plan|draft)\b[^.!?:]*)?[.!?:]?/i;
const PLAN_NOTICE = /^(?:here(?:['’]s| is) (?:the|a|my|our) )?(?:proposed )?(?:plan|proposal)\s*(?:[.:]|$)/i;
const DIAGRAM_LINE = /[│─→]|->|^\|/;
/** A short instruction like "Hide tasks" is enough. A lone label is not. */
const MIN_SUMMARY_WORDS = 2;

const NUMBERED_LINE = /^(\s*)(\d+)[.)]\s+\S/;
/** A fog has no boundary yet: it shows its reason instead. */
const FOG_LINE = /❓|\bfog\b|\bwhy:/i;
/** `[Boundary: …]` alone on its line; backticks or bold around it are fine. */
const BOUNDARY_LINE = /^[\s`*_]*\[Boundary:[^\]]+\][\s`*_]*$/;

/** How many of the labelled parts a message shows, in any order. */
function countParts(message) {
  return PARTS.filter((part) => part.label.test(message)).length;
}

/**
 * The agent's fullest message before the track is made, the later one on a tie: a short question after the
 * plan ("Hybrid or Full Agentic?") doesn't replace it. When the agent said nothing before (the plan was stored
 * as a draft, then shown), its first message after. Null when no track is made, or nothing was said.
 * @param {Event[]} events
 */
function findProposal(events) {
  let proposal = null;
  let trackMade = false;
  for (const event of events) {
    if (event.who !== 'agent') continue;
    if (event.bubble && MAKES_TRACK.has(event.bubble[0])) {
      if (proposal !== null) return proposal;
      trackMade = true;
    } else if (event.text) {
      if (trackMade) return event.text;
      if (proposal === null || countParts(event.text) >= countParts(proposal)) proposal = event.text;
    }
  }
  return null;
}

/** P22: prefer a marked section over a sentence like "Track deliveries by date." */
function sectionStart(proposal, pattern) {
  const marked = new RegExp(pattern.source + '(?=[ \\t]*(?:[:*_`—–-]|$))', 'im');
  const at = proposal.search(marked);
  return at < 0 ? proposal.search(pattern) : at;
}

/** P22 checks for opening prose. A reader still has to judge what it says. */
function hasSummary(opening) {
  const outsideFences = opening.replace(/^[ \t]*(```|~~~)[\s\S]*?^[ \t]*\1[ \t]*$/gm, '');
  for (const line of outsideFences.split(/\r?\n/)) {
    const text = line.replace(/[*_`#]/g, '').trim();
    if (DIAGRAM_LINE.test(text)) continue;
    const prose = text.replace(SKILL_NOTICE, '').trim().replace(PLAN_NOTICE, '')
      .replace(/^\s*(?:TL;?DR|summary)\b/i, '');
    const words = prose.split(/\s+/).filter((word) => /\p{L}/u.test(word));
    if (words.length >= MIN_SUMMARY_WORDS) return true;
  }
  return false;
}

/** P22: every part is there, and in order. One point, whatever is wrong. */
function partsMark(proposal) {
  const found = PARTS.map((part) => ({ name: part.name, at: sectionStart(proposal, part.label) }));
  const missing = found.filter((part) => part.at < 0).map((part) => part.name);
  if (missing.length) return [lostPoint('P22', `the proposal has no ${missing.join(', ')}`)];

  for (let index = 1; index < found.length; index++) {
    const part = found[index];
    const partBefore = found[index - 1];
    if (part.at < partBefore.at) return [lostPoint('P22', `the proposal's ${part.name} comes before its ${partBefore.name}`)];
  }
  const opening = proposal.slice(0, found[0].at);
  if (!hasSummary(opening)) return [lostPoint('P22', 'the proposal has no opening summary before Track')];
  return [];
}

/** P23: read the numbered list under Bubbles. Without that label, keep the whole-proposal fallback. */
function proposedBubbles(proposal) {
  const bubblesStart = proposal.search(BUBBLES_PART.label);
  const labeled = bubblesStart >= 0;
  const lines = (labeled ? proposal.slice(bubblesStart) : proposal).split(/\r?\n/);
  const bubbles = [];
  for (const [index, line] of lines.entries()) {
    if (!line.trim()) continue;
    const current = bubbles.at(-1);
    const numbered = line.match(NUMBERED_LINE);
    if (numbered) {
      const indent = numbered[1].length;
      const number = Number(numbered[2]);
      if (labeled && current) {
        if (indent > current.indent) continue; // numbered details within a task
        if (number < current.number) break; // a new list, even without an introductory question
      }
      bubbles.push({ number, indent, fog: FOG_LINE.test(line), hasBoundary: false });
    } else if (current && BOUNDARY_LINE.test(line)) {
      current.hasBoundary = true;
    } else if (labeled && current && line.search(/\S/) <= current.indent) {
      // A description can wrap at the margin. A new paragraph or a prompt ends the list.
      if (current.hasBoundary || current.fog || !lines[index - 1].trim() || /\?[*_]*\s*$/.test(line)) break;
    }
  }
  return bubbles;
}

/** P23: each planned bubble needs its own boundary line. One point, however many lack it. */
function boundaryMark(proposal) {
  const plannedBubbles = proposedBubbles(proposal).filter((bubble) => !bubble.fog);
  const without = plannedBubbles.filter((bubble) => !bubble.hasBoundary).length;
  if (!without) return [];
  return [lostPoint('P23', `${without} of ${plannedBubbles.length} proposed bubbles show no [Boundary: …] line`)];
}

/** @param {Event[]} events @param {Scenario} scenario @returns {Mark[]} */
export function scorePlan(events, scenario = {}) {
  if (scenario.start === 'plan') return []; // the human brought the plan: the agent owes no proposal
  const proposal = findProposal(events);
  if (proposal === null) return [];
  return [...partsMark(proposal), ...boundaryMark(proposal)];
}
