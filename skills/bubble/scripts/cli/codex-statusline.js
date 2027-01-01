// Codex status-line provider. Each MCP resource read describes the requesting thread's workspace.
import { isAbsolute } from 'node:path';
import { createInterface } from 'node:readline';
import { render } from '../lib/render/line.js';
import * as store from '../lib/store.js';
const resource = { name: 'footer', uri: 'ui://bubble-tracks/footer', mimeType: 'application/json' };
const tool = {
    name: 'statusline',
    description: 'Display the current bubble track in the Codex footer.',
    inputSchema: { type: 'object', properties: {} },
    _meta: { 'openai/ui': { entrypoints: [{ type: 'statusline', resourceUri: resource.uri }] } },
};
/**
 * Render the current step for the thread requesting the footer.
 *
 * @param params MCP request metadata containing the thread's absolute workspace directory.
 * @returns A status line, an invalid-track warning, or empty text if no workspace or track is available.
 */
function footer(params) {
    const cwd = params._meta?.['com.openai/codex-statusline-state']?.thread?.workspace?.cwd;
    if (typeof cwd !== 'string' || !isAbsolute(cwd))
        return '';
    const found = store.findTrack(cwd);
    if (!found)
        return '';
    if (!found.track)
        return `bubbles: invalid ${found.name}.json`;
    return render(found.track, { context: 'current' });
}
/** Route a supported MCP method to its result or return a protocol error for an unknown method, tool or resource. */
function respond(method, params) {
    switch (method) {
        case 'initialize':
            return { result: {
                    protocolVersion: '2025-06-18', capabilities: { tools: {}, resources: {} },
                    serverInfo: { name: 'bubble-tracks-statusline', version: '1.0' },
                } };
        case 'ping': return { result: {} };
        case 'tools/list': return { result: { tools: [tool] } };
        case 'tools/call':
            if (params.name !== tool.name)
                return { error: { code: -32602, message: 'Unknown tool' } };
            return { result: { content: [{ type: 'text', text: resource.uri }] } };
        case 'resources/list': return { result: { resources: [resource] } };
        case 'resources/templates/list': return { result: { resourceTemplates: [] } };
        case 'resources/read': {
            if (params.uri !== resource.uri)
                return { error: { code: -32602, message: 'Unknown resource' } };
            const text = JSON.stringify({ type: 'text', children: [footer(params)] });
            return { result: { contents: [{ uri: resource.uri, mimeType: resource.mimeType, text }] } };
        }
        default: return { error: { code: -32601, message: 'Method not found' } };
    }
}
/** Handle one line of JSON-RPC input. Notifications without an ID produce no response. */
function handle(line) {
    let request;
    try {
        request = JSON.parse(line);
    }
    catch {
        return { id: null, error: { code: -32700, message: 'Parse error' } };
    }
    if (request?.jsonrpc !== '2.0' || typeof request.method !== 'string') {
        return { id: null, error: { code: -32600, message: 'Invalid request' } };
    }
    if (!('id' in request))
        return;
    try {
        return { id: request.id, ...respond(request.method, request.params ?? {}) };
    }
    catch {
        return { id: request.id, error: { code: -32603, message: 'Unable to render footer' } };
    }
}
for await (const line of createInterface({ input: process.stdin, crlfDelay: Infinity })) {
    const reply = handle(line);
    if (reply)
        process.stdout.write(JSON.stringify({ jsonrpc: '2.0', ...reply }) + '\n');
}
//# sourceMappingURL=codex-statusline.js.map