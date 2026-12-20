// Move a range from the current track to the end of another track with move --to.

import * as lib from '../../index.js';
import { closedError, namedTrack, type LoadedTrack } from '../current-track.js';
import { printMessage, printTrack, printTrackLine, type TrackSnapshot } from '../print.js';

interface Transfer {
  dir: string;
  source: LoadedTrack;
  before?: TrackSnapshot;
  spec: string;
  targetName: string;
  renderOpts: lib.RenderOpts;
}

export function moveBetweenTracks({ dir, source, before, spec, targetName, renderOpts }: Transfer): number {
  const target = namedTrack(dir, targetName);
  if (target.file === source.file) throw new Error(`"${target.name}" is the current track — use: move N to M`);
  if (target.track.closed) throw closedError(target.name);

  const message = lib.moveTo(source.track, spec, target.track, target.name, source.name);
  // A malformed target can fail to render. Check it before writing either file.
  const targetLine = lib.render(target.track, renderOpts);
  if (source.track.closed) throw closedError(source.name);

  // An interruption between saves can duplicate bubbles but must never lose them.
  lib.saveTrack(target.file, target.track);
  lib.saveTrack(source.file, source.track);

  printMessage(message);
  printTrackLine(targetLine, 'standalone');
  printTrack(source.file, source.track, renderOpts, false, before);
  return 0;
}
