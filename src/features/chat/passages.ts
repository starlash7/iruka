import { parseStoryLine } from '../media/storyLine.ts';

/** `told`: what happens or what someone does. `said`: words spoken aloud, or plain text. */
export type Span = { kind: 'told' | 'said'; text: string };
/** Splits one line at its `*action*` marks and takes the marks away. An action still being written has no closing mark yet. */
export function lineSpans(line: string): Span[] {
  const whole = /^\s*\*{1,2}([^*]+)(?:\*{1,2}\s*)?$/.exec(line);
  if (whole) return [{ kind: 'told', text: whole[1] }];
  const spans: Span[] = [];
  let start = 0;
  const add = (kind: Span['kind'], text: string) => {
    const last = spans.at(-1);
    if (last?.kind === kind) last.text += text;
    else if (text) spans.push({ kind, text });
  };
  for (const match of line.matchAll(/\*\*([^*]+)\*\*|\*(?!\s)([^*]+)\*/g)) {
    add('said', line.slice(start, match.index));
    // Two stars stress a word; one star is an action.
    add(match[1] ? 'said' : 'told', match[1] ?? match[2]);
    start = match.index + match[0].length;
  }
  add('said', line.slice(start));
  return spans;
}
export const withoutMarks = (line: string) =>
  lineSpans(line)
    .map((span) => span.text)
    .join('');

export type Passage =
  { kind: 'told'; lines: string[] } | { kind: 'said'; speaker?: string; lines: string[] };
/** A message in the order it is read: narration and speech, each with its own shape on screen.
 * In the story's messages an unmarked line is narration; in the reader's own (`mine`) it is what they say. */
export function splitPassages(content: string, mine = false): Passage[] {
  const passages: Passage[] = [];
  const add = (kind: Passage['kind'], line: string) => {
    const last = passages.at(-1);
    if (last?.kind === kind && !('speaker' in last)) last.lines.push(line);
    else if (line.trim()) passages.push({ kind, lines: [line] });
  };
  for (const line of content.split('\n')) {
    const parsed = parseStoryLine(line);
    if (parsed.kind === 'dialogue')
      passages.push({ kind: 'said', speaker: parsed.speaker, lines: [parsed.text] });
    else if (!mine) add('told', line);
    else if (!line.trim()) add(passages.at(-1)?.kind ?? 'said', '');
    else for (const span of lineSpans(line)) if (span.text.trim()) add(span.kind, span.text.trim());
  }
  for (const { lines } of passages) while (lines.length > 1 && !lines.at(-1)!.trim()) lines.pop();
  return passages;
}
/** Words in quotation marks inside narration, such as a voice behind a door. A quoted name or term is not speech. */
export function quotedSpeech(text: string): Array<{ text: string; quoted: boolean }> {
  return text
    .split(/([“"『][^“”"『』\n]+[”"』])/)
    .filter(Boolean)
    .map((part) => ({
      text: part,
      quoted: /^[“"『].*(?:\s|[.?!…~—-][”"』]$)/.test(part) && /[”"』]$/.test(part),
    }));
}
