import type { generateOutput } from '../generate.ts';
import { dropPlanning } from './postprocess.ts';
import type { EpisodeTurn } from './replyDirection.ts';

type Draft = Awaited<ReturnType<typeof generateOutput>>;

/** Between stages 2 and 3 the model writes the scene. A reply that holds no scene is asked for once more. */
export async function write(ask: () => Promise<Draft>, episode: EpisodeTurn | null) {
  const draft = await ask();
  // Without its closing line, the last reply of a story is mostly the model explaining why it will not write it. Nobody can answer that.
  const lastOfStory = episode?.finale && episode.left === 0;
  if (lastOfStory && !draft.text.includes(`{{episode:${episode.id}}}`)) return ask();
  const onlyPlans = draft.text.trim() && !dropPlanning(draft.text).trim();
  return onlyPlans ? ask() : draft;
}
