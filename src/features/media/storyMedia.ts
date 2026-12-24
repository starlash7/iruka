import { parseStoryLine } from './storyLine.ts';
export interface SpokenLine {
  id: string;
  speaker: string | null;
  text: string;
}
/** File name of one recorded line. It comes from the words, so a recording never plays over a rewritten line. */
function voiceId(speaker: string | null, text: string): string {
  let a = 0xdeadbeef,
    b = 0x41c6ce57;
  for (const char of `${speaker ?? ''}\n${text}`) {
    const code = char.codePointAt(0)!;
    a = Math.imul(a ^ code, 2654435761);
    b = Math.imul(b ^ code, 1597334677);
  }
  a = Math.imul(a ^ (a >>> 16), 2246822507) ^ Math.imul(b ^ (b >>> 13), 3266489909);
  b = Math.imul(b ^ (b >>> 16), 2246822507) ^ Math.imul(a ^ (a >>> 13), 3266489909);
  return [b, a].map((part) => (part >>> 0).toString(16).padStart(8, '0')).join('');
}
export const voiceUrl = (id: string) => `/voices/${id}.mp3`;
/** What is read aloud, in order. `speaker` is null for narration. */
export function spokenLines(content: string): SpokenLine[] {
  return content.split('\n').flatMap((line) => {
    const parsed = parseStoryLine(line.trim()),
      speaker = parsed.kind === 'dialogue' ? parsed.speaker : null,
      text = parsed.text.replace(/[*`]/g, '').trim();
    return text ? [{ id: voiceId(speaker, text), speaker, text }] : [];
  });
}
/** The lines to play, or null unless every one of them is recorded. */
export function voiceLines(content: string, recorded: readonly string[]): SpokenLine[] | null {
  if (!recorded.length) return null;
  const lines = spokenLines(content);
  return lines.length && lines.every((line) => recorded.includes(line.id)) ? lines : null;
}
/** The moving version of a still image: `banner.mp4` beside `banner.jpg`. */
export function motionFor(imageUrl: string, motions: readonly string[]): string | null {
  const url = imageUrl.replace(/\.(jpe?g|png|webp)$/, '.mp4');
  return url !== imageUrl && motions.includes(url) ? url : null;
}
