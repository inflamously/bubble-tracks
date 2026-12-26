// The landing page's one script: puts the track card into #track-card, in place of the static markup index.html ships there,
// and a Copy button into every command box of the install section.
import { createRoot } from 'react-dom/client';
import { CopyButton } from './copy-button.js';
import { TrackCard } from './track-card/view.js';

const card = document.getElementById('track-card');
if (card) createRoot(card).render(<TrackCard />);

/** Give every command box its button. The clipboard exists only on https and localhost. */
function addCopyButtons(): void {
  if (!navigator.clipboard) {
    return;
  }
  document.querySelectorAll<HTMLElement>('.copy').forEach((box) => {
    const command = box.querySelector('code');
    if (command) {
      const place = document.createElement('div');
      box.append(place);
      createRoot(place).render(<CopyButton command={command} />);
    }
  });
}

addCopyButtons();
