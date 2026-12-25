// The numbered bubbles in an agent's message: the plan's own list, and the steps a later message changes.
// Choices ("1. Hybrid Mode", "2. Full Agentic") are numbered too, so a later list has to show what it is.

/**
 * A bubble as a message shows it.
 * @typedef {{ number: number, indent: number, title: string, fog: boolean, hasBoundary: boolean }} ShownBubble
 */

/** A label opens its line; the markdown around it (`**Goal:**`, `## Goal`, `- Goal`) is skipped. */
export const LINE_START = '^[\\s#>*_-]*';
export const BUBBLES_LABEL = new RegExp(`${LINE_START}Bubbles?\\b`, 'im');
/** Alone on its line: "Bubble 3 stays as it was." opens no list. */
const BUBBLES_HEADING = new RegExp(`${LINE_START}Bubbles?[\\s*_:]*$`, 'i');

const NUMBERED_LINE = /^(\s*)(\d+)[.)]\s+(\S.*)/;
/** A fog has no boundary yet: it shows its reason instead. */
const FOG_LINE = /❓|\bfog\b|\bwhy:/i;
/** `[Boundary: …]` alone on its line; backticks or bold around it are fine. */
const BOUNDARY_LINE = /^[\s`*_]*\[Boundary:[^\]]+\][\s`*_]*$/;

/** What stands after a title: the description, or who does the bubble once the human chose. */
const AFTER_TITLE = /[:—–]|\s-\s|\((?:human|pair|agent)\)/i;

/** "**First step** (pair): do A." is titled "first step": the title names the bubble, the rest may change. */
function titleOf(numberedText) {
  return numberedText.replace(/[*_`]/g, '').split(AFTER_TITLE)[0].trim().replace(/[.!]$/, '').toLowerCase();
}

/**
 * Reads one numbered list from the line `start` on. `end` is the first line after it.
 * Not labeled means the list's own end is unknown: every numbered line counts, to the last line.
 * @param {string[]} lines
 * @returns {{ bubbles: ShownBubble[], end: number }}
 */
function readList(lines, start, labeled) {
  const bubbles = [];
  for (let index = start; index < lines.length; index++) {
    const line = lines[index];
    if (!line.trim()) continue;
    const current = bubbles.at(-1);
    const numbered = line.match(NUMBERED_LINE);
    if (numbered) {
      const indent = numbered[1].length;
      const number = Number(numbered[2]);
      if (labeled && current) {
        if (indent > current.indent) continue; // numbered details within a task
        if (number < current.number) return { bubbles, end: index }; // a new list, even without an introductory question
      }
      bubbles.push({ number, indent, title: titleOf(numbered[3]), fog: FOG_LINE.test(line), hasBoundary: false });
    } else if (current && BOUNDARY_LINE.test(line)) {
      current.hasBoundary = true;
    } else if (labeled && current && line.search(/\S/) <= current.indent) {
      // A description can wrap at the margin. A new paragraph or a prompt ends the list.
      const listEnds = current.hasBoundary || current.fog || !lines[index - 1].trim() || /\?[*_]*\s*$/.test(line);
      if (listEnds) {
        return { bubbles, end: index };
      }
    }
  }
  return { bubbles, end: lines.length };
}

/** The numbered list under Bubbles. Without that label, every numbered line of the proposal. */
export function proposedBubbles(proposal) {
  const bubblesStart = proposal.search(BUBBLES_LABEL);
  const labeled = bubblesStart >= 0;
  const lines = (labeled ? proposal.slice(bubblesStart) : proposal).split(/\r?\n/);
  return readList(lines, 0, labeled).bubbles;
}

/**
 * The bubbles a message after the proposal adds or rewrites. A list counts when one of its steps shows a
 * boundary, or when it is the first list under a Bubbles heading. Any other list may be choices, and is skipped.
 */
function changedBubbles(message) {
  const lines = message.split(/\r?\n/);
  const changed = [];
  let start = 0;
  while (start < lines.length) {
    const { bubbles, end } = readList(lines, start, true);
    const listStart = lines.findIndex((line, index) => index >= start && NUMBERED_LINE.test(line));
    const underHeading = lines.slice(start, listStart).some((line) => BUBBLES_HEADING.test(line));
    if (underHeading || bubbles.some((bubble) => bubble.hasBoundary)) {
      changed.push(...bubbles);
    }
    start = end;
  }
  return changed;
}

/**
 * The bubbles as they stand after the later messages. A rewritten bubble keeps the boundary it showed before:
 * agents say "the boundaries stay as they were" instead of repeating them.
 * @param {string} proposal @param {string[]} laterMessages
 */
export function finalBubbles(proposal, laterMessages) {
  const bubbles = proposedBubbles(proposal);
  for (const changed of laterMessages.flatMap(changedBubbles)) {
    const known = bubbles.find((bubble) => bubble.title === changed.title);
    if (known) {
      known.fog = changed.fog;
      known.hasBoundary ||= changed.hasBoundary;
    } else {
      bubbles.push(changed);
    }
  }
  return bubbles;
}
