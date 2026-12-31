// Move a range from the current track to the end of another track with move --to.

import * as lib from '../../index.js';
import {saveTransfer} from '../../journaler/transfer.js';
import type {Ctx} from '../args.js';
import {closedError, namedTrack, type LoadedTrack} from '../../tracks/active-track.js';
import {printMessage, printTrack, printTrackLine, type TrackSnapshot} from '../print.js';
import {ExtensionMessageService} from "../../extensions/message-service.js";
import {MessageService} from "../../message-protocol/index.js";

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

export function moveBetweenTracks({dir, source, before, spec, targetName, force, renderOpts, registry}: Transfer): number {
    const target = namedTrack(dir, targetName);
    if (target.name.toLowerCase() === source.name.toLowerCase()) {
        throw new Error(`"${target.name}" is the current track — use: move N to M`);
    }
    if (target.track.closed) {
        throw closedError(target.name);
    }
    if (source.track.closed) {
        throw closedError(source.name);
    }

    const result = lib.ops.moveTo(source.track, spec, target.track, target.name, source.name);
    registry.onMoveTo(result, (nextSource, nextTarget, results) => {
        // A malformed target can fail to render. Check it before writing either file.
        const targetLine = lib.render(nextTarget, renderOpts);
        const messages = new ExtensionMessageService(new MessageService());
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
