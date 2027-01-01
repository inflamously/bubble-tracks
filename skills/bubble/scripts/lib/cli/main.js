// The bubble CLI as a function, so one process (node, via cli/bubble.ts) or many (the demo site's
// in-memory machine, once per command) can run it. It talks to the world only through
// node:fs, node:path, node:util, node:crypto, node:zlib, node:child_process, process and console.
import * as path from 'node:path';
import { HELP, parseArgs } from './args.js';
import { runTrackCommand } from './tracks.js';
import { runBubbleCommand } from './bubbles.js';
import { runAbilityCommand } from './abilities.js';
import { runResearchCommand } from './research.js';
import { runPredictCommand } from './predict.js';
import { runVerifyCommand } from './verify.js';
import { runReviewCommand } from './review.js';
import { ExtensionRegistry } from '../extensions/index.js';
import { BUILTIN_EXTENSIONS } from '../extensions/builtins.js';
import { recoverTransfer } from '../journaler/transfer.js';
import { recoverCheckpoint } from '../journaler/checkpoint.js';
import * as store from '../store.js';
import { ErrorsCli } from '../errors/cli.errors.js';
import { MessageWriterService } from '../message-protocol/index.js';
/** Commands that take --ownership <mode>: they set who does the bubbles' work on the track. */
const OWNERSHIP_COMMANDS = ['switch', 'create', 'init'];
const registry = new ExtensionRegistry(BUILTIN_EXTENSIONS);
function main() {
    const { cmd, args, opts } = parseArgs(process.argv.slice(2));
    if (!cmd || opts.help || cmd === 'help') {
        console.log(HELP);
        return 0;
    }
    if (opts.ownership !== undefined && !OWNERSHIP_COMMANDS.includes(cmd)) {
        MessageWriterService.throwError(ErrorsCli.ERROR_OWNERSHIP_UNSUPPORTED);
    }
    if (opts.draft && cmd !== 'create') {
        MessageWriterService.throwError(ErrorsCli.ERROR_DRAFT_UNSUPPORTED);
    }
    if (opts.commit && cmd !== 'done') {
        MessageWriterService.throwError(ErrorsCli.ERROR_COMMIT_UNSUPPORTED);
    }
    // Color only for a human at a terminal (or BUBBLES_COLOR=1); agents reading the output get plain text.
    const color = process.env.BUBBLES_COLOR === '1' || (process.env.BUBBLES_COLOR !== '0' && process.stdout.isTTY);
    const ctx = {
        dir: path.resolve(opts.dir || process.cwd()),
        opts,
        renderOpts: { ...(opts.ascii && { ascii: true }), color },
        registry,
    };
    const bubblesDir = store.findBubblesDir(ctx.dir);
    const recovered = bubblesDir && recoverTransfer(bubblesDir);
    if (recovered) {
        // A retried move could now address a different bubble.
        if (!['show', 'status', 'tracks'].includes(cmd)) {
            MessageWriterService.throwError(ErrorsCli.ERROR_COMMAND_AFTER_RECOVERY(recovered, cmd));
        }
        console.log(recovered);
    }
    if (bubblesDir && opts.commit) {
        const checkpoint = recoverCheckpoint(bubblesDir);
        if (checkpoint) {
            console.log(checkpoint);
            console.log('Skipped the repeated done — run show to check the active bubble.');
            return 0;
        }
    }
    return runTrackCommand(cmd, args, ctx) ??
        runAbilityCommand(cmd, args, ctx) ??
        runResearchCommand(cmd, args, ctx) ??
        runPredictCommand(cmd, args, ctx) ??
        runVerifyCommand(cmd, args, ctx) ??
        runReviewCommand(cmd, args, ctx) ??
        runBubbleCommand(cmd, args, ctx);
}
/** One `bubble …` invocation: reads process.argv, prints, and sets process.exitCode. */
export function run() {
    try {
        process.exitCode = main();
    }
    catch (err) {
        console.error(`bubble: ${err.message}`);
        process.exitCode = 1;
    }
}
