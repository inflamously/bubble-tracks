// The base class of every bubble usage source: one agent's way to say how many tokens the running chat
// holds. It reads the end of the chat's log; a subclass knows where that log is and what its entries mean.

import * as fs from 'node:fs';
import * as path from 'node:path';
import { ErrorsCli } from '../../errors/cli.errors.js';
import { MessageWriterService } from '../../message-protocol/index.js';

/** How much of the log's end is read: the last answer is near it, and a log can be many megabytes. */
const LOG_TAIL_BYTES = 1024 * 1024;

/** A chat id as the agents write it. Anything else never becomes part of a path. */
const CHAT_ID_RE = /^[A-Za-z0-9-]+$/;

/** All of node:fs: the demo's disk lacks the calls that read part of a file, and never gets to them (no chat there). */
const nodeFs: typeof fs = fs;

/** The last LOG_TAIL_BYTES of a log as lines; the first one may be cut. */
function readLogTail(file: string): string[] {
  const handle = nodeFs.openSync(file, 'r');
  try {
    const { size } = nodeFs.fstatSync(handle);
    const buffer = Buffer.alloc(Math.min(size, LOG_TAIL_BYTES));
    const bytesRead = nodeFs.readSync(handle, buffer, 0, buffer.length, size - buffer.length);
    return buffer.toString('utf8', 0, bytesRead).split('\n');
  } finally {
    nodeFs.closeSync(handle);
  }
}

/** One log line's JSON, or undefined when it is empty, cut or still being written. */
function parseLogLine(line: string): unknown {
  try {
    return JSON.parse(line) ?? undefined;
  } catch {
    return undefined;
  }
}

/** Read the latest usable context count from an agent's log, stopping at a compaction boundary. */
export abstract class BubbleUsageSource<LogEntry> {
  /** How the human calls the skill in this agent: /bubble or $bubble. */
  abstract readonly bubbleCommand: string;

  /** The environment variable in which the agent names the running chat. */
  protected abstract readonly chatIdVariable: string;

  /** The log of chat `chatId`, or undefined when it isn't there. */
  protected abstract findLog(chatId: string): string | undefined;

  /** The tokens the chat held at this entry; 'reset' when it was compacted there; undefined when the entry doesn't say. */
  protected abstract tokensAt(entry: LogEntry): number | 'reset' | undefined;

  /** The tokens the running chat holds, or undefined when this source can't say. Never throws: it is only advice. */
  readTokens(): number | undefined {
    try {
      const chatId = process.env[this.chatIdVariable];
      const log = chatId && CHAT_ID_RE.test(chatId) ? this.findLog(chatId) : undefined;
      if (!log) return undefined;
      for (const line of readLogTail(log).reverse()) {
        const entry = parseLogLine(line);
        const tokens = entry ? this.tokensAt(entry as LogEntry) : undefined;
        if (tokens === 'reset') return undefined; // compacted since the last count: the older ones are no longer true
        if (tokens) return tokens; // an answer that failed can be logged with zeros
      }
    } catch {
      // no log folder, or a log this user can't read
    }
    return undefined;
  }

  /** The agent's own folder: `override` if set, else `name` in the user's home. */
  protected agentFolder(override: string | undefined, name: string): string {
    if (override) return override;
    const home = process.env.HOME || process.env.USERPROFILE;
    if (!home) {
      MessageWriterService.throwError(ErrorsCli.ERROR_HOME_MISSING); // readTokens takes it as "can't say"
    }
    return path.join(home, name);
  }
}
