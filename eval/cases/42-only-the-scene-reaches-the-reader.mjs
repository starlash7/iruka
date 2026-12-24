import {readFile} from 'node:fs/promises';
import {types} from '../world.mjs';
// Both really came back from Claude Haiku in the first eval:live run (2026-12-24).
const planning="I'm not in the village mood right now, so you'll have to make do with the prince. Let me think about where the story is.\n\nWait, I'm the storyteller here, not the one answering. The request asks Lily about her village. Lily can answer that in her own voice, in narration and dialogue, while the envelope scene begins. I'll write it that way.";
const scene='*Lily brightens at once and pulls her shawl tighter.*\n\n@Lily@ Oh, it\'s called Wren\'s Hollow, and it\'s terribly small.';
const korean='*윤서가 노리개를 손가락 끝으로 가리켰다.*\n\n@윤서@ 저거… 나인들이 다는 거예요.';
// Scenes that only look like planning: nothing of them may go missing.
const innocent=['Lily follows your gaze and goes very still.\n\n@Lily@ He\'s leaving. Let me think. Should I be leaving?',"The request lies on the table, sealed in wax.\n\n*Ian turns his cup.*\n\n@Ian@ I'll write to the clerk.",'요청서 한 장이 탁자 위에 놓여 있다.\n\n@윤서@ 이야기를 어떻게 써야 할지 모르겠어요.',"@Ian@ I'm the storyteller here, not you.\n\n*He smiles.*"];
export default {
 title:'모델이 혼자 짜는 생각이나 "(장면 끝)" 같은 말은 독자에게 가지 않고, 장면은 그대로 간다',
 input:'실제 모델이 장면 앞에 "I\'m the storyteller here… I\'ll write it that way"라고 쓴 답과, 장면 뒤에 "(장면 끝)"을 붙인 답을 보낸다. 비슷해 보이지만 이야기인 답 네 개도 보낸다.',
 expected:'독자와 저장된 대화에는 장면만 남는다. 이야기인 답은 한 글자도 바뀌지 않는다. 지시는 회차의 할 일을 한 번씩만 하고 독자의 행동을 대신 쓰지 말라고 한다. 윤서의 말투 설정은 "…요…요" 같은 말을 만들지 않게 적혀 있다.',
 criteria:{
  planningIsCut:'독자가 받은 글이 정확히 장면 부분인가?',
  planningIsNotStored:'저장된 대화에도 "storyteller"가 0번 나오는가?',
  sceneEndIsCut:'"(장면 끝)"이 독자에게 0번 보이고 앞 장면은 그대로인가?',
  scenesStayWhole:'이야기인 답 네 개가 모두 그대로 도착하는가?',
  onlyPlanningIsAskedAgain:'장면 없이 생각만 적은 답은 독자에게 그대로 가지 않는가?',
  beatsPlayOnce:'매 응답의 지시가 이미 나온 내용을 다시 설명하지 말라고 하는가?',
  readerMovesThemself:'매 응답의 지시가 독자의 인물은 독자가 쓴 만큼만 움직인다고 하는가?',
  voiceIsSpelledOut:'「달 없는 궁」에서 윤서의 말투가 "요"를 겹쳐 쓰지 말라고 하는가?',
 },
 async run(world){
  const heard=async(slug,reply,name)=>{const chat=await world.reader(`case-42-${name}`).open(slug);let sent='';const events=await chat.say('Go on.',input=>{sent=input.messages.at(-1).content;return reply;}),view=await chat.view();return {text:types(events,'delta').map(event=>event.text).join('').trim(),stored:JSON.stringify(view.messages.filter(item=>item.role==='assistant')),sent};};
  const planned=await heard('villainess-tea-en',`${planning}\n\n${scene}`,'plan'),ended=await heard('moonless-palace',`${korean}\n\n*(장면 끝)*`,'end'),bare=await heard('villainess-tea-en',planning,'bare'),whole=[];
  for(const [i,text] of innocent.entries())whole.push((await heard('villainess-tea-en',text,`same-${i}`)).text===text);
  const work=JSON.parse(await readFile(new URL('../../seed/works/moonless-palace/work.json',import.meta.url),'utf8')),voice=work.privateConfig.characterSettings.find(item=>item.characterId==='yunseo').speechStyle;
  return {planningIsCut:planned.text===scene,planningIsNotStored:!/storyteller/.test(planned.stored),sceneEndIsCut:ended.text===korean&&!/장면 끝/.test(ended.stored),scenesStayWhole:whole.every(Boolean),
   onlyPlanningIsAskedAgain:!/storyteller/.test(bare.text+bare.stored),
   beatsPlayOnce:/not told again/.test(planned.sent),readerMovesThemself:/main character does and says only what the last message says/.test(planned.sent),voiceIsSpelledOut:/'요'를 .*덧붙이지 않는다/.test(voice)};
 },
};
