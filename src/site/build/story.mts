import type { Scene } from '../terminal/story.mjs';

/**
 * Parse the demo script into scenes for playback.
 *
 * @param md Contents of `demo/story.md`. A level-two heading starts a scene, with an optional numeric prefix.
 *   Fenced lines become commands, `> who: text` becomes dialogue, and other paragraphs become notes.
 * @returns Scenes in source order with steps and notes kept separately.
 */
export function parseStory(md: string): Scene[] {
  const scenes: Scene[] = [];
  let inCode = false;
  let paragraph: string[] = [];
  const unquote = (s: string) => s.replace(/`/g, '');
  const endParagraph = () => {
    const scene = scenes.at(-1);
    if (paragraph.length && scene) scene.notes.push(unquote(paragraph.join(' ')));
    paragraph = [];
  };

  for (const raw of md.split('\n')) {
    const line = raw.trimEnd();
    const scene = scenes.at(-1);
    if (line.startsWith('```')) {
      endParagraph();
      inCode = !inCode;
      continue;
    }
    if (inCode) {
      if (line.trim() && scene) scene.steps.push({ kind: 'run', line: line.trim() });
      continue;
    }
    const heading = /^## (?:\d+\.\s*)?(.+)$/.exec(line);
    const say = /^> (\w+): (.+)$/.exec(line);
    if (heading) {
      endParagraph();
      scenes.push({ title: heading[1], notes: [], steps: [] });
    } else if (say) {
      endParagraph();
      scene?.steps.push({ kind: 'say', who: say[1], text: unquote(say[2]) });
    } else if (!line.trim() || line.startsWith('#')) endParagraph();
    else paragraph.push(line.trim());
  }
  endParagraph();
  return scenes;
}
