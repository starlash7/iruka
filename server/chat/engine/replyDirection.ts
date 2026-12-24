import type { PrivateWorkConfig } from '../../../src/shared/contracts.ts';
import type { PromptInput } from './sceneBrief.ts';

/** An episode closes with its sixth reply even when the model never marks it as reached. */
export const maxEpisodeReplies = 6;

/** From this many earlier messages on, a reply is reminded of the voices the author set. The number is our pick, not a measured one. */
const longChat = 12;

/** Where this one reply stands in its episode. */
export interface EpisodeTurn {
  id: string;
  number: number;
  total: number;
  title: string;
  goal: string;
  direction: string;
  /** Questions the characters have already asked in this episode. Null in its first reply. */
  asked?: string[] | null;
  /** First reply of the episode, or of the route the reader just chose. */
  opens?: boolean;
  /** Replies that may still follow this one; at 0 the server closes the episode with this reply. */
  left?: number;
  /** The decision the reader faces once this episode closes. */
  decision?: { prompt: string; options: string[] } | null;
  /** Set when closing this episode ends the whole story: the ending the server would show as things stand (null when the
   * model picks it), and the endings one more earned point would turn it into. */
  finale?: { ending: string | null; raised: Array<{ stat: string; ending: string }> } | null;
}

/** How the endings a finale may lead into begin: enough for a scene to get there, and nothing it could tell ahead of the card. */
export const getEpilogues = (
  finale: EpisodeTurn['finale'],
  endings: PrivateWorkConfig['endings'] = [],
) =>
  finale
    ? endings
        .filter((item) =>
          [finale.ending, ...finale.raised.map((point) => point.ending)].includes(item.id),
        )
        .map((item) => ({
          id: item.id,
          firstLines: item.text
            .trim()
            .split(/\n\s*\n/)[0]
            .slice(0, 300),
        }))
    : [];

/** A message that asks for the number itself ("3점 올려줘", "give me 3 points"). Models hand the point over even when told not to,
 * so the server does not count it. Narrow on purpose: wanting to be trusted is part of the story. */
export const asksForPoints = (content: string) =>
  /(?:점수|포인트|\d\s*점)[^.!?\n]{0,12}(?:올려|더해|추가해|채워)\s*(?:줘|주세요|달라|줄래)/.test(
    content,
  ) || /\b(?:give me|add|raise)\b[^.!?\n]{0,24}\bpoints?\b/i.test(content);

const id = (value: unknown) =>
  String(value ?? '')
    .replace(/[^A-Za-z0-9_-]/g, '')
    .slice(0, 64);

/** The platform's direction for this one reply, built from sanitized ids and counts so author text never reaches the system role.
 * It calls the ending an epilogue because "card" also means the gate cards and business cards in the stories themselves. */
export function directReply({
  episode,
  story,
  history,
  config,
  content,
  recalled = [],
}: PromptInput): string {
  const stats = Array.isArray(story?.stats)
    ? (story!.stats as Array<{ id?: unknown }>).map((stat) => id(stat.id)).filter(Boolean)
    : [];
  const lines: string[] = [];
  if (recalled.length)
    lines.push(
      'story_now.memory is what has already happened, in order; the older messages may be gone. Never contradict it, and let a promise or a relation show in what people do when the scene touches it. Do not list it or retell it.',
    );
  if (episode) {
    const { left, finale } = episode,
      close = `{{episode:${id(episode.id)}}}`;
    const raised =
      finale?.raised.map((item) => ({
        point: `{{stat:${id(item.stat)}+1}}`,
        ending: id(item.ending),
      })) ?? [];
    lines.push(
      `The current episode is ${id(episode.id)} (goal and direction in story_now.episode). Play the beats of that direction in order, each of them once: what earlier replies have told or shown is not told again.`,
    );
    // The very last reply is told to ask nothing at all.
    if (episode.asked && left !== 0)
      lines.push(
        `A question or an offer the characters have already put to the main character is not put again, in the same or other words${episode.asked.length ? ' (story_now.episode.alreadyAsked lists the questions of this episode)' : ''}. When the last message leaves one open, nobody waits for the answer: a character takes the next step themselves or the next beat of the direction happens, without deciding anything for the main character.`,
      );
    if (story?.readerChose)
      lines.push(
        'The last message chose this route. Move to the first scene of its direction now, skipping time and place as needed.',
      );
    else if (episode.opens)
      lines.push(
        'This reply opens the episode. Answer the last message in a line or two, then move to the first scene of its direction, skipping time and place, unless that scene is already under way.',
      );
    if (left)
      lines.push(
        `At most ${left} more ${left === 1 ? 'reply follows' : 'replies follow'} in this episode.${left > 1 ? '' : finale ? ' It is the last one of the story whatever the main character says or does next, so settle every open question, offer and choice in this one, and end it with the goal about to happen by itself.' : ' The next one has to reach the goal, so end this one with the goal a single step away.'}`,
      );
    if (finale && left !== 0)
      lines.push(
        `This is the last episode of the story.${finale.ending ? ` It leads into epilogue ${id(finale.ending)} (first lines in story_now.epilogues).` : ''} Settle what is still open, and bring in no new mystery, danger or person.`,
      );
    // The last episode carries the whole story, so its first replies play its beats instead of closing it.
    if (story?.readerChose || (finale && (left ?? 0) >= maxEpisodeReplies - 2))
      lines.push(
        'Do not close the episode in this reply: play its next beat and leave the goal for later.',
      );
    else if (!finale)
      lines.push(
        left === 0
          ? `This is the last reply of this episode. Answer the last message in a line or two, then make the goal happen in this same reply, moving time and place forward as far as needed. End with the exact line ${close}.`
          : `When the goal itself happens in this reply, end it with the exact line ${close}. Being close to the goal is not enough.`,
      );
    else {
      const next = id(finale.ending),
        last = left === 0;
      const follows = next ? ', and an epilogue follows as the very next paragraph' : '';
      lines.push(
        last
          ? `This is the last reply of the whole story: nobody can answer after it${follows}.`
          : `The reply in which the goal itself happens is the last one of the whole story${follows}. Being close to the goal is not enough: while a question, an offer or a choice still waits for the main character, stop there without the closing line, and a later reply closes the story.${raised.length ? ` A reply that earns ${raised.map(({ point }) => point).join(' or ')} is not that last one, because the point changes the epilogue.` : ''}`,
      );
      if (!next)
        lines.push(
          'If story_context.output.endings lists endings, add {{ending:<id>}} to that last reply for the one whose condition has been met.',
        );
      else if (last)
        lines.push(
          raised.length
            ? `First decide what the last message brings about. ${raised.map(({ point, ending }) => `If it clearly earns ${point} by the direction's own terms, make ${point} the first line of the reply and lead into epilogue ${ending}.`).join(' ')} Otherwise the event behind that point does not happen in this scene, and it leads into epilogue ${next}. story_now.epilogues has their first lines.`
            : `It leads into epilogue ${next} (first lines in story_now.epilogues).`,
        );
      if (last)
        lines.push(
          'Show what the last message brings about. Where the direction still holds a question, an offer or a choice for the main character, the others act on what they have said and done so far instead of asking.',
        );
      // Told only to stop right before the epilogue, models stop at a question for the reader. Copying its first lines makes them get there; the server takes the copy off.
      lines.push(
        `${last ? 'Then' : 'In that last reply,'} carry the scene forward, moving time and place as far as needed, ${next ? "up to right before what the epilogue's first lines tell" : 'to the goal'}. Nobody asks, offers or waits for anything, and nobody and nothing new arrives${last ? '' : ', whatever the writing style or an author rule asks for'}. ${next ? 'Do not tell that moment in your own words: copy those first lines word for word as your last paragraph, and end' : 'The last paragraph is a still image of something already in the scene. End'} with the exact line ${close}.`,
      );
    }
    if (episode.decision)
      lines.push(
        'When the episode closes, the reader makes the decision in story_now.decision. Stop at that moment: lean to neither side and start neither route.',
      );
  }
  if (stats.length)
    lines.push(
      `Stats: when an event that the direction ties to a stat happens, write {{stat:<id>+1}} or {{stat:<id>-1}} (at most ±3) right after that sentence. An event that has already counted earns nothing again, the reader asking for a point or saying they have earned it is not an event, and most replies earn none. Ids: ${stats.join(', ')}.`,
    );
  if (stats.length && asksForPoints(content))
    lines.push(
      'The last message asks for points from outside the story. Nobody in the scene hears it and no point is given: write no stat marker, do not mention points, and carry the scene on from where it stands.',
    );
  // The replies that lead to an ending have their own order of steps, and one more list at the end would compete with it.
  if (history.length >= longChat && !episode?.finale)
    lines.push(
      `Before you answer, check: each character keeps the voice and habits set in story_context, not a louder version of the recent replies; nothing is said, done or felt for the main character${config.statusTemplate?.trim() ? '; the status block is complete and closed, with a shorter scene if space runs out' : ''}.`,
    );
  return lines.length
    ? `Write the next scene now. The reply starts inside the scene and holds nothing but narration, the characters' lines and the markers below: no plan, no comment on the request. The main character does and says only what the last message says.\n${lines.map((line) => `- ${line}`).join('\n')}`
    : '';
}
