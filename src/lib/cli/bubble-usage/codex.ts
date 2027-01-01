// Bubble usage in Codex CLI: each chat is logged, one JSON object a line, in
// <codex home>/sessions/<year>/<month>/<day>/rollout-<time>-<thread id>.jsonl. A chat that was rolled back
// gets a newer file, whose name goes on with _<rollout id>. The format is taken from Codex's source.

import * as fs from 'node:fs';
import * as path from 'node:path';
import { BubbleUsageSource } from './source.js';

interface CodexLogEntry {
  type?: string;
  payload?: {
    type?: string;
    usage?: { total_tokens?: number };
    /** `info` is null when the entry only reports rate limits. */
    info?: { last_token_usage?: { total_tokens?: number } } | null;
  };
}

/** A folder's year, month or day folders, newest first. */
function dateFolders(folder: string): string[] {
  return fs.readdirSync(folder).filter((name) => /^\d+$/.test(name)).sort().reverse().map((name) => path.join(folder, name));
}

/** Read context usage from the latest rollout for the current Codex thread. */
export class CodexUsageSource extends BubbleUsageSource<CodexLogEntry> {
  readonly bubbleCommand = '$bubble';
  protected readonly chatIdVariable = 'CODEX_THREAD_ID';

  protected findLog(chatId: string): string | undefined {
    const isChatLog = new RegExp(`^rollout-.*-${chatId}(_.*)?\\.jsonl$`);
    for (const year of dateFolders(path.join(this.agentFolder(process.env.CODEX_HOME, '.codex'), 'sessions')))
      for (const month of dateFolders(year))
        for (const day of dateFolders(month)) {
          const newest = fs.readdirSync(day).filter((name) => isChatLog.test(name)).sort().pop();
          if (newest) return path.join(day, newest);
        }
    return undefined;
  }

  protected tokensAt(entry: CodexLogEntry): number | 'reset' | undefined {
    // Codex counts the chat again after it compacts, so an older count is only wrong until that entry is written.
    if (entry.type === 'compacted') return 'reset';
    // Codex can record usage while this tool runs and emit token_count only after it finishes.
    if (entry.type === 'token_usage_record') return entry.payload?.usage?.total_tokens;
    return entry.type === 'event_msg' && entry.payload?.type === 'token_count' ? entry.payload.info?.last_token_usage?.total_tokens : undefined;
  }
}
