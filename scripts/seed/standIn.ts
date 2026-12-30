import type {StudioDraft} from '../../src/features/studio/types.ts';
import type {EndingRule} from '../../src/shared/episodes.ts';
/** Keeps what the site shows and the shape of the private settings, and writes none of the author's private words.
 * Endings follow the options in order, so which choice really leads where stays private too. */
export function makeStandIn(work:StudioDraft):StudioDraft{
 const {publicSnapshot,privateConfig}=work,english=!/[가-힣]/.test(work.title);
 const say=(korean:string,other:string)=>english?other:korean;
 const options=(publicSnapshot.episodes??[]).flatMap(episode=>episode.choice?.options??[]);
 const directions=(list:string[]|undefined,part:string)=>list&&{suggestions:list.map((_,index)=>say(`대역 방향 ${part}-${index+1}`,`Stand-in direction ${part}-${index+1}`))};
 const stats=publicSnapshot.stats??[],routes=options.length;
 /** One ending per option in order, then a lesser one for the options that also ask for points. An odd last one has no rule. */
 const rule=(index:number,count:number):EndingRule|undefined=>{
  const option=options[index%(routes||1)];
  if(!option||index>=routes&&count%2)return;
  const stat=index+routes<count?stats[index%(stats.length||1)]:undefined;
  return {choices:[option.id],...(stat?{stats:[{id:stat.id,min:2}]}:{})};
 };
 return {...work,privateConfig:{
  systemPrompt:say(`「${work.title}」의 대역 프롬프트. 실제 원고는 비공개 저장소에 있다.`,`Stand-in prompt for "${work.title}". The real manuscript is in a private repository.`),
  outputRules:'',
  statusTemplate:privateConfig.statusTemplate&&say('장소: \n시각: ','Place: \nTime: '),
  characterSettings:privateConfig.characterSettings.map(({characterId},index)=>({characterId,description:say(`대역 인물 소개 ${index+1}`,`Stand-in description ${index+1}`),speechStyle:say(`대역 말투 ${index+1}`,`Stand-in voice ${index+1}`)})),
  examples:privateConfig.examples.map((_,index)=>({user:say(`대역 예시 질문 ${index+1}`,`Stand-in example line ${index+1}`),assistant:say(`대역 예시 답변 ${index+1}`,`Stand-in example reply ${index+1}`)})),
  openingContexts:privateConfig.openingContexts.map(({openingId},index)=>({openingId,hiddenContext:say(`대역 숨은 상황 ${index+1}`,`Stand-in hidden context ${index+1}`)})),
  lorebook:privateConfig.lorebook.map((entry,index)=>({id:`stand-in-${index+1}`,category:say('대역','Stand-in'),keywords:[say(`대역어${index+1}`,`standin${index+1}`)],content:say(`대역 설정 ${index+1}`,`Stand-in lore ${index+1}`),hidden:entry.hidden,priority:entry.priority,alwaysOn:entry.alwaysOn})),
  endings:privateConfig.endings.map((_,index,all)=>({id:`ending-${index+1}`,title:say(`대역 결말 ${index+1}`,`Stand-in ending ${index+1}`),condition:say(`대역 조건 ${index+1}: 이야기가 끝난다`,`Stand-in condition ${index+1}: the story ends`),text:say(`대역 결말 글 ${index+1}. 실제 결말은 비공개 저장소에 있다.`,`Stand-in ending text ${index+1}. The real ending is in a private repository.`),imageUrl:null,...(rule(index,all.length)?{rule:rule(index,all.length)}:{})})),
  ...(privateConfig.episodeGuides?{episodeGuides:privateConfig.episodeGuides.map((guide,index)=>({episodeId:guide.episodeId,direction:say(`대역 진행 지침 ${index+1}`,`Stand-in guide ${index+1}`),...directions(guide.suggestions,String(index+1))}))}:{}),
  ...directions(privateConfig.suggestions,'0'),
 }};
}
