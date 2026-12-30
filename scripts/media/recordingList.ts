import { readdir, readFile } from 'node:fs/promises';
import { spokenLines } from '../../src/features/media/storyMedia.ts';
import { storiesRoot } from '../seed/stories.ts';
const works = storiesRoot;
export interface Recording {
  id: string;
  work: string;
  speaker: string;
  direction: string;
  text: string;
}
/** Every line of every opening scene. Endings are left out: recordings are public files and would give them away. */
export async function recordingList(): Promise<Recording[]> {
  const list: Recording[] = [];
  for (const slug of (await readdir(works)).sort()) {
    const work = JSON.parse(await readFile(new URL(`${slug}/work.json`, works), 'utf8'));
    const { characters = [], openings = [] } = work.publicSnapshot as {
      characters?: Array<{ id: string; name: string }>;
      openings?: Array<{ firstMessage: string }>;
    };
    const styles = (work.privateConfig.characterSettings ?? []) as Array<{
      characterId: string;
      speechStyle?: string;
    }>;
    // A scene that names the reader is different for everyone, so it cannot be recorded in advance.
    for (const { firstMessage } of openings)
      if (!firstMessage.includes('{{'))
        for (const line of spokenLines(firstMessage)) {
          const id = characters.find((character) => character.name === line.speaker)?.id;
          list.push({
            id: line.id,
            work: slug,
            speaker: line.speaker ?? '해설',
            direction: styles.find((style) => style.characterId === id)?.speechStyle ?? '',
            text: line.text,
          });
        }
  }
  return list;
}
