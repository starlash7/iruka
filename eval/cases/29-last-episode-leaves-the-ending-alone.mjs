import {readFile} from 'node:fs/promises';
// What only the endings of each route tell: the words there, and the words the last episode's closing line has to rule out.
const told={
 'ep-3':[['찻잔을 들었다','찻잔을 들'],['손을 내밀었다','손을 내'],['마지막 곡','마지막 곡'],['파혼은 없었다','파혼']],
 'ep-4':[['간판은 달지 못했다','간판'],['온 손님은 셋','손님'],['모자를 눌러쓴 손님','이안']],
};
export default {
 title:'「악역 영애」의 지침은 결말이 들려줄 일과 이안이 직접 밝힐 일을 남겨 둔다',
 input:'「악역 영애는 차를 끓인다」의 무도회와 찻집 회차 지침을 네 결말 글과 견준다.',
 expected:'결말이 처음 들려주는 일(이안이 찻잔을 드는 것, 손을 내미는 것, 간판과 손님)을 지침이 먼저 쓰게 하지 않는다. 그래야 마지막 장면이 어느 결말과도 어긋나지 않는다.',
 criteria:{
  endingsTellIt:'견줄 일 7개가 모두 그 길의 결말 글에 실제로 있는가?',
  guideLeavesIt:'두 회차 지침의 "끝" 줄이 그 일을 모두 "쓰지 않는다"고 적었는가?',
  goalStopsBefore:'두 회차의 공개 목표에 그 일이 0개인가?',
  villainStays:'결말에서 후작이 잔을 들지 못하므로, 지침도 후작을 무도회장에 남겨 두는가?',
  lilyDoesNotKnow:'릴리의 설정에 이안이 차를 마시지 않는 까닭을 모른다고 적혀 있는가?',
  shopHasOneName:'결말의 간판 이름이 엘레노어 하나이므로, 지침이 그 이름을 정해 두고 추천 답변 방향도 가게 이름을 고르게 하지 않는가?',
 },
 async run(){
  const {publicSnapshot:{episodes},privateConfig:{endings,episodeGuides,characterSettings}}=JSON.parse(await readFile(new URL('../../seed/works/villainess-tea/work.json',import.meta.url),'utf8'));
  const options=episodes.find(episode=>episode.choice).choice.options,guide=id=>episodeGuides.find(item=>item.episodeId===id);
  const passages=id=>{const option=options.find(item=>item.next===id).id;return endings.filter(item=>item.rule.choices.includes(option)).map(item=>item.text).join('\n');};
  // The sentence of the closing line that says what the episode does not write.
  const left=id=>/^끝:.*?([^.]*쓰지 않는다)/m.exec(guide(id).direction)?.[1]??'';
  const every=check=>Object.entries(told).every(([id,events])=>events.every(([ending,rule])=>check(id,ending,rule)));
  return {
   endingsTellIt:Object.values(told).flat().length===7&&every((id,ending)=>passages(id).includes(ending)),
   guideLeavesIt:every((id,_,rule)=>left(id).includes(rule)),
   goalStopsBefore:every((id,_,rule)=>!episodes.find(item=>item.id===id).goal.includes(rule)&&!/손을 잡/.test(episodes.find(item=>item.id===id).goal)),
   villainStays:/잔을 들지 못했/.test(passages('ep-3'))&&/^후작:.*그 자리에 서 있다/m.test(guide('ep-3').direction),
   // Told only that Ian keeps it secret, Claude Haiku had Lily retell it as a rumour in 3 of 4 tries.
   lilyDoesNotKnow:/까닭은 소문으로도 들은 적이 없다/.test(characterSettings.find(item=>item.characterId==='lily').description),
   shopHasOneName:/이름 하나만 적혀 있다\. 엘레노어/.test(passages('ep-4'))&&/가게 이름은 '엘레노어'/.test(guide('ep-4').direction)&&!guide('ep-4').suggestions.some(text=>text.includes('가게 이름')),
  };
 }};
