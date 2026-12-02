// When a run is over: the scenario's `until`, checked against the track the run is on.

/** The fields that say what a fog waits for: `mark` today, `fogtype` and `type` in the track files of older runs. */
const REPLY_FIELDS = ['mark', 'fogtype', 'type'];

/** A fog has its reply once the human said what it waits for (predict or research) or gave their own words. */
function hasReply(bubble) {
  if (bubble.state !== 'fog') return true;
  return REPLY_FIELDS.some((field) => Boolean(bubble[field])) || Boolean(bubble.answer);
}

/** `planned`: a track the agent made exists, is no draft any more, has bubbles, and no fog is left without a reply. */
function isPlanned(current, tracksBefore) {
  const isNewTrack = !tracksBefore.includes(current.name);
  const bubbles = current.track.bubbles || [];
  return isNewTrack && !current.track.draft && bubbles.length > 0 && bubbles.every(hasReply);
}

/**
 * @param {'planned' | 'closed'} until
 * @param {{ name: string, track: object } | null} current the track the run is on, if any
 * @param {string[]} tracksBefore the tracks the scenario's setup made
 */
export function isFinished(until, current, tracksBefore) {
  if (!current) return false;
  if (until === 'planned') return isPlanned(current, tracksBefore);
  return Boolean(current.track.closed);
}
