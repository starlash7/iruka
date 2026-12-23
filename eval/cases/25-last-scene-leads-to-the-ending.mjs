import {readFile} from 'node:fs/promises';
import {types,completed} from '../world.mjs';
const slug='last-train-dungeon';
export default {
 title:'마지막 응답은 이야기가 끝난다는 것과 뒤에 뜰 결말을 알고 쓴다',
 input:'「막차는 던전행」을 동행 2로 지상 노선까지 읽고, 회차 표시를 한 번도 쓰지 않는 모델로 마지막 화를 끝까지 보낸다. 한 번은 마지막 응답에서 동행을 1 더 얻는다. 또 한 번은 응답이 남아 있을 때 동행을 얻으면서 바로 끝내려 한다.',
 expected:'모델은 회차마다 남은 응답 수를 받고, 마지막 화에서는 실제로 뜰 결말의 ID를 미리 받는다. 동행이 2면 "빈 옆자리", 마지막에 1을 더 얻으면 "셋이 탄 첫차"로 끝난다.',
 criteria:{
  everyTurnCompletes:'모든 응답이 completed로 끝났는가?',
  countsDown:'마지막 화의 여섯 응답이 받은 남은 응답 수가 5, 4, 3, 2, 1, 0인가?',
  endsOnZero:'결말은 남은 응답이 0인 응답에서만 떴는가?',
  beatsComeFirst:'마지막 화의 처음 두 응답에는 회차를 닫는 표시를 알려 주지 않고, 그 뒤로는 매번 알려 주는가?',
  knowsTheCard:'마지막 화의 모든 지시에 이야기가 끝난다는 말과 실제로 뜬 결말의 ID가 있는가?',
  knowsThePoint:'동행 1을 더 얻으면 바뀔 결말도 적혀 있고, 얻었을 때 그 결말이 떴는가?',
  pointGetsItsScene:'결말을 바꾸는 점수를 얻은 응답은 바로 끝나지 않고, 다음 응답이 바뀐 결말을 미리 받고 끝내는가?',
  quietBefore:'1화와 2화의 지시에는 결말 이야기가 0개인가?',
  cardIsNotToldEarly:'결말이 뜨기 전 모든 요청에 결말 글의 둘째 문단부터는 0번 나오는가?',
  remembersTheCard:'결말 뒤에 이어 말하면 요청에 본 결말의 글이 전부 있고 못 본 결말의 글은 없는가?',
  authorTextStaysOut:'시스템 지시에 작가의 회차 지침, 결말 글과 조건이 0개인가?',
 },
 async run(world){
  const {privateConfig:{endings,episodeGuides}}=JSON.parse(await readFile(new URL(`../../seed/works/${slug}/work.json`,import.meta.url),'utf8'));
  const read=async (name,lastWords)=>{
   const chat=await world.reader(name).open(slug),turns=[],systems=[],requests=[];
   const say=async(content,text)=>turns.push(await chat.say(content,({messages})=>{requests.push(messages.map(message=>message.content).join('\n'));systems.push(messages.filter(message=>message.role==='system').map(message=>message.content).join('\n'));return text;}));
   await say('오른쪽 문으로 간다','문이 열린다.\n{{stat:bond+2}}\n{{episode:ep-1}}');
   await say('노선도를 본다','두 열차가 들어온다.\n{{episode:ep-2}}');
   await say('첫차 노선으로 탈출한다','계단이 이어진다.');
   for(let left=5;left>=0;left--)await say('계단을 오른다',left?'불이 한 칸씩 꺼진다.':lastWords);
   const ended=turns.map(turn=>types(turn,'ending').map(event=>event.endingId).join()),before=requests.length;
   await say('세하를 부른다','아침 공기가 차다.');
   return {turns,systems:systems.slice(0,before),ended,requests:requests.slice(0,before),after:requests[before]};
  };
  const alone=await read('case-25-alone','개찰구가 열린다.'),three=await read('case-25-three','셋이 함께 선다.\n{{stat:bond+1}}');
  const late=await world.reader('case-25-late').open(slug);let told='';
  for(const [content,text] of [['오른쪽 문으로 간다','문이 열린다.\n{{stat:bond+2}}\n{{episode:ep-1}}'],['노선도를 본다','두 열차가 들어온다.\n{{episode:ep-2}}'],['첫차 노선으로 탈출한다','계단이 이어진다.']])await late.say(content,text);
  const early=await late.say('준을 업는다','셋이 함께 오른다.\n{{stat:bond+1}}\n{{episode:ep-3}}'),closing=await late.say('개찰구로 간다',({messages})=>{told=messages.at(-1).content;return '개찰구 앞이다.\n{{episode:ep-3}}';});
  const finale=alone.systems.slice(3),left=finale.map(text=>/(\d+) more repl/.exec(text)?.[1]??(/last reply of the whole story/.test(text)?'0':'?'));
  // The last two epilogue ids named in a direction: the one a point would earn, then the one that follows as things stand.
  const next=text=>/of the (?:whole )?story/.test(text)?[...text.matchAll(/epilogue (end-[\w-]+)/g)].at(-1)?.[1]:'',raised=text=>/earns \{\{stat:bond\+1\}\}[^]*?epilogue (end-[\w-]+)/.exec(text)?.[1];
  const secrets=[...episodeGuides.map(item=>item.direction),...endings.flatMap(item=>[item.condition,item.text])];
  // Story data travels as JSON inside JSON, so compare the words without quotes and line breaks.
  const words=text=>text.replace(/\\+n/g,'').replace(/[\\"\s]/g,''),later=endings.map(ending=>words(ending.text.slice(ending.text.indexOf('\n\n'))));
  return {
   cardIsNotToldEarly:later.length>0&&[...alone.requests,...three.requests].every(text=>later.every(card=>!words(text).includes(card))),
   remembersTheCard:endings.every(ending=>words(alone.after).includes(words(ending.text))===(ending.id==='end-up-alone')),
   everyTurnCompletes:[...alone.turns,...three.turns].every(completed),
   countsDown:left.join()==='5,4,3,2,1,0',
   beatsComeFirst:finale.length===6&&finale.every((text,i)=>text.includes('{{episode:ep-3}}')===(i>1)),
   endsOnZero:alone.ended.slice(0,-1).concat(three.ended.slice(0,-1)).every(id=>!id)&&!!alone.ended.at(-1)&&!!three.ended.at(-1),
   knowsTheCard:alone.ended.at(-1)==='end-up-alone'&&finale.length===6&&finale.every(text=>next(text)==='end-up-alone'),
   knowsThePoint:three.ended.at(-1)==='end-up'&&raised(three.systems.at(-1))==='end-up',
   pointGetsItsScene:completed(early)&&!types(early,'ending').length&&!types(early,'episode').length&&next(told)==='end-up'&&types(closing,'ending').map(event=>event.endingId).join()==='end-up',
   quietBefore:alone.systems.slice(0,2).every(text=>!/of the (whole )?story|epilogue/.test(text)),
   authorTextStaysOut:secrets.length>0&&[...alone.systems,...three.systems].every(text=>secrets.every(secret=>!text.includes(secret))),
  };
 }};
