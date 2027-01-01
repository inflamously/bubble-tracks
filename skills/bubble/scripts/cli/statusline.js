// Claude Code status line: renders the bubble track for the current workspace.
// settings.json: { "statusLine": { "type": "command", "command": "node \"<abs>/statusline.js\"" } }
import * as lib from '../lib/index.js';
import * as store from '../lib/store.js';
import { readStdinJson, resolveRoot } from '../lib/hooks/index.js';
/** Read the workspace from stdin and return the track with its guard count, or empty text when absent. */
async function main() {
    const input = await readStdinJson();
    const found = store.findTrack(resolveRoot(input));
    if (!found)
        return '';
    if (!found.track)
        return `bubbles: invalid ${found.name}.json`;
    const opts = {
        ...(process.argv.includes('--ascii') && { ascii: true }),
        color: !process.argv.includes('--no-color'),
    };
    return lib.render(found.track, opts) + lib.renderGuardCount(found.track, opts);
}
main()
    .then((line) => process.stdout.write(line + '\n'))
    .catch(() => process.stdout.write('\n'));
//# sourceMappingURL=statusline.js.map