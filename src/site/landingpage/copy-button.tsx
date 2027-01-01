// The Copy button of an install command. main.tsx puts one into every command box (.copy in index.html), so a browser
// that runs no script shows the commands without a dead button.
import { useEffect, useState } from 'react';

type CopyResult = 'Copied' | 'Selected';

const RESET_AFTER_MS = 2000;


/** The command as it is typed: without the prompt sign, which only decorates it. */
function commandText(command: HTMLElement): string {
  const typed = command.cloneNode(true) as HTMLElement;
  typed.querySelectorAll('[aria-hidden="true"]').forEach((decoration) => decoration.remove());
  return (typed.textContent ?? '').trim();
}

/** Copy the command. If the clipboard refuses, select it instead, ready for Ctrl+C. */
async function copyCommand(command: HTMLElement): Promise<CopyResult> {
  try {
    await navigator.clipboard.writeText(commandText(command));
    return 'Copied';
  } catch {
    getSelection()?.selectAllChildren(command);
    return 'Selected';
  }
}

/** Copy the command element's text without decorative prompts, falling back to selecting the command. */
export function CopyButton({ command }: { command: HTMLElement }) {
  // An object, so that a second click is a new state too and starts the two seconds again.
  const [result, setResult] = useState<{ label: CopyResult } | null>(null);

  useEffect(() => {
    if (!result) {
      return;
    }
    const reset = setTimeout(() => setResult(null), RESET_AFTER_MS);
    return () => clearTimeout(reset);
  }, [result]);

  return (
    <button
      type="button"
      className="copy-button"
      aria-live="polite" // a screen reader hears that it worked
      onClick={async () => setResult({ label: await copyCommand(command) })}
    >
      {result?.label ?? 'Copy'}
    </button>
  );
}
