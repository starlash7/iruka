import {createServer} from 'node:http';
import {readFile,readdir,writeFile} from 'node:fs/promises';
import {createElement} from 'react';
import {renderToStaticMarkup} from 'react-dom/server';
import * as icons from 'lucide-react';
import {startChrome} from '../../eval/screens/browser.mjs';

// Draws the diagrams of README and docs/ARCHITECTURE in both languages, so a changed word is a changed line here.
// Usage: node scripts/docs/diagrams.mjs            all of them, into docs/assets
//        node scripts/docs/diagrams.mjs memory     only those whose name contains "memory"
const only=process.argv[2]??'',root=new URL('../../',import.meta.url),width=1200;
const icon=(name,size=20)=>renderToStaticMarkup(createElement(icons[name],{size,strokeWidth:1.8}));
/** One box. `at` is its name for links, `look` one of: core (the engine's own work), dark (the point of the picture), plain. */
const box=(at,name,title,text='',look='',style='')=>`<div class="n ${look}" id="${at}" style="${style}">${name?`<i>${icon(name)}</i>`:''}<div><b>${title}</b>${text?`<p>${text}</p>`:''}</div></div>`;
const zone=(title,content,{look='',cols='',style='',note='',gap=12}={})=>`<section class="z ${look}" style="${style}"><h3>${title}${note?`<small>${note}</small>`:''}</h3><div class="g" style="gap:${gap}px;${cols?`grid-template-columns:${cols}`:''}">${content}</div></section>`;
/** A link: from "id:side" to "id:side". Sides are t r b l, with an optional 0–1 place along that side, as in "engine:r.25". */
const link=(from,to,look='')=>({from,to,look});

const pictures={
 'readme-system':t=>({title:t('System architecture','전체 구성'),body:`
  <div style="display:grid;grid-template-columns:1fr 236px;gap:0 52px"><div class="stack">
  ${zone(t('Client','화면'),box('app','MonitorSmartphone',t('Reader app','독자 화면'),t('React, English and Korean','React, 한국어와 영어'))+box('studio','PencilLine',t('Studio','스튜디오'),t('Editor, checks, statistics','편집, 발행 점검, 통계'))+box('share','Share2',t('Shared links','공유 링크'),t('A preview for each work','작품마다 다른 미리보기')))}
  ${zone(t('Edge','엣지'),box('static','Globe',t('Static delivery','화면 전송'),t('Built app and artwork','빌드된 화면과 그림'))+box('proxy','Waypoints',t('API gateway','API 관문'),t('Lets trusted calls through','확인된 호출만 전달'))+box('pages','FileText',t('Page metadata','페이지 정보'),t('Titles, art and sitemap','제목, 그림, 사이트맵')),{note:'Vercel'})}
  ${zone('API',box('auth','KeyRound',t('Sign-in and ownership','로그인과 소유권'),t('Checked on every request','요청마다 서버가 확인'))+box('turn','Repeat2',t('Turn control','요청 관리'),t('No double sends or charges','중복 전송과 중복 차감 방지'))+box('sse','Radio',t('Event stream','실시간 전송'),t('Text, status and endings','본문, 상태, 결말')),{note:'Node.js · Railway'})}
  ${zone(t('Story intelligence','이야기 인텔리전스'),box('state','Route',t('Story state','이야기 상태'),t('Episodes, choices, stats','회차, 선택, 수치'),'core')+box('recall','Brain',t('Memory','기억'),t('Notes for this scene','장면에 맞는 기억'),'core')+box('brief','Layers',t('Scene brief','장면 지시'),t('What the model reads','모델이 읽을 내용'),'core')+box('guard','ShieldCheck',t('Output guards','출력 검사'),t('Safety and leaks','안전과 비공개 보호'),'core'),{look:'hot',cols:'repeat(4,1fr)'})}
  ${zone(t('Data','데이터'),box('versions','BookCopy',t('Work versions','작품 버전'))+box('tree','GitBranch',t('Message tree','메시지 갈래'))+box('notes','NotebookPen',t('Story notes','이야기 기억'))+box('ledger','ReceiptText',t('Pearl ledger','펄 장부')),{cols:'repeat(4,1fr)',note:'PostgreSQL'})}
  </div><div class="side">
  ${zone(t('Model gateway','모델 연결'),box('claude','Sparkles','Claude',t('Default','기본 모델'))+box('gemini','Sparkle','Gemini',t('Adapter','연결 지원'))+box('gpt','Sparkle','GPT',t('Adapter','연결 지원'))+box('safety','Shield',t('Moderation','안전 검사'),t('Both directions','입력과 출력 모두')),{cols:'1fr',style:'grid-row:1'})}
  ${zone(t('Background','백그라운드'),box('keeper','PenLine',t('Memory keeper','기억 정리'),t('Turns scenes into notes','장면을 기억으로 정리'))+box('recovery','History',t('Recovery','복구'),t('Releases stalled turns','멈춘 요청을 되돌림')),{cols:'1fr'})}
  </div></div>`,links:[link('z0:b','z1:t'),link('z1:b','z2:t'),link('z2:b','z3:t'),link('z3:b','z4:t','both'),link('z3:r','z5:l','both'),link('z4:r','z6:l.75','both')]}),

 'readme-engine':t=>({title:t('Story intelligence layer','이야기 인텔리전스 레이어'),body:`
  <div style="display:grid;grid-template-columns:214px 1fr 214px;gap:0 52px;align-items:stretch">
  <div class="spread">${box('reader','MessageCircle',t('Reader','독자'),t('A message, or a choice at a fork','메시지, 또는 갈림길의 선택'),'tall')}${box('writer','PencilLine',t('Writer','작가'),t('Episodes, forks, lore and the rule for each ending','회차, 갈림길, 설정집, 결말마다의 규칙'),'tall')}${box('path','GitBranch',t('Story record','이야기 기록'),t('Every accepted reply, kept on its own path','확정된 모든 답변을 길마다 따로 보관'),'tall')}</div>
  <div class="stack" style="gap:34px">
  ${zone(t('1  Understand','1  파악'),box('state','Route',t('Story state','이야기 상태'),t('Replays the path into the current episode, choices and stats','지나온 길에서 현재 회차, 선택, 수치를 계산'),'core')+box('recall','Brain',t('Memory recall','기억 고르기'),t('Picks the promises, ties and facts this scene touches','이 장면에 닿는 약속, 관계, 사실을 고름'),'core')+box('lore','BookOpen',t('Lore lookup','설정 찾기'),t('Opens entries whose keywords just came up','방금 나온 키워드의 설정을 펼침'),'core'),{look:'hot'})}
  ${zone(t('2  Direct','2  연출'),box('director','Clapperboard',t('Reply direction','이번 답의 할 일'),t('Open, move on, close the episode, or lead into an ending','회차 열기, 진행, 마무리, 결말로 잇기'),'core')+box('brief','Layers',t('Scene brief','장면 지시'),t('Fits rules, setting, scenes and notes into one request','규칙, 설정, 장면, 기억을 한 요청에 맞춤'),'core'),{look:'hot',cols:'1fr 1fr'})}
  ${zone(t('3  Check','3  검사'),box('review','ShieldCheck',t('Safety review','안전 검사'),t('The whole reply, before anyone sees it','독자가 보기 전에 답 전체를 확인'),'core')+box('leak','EyeOff',t('Leak guard','비공개 보호'),t('Stops copied author notes and stray planning','작가 메모와 모델의 혼잣말을 막음'),'core')+box('ending','Flag',t('Ending rules','결말 판정'),t('The server picks the ending, not the model','결말은 모델이 아니라 서버가 정함'),'dark'),{look:'hot'})}
  </div>
  <div class="spread">${box('keeper','NotebookPen',t('Memory keeper','기억 정리'),t('Turns past scenes into short notes','지난 장면을 짧은 기억으로 정리'),'tall')}${box('model','Sparkles',t('Model','모델'),t('Writes the scene. Claude by default, with Gemini and GPT adapters','장면을 씀. 기본은 Claude, Gemini와 GPT도 연결'),'tall')}${box('scene','ScrollText',t('Next scene','다음 장면'),t('Text, status panel and, at the end, an ending','본문, 상태창, 마지막에는 결말'),'tall')}</div></div>`,
  links:[link('reader:r','z0:l.32'),link('writer:r','z1:l'),link('z0:b','z1:t'),link('z1:r.38','model:l.32'),link('model:l.72','z2:r.22'),link('z2:r.72','scene:l'),link('z2:l.67','path:r'),link('path:l','reader:l','loop'),link('keeper:l','z0:r.32')]}),

 'readme-memory':t=>{
  // Two paths out of one fork: the reader is on the lower one.
  const dot=(x,y,on=1)=>`<circle cx="${x}" cy="${y}" r="7" fill="${on?'#ff2d7a':'#e6d6de'}"/>`,row=(from,count,y,on)=>Array.from({length:count},(_,i)=>dot(from+i*44,y,on)).join('');
  const note=(x,y,text,on=1)=>`<g transform="translate(${x} ${y})"><rect width="234" height="38" rx="10" fill="${on?'#fff0f5':'#f7f3f5'}" stroke="${on?'#ffc4d9':'#e6dce1'}"/><text x="117" y="25" text-anchor="middle" fill="${on?'#18181b':'#978d99'}" font-size="16" font-weight="500">${text}</text></g>`;
  const rank=(n,title,text)=>`<div class="r"><em>${n}</em><div><b>${title}</b><p>${text}</p></div></div>`;
  return {title:t('Long-term memory','장기 기억'),body:`
  <section class="z"><h3>${t('Recorded along the path','길을 따라 기록')}<small>${t('six exchanges at a time','여섯 번 주고받을 때마다')}</small></h3>
  <svg width="1080" height="216" viewBox="16 36 1080 216" style="display:block"><g fill="none" stroke-width="3" stroke-linecap="round"><path d="M30 124H602" stroke="#ff9dc0"/><path d="M602 124C650 124 640 58 690 58H984" stroke="#e6d6de"/><path d="M602 124C650 124 640 190 690 190H984" stroke="#ff9dc0"/></g>
  ${row(40,6,124)}${row(310,6,124)}${row(712,6,58,0)}${row(712,6,190)}<circle cx="602" cy="124" r="13" fill="#2b0d1a"/><text x="602" y="98" text-anchor="middle" font-size="16" font-weight="600" fill="#18181b">${t('Fork','갈림길')}</text>
  ${note(33,150,t('A promise is made','약속 하나'))}${note(303,150,t('A bond grows','가까워진 사이'))}${note(705,84,t('Kept, but not read','남아 있지만 읽지 않음'),0)}${note(705,208,t('A secret is shared','털어놓은 비밀'))}
  <text x="1000" y="64" font-size="16" font-weight="500" fill="#978d99">${t('Other path','떠난 길')}</text><text x="1000" y="196" font-size="16" font-weight="600" fill="#ff2d7a">${t('This path','지금 길')}</text></svg></section>
  <div style="display:grid;grid-template-columns:270px 1fr 270px;gap:52px;margin-top:44px;align-items:stretch">
  <div class="stack" style="gap:14px">${box('keeper','NotebookPen',t('Memory keeper','기억 정리'),t('A small model writes at most eight notes, each a relationship, promise, fact or event','작은 모델이 관계, 약속, 사실, 사건을 최대 여덟 개로 정리'),'tall')}${box('hand','PencilLine',t('Reader','독자'),t('Opens, corrects or deletes any note','어떤 기억이든 보고, 고치고, 지움'),'tall')}</div>
  ${zone(t('Recall for one scene','장면마다 고르기'),rank(1,t('Corrected by the reader','독자가 고친 기억'),t('Always first','언제나 먼저'))+rank(2,t('What the reader just brought up','독자가 방금 꺼낸 말'),t('A third of the room is kept for it','자리의 3분의 1까지'))+rank(3,t('Relationships and promises','관계와 약속'),t('Where each character stands, what is still open','사이와 남은 약속'))+rank(4,t('Words shared with the scene','장면과 겹치는 말'),t('Rare words count more, then the newest','드문 말일수록 크게, 그다음은 최근 기억')),{look:'hot',cols:'1fr 1fr'})}
  <div class="spread">${box('brief','Layers',t('Scene brief','장면 지시'),t('Chosen notes sit next to recent scenes and the story record','고른 기억을 최근 장면, 이야기 기록과 함께 전달'),'tall')}${box('next','Sparkles',t('Next reply','다음 답변'),t('Knows what happened, even when the old scene no longer fits','옛 장면이 빠져도 있었던 일을 앎'),'tall dark')}</div></div>`,
  links:[link('keeper:r','z1:l.27'),link('hand:r','z1:l.77'),link('z1:r.27','brief:l'),link('brief:b','next:t')]};},

 'readme-quality':t=>({title:t('How quality is checked','품질을 확인하는 방법'),body:`
  <div style="display:grid;grid-template-columns:200px 1fr 200px;gap:0 52px;align-items:center">
  ${box('change','GitPullRequest',t('Change','변경'),t('Code, prompt or manuscript','코드, 지시문, 원고'),'tall')}
  ${zone(t('On every change','변경할 때마다'),box('behavior','ListChecks',t('Behavior checks','동작 검사'),t('Whole stories played through the real API, answered yes or no','실제 API로 이야기를 끝까지 읽어 맞는지 판정'),'core')+box('screens','MonitorSmartphone',t('Screen checks','화면 검사'),t('Main screens in a real browser: overflow, overlap, touch size','실제 브라우저에서 넘침, 겹침, 터치 크기 확인'),'core')+box('tests','Braces',t('Tests and types','테스트와 타입'),t('Unit and database tests, then a production build','단위와 DB 테스트, 운영용 빌드'),'core'),{look:'hot'})}
  ${box('ship','Rocket',t('Merge and release','머지와 배포'),t('Once every check passes','모든 검사를 통과하면'),'tall dark')}
  </div>
  <div style="display:grid;grid-template-columns:200px 1fr 200px;gap:0 52px;align-items:center;margin-top:52px">
  ${box('case','FilePlus2',t('New case','새 검사'),t('Must fail before the fix','고치기 전에 실패해야 함'),'tall')}
  ${zone(t('On request','필요할 때'),box('finding','SearchCheck',t('Findings','발견'),t('Stray planning, repetition, lost memory, stiff prose','혼잣말, 반복, 잊은 기억, 어색한 문장'))+box('judge','Scale',t('Second model as judge','다른 모델의 채점'),t('First proves it can tell a broken chat from a good one','망친 대화와 좋은 대화를 가려내야 채점 시작'))+box('real','BookOpenText',t('Real reading','실제 읽기'),t('The live model plays two stories, in Korean and English','실제 모델이 한국어와 영어 작품을 읽음')),{gap:36})}
  <div></div></div>`,links:[link('change:r','z0:l'),link('z0:r','ship:l'),link('ship:b','z1:r'),link('real:l','judge:r'),link('judge:l','finding:r'),link('z1:l','case:r'),link('case:t','change:b')]}),

 'architecture-context':t=>{
  const row=(role,title,text,when,size,look='')=>`<div class="c ${look}"><code>${role}</code><div><b>${title}</b><p>${text}</p></div><span>${when}</span><span>${size}</span></div>`;
  return {title:t('What the model reads for one reply','답변 하나를 위해 모델이 읽는 것'),body:`<div class="c head"><span>${t('Role','역할')}</span><span>${t('Content, in order','내용(읽는 순서)')}</span><span>${t('Changes','바뀌는 때')}</span><span>${t('Budget','한도')}</span></div>
  ${row('system',t('Platform rules','플랫폼 규칙'),t('What is never allowed, and the writing style of the chosen model','하면 안 되는 일과 고른 모델의 문체'),t('Per model','모델마다'),t('Fixed','고정'),'sys')}
  ${row('user',t('Story context','이야기 배경'),t('Writer’s prompt, characters, examples, opening, persona and the reader’s memo, as JSON','작가의 지침, 등장인물, 예시, 시작 상황, 페르소나, 독자의 메모(JSON)'),t('Per chat','대화마다'),t('Fixed','고정'))}
  ${row('user',t('Lore','설정집'),t('Entries that are always on, then those whose keywords came up','항상 켜진 항목, 그다음 키워드가 나온 항목'),t('Per reply','답변마다'),t('1,000 tokens each','각 1,000토큰'))}
  ${row('chat',t('Recent scenes','최근 장면'),t('The newest messages, word for word','가장 가까운 대화를 원문 그대로'),t('Per reply','답변마다'),t('All that is left','남는 만큼 전부'),'grow')}
  ${row('user',t('Story now','지금 이야기'),t('Episode goal, stats, chosen paths and up to 900 tokens of recalled notes','회차 목표, 수치, 고른 길, 꺼내 온 기억(최대 900토큰)'),t('Per reply','답변마다'),t('Reserved first','먼저 확보'),'core')}
  ${row('user',t('The reader’s message','독자의 메시지'),t('Exactly as written','쓴 그대로'),t('Per reply','답변마다'),t('8,000 characters','8,000자'))}
  ${row('system',t('Direction','이번 답의 할 일'),t('What this one reply has to do, built from the server’s own counts','서버가 센 값으로 만든, 이 답 하나의 지시'),t('Per reply','답변마다'),t('Reserved first','먼저 확보'),'sys')}
  <div class="foot"><span>${icon('Lock',18)}${t('Text by writers and readers never enters the system role.','작가와 독자의 글은 system 역할에 들어가지 않습니다.')}</span><span>${icon('Gauge',18)}${t('32,000 tokens in all, by the engine’s own estimate','전체 32,000토큰(엔진 추정치)')}</span></div>`,links:[]};},

 'architecture-turn':t=>{
  const lanes=[['MessageCircle',t('Reader','독자')],['Server','API'],['Route',t('Story engine','이야기 엔진')],['Sparkles',t('Model','모델')],['Database','PostgreSQL']],x=i=>110+i*222.5,steps=[
   [0,1,t('Message and a key for this turn','메시지와 이번 요청의 키')],[1,2,t('Input passes safety review','입력 안전 검사 통과')],[2,4,t('Claim: lock the chat, hold pearls','확보: 대화 잠금, 펄 예약')],[4,2,t('Path, notes and work version','지나온 길, 기억, 작품 버전')],
   [2,3,t('Scene brief','장면 지시')],[3,2,t('Whole reply','답 전체')],[2,2,t('Check, read markers, pick the ending','검사, 표시 해석, 결말 판정')],[2,4,t('Settle: message, charge and events in one transaction','확정: 메시지, 차감, 사건을 한 트랜잭션으로')],[2,0,t('Text, status and ending as a stream','본문, 상태, 결말을 스트림으로'),'hot']],top=96,gap=58,height=top+gap*steps.length+18;
  return {title:t('One turn, step by step','요청 하나의 처리 순서'),body:`<svg width="1112" height="${height}" viewBox="0 0 1112 ${height}" style="display:block">
  ${lanes.map(([,name],i)=>`<line x1="${x(i)}" x2="${x(i)}" y1="60" y2="${height}" stroke="#e6dce1" stroke-width="1.5" stroke-dasharray="4 6"/>`).join('')}
  ${steps.map(([a,b,text,look],i)=>{const y=top+gap*i+14,color=look==='hot'?'#ff2d7a':'#8a6f7c',dir=Math.sign(b-a);
   const label=a===b?x(a)+58:(x(a)+x(b))/2,anchor=a===b?'start':'middle';
   return `${a===b?`<path d="M${x(a)} ${y-10}h38v22h-32" fill="none" stroke="${color}" stroke-width="2"/><path d="M${x(a)+12} ${y+6}l-8 6 8 6" fill="none" stroke="${color}" stroke-width="2"/>`:`<path d="M${x(a)} ${y}H${x(b)-dir*3}M${x(b)-dir*11} ${y-6}L${x(b)-dir*3} ${y}L${x(b)-dir*11} ${y+6}" fill="none" stroke="${color}" stroke-width="2"/>`}
   <text x="${label}" y="${a===b?y+6:y-10}" text-anchor="${anchor}" font-size="16" font-weight="500" fill="${look==='hot'?'#d81b60':'#3f3a42'}" stroke="#fff" stroke-width="6" paint-order="stroke">${i+1}. ${text}</text>`;}).join('')}</svg>
  <div class="lanes">${lanes.map(([name,title],i)=>`<div class="n ${i===2?'core':''}" style="left:${x(i)-92}px"><i>${icon(name)}</i><div><b>${title}</b></div></div>`).join('')}</div>
  <div class="foot"><span>${icon('Repeat2',18)}${t('The same key again replays the stored answer.','같은 키로 다시 오면 저장된 답을 돌려줍니다.')}</span><span>${icon('Undo2',18)}${t('A failed or stopped turn returns the held pearls.','실패하거나 멈춘 요청은 예약한 펄을 돌려줍니다.')}</span></div>`,links:[]};},

 'architecture-data':t=>{
  const table=(at,name,fields,text,look='')=>`<div class="t ${look}" id="${at}"><code class="${name.length>20?'long':''}">${name}</code><p>${text}</p><ul>${fields.map(([field,key])=>`<li><span>${field}</span>${key?`<em>${key}</em>`:''}</li>`).join('')}</ul></div>`;
  return {title:t('Data model','데이터 구조'),body:`<p class="lead">${t('An arrow points to the row it belongs to.','화살표는 속한 쪽을 가리킵니다.')}</p><div style="display:grid;grid-template-columns:repeat(4,1fr);gap:60px 56px;align-items:start">
  ${table('users','users',[['id','PK'],['privy_did']],t('One row per sign-in','로그인마다 한 줄'))}${table('works','works',[['id','PK'],['owner_id','FK']],t('A story in the studio','스튜디오의 작품'))}${table('versions','work_versions',[['id','PK'],['work_id','FK']],t('Frozen at each publish','발행할 때마다 고정'))}${table('ledger','credit_ledger',[['user_id','FK'],['turn_request_id','FK']],t('Append-only pearls','추가만 되는 펄 장부'))}
  ${table('chats','chats',[['user_id','FK'],['work_version_id','FK']],t('Stays on its version','시작한 버전에 머묾'))}${table('messages','messages',[['chat_id','FK'],['parent_id',t('tree','갈래')]],t('A tree, not a list','목록이 아닌 나무 구조'),'core')}${table('events','chat_message_presentations',[['message_id','FK'],['statuses, endings']],t('What a reply caused','답이 일으킨 사건'),'core')}${table('turns','turn_requests',[['chat_id','FK'],['status, response']],t('One per message sent','보낸 메시지마다 하나'))}
  ${table('state','chat_state',[['chat_id','PK'],['active_message_id','FK']],t('Which path is open','지금 열린 길'))}${table('memory','chat_memories',[['chat_id','FK'],['anchor_id','FK']],t('Notes tied to a message','메시지에 묶인 기억'),'core')}${table('jobs','chat_summary_jobs',[['anchor_id','FK'],['state, attempts']],t('Waiting for the keeper','정리를 기다리는 구간'))}<div></div></div>`,
  links:[link('works:l','users:r'),link('versions:l','works:r'),link('chats:t','users:b'),link('messages:l','chats:r'),link('events:l','messages:r'),link('chats:t.8','versions:b'),link('ledger:b','turns:t'),link('state:t','chats:b'),link('memory:t','messages:b.4'),link('jobs:t','messages:b.7')]};},
};

const css=`*{box-sizing:border-box;margin:0;padding:0}html,body{background:transparent}body{width:${width}px;font-family:Pretendard,sans-serif;color:#18181b;line-height:1.45;word-break:keep-all}
.f{position:relative;border:1.5px solid #efe3e9;border-radius:24px;background:#fff;padding:36px 42px 42px}h2{font-size:27px;font-weight:700;margin-bottom:26px}
.stack{display:flex;flex-direction:column;gap:30px}.side{display:grid;gap:30px;align-content:space-between}.spread{display:flex;flex-direction:column;justify-content:space-between;gap:30px}.side .z{align-self:start}
.z{display:flex;flex-direction:column;border:1.5px solid #eee4e9;border-radius:18px;background:#fcfafb;padding:14px 16px 16px}.z.hot{background:#fff3f8;border-color:#ffb9d3}h3{font-size:16px;font-weight:600;color:#4b4149;margin-bottom:11px;white-space:pre}.hot>h3{color:#d81b60}h3 small{font-size:15px;font-weight:500;color:#978d99;margin-left:10px}
.g{flex:1;display:grid;grid-template-columns:repeat(3,1fr);gap:12px}.n{display:flex;gap:11px;align-items:flex-start;background:#fff;border:1.5px solid #e9dde3;border-radius:12px;padding:12px 13px;min-width:0}.n i{color:#8a6f7c;flex:none;height:23px;display:flex;align-items:center}.n b,.r b,.c b{display:block;font-size:17px;font-weight:600;line-height:23px}.n p,.r p,.c p{font-size:15.5px;color:#716a76;margin-top:2px;line-height:1.42}
.n.core{border-color:#ffc9dc}.n.core i{color:#ff2d7a}.n.dark{background:#2b0d1a;border-color:#2b0d1a;color:#fff}.n.dark p{color:#f3c9d8}.n.dark i{color:#ff7fae}.n.tall{flex-direction:column;gap:8px;padding:17px 17px 18px}
.r{display:flex;gap:12px;background:#fff;border:1.5px solid #ffc9dc;border-radius:12px;padding:13px 14px}.r em{font-style:normal;flex:none;width:25px;height:25px;border-radius:50%;background:#ff2d7a;color:#fff;font-size:15px;font-weight:600;display:grid;place-items:center}
.c{display:grid;grid-template-columns:92px 1fr 130px 176px;gap:20px;align-items:center;border:1.5px solid #e9dde3;border-radius:12px;padding:13px 20px;margin-bottom:9px;background:#fff}.c>span{font-size:16px;color:#4b4149}.c.head{border-color:transparent;padding-block:0 4px}.c.head span{color:#978d99;font-size:15.5px;font-weight:500}.c.sys{background:#2b0d1a;border-color:#2b0d1a;color:#fff}.c.sys p,.c.sys>span{color:#f3c9d8}.c.core{background:#fff3f8;border-color:#ffb9d3}.c.grow{padding-block:34px;background:repeating-linear-gradient(135deg,#fff 0 12px,#fdf8fa 12px 24px)}
code{font-family:ui-monospace,Menlo,monospace;font-size:15.5px}.c code{color:#d81b60}.c.sys code{color:#ff9dc0}.foot{display:flex;justify-content:space-between;gap:24px;margin-top:22px;font-size:16px;color:#4b4149}.foot span{display:flex;gap:9px;align-items:center}.foot svg{color:#ff2d7a;flex:none}
h2+.lead{margin:-20px 0 22px;font-size:16px;color:#716a76}.lanes{position:absolute;inset:93px 42px auto}.lanes .n{position:absolute;width:184px;justify-content:center;align-items:center}
.t{border:1.5px solid #e9dde3;border-radius:14px;background:#fff;overflow:hidden}.t code{display:block;padding:11px 14px 0;font-size:15px;font-weight:600;letter-spacing:-.02em;white-space:nowrap}.t code.long{font-size:13.6px;letter-spacing:-.05em}.t p{padding:2px 14px 10px;font-size:15.5px;color:#716a76}.t ul{list-style:none;border-top:1.5px solid #f3eaee;padding:8px 14px 10px;background:#fcfafb}.t li{display:flex;justify-content:space-between;gap:8px;font:15px/1.65 ui-monospace,Menlo,monospace;color:#4b4149;white-space:nowrap;letter-spacing:-.02em}.t em{font-style:normal;color:#ff2d7a;font-size:14.5px}.t.core{border-color:#ffb9d3}.t.core ul{background:#fff3f8;border-color:#ffd9e6}
#links{position:absolute;inset:0;overflow:visible;pointer-events:none}`;

/** Runs in the page: draws each link as a line with square turns, from the boxes' real places. Returns what does not fit. */
function connect(links){
 document.querySelectorAll('.z').forEach((zone,i)=>{zone.id||=`z${i}`;});
 const frame=document.querySelector('.f').getBoundingClientRect(),paths=[];
 const point=text=>{const [,id,side,,part]=/^(\w+):([trbl])(\.(\d+))?$/.exec(text),box=document.getElementById(id).getBoundingClientRect(),share=part?Number(`0.${part}`):.5,across=side==='t'||side==='b';
  return {side,x:across?box.left+box.width*share-frame.left:(side==='l'?box.left-3:box.right+3)-frame.left,y:across?(side==='t'?box.top-3:box.bottom+3)-frame.top:box.top+box.height*share-frame.top};};
 const head=({x,y,side})=>{const [dx,dy]={t:[0,-1],b:[0,1],l:[-1,0],r:[1,0]}[side],long=9,wide=6;return `M${x+dx*long+dy*wide} ${y+dy*long+dx*wide}L${x} ${y}L${x+dx*long-dy*wide} ${y+dy*long-dx*wide}`;};
 for(const {from,to,look} of links){const a=point(from),b=point(to),flat='lr'.includes(a.side);let d;
  if(look==='loop'){const out=Math.min(a.x,b.x)-19;d=`M${a.x} ${a.y}H${out}V${b.y}H${b.x}`;}
  else if(!flat&&'lr'.includes(b.side))d=`M${a.x} ${a.y}V${b.y}H${b.x}`;
  // Boxes that almost line up get a straight line; a step of a few pixels looks like a mistake.
  else if(flat){if(Math.abs(a.y-b.y)<26)a.y=b.y=(a.y+b.y)/2;const mid=(a.x+b.x)/2;d=`M${a.x} ${a.y}H${mid}V${b.y}H${b.x}`;}
  else{if(Math.abs(a.x-b.x)<26)a.x=b.x=(a.x+b.x)/2;const mid=(a.y+b.y)/2;d=`M${a.x} ${a.y}V${mid}H${b.x}V${b.y}`;}
  paths.push(`<path d="${d}${head(b)}${look==='both'?head(a):''}"/>`);
  }
 document.querySelector('.f').insertAdjacentHTML('beforeend',`<svg id="links" width="${frame.width}" height="${frame.height}" fill="none" stroke="#c08aa2" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">${paths.join('')}</svg>`);
 const wrong=[...document.querySelectorAll('.n,.t,.c,.r,.z')].filter(box=>box.scrollWidth>box.clientWidth+1||box.getBoundingClientRect().right>frame.right-20).map(box=>box.innerText.split('\n')[0]);
 for(const text of document.querySelectorAll('svg text')){const box=text.getBoundingClientRect();if(box.left<frame.left+2||box.right>frame.right-10)wrong.push(text.textContent);}
 return {wrong,height:Math.ceil(frame.height)};
}

const fonts=new URL('public/',root),face=await fontCss();
async function fontCss(){for(const name of await readdir(new URL('src/',root),{recursive:true}))if(name.endsWith('.css')){const text=await readFile(new URL(`src/${name}`,root),'utf8');if(text.includes('/fonts/pretendard'))return [...text.matchAll(/@font-face\{[^}]*pretendard[^}]*\}/gi)].map(match=>match[0]).join('');}throw new Error('Pretendard를 찾지 못했어요.');}
let page='';
const server=createServer(async(request,response)=>{if(!request.url.startsWith('/fonts/')){response.setHeader('content-type','text/html');response.end(page);return;}try{response.end(await readFile(new URL(`.${request.url}`,fonts)));}catch{response.statusCode=404;response.end();}});
await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));
const chrome=await startChrome();let bad=0;
try{const tab=await chrome.tab({width,height:1000,touch:false});
 for(const [name,draw] of Object.entries(pictures).filter(([name])=>name.includes(only)))for(const language of ['en','ko']){
  const {title,body,links}=draw((en,ko)=>language==='en'?en:ko);
  page=`<!doctype html><html lang="${language}"><meta charset="utf-8"><style>${face}${css}</style><div class="f"><h2>${title}</h2>${body}</div></html>`;
  await tab.open(`http://127.0.0.1:${server.address().port}/${name}-${language}`,'');await tab.until("document.querySelector('.f')&&document.readyState==='complete'");await tab.run('document.fonts.ready.then(()=>1)');
  const {wrong,height}=await tab.run(`(${connect})(${JSON.stringify(links)})`);if(wrong.length){bad++;console.log(`넘침  ${name}-${language}  ${wrong.join(' | ')}`);}
  await writeFile(new URL(`docs/assets/${name}-${language}.webp`,root),await tab.picture({format:'webp',quality:92,scale:2,width,height}));console.log(`${name}-${language}  ${width}×${height}`);
 }
}finally{await chrome.close();server.close();}
process.exit(bad?1:0);
