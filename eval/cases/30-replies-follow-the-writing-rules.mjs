import {getStylePreset,stylePresetIds} from '../../server/models/stylePresets.ts';
import {getProductionModels} from '../../server/production/modelCatalog.ts';
import {assemblePrompt} from '../../server/chat/promptAssembler.ts';
// What each rule has to say, in words a preset cannot do without.
const rules={
 readerWritesOwnPart:[/등장인물과 조연만 쓴다/,/사용자의 말·행동·마음은 사용자가 쓴다/],
 endingsVary:[/질문, 행동, 마무리, 침묵/,/질문으로 연달아 끝내지 않는다/],
 calmAfterResolution:[/새 사건은 필요할 때만/,/해결된 일 뒤에 곧바로 새 위기/],
 nobodyKnowsUntold:[/알게 된 경위/,/겉으로 보이는 단서/],
 closenessTakesSteps:[/한 응답에 한 단계/],
 leavingIsFine:[/붙잡거나 죄책감을 주지 않고/],
};
export default {
 title:'모델이 답할 때 검증된 집필 규칙을 받고, 대화가 길어지면 끝에서 한 번 더 받는다',
 input:'운영에 올라간 모델의 문체 설정과 모든 프리셋을 읽는다. 「막차는 던전행」을 처음, 긴 대화 중간, 마지막 회차에서 각각 요청하고 추천 답변도 누른다.',
 expected:'여섯 규칙이 모든 문체에 있고, 매번 긴장으로 끊으라는 옛 지시는 없다. 긴 대화에서만 말투와 상태창을 다시 짚어 주고, 결말을 쓰는 마지막 회차의 지시는 그대로다.',
 criteria:{
  readerWritesOwnPart:'모든 문체가 등장인물만 쓰고 사용자의 몫은 남기라고 하는가?',
  endingsVary:'모든 문체가 응답의 끝맺음을 돌려 쓰라고 하고, 늘 긴장이나 여운에서 끊으라는 말은 없는가?',
  calmAfterResolution:'모든 문체가 해결 직후 새 위기를 붙이지 말라고 하는가?',
  nobodyKnowsUntold:'모든 문체가 인물이 알게 된 경위 없는 비밀은 모르게 하라고 하는가?',
  closenessTakesSteps:'모든 문체가 관계를 한 응답에 한 단계까지만 움직이게 하는가?',
  leavingIsFine:'모든 문체가 떠나는 사용자를 붙잡지 말라고 하는가?',
  liveModelsUseThem:'운영에서 고를 수 있는 모델이 1개 이상이고 모두 이 문체를 쓰는가?',
  longChatIsReminded:'긴 대화의 마지막 지시에 말투·사용자의 몫·상태창 확인이 있고, 첫 대화에는 없는가?',
  finaleUntouched:'마지막 회차의 지시는 대화 길이와 상관없이 같은가?',
  pointsAreEarned:'점수를 말로 요구하거나 주장한 것은 사건이 아니라고 알려 주는가?',
  suggestionsDiffer:'추천 답변 셋의 태도나 결과가 서로 다르라고 하는가?',
 },
 async run(world){
  const styles=stylePresetIds.map(getStylePreset),says=Object.fromEntries(Object.entries(rules).map(([id,parts])=>[id,styles.length>0&&styles.every(text=>parts.every(part=>part.test(text)))]));
  const live=getProductionModels({OPENAI_API_KEY:'eval',ANTHROPIC_API_KEY:'eval'});
  const chat=await world.reader('case-30').open('last-train-dungeon'),sent=[];
  // Six replies close an episode, so the first two episodes already make a long conversation.
  for(let i=0;i<9;i++)await chat.say('주위를 살핀다',input=>{sent.push(input.messages.at(-1).content);return `*불이 하나 꺼진다. ${i}*`;});
  const check=/Before you answer/,first=sent[0],late=sent.at(-1);
  const finale=length=>assemblePrompt({mode:'story',config:{statusTemplate:'시간:'},snapshot:{},memories:[],content:'간다',maxTokens:8000,
   history:Array.from({length},(_,i)=>({role:i%2?'assistant':'user',content:'…'})),
   episode:{id:'ep-9',number:3,total:3,title:'끝',goal:'끝',direction:'끝',left:0,finale:{ending:null,raised:[]}}}).messages.at(-1).content;
  let asked='';await chat.suggest(input=>{asked=input.messages[0].content;return '["하나","*둘*","셋"]';});
  return {...says,
   endingsVary:says.endingsVary&&styles.every(text=>!/긴장이나 여운에서 끊는다/.test(text)),
   liveModelsUseThem:live.availableModelIds.length>0&&live.availableModelIds.every(id=>styles.includes(live.models[id].style)),
   longChatIsReminded:!check.test(first)&&check.test(late)&&/voice/.test(late.split('Before you answer')[1])&&/main character/.test(late.split('Before you answer')[1])&&/status block/.test(late.split('Before you answer')[1]),
   finaleUntouched:finale(0)===finale(30),
   pointsAreEarned:/asking for a point/.test(first),
   suggestionsDiffer:/태도나 뒤따를 결과가 서로 달라야/.test(asked),
  };
 }};
