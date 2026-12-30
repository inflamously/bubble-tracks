// Git owns the UUIDs indexed by local bubble ID and the optional track branch.

import type { Bubble, Track } from '../../model.js';
import type { ExtensionData } from '../extensions.types.js';

export type GitIdentity = {
  readonly uuid: string;
  readonly commit?: string;
};
export type TrackBranch = {
  readonly name: string;
  readonly base: string;
  readonly baseCommit: string;
};

export type GitData = ExtensionData & {
  readonly bubbles: Readonly<Record<number, GitIdentity>>;
  readonly branch?: TrackBranch;
};

export interface LegacyGitTrack extends Track {
  git?: true;
  bubbles: (Bubble & { uuid?: string })[];
}
