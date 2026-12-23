import type {EndingCollection} from '../discover/readerApi';

/** The picture a reader sends when they reach an ending. It names the ending they saw and never quotes it: friends have not read it yet. */
export type EndingCardInfo={title:string;workTitle:string;collection:EndingCollection|null;address:string};
type Picture=CanvasImageSource&{width:number;height:number};
export const cardWidth=1080,cardHeight=1350;
const margin=72,artHeight=900,inner=cardWidth-margin*2;
const font=(weight:number,size:number)=>`${weight} ${size}px Pretendard, -apple-system, sans-serif`;

/** Breaks at spaces where it can, inside a word where it must, and ends with … when the lines run out. */
function wrap(ctx:CanvasRenderingContext2D,text:string,maxLines:number):string[]{
 const fits=(line:string)=>ctx.measureText(line).width<=inner;
 let rest=[...text.replace(/\s+/g,' ').trim()];const lines:string[]=[];
 while(rest.length){
  let end=rest.length;while(end>1&&!fits(rest.slice(0,end).join('')))end--;
  if(end<rest.length&&lines.length===maxLines-1){while(end>1&&!fits(`${rest.slice(0,end).join('')}…`))end--;lines.push(`${rest.slice(0,end).join('').trimEnd()}…`);break;}
  if(end<rest.length&&rest[end]!==' '){const space=rest.lastIndexOf(' ',end-1);if(space>0)end=space;}
  lines.push(rest.slice(0,end).join(''));rest=rest.slice(rest[end]===' '?end+1:end);
 }
 return lines;
}
export function drawEndingCard(ctx:CanvasRenderingContext2D,card:EndingCardInfo,{art,logo}:{art:Picture|null;logo:Picture|null}){
 ctx.fillStyle='#fff0f5';ctx.fillRect(0,0,cardWidth,cardHeight);
 if(art){
  const scale=Math.max(cardWidth/art.width,artHeight/art.height),width=cardWidth/scale,height=artHeight/scale;
  // Covers keep faces near the top, so a tall picture loses its lower part.
  ctx.drawImage(art,(art.width-width)/2,(art.height-height)*.15,width,height,0,0,cardWidth,artHeight);
  const fade=ctx.createLinearGradient(0,artHeight-320,0,artHeight);fade.addColorStop(0,'rgba(255,240,245,0)');fade.addColorStop(1,'#fff0f5');
  ctx.fillStyle=fade;ctx.fillRect(0,artHeight-320,cardWidth,321);
 }
 ctx.textBaseline='alphabetic';ctx.textAlign='left';
 ctx.font=font(800,68);const title=wrap(ctx,card.title,2);
 let y=1118-(title.length-1)*84;
 ctx.font=font(800,30);ctx.fillStyle='#e0185f';
 ctx.fillText(card.collection?.total?`엔딩 ${card.collection.reached} / ${card.collection.total}`:'엔딩',margin,y-92);
 ctx.font=font(800,68);ctx.fillStyle='#18181b';
 for(const line of title){ctx.fillText(line,margin,y);y+=84;}
 ctx.font=font(600,34);ctx.fillStyle='#684652';ctx.fillText(wrap(ctx,card.workTitle,1)[0]??'',margin,y-20);
 if(logo)ctx.drawImage(logo,margin-8,1238,206,206*logo.height/logo.width);
 ctx.font=font(600,30);ctx.fillStyle='#716a76';ctx.textAlign='right';ctx.fillText(card.address,cardWidth-margin,1284);
}
/** A picture that is missing or that another site refuses to lend is left out; the card still works. */
function load(url:string|null):Promise<HTMLImageElement|null>{
 if(!url)return Promise.resolve(null);
 return new Promise(resolve=>{const image=new Image();image.crossOrigin='anonymous';image.onload=()=>resolve(image);image.onerror=()=>resolve(null);image.src=url;});
}
export async function createEndingImage(card:EndingCardInfo,artUrl:string|null):Promise<File|null>{
 const canvas=document.createElement('canvas');canvas.width=cardWidth;canvas.height=cardHeight;
 const ctx=canvas.getContext('2d');if(!ctx)return null;
 // Only the font pieces these letters need are fetched.
 const letters=`${card.title}${card.workTitle}${card.address}엔딩 0123456789/…`;
 const [art,logo]=await Promise.all([load(artUrl),load('/brand/iruka-wordmark-small.webp'),...[600,800].map(weight=>document.fonts.load(font(weight,34),letters).catch(()=>[]))]) as [HTMLImageElement|null,HTMLImageElement|null];
 drawEndingCard(ctx,card,{art,logo});
 const blob=await new Promise<Blob|null>(resolve=>canvas.toBlob(resolve,'image/png'));
 return blob&&new File([blob],'iruka-ending.png',{type:'image/png'});
}
export async function shareEnding({title,workTitle,collection,url,image}:Omit<EndingCardInfo,'address'>&{url:string;image:File|null},device:Pick<Navigator,'clipboard'>&Partial<Pick<Navigator,'share'|'canShare'>>):Promise<'shared'|'copied'|'closed'>{
 const text=`「${workTitle}」에서 '${title}' 엔딩을 봤어요.${collection?` (${collection.reached}/${collection.total})`:''}`;
 try{
  if(!device.share){await device.clipboard.writeText(`${text} ${url}`);return 'copied';}
  const files=image?[image]:[];
  await device.share({title,text,url,...files.length&&device.canShare?.({files})&&{files}});return 'shared';
 }catch{return 'closed';/* the reader closed the share sheet */}
}
