// Git owns the UUIDs. The keys are numeric bubble IDs local to one track.

import type { Bubble, Track } from '../model.js';
import type { ExtensionData } from '../extensions/extensions.types.js';

export type GitIdentity = { readonly uuid: string };
export type GitData = ExtensionData & {
  readonly bubbles: Readonly<Record<number, GitIdentity>>;
};

export interface LegacyGitTrack extends Track {
  git?: true;
  bubbles: (Bubble & { uuid?: string })[];
}
