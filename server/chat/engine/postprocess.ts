import type { PrivateWorkConfig } from '../../../src/shared/contracts.ts';
import { isBundledStoryImage } from '../../media/bundled.ts';
export interface ChatAsset {
  code: string;
  url: string;
  alt: string;
}
export function isSafeImageUrl(value: string): boolean {
  if (isBundledStoryImage(value)) return true;
  if (/^\/api\/studio\/media\/[0-9a-f-]{36}\/[0-9a-f]{64}$/.test(value)) return true;
  try {
    const url = new URL(value);
    return url.protocol === 'https:' && !url.username && !url.password;
  } catch {
    return false;
  }
}
/** Takes the author's status lines off the end of a reply that wrote them without a status block. */
function takeLooseStatus(text: string, template = '') {
  const labels = [...template.matchAll(/^\s*([^\n:]{1,40}?)\s*:/gm)].map((match) => `${match[1]}:`),
    lines = text.split('\n');
  const bare = (line: string) => line.replace(/^[\s*]+|[\s*]+$/g, '');
  let start = lines.length;
  while (
    start &&
    (!bare(lines[start - 1]) || labels.some((label) => bare(lines[start - 1]).startsWith(label)))
  )
    start--;
  const found = lines.slice(start).map(bare).filter(Boolean);
  // One such line can be part of the story, such as a note someone reads aloud.
  return found.length >= Math.min(2, labels.length) && found.length
    ? { text: lines.slice(0, start).join('\n').trim(), status: found.join('\n') }
    : { text, status: '' };
}
/** Numbers that a status window shows on a line of their own, by label: `Ticket Pieces: 2` or `Ticket Pieces: 2 / 3`. */
export const getShownCounts = (statuses: string[]) =>
  new Map(
    [...statuses.join('\n').matchAll(/^\s*(.+?)\s*:\s*(\d{1,4})\s*(?:\/\s*\d+)?\s*$/gm)].map(
      ([, label, count]) => [label, Number(count)],
    ),
  );
const words = (text: string) => text.toLowerCase().match(/[\p{L}\p{N}]+/gu) ?? [];
const share = (part: string[], whole: string[]) =>
  part.filter((word) => whole.includes(word)).length / part.length;
/** From the first letter of a sentence up to the first letter of the next one. */
const sentence = /[\p{L}\p{N}][^.!?…\n]*[^\p{L}\p{N}]*/gu;
/** Takes an epilogue's first lines off the end of the scene that leads into them, because the ending card shows them right below,
 * and tells which epilogue that was. Sentence by sentence: models also shorten, reword or reorder what they copy, or join it to the paragraph before. */
function dropEpilogue(
  text: string,
  epilogues: Array<{ id: string; firstLines: string }>,
): { text: string; epilogue: string | null } {
  const like = (part: string[], { firstLines }: { firstLines: string }) =>
    Math.max(
      share(part, words(firstLines)),
      ...(firstLines.match(sentence) ?? [])
        .map(words)
        .filter((line) => line.length > 3)
        .map((line) => share(line, part)),
    );
  const parts = [...text.matchAll(sentence)];
  let kept = parts.length;
  while (kept && epilogues.some((item) => like(words(parts[kept - 1][0]), item) >= 0.7)) kept--;
  if (!kept || kept === parts.length) return { text, epilogue: null };
  const cut = parts[kept].index,
    copy = words(text.slice(cut)),
    scene = text
      .slice(0, cut)
      .replace(/\n[^\p{L}\p{N}]*$/u, '')
      .trimEnd(),
    line = scene.slice(scene.lastIndexOf('\n') + 1);
  return {
    text: (line.match(/\*/g)?.length ?? 0) % 2 ? `${scene}*` : scene,
    epilogue: epilogues.reduce((best, item) => (like(copy, item) > like(copy, best) ? item : best))
      .id,
  };
}
/** What a model says about its own work. Narrow on purpose: a request, a reader or a writer can also be part of a story. */
const planning =
  /\bI(?:'|’)?(?:m| am) the (?:storyteller|narrator)\b|\bthe (?:request|prompt|user|reader) (?:asks|wants|is asking)\b|\bthe user (?:says|said)\b|\bI(?:'|’)ll (?:write|narrate) (?:it|this|the (?:scene|reply))\b|\blet me think about (?:where|how|what) the (?:story|scene)\b|\bas an AI\b|\bthis reply (?:should|must|needs to)\b|(?:사용자|독자|플레이어)(?:가|는) .{0,20}(?:요청|물었)|(?:장면|답변|응답)을 (?:써야|쓰겠|작성)|주인공이 하려는 (?:행동|말)/i;
/** The same, dressed as narration. No scene calls its reader "the user". */
const dressedPlanning =
  /^\s*\*[^*\n]*\bthe user (?:asks|wants|said|says|is asking)\b[^*\n]*\*\s*$/i;
/** Models sometimes think out loud before the scene starts. Only paragraphs ahead of the first narration or line of dialogue can go, up to the last one that plans. */
export function dropPlanning(text: string): string {
  const all = text.split(/\n\s*\n/),
    dressed = dressedPlanning.test(all[0]) ? 1 : 0,
    parts = all.slice(dressed),
    start = parts.findIndex((part) => /^\s*[*@"“]/.test(part)),
    lead = start < 0 ? parts : parts.slice(0, start);
  let kept = lead.length;
  while (kept && !planning.test(lead[kept - 1])) kept--;
  return kept || dressed ? parts.slice(kept).join('\n\n') : text;
}
/** Takes the reader's own message off the top of a reply that says it back before the scene starts. */
function dropEcho(text: string, said = ''): string {
  const bare = (part: string) => words(part).join(''),
    [first, ...scene] = text.trimStart().split(/\n\s*\n/);
  return scene.length && bare(said) && bare(first) === bare(said) ? scene.join('\n\n') : text;
}
const sceneEnd = /\n\s*\*?[([]\s*(?:장면 끝|end of (?:the )?scene|scene ends?)\s*[)\]]\*?\s*$/i;
/** A line of its own under a finished scene that is not part of it: the instruction said back, a question to the reader outside the story,
 * a stray mark, the name of an episode, the reader's own message, or the title of an ending, which the reader must not see before the ending card. */
const afterword =
  /^(?:write the next scene now\b.*|what (?:would you like to|do you want to|will you|do you) (?:do|say|answer|reply)(?: [a-z]+){0,3}\?|(?:어떻게|무엇을) (?:하시겠|답하시겠|말하시겠)(?:어요|습니까)\?|ep-[a-z0-9-]+(?: (?:status|end|상태))?|[/|\\_—–-]+)$/i;
function dropAfterword(text: string, outside: string[]): string {
  const at = text.lastIndexOf('\n\n'),
    scene = text.slice(0, Math.max(at, 0)).trimEnd(),
    line = text
      .slice(at + 1)
      .trim()
      .replace(/^[*#\s]+|[*\s]+$/g, '');
  return /^\s*[*@]/m.test(scene) && (afterword.test(line) || outside.includes(line)) ? scene : text;
}
export function postprocessOutput(
  raw: string,
  options: {
    /** What the reader just wrote. */ said?: string;
    statusTemplate?: string;
    personaName?: string;
    characterName?: string;
    assets?: ChatAsset[];
    endings?: PrivateWorkConfig['endings'];
    episode?: { id: string; title: string } | null;
    stats?: Array<{ id: string; label?: string }>;
    /** How the endings a finale may lead into begin. */ epilogues?: Array<{
      id: string;
      firstLines: string;
    }>;
  } = {},
) {
  const images: Array<{ url: string; alt: string }> = [],
    statuses: string[] = [],
    endings: Array<{ endingId: string; title: string }> = [],
    episodes: Array<{ episodeId: string; title: string }> = [],
    stats: Record<string, number> = {};
  // Models also close an episode in their own words: `[ep-3 end]`.
  const text = dropPlanning(dropEcho(raw, options.said))
    .replace(
      /^[ \t]*[[(][ \t]*(ep-[a-z0-9-]+)[ \t]+(?:end|끝)[ \t]*[\])][ \t]*$/gim,
      '{{episode:$1}}',
    )
    .replace(/\{\{img:([^{}]*)\}\}/g, (_, code: string) => {
      const asset = options.assets?.find((a) => a.code === code);
      if (asset && isSafeImageUrl(asset.url)) images.push({ url: asset.url, alt: asset.alt });
      return '';
    })
    .replace(/```status\s*\n?([\s\S]*?)```/g, (_, status: string) => {
      statuses.push(status.trim());
      return '';
    })
    // Claude often leaves out the word `status`; a closing block made only of "label: value" lines is the same thing.
    .replace(
      /```[ \t]*\n((?:[^\n`:]{1,40}:[^\n`]*\n)+)```(?=\s*(?:\{\{[^{}]*\}\}\s*)*$)/,
      (_, status: string) => {
        statuses.push(status.trim());
        return '';
      },
    )
    .replace(/\{\{ending:([^{}]*)\}\}/g, (_, key: string) => {
      const ending = options.endings?.find((e) => e.id === key);
      if (ending) endings.push({ endingId: ending.id, title: ending.title });
      return '';
    })
    .replace(/\{\{episode:([^{}]*)\}\}/g, (_, key: string) => {
      // Only the current episode can be completed; a stale or invented id is dropped.
      if (options.episode && options.episode.id === key.trim() && !episodes.length)
        episodes.push({ episodeId: options.episode.id, title: options.episode.title });
      return '';
      // The label of a point goes with its marker: `Clues: {{stat:clue+1}}`.
    })
    .replace(/^[ \t]*([^\n:{}]{1,40}?)[ \t]*:[ \t]*(?=\{\{stat:)/gm, (whole, label: string) =>
      options.stats?.some((s) => s.label === label) ? '' : whole,
    )
    .replace(/\{\{stat:([a-z][a-z0-9_]{0,31})([+-][1-3])\}\}/g, (_, id: string, delta: string) => {
      // Declared stats only, at most ±3 per marker; the fold clamps to the author's range.
      if (options.stats?.some((s) => s.id === id)) stats[id] = (stats[id] ?? 0) + Number(delta);
      return '';
    })
    .replaceAll('{{user}}', options.personaName ?? '사용자')
    .replaceAll('{{char}}', options.characterName ?? '등장인물');
  // Never expose incomplete/unknown control markers, including a truncated status block.
  // Models also put a lone <br> between the scene and its status window.
  const story = takeLooseStatus(
    text
      .replace(/\{\{[\s\S]*?(?:\}\}|$)/g, '')
      .replace(/```status[\s\S]*$/g, '')
      .replace(/^[ \t]*<\/?br\s*\/?>[ \t]*$/gim, '')
      .replace(/\n[ \t]*\n\s*\n/g, '\n\n')
      .trim(),
    options.statusTemplate,
  );
  if (story.status && !statuses.length) statuses.push(story.status);
  story.text = dropAfterword(story.text.replace(sceneEnd, ''), [
    ...(options.endings ?? []).map((ending) => ending.title),
    ...(options.said ? [options.said.trim()] : []),
  ]);
  return {
    ...dropEpilogue(story.text, options.epilogues ?? []),
    images,
    statuses,
    endings,
    episodes,
    stats,
  };
}
