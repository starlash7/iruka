import {readFile} from 'node:fs/promises';

/** Records what is written on the card. Every letter counts as a full square, wider than any real letter. */
function recorder(){
 const texts=[],images=[];let align='left';
 const ctx={font:'',fillStyle:'',textBaseline:'',globalAlpha:1,
  set textAlign(value){align=value;},get textAlign(){return align;},
  measureText:text=>({width:[...text].length*Number(/(\d+)px/.exec(ctx.font)[1])}),
  fillText(text,x,y){const width=ctx.measureText(text).width;texts.push({text,left:align==='right'?x-width:align==='center'?x-width/2:x,right:align==='right'?x:align==='center'?x+width/2:x+width,y});},
  drawImage(...args){images.push(args);},createLinearGradient:()=>({addColorStop(){}}),fillRect(){},beginPath(){},roundRect(){},fill(){},save(){},restore(){},clip(){}};
 return {ctx,texts,images,all:()=>texts.map(item=>item.text).join('\n')};
}
export default {
 title:'도착한 결말을 그림 한 장으로 나눌 수 있고, 그 그림이 결말을 흘리지 않는다',
 input:'「달 없는 궁」을 끝까지 읽고 "엔딩 공유"를 누른다. 아주 긴 제목, 그림이 없는 작품, 그림을 못 만든 기기, 공유 기능이 없는 브라우저, 공유 창을 닫은 경우도 본다.',
 expected:'그림에는 본 결말의 제목, 작품 제목, 실제로 모은 엔딩 수, 이루카 주소만 있다. 그림을 못 보내면 글과 링크를 보낸다.',
 criteria:{
  showsWhatWasReached:'그림에 본 결말 제목, 작품 제목, 서버가 센 엔딩 수, 주소가 있는가?',
  keepsTheStorySecret:'그림과 공유 글에 결말 글, 결말 조건, 못 본 결말 제목이 없는가?',
  longTitlesStayInside:'띄어쓰기 없는 80자 제목도 모든 글자가 그림 안에 있고 서로 겹치지 않는가?',
  worksWithoutArt:'작품 그림이 없어도 같은 글이 그려지는가?',
  sendsThePicture:'그림을 받을 수 있는 기기에는 PNG 파일과 작품 링크를 함께 보내는가?',
  sendsTheLinkInstead:'그림을 못 받거나 못 만든 기기에는 글과 링크를 보내는가?',
  copiesWithoutShareSheet:'공유 기능이 없으면 글과 링크를 복사하고 복사됐다고 알리는가?',
  closingIsNotAnError:'공유 창을 닫으면 복사하지 않고 조용히 끝나는가?',
 },
 async run(world){
  const {drawEndingCard,shareEnding,cardWidth,cardHeight}=await import('../../src/features/chat/endingImage.ts');
  const {endings}=JSON.parse(await readFile(new URL('../../seed/works/moonless-palace/work.json',import.meta.url),'utf8')).privateConfig;
  const reader=world.reader('case-32'),chat=await reader.open('moonless-palace');
  await chat.say('그릇을 살핀다','윤서가 끄덕인다.\n{{episode:ep-1}}');
  await chat.say('냄새를 맡는다','쓴 냄새가 난다.\n{{episode:ep-2}}');
  await chat.say('장부를 본다','먹빛이 다르다.\n{{episode:ep-3}}');
  await chat.say('홀로 범인을 쫓는다','후원으로 향한다.');
  await chat.say('한씨를 부른다','한씨가 돌아선다.\n{{episode:ep-5}}');
  const view=await chat.view(),ending=view.messages.find(item=>item.id===view.chat.activeMessageId).ending,collection=await reader.api.getEndings(view.chat.workId);
  const card={title:ending.title,workTitle:view.title,collection,address:'playiruka.space'},art={width:832,height:1216},logo={width:360,height:112};
  const full=recorder(),bare=recorder(),long=recorder();
  drawEndingCard(full.ctx,card,{art,logo});drawEndingCard(bare.ctx,card,{art:null,logo:null});
  drawEndingCard(long.ctx,{...card,title:'가'.repeat(80),workTitle:'나'.repeat(80)},{art,logo});
  const rows=[...new Set(long.texts.map(item=>item.y))].sort((a,b)=>a-b);
  const url='https://playiruka.space/works/w',png=new File(['x'],'iruka-ending.png',{type:'image/png'});
  const device=options=>{const sent=[],copied=[];return {sent,copied,navigator:{clipboard:{writeText:async text=>{copied.push(text);}},...options.share&&{share:async data=>{if(options.closed)throw new DOMException('closed','AbortError');sent.push(data);}},...options.files&&{canShare:data=>!!data.files}}};};
  const share=async(options,image)=>{const target=device(options);return {...target,result:await shareEnding({...card,url,image},target.navigator)};};
  const picture=await share({share:true,files:true},png),noFiles=await share({share:true},png),noImage=await share({share:true,files:true},null),desktop=await share({},png),closed=await share({share:true,files:true,closed:true},png);
  const secrets=[...endings.flatMap(item=>[item.text,item.condition]),...endings.filter(item=>item.id!==ending.id).map(item=>item.title)].filter(Boolean);
  const shown=`${full.all()}\n${picture.sent[0]?.text}\n${desktop.copied[0]}`;
  const plain=sent=>sent.length===1&&!sent[0].files&&sent[0].url===url&&sent[0].text.includes(ending.title);
  return {
   showsWhatWasReached:full.texts.some(item=>item.text===ending.title)&&full.all().includes(view.title)&&collection.reached===1&&full.all().includes(`${collection.reached} / ${collection.total}`)&&full.all().includes('playiruka.space')&&full.images.length===2,
   keepsTheStorySecret:secrets.length>6&&secrets.every(text=>!shown.includes(text)),
   longTitlesStayInside:long.texts.every(item=>item.left>=0&&item.right<=cardWidth&&item.y<=cardHeight)&&rows.every((y,index)=>!index||y-rows[index-1]>=30)&&long.all().includes('…'),
   worksWithoutArt:bare.images.length===0&&full.texts.every(item=>bare.all().includes(item.text)),
   sendsThePicture:picture.sent.length===1&&picture.sent[0].files[0]===png&&picture.sent[0].url===url&&picture.result==='shared',
   sendsTheLinkInstead:plain(noFiles.sent)&&plain(noImage.sent),
   copiesWithoutShareSheet:desktop.result==='copied'&&desktop.copied[0].endsWith(url),
   closingIsNotAnError:closed.result==='closed'&&closed.copied.length===0,
  };
 }};
