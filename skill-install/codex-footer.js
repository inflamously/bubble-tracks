// Let Codex update its own user config so existing TOML settings survive the install.
import { spawn } from 'node:child_process';
import { createInterface } from 'node:readline';
import { log } from './io.js';
const server = 'bubble-tracks-statusline';
const feature = 'tui_extensions_statusline';
/**
 * Configure the Codex footer through the app server's user settings.
 *
 * @param script Path to the installed `codex-statusline.js` entry point to launch with Node.
 * @param dryRun Report the proposed change without starting Codex or modifying settings.
 */
export async function installCodexFooter(script, dryRun) {
    if (dryRun)
        return log('  ~ would enable the bubble footer in the Codex user config');
    const edits = [
        { keyPath: `features.${feature}`, value: true },
        { keyPath: `mcp_servers.${server}.command`, value: process.execPath },
        { keyPath: `mcp_servers.${server}.args`, value: [script] },
        { keyPath: 'tui.status_line_provider', value: { server, tool: 'statusline' } },
    ].map(edit => ({ ...edit, mergeStrategy: 'replace' }));
    const child = spawn('codex', ['app-server', '--stdio'], { stdio: ['pipe', 'pipe', 'inherit'], timeout: 30000 });
    const lines = createInterface({ input: child.stdout });
    // Propagate startup and pipe failures through the response stream as well.
    child.on('error', error => child.stdout.destroy(error));
    child.stdin.on('error', error => child.stdout.destroy(error));
    function send(id, method, params) {
        child.stdin.write(JSON.stringify({ id, method, params }) + '\n');
    }
    try {
        send(1, 'initialize', { clientInfo: { name: 'bubble-tracks', version: '1' } });
        for await (const line of lines) {
            const reply = JSON.parse(line);
            if (reply.error)
                throw new Error(reply.error.message);
            if (reply.id === 1)
                send(2, 'config/batchWrite', { edits });
            if (reply.id === 2) {
                if (reply.result?.status !== 'ok')
                    throw new Error('Codex could not apply the footer settings');
                log(`  ~ enabled Codex footer in ${reply.result.filePath}`);
                return;
            }
        }
        throw new Error('Codex closed before confirming the footer settings');
    }
    finally {
        lines.close();
        child.stdin.end();
        child.kill();
    }
}
