// Only one local CLI process may publish, finish or remove a transfer journal at a time.
import * as fs from 'node:fs';
import * as path from 'node:path';
const CLAIM = /^transfer\.(\d+)\.\d+\.lock$/;
/** Signal zero checks whether the process still exists without sending it a signal. */
function isRunning(pid) {
    try {
        process.kill(pid, 0);
        return true;
    }
    catch (error) {
        return error.code !== 'ESRCH';
    }
}
/** Claim first, then check for peers. Simultaneous contenders can both back off. */
export function withTransferLock(dir, run) {
    const claim = `transfer.${process.pid}.${Date.now()}.lock`;
    const file = path.join(dir, claim);
    fs.writeFileSync(file, '', { flag: 'wx' });
    try {
        for (const entry of fs.readdirSync(dir)) {
            const match = CLAIM.exec(entry);
            if (!match || entry === claim) {
                continue;
            }
            const pid = Number(match[1]);
            if (pid !== process.pid && isRunning(pid)) {
                throw new Error('another transfer is in progress — retry when it finishes');
            }
            fs.unlinkSync(path.join(dir, entry));
        }
        return run();
    }
    finally {
        fs.unlinkSync(file);
    }
}
