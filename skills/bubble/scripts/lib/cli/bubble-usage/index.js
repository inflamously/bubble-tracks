// Bubble usage: the line review and done print once the running chat holds too many tokens. It works with
// any agent that has a source here; without one, or when the size can't be read, nothing is printed. To
// support another agent, extend BubbleUsageSource in a file of its own and add it to BUBBLE_USAGE_SOURCES.
import { ClaudeUsageSource } from './claude.js';
import { CodexUsageSource } from './codex.js';
/** Codex first: started from a Claude Code chat it also sees that chat's id, and its own is the right one. */
const BUBBLE_USAGE_SOURCES = [new CodexUsageSource(), new ClaudeUsageSource()];
/** Past this many tokens a fresh chat pays off (measured in Claude Code: results-context-size.md). */
const BUBBLE_USAGE_LIMIT = 120_000;
/**
 * Suggest resuming in a fresh chat after the current context passes the token limit.
 *
 * @param trackName Current track name to include in the resume command.
 * @param stop Calling workflow. Only review can suggest compacting before more work on this bubble.
 * @returns Guidance for the agent, or `undefined` for unknown usage or usage within the limit.
 */
export function bubbleUsageWarning(trackName, stop) {
    for (const source of BUBBLE_USAGE_SOURCES) {
        const tokens = source.readTokens();
        if (!tokens)
            continue; // not this agent, or its log doesn't say
        if (tokens <= BUBBLE_USAGE_LIMIT)
            return undefined;
        const where = stop === 'review' ? 'below the review' : 'with the track line';
        const unfinished = stop === 'review' ? ' If this step needs more work first, `/compact` fits better.' : '';
        return (`⚠ heavy chat — save what only this chat knows (handoff <note>), then tell the human in one line, ${where}: ` +
            `"This chat holds ${Math.round(tokens / 1000)}k tokens. Run \`/clear\`, then \`${source.bubbleCommand} switch ${trackName}\`.${unfinished}"`);
    }
    return undefined;
}
//# sourceMappingURL=index.js.map