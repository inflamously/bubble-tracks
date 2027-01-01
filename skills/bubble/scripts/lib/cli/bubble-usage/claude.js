// Bubble usage in Claude Code: each chat is logged, one JSON object a line, in
// <config>/projects/<project>/<session id>.jsonl.
import * as fs from 'node:fs';
import * as path from 'node:path';
import { BubbleUsageSource } from './source.js';
/** Read context usage from the current Claude Code session log. */
export class ClaudeUsageSource extends BubbleUsageSource {
    bubbleCommand = '/bubble';
    chatIdVariable = 'CLAUDE_CODE_SESSION_ID';
    findLog(chatId) {
        const projects = path.join(this.agentFolder(process.env.CLAUDE_CONFIG_DIR, '.claude'), 'projects');
        return fs.readdirSync(projects).map((project) => path.join(projects, project, `${chatId}.jsonl`)).find((file) => fs.existsSync(file));
    }
    tokensAt(entry) {
        if (entry.subtype === 'compact_boundary')
            return 'reset';
        const usage = entry.type === 'assistant' && !entry.isSidechain ? entry.message?.usage : undefined;
        return usage && (usage.input_tokens ?? 0) + (usage.cache_read_input_tokens ?? 0) + (usage.cache_creation_input_tokens ?? 0);
    }
}
//# sourceMappingURL=claude.js.map