export type StoryLine =
  | { kind: 'dialogue'; speaker: string; text: string }
  | { kind: 'narration'; text: string }
  | { kind: 'plain'; text: string };
/** One line of story markup: `@이름@ 대사` or `**이름** 대사` dialogue, `*지문*` narration, otherwise plain. */
export function parseStoryLine(line: string): StoryLine {
  const dialogue =
    /^@([^@\n]{1,50})@\s*(.*)$/.exec(line) ?? /^\*\*([^*\n]{1,50})\*\*\s*(\S.*)$/.exec(line);
  if (dialogue) return { kind: 'dialogue', speaker: dialogue[1], text: dialogue[2] };
  if (line.length > 1 && line.startsWith('*') && line.endsWith('*'))
    return { kind: 'narration', text: line.replace(/^\*+|\*+$/g, '') };
  return { kind: 'plain', text: line };
}
/** One-line plain preview of a story message for lists: speaker markers, emphasis, code fences and status blocks removed. */
export function storyPreview(text: string): string {
  const lines = text
    .replace(/```[\s\S]*?(```|$)/g, '')
    .split('\n')
    .map((line) => line.trim())
    .filter(Boolean);
  return lines
    .map((line) => {
      const parsed = parseStoryLine(line);
      return parsed.kind === 'dialogue' ? `${parsed.speaker}: ${parsed.text}` : parsed.text;
    })
    .join(' ')
    .replace(/\*+/g, '')
    .replace(/\s+/g, ' ')
    .trim();
}
