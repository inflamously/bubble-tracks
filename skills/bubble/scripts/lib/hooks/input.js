// The agent's JSON payload on stdin, and the workspace dir it names.
/** Read all of stdin and parse JSON; {} on empty/invalid input. */
export function readStdinJson() {
    return new Promise((resolve) => {
        if (process.stdin.isTTY)
            return resolve({});
        let data = '';
        process.stdin.setEncoding('utf8');
        process.stdin.on('data', (chunk) => (data += chunk));
        process.stdin.on('end', () => {
            try {
                resolve(data.trim() ? JSON.parse(data) : {});
            }
            catch {
                resolve({});
            }
        });
        process.stdin.on('error', () => resolve({}));
    });
}
/**
 * Choose the workspace for a hook or status-line invocation.
 *
 * @param input Agent payload. The workspace project directory takes precedence over its current directory and `cwd`.
 * @returns The first supplied directory, falling back to Gemini or Claude project variables, then the process directory.
 */
export function resolveRoot(input) {
    const ws = (input && input.workspace) || {};
    return (ws.project_dir ||
        ws.current_dir ||
        (input && input.cwd) ||
        process.env.GEMINI_PROJECT_DIR ||
        process.env.CLAUDE_PROJECT_DIR ||
        process.cwd());
}
//# sourceMappingURL=input.js.map