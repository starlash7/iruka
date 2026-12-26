import tracks from './storyMusic.json' with { type: 'json' };
import { storyName } from './storyArt.ts';

export interface StoryMusic {
  url: string;
  title: string;
  author: string;
  source: string;
}
/** The song of one of our banner stories, or null. An English edition plays the song of its story. */
export function storyMusic(coverUrl?: string | null): StoryMusic | null {
  const name = storyName(coverUrl);
  if (!name || !Object.hasOwn(tracks, name)) return null;
  const { title, author, source } = tracks[name as keyof typeof tracks];
  return { url: `/bgm/${name}.m4a`, title, author, source };
}
