import type {Database} from '../db/index.ts';
import type {ModelService} from '../core/interfaces.ts';
import {ApiError} from '../core/errors.ts';
import {loadChat,loadPath} from './repository.ts';
import {requireSafeText,type SafetyService} from './safety.ts';
const instruction=[
 '너는 한국어 인터랙티브 소설의 사용자 입력 도우미다.',
 '아래 최근 장면을 읽고, 사용자(주인공)가 다음에 보낼 만한 짧은 입력 3개를 만든다.',
 '각 입력은 40자 이내. 하나는 대사, 하나는 *지문* 형식의 행동, 하나는 이야기를 다른 방향으로 여는 선택으로 한다.',
 '상대 인물의 대사나 결말을 정하지 않는다. JSON 문자열 배열만 출력한다. 예: ["…","*…*","…"]',
].join('\n');
/** Parses the model's JSON array; anything else fails closed. */
export function parseSuggestions(text:string):string[] {
 const match=/\[[\s\S]*\]/.exec(text);if(!match)throw Error('No suggestion array');
 const values=JSON.parse(match[0]) as unknown;
 if(!Array.isArray(values))throw Error('No suggestion array');
 const items=values.filter((value):value is string=>typeof value==='string').map(value=>value.trim().slice(0,60)).filter(Boolean);
 if(!items.length)throw Error('Empty suggestions');
 return [...new Set(items)].slice(0,3);
}
/** Free reply suggestions for the active scene. One model call per assistant message: repeats reuse the cached result. */
export function createSuggestionService({db,model,safety,cacheSize=500}:{db:Database;model:ModelService;safety?:SafetyService;cacheSize?:number}) {
 const cache=new Map<string,string[]>();
 return {async suggest(userId:string,chatId:string,modelId:string,signal:AbortSignal):Promise<string[]> {
  const {chat}=await loadChat(db,userId,chatId);
  const path=await loadPath(db,chatId,chat.activeMessageId);
  const last=path.at(-1);
  if(!last||last.role!=='assistant')throw new ApiError('CONFLICT','응답을 받은 뒤에 추천 답변을 볼 수 있어요.');
  const key=`${last.id}:${modelId}`,cached=cache.get(key);if(cached)return cached;
  const scene=path.slice(-6).map(message=>`${message.role==='user'?'사용자':'이야기'}: ${message.content.slice(-1500)}`).join('\n\n');
  try{
   let text='';
   for await(const event of model.stream({messages:[{role:'system',content:instruction},{role:'user',content:scene}],signal,modelId}))if(event.type==='delta')text+=event.text;
   const items=parseSuggestions(text);
   await requireSafeText(safety,items.join('\n'),'output');
   cache.set(key,items);if(cache.size>cacheSize)cache.delete(cache.keys().next().value!);
   return items;
  }catch(error){
   if(error instanceof ApiError&&error.code==='FORBIDDEN')throw error;
   throw new ApiError('SERVICE_UNAVAILABLE','추천 답변을 만들지 못했어요.');
  }
 }};
}
