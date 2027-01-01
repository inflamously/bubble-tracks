// Move a range from the current track to the end of another track with move --to.

import * as lib from '../../index.js';
import {saveTransfer} from '../../journaler/transfer.js';
import type {Ctx} from '../args.js';
import {namedTrack, type LoadedTrack} from '../../tracks/active-track.js';
import {throwIfTrackClosed} from '../../tracks/utils.js';
import {printMessage, printTrack, printTrackLine, type TrackSnapshot} from '../print.js';
import {ExtensionMessageService} from "../../extensions/message-service.js";
import {MessageWriterService} from "../../message-protocol/index.js";
import { ErrorsTransfer } from '../../errors/transfer.errors.js';

interface Transfer {
    dir: string;
    source: LoadedTrack;
    before?: TrackSnapshot;
    spec: string;
    targetName: string;
    force?: boolean;
    renderOpts: lib.RenderOpts;
    registry: Ctx['registry'];
}

/**
 * Run `move --to`, apply extension updates and save both tracks with a recovery journal.
 *
 * @param transfer Source snapshot, one-based `spec` (N or N:M), existing target name and CLI context.
 *   `force` confirms loss of Git UUIDs when moving to a track without Git enabled.
 * @returns 0 after printing both results. The source stays current.
 */
export function moveBetweenTracks({dir, source, before, spec, targetName, force, renderOpts, registry}: Transfer): number {
    const target = namedTrack(dir, targetName);
    if (target.name.toLowerCase() === source.name.toLowerCase()) {
        MessageWriterService.throwError(ErrorsTransfer.ERROR_SAME_TRACK(target.name));
    }
    throwIfTrackClosed(target);
    throwIfTrackClosed(source);

    const result = lib.ops.moveTo(source.track, spec, target.track, target.name, source.name);
    registry.onMoveTo(result, (nextSource, nextTarget, results) => {
        // A malformed target can fail to render. Check it before writing either file.
        const targetLine = lib.render(nextTarget, renderOpts);
        const messages = new ExtensionMessageService(new MessageWriterService());
        messages.writeExtensionResults(results);

        saveTransfer(source.bubblesDir, {
            source: {name: source.name, before: source.contents, after: nextSource},
            target: {name: target.name, before: target.contents, after: nextTarget},
        });

        printMessage(result.message, messages.render());
        printTrackLine(targetLine, 'standalone');
        printTrack(source.file, nextSource, renderOpts, false, before);
    }, {force});
    return 0;
}
