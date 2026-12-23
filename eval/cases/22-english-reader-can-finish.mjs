import {readFile} from 'node:fs/promises';
import {types,completed} from '../world.mjs';
const slug='last-train-dungeon-en',hangul=/[가-힣]/;
// Same endings as the Korean original in case 07: option, stat, amount, ending.
const routes=[['up','bond',3,'end-up'],['up','bond',2,'end-up-alone'],['down','pass',2,'end-down'],['down','pass',1,'end-down-lost']];
export default {
 title:'한국어를 모르는 독자도 영어 작품을 결말까지 읽는다',
 input:'「Last Train to the Dungeon」의 원고를 읽고, 결말 4개마다 정해 둔 길로 끝까지 간다. 1화에서 추천 답변을 누른다.',
 expected:'독자에게 보이는 글과 작가 지침에 한글이 없고, 네 길이 약속한 영어 결말로 끝난다. 모델은 영어로 쓰라는 지시를 받고, 추천 답변도 장면의 언어를 따른다.',
 criteria:{
  noKorean:'원고와 그림 설명에 한글이 0자인가?',
  everyRouteEndsRight:'네 길이 모두 약속한 결말과 그 글로 끝나는가?',
  toldToWriteEnglish:'대화 요청에 영어로 쓰라는 작품 지시가 들어 있는가?',
  styleYieldsLanguage:'모든 문체 설정이 작품이 정한 언어를 따르라고 하는가?',
  suggestionsFollowScene:'추천 답변 지시가 장면과 같은 언어를 요구하고 한국어로 못 박지 않는가?',
 },
 async run(world){
  const read=file=>readFile(new URL(`../../seed/works/${slug}/${file}`,import.meta.url),'utf8');
  const text=await read('work.json'),work=JSON.parse(text),{episodes}=work.publicSnapshot,wrong=[];let sent='',asked='';
  const {getStylePreset,stylePresetIds}=await import('../../server/models/stylePresets.ts');
  for(const [i,[optionId,stat,amount,endingId]] of routes.entries()){
   const chat=await world.reader(`case-22-${i}`).open(slug),option=episodes[1].choice.options.find(item=>item.id===optionId),turns=[];
   turns.push(await chat.say('I follow Seha.',input=>{sent=input.messages.map(message=>message.content).join('\n');return `The doors open.\n{{stat:${stat}+${amount}}}\n{{episode:ep-1}}`;}));
   if(!i)await chat.suggest(input=>{asked=input.messages[0].content;return '["Run","*I wait*","Why?"]';});
   turns.push(await chat.say('I read the map.','Two trains arrive.\n{{episode:ep-2}}'),await chat.say(option.label,'You step in.'),await chat.say('To the end.',`The last scene.\n{{episode:${option.next}}}`));
   const ended=types(turns.at(-1),'ending').map(event=>event.endingId).join(),view=await chat.view(),shown=view.messages.find(item=>item.id===view.chat.activeMessageId)?.ending?.text;
   if(!turns.every(completed)||ended!==endingId||shown!==work.privateConfig.endings.find(item=>item.id===endingId)?.text)wrong.push(`${endingId}→${ended}`);
  }
  if(wrong.length)console.log('      다르게 끝난 길:',wrong);
  return {noKorean:!hangul.test(text)&&!hangul.test(await read('presentation.json')),everyRouteEndsRight:!wrong.length,toldToWriteEnglish:sent.includes('Write everything in natural English'),
   styleYieldsLanguage:stylePresetIds.every(id=>getStylePreset(id).includes('작품이 정한 언어')),suggestionsFollowScene:asked.includes('장면과 같은 언어')&&!asked.includes('한국어')};
 }};
