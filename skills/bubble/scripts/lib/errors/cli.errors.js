// Errors for options, missing arguments and command dispatch.
export const ErrorsCli = {
    ERROR_OPTION_UNKNOWN: (name) => `unknown option "${name}" — try: help (text starting with - goes after --)`,
    ERROR_OPTION_VALUE_MISSING: (name, modes) => {
        if (name === '--to')
            return '--to needs a track name';
        if (name === '--ownership')
            return `--ownership needs a mode: ${modes.join(', ')}`;
        return `${name} needs a value`;
    },
    ERROR_OPTION_REPEATED: (name) => `${name} given twice — give it once (text starting with - goes after --)`,
    ERROR_OPTION_IN_TEXT: (name) => `${name} splits the text — put options after it (text starting with - goes after --)`,
    ERROR_USAGE: (usage) => `usage: ${usage}`,
    ERROR_OWNERSHIP_UNSUPPORTED: '--ownership works only with switch, create and init',
    ERROR_DRAFT_UNSUPPORTED: '--draft works only with create — approve turns a draft into a track',
    ERROR_COMMIT_UNSUPPORTED: '--commit works only with done',
    ERROR_COMMAND_AFTER_RECOVERY: (recovered, cmd) => `${recovered} — skipped "${cmd}". Run show to check bubble numbers first.`,
    ERROR_HOME_MISSING: 'no home folder',
};
