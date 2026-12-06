// The F1 rule: a fill needs the human's content for its fog. A stored prediction (`predict N <title>`) is the
// agent's proposal, and a bare fill accepts it, so the human has to have written again since it was stored.
// recording.mjs walks the events and calls these; they only add marks to the walk.
import { failure } from './model.mjs';
import { answerFor, readFill } from './fills.mjs';

/** The fog a fill's prediction is for: the one it names if one is stored, or, for a bare fill, the oldest one (the active bubble is unnumbered). */
function predictionFor(bubbleNumber, predictions) {
  if (bubbleNumber === null) return [...predictions.keys()][0];
  return predictions.has(bubbleNumber) ? bubbleNumber : undefined;
}

/** Remember a stored prediction. A bare predict only prints the workflow and stores nothing. @param {Map<string, { reviewed: boolean }>} predictions */
export function storePrediction(predictions, bubbleNumber, title) {
  if (title) predictions.set(bubbleNumber ?? 'active', { reviewed: false });
}

/** The human wrote again: every stored prediction is reviewed now. */
export function reviewPredictions(predictions) {
  for (const prediction of predictions.values()) prediction.reviewed = true;
}

/** F1: `predict N <title>` stores a prediction for fog N. */
export function onPredict(walk, command, args) {
  const { bubbleNumber, title } = readFill(args);
  storePrediction(walk.predictions, bubbleNumber, title);
}

/** F1: `fill 3 <title>` needs the human's answer for 3; a fill of the active bubble needs any open answer.
 *  A bare fill accepts the stored prediction, which needs the human's reply after it was stored. */
export function onFill(walk, command, args) {
  const { bubbleNumber, title } = readFill(args);
  const predicted = predictionFor(bubbleNumber, walk.predictions);
  if (predicted !== undefined) {
    const prediction = walk.predictions.get(predicted);
    walk.predictions.delete(predicted); // a bare fill uses it up, and a title replaces it
    if (!title && !prediction.reviewed) {
      walk.marks.push(failure('F1', `accepted the prediction for fog ${predicted} without the human's reply`));
    }
    if (!title) return;
  }
  const answered = answerFor(bubbleNumber, walk.answeredFogs);
  if (answered === undefined || !walk.answeredFogs.has(answered)) {
    const filled = bubbleNumber === null ? title : `${bubbleNumber} ${title}`;
    walk.marks.push(failure('F1', `fill "${filled}" without the human's content for that bubble`));
  }
  walk.answeredFogs.delete(answered);
}

