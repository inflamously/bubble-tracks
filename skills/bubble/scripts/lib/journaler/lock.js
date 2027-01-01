// One local writer per workspace. A scoped lock covers every file in an operation.
var _a;
import * as fs from 'node:fs';
import * as path from 'node:path';
import { ErrorsLock } from '../errors/lock.errors.js';
import { MessageWriterService } from '../message-protocol/index.js';
const CLAIM_REGEX = /^transfer\.(?<pid>\d+)\.\d+\.lock$/;
const WAIT_MS = 1_000;
const RETRY_MS = 20;
// esbuild uses this fallback in browsers without native explicit resource management.
const DISPOSE = Symbol.dispose ?? Symbol.for('Symbol.dispose');
/** Path of the pending cross-track move journal under the given `.bubble-tracks` directory. */
export function journalPath(dir) {
    return path.join(dir, '.private', 'transfer.json');
}
/** Path of the pending Git checkpoint journal under the given `.bubble-tracks` directory. */
export function checkpointPath(dir) {
    return path.join(dir, '.private', 'checkpoint.json');
}
/** Use with a using declaration. Linked writes borrow the same instance. */
export class WorkspaceLock {
    #dir;
    #claim;
    #held = false;
    constructor(dir) {
        this.#dir = path.resolve(dir);
        this.#claim = path.join(this.#dir, '.private', `transfer.${process.pid}.${Date.now()}.lock`);
    }
    /** Signal zero checks whether the process still exists without sending it a signal. */
    static #isRunning(pid) {
        try {
            process.kill(pid, 0);
            return true;
        }
        catch (error) {
            return error.code !== 'ESRCH';
        }
    }
    static #hasOtherWriter(claim) {
        const privateDir = path.dirname(claim);
        const ownName = path.basename(claim);
        for (const entry of fs.readdirSync(privateDir)) {
            const pid = CLAIM_REGEX.exec(entry)?.groups?.pid;
            if (pid === undefined || entry === ownName) {
                continue;
            }
            if (_a.#isRunning(Number(pid))) {
                return true;
            }
            try {
                fs.unlinkSync(path.join(privateDir, entry));
            }
            catch (error) {
                // The peer can remove its claim between the directory scan and the PID check.
                if (error.code !== 'ENOENT') {
                    throw error;
                }
            }
        }
        return false;
    }
    /**
     * Wait up to one second to acquire the exclusive workspace writer lock.
     *
     * @param dir Path to the workspace's `.bubble-tracks` directory.
     * @param options Set `recovery` only when handling an existing transfer or checkpoint journal.
     * @returns A scoped lock. Declare it with `using` so errors also release the claim.
     */
    static acquire(dir, { recovery = false } = {}) {
        const lock = new _a(dir);
        fs.mkdirSync(path.dirname(lock.#claim), { recursive: true });
        const deadline = performance.now() + WAIT_MS;
        while (!lock.#tryAcquire(recovery)) {
            const remaining = deadline - performance.now();
            if (remaining <= 0) {
                MessageWriterService.throwError(ErrorsLock.ERROR_LOCK_TIMEOUT);
            }
            // Only a competing local process needs a synchronous wait. The demo runs one command at a time.
            Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, Math.min(RETRY_MS, remaining));
        }
        return lock;
    }
    /** Publish before checking for peers. Drop our claim before waiting so both writers can make progress. */
    #tryAcquire(recovery) {
        fs.writeFileSync(this.#claim, '', { flag: 'wx' });
        try {
            if (_a.#hasOtherWriter(this.#claim)) {
                return false;
            }
            if (!recovery && fs.existsSync(journalPath(this.#dir))) {
                MessageWriterService.throwError(ErrorsLock.ERROR_TRANSFER_PENDING);
            }
            if (!recovery && fs.existsSync(checkpointPath(this.#dir))) {
                MessageWriterService.throwError(ErrorsLock.ERROR_CHECKPOINT_PENDING);
            }
            this.#held = true;
            return true;
        }
        finally {
            if (!this.#held) {
                fs.unlinkSync(this.#claim);
            }
        }
    }
    /** Throw unless the lock is live and covers the direct parent directory of `file`. */
    assertHeld(file) {
        if (!this.#held || path.dirname(path.resolve(file)) !== this.#dir) {
            MessageWriterService.throwError(ErrorsLock.ERROR_LOCK_MISSING(file));
        }
    }
    /** Remove this writer's claim. Releasing an already released lock has no effect. */
    release() {
        if (this.#held) {
            fs.unlinkSync(this.#claim);
            this.#held = false;
        }
    }
    [DISPOSE]() {
        this.release();
    }
}
_a = WorkspaceLock;
