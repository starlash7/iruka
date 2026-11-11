export type StoryLine={kind:'dialogue';speaker:string;text:string}|{kind:'narration';text:string}|{kind:'plain';text:string};
/** One line of story markup: `@이름@ 대사` or `**이름** 대사` dialogue, `*지문*` narration, otherwise plain. */
export function parseStoryLine(line:string):StoryLine{
 const dialogue=/^@([^@\n]{1,50})@\s*(.*)$/.exec(line)??/^\*\*([^*\n]{1,50})\*\*\s*(\S.*)$/.exec(line);
 if(dialogue)return {kind:'dialogue',speaker:dialogue[1],text:dialogue[2]};
 if(line.length>1&&line.startsWith('*')&&line.endsWith('*'))return {kind:'narration',text:line.replace(/^\*+|\*+$/g,'')};
 return {kind:'plain',text:line};
}
