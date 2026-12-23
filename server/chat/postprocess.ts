import type {PrivateWorkConfig} from '../../src/shared/contracts.ts';
import {isBundledStoryImage} from '../media/bundled.ts';
export interface ChatAsset {code:string;url:string;alt:string}
export function isSafeImageUrl(value:string):boolean {
  if(isBundledStoryImage(value))return true;
  if(/^\/api\/studio\/media\/[0-9a-f-]{36}\/[0-9a-f]{64}$/.test(value))return true;
  try {const url=new URL(value);return url.protocol==='https:'&&!url.username&&!url.password;}catch{return false;}
}
export function postprocessOutput(raw:string, options:{personaName?:string;characterName?:string;assets?:ChatAsset[];endings?:PrivateWorkConfig['endings'];episode?:{id:string;title:string}|null;stats?:Array<{id:string}>}={}) {
  const images:Array<{url:string;alt:string}>=[],statuses:string[]=[],endings:Array<{endingId:string;title:string}>=[],episodes:Array<{episodeId:string;title:string}>=[],stats:Record<string,number>={};
  let text=raw.replace(/\{\{img:([^{}]*)\}\}/g,(_,code:string)=>{
    const asset=options.assets?.find(a=>a.code===code);
    if(asset&&isSafeImageUrl(asset.url))images.push({url:asset.url,alt:asset.alt}); return '';
  }).replace(/```status\s*\n?([\s\S]*?)```/g,(_,status:string)=>{statuses.push(status.trim());return '';})
    // Claude often leaves out the word `status`; a closing block made only of "label: value" lines is the same thing.
    .replace(/```[ \t]*\n((?:[^\n`:]{1,40}:[^\n`]*\n)+)```(?=\s*(?:\{\{[^{}]*\}\}\s*)*$)/,(_,status:string)=>{statuses.push(status.trim());return '';})
    .replace(/\{\{ending:([^{}]*)\}\}/g,(_,key:string)=>{
      const ending=options.endings?.find(e=>e.id===key);if(ending)endings.push({endingId:ending.id,title:ending.title});return '';
    }).replace(/\{\{episode:([^{}]*)\}\}/g,(_,key:string)=>{
      // Only the current episode can be completed; a stale or invented id is dropped.
      if(options.episode&&options.episode.id===key.trim()&&!episodes.length)episodes.push({episodeId:options.episode.id,title:options.episode.title});return '';
    }).replace(/\{\{stat:([a-z][a-z0-9_]{0,31})([+-][1-3])\}\}/g,(_,id:string,delta:string)=>{
      // Declared stats only, at most ±3 per marker; the fold clamps to the author's range.
      if(options.stats?.some(s=>s.id===id))stats[id]=(stats[id]??0)+Number(delta);return '';
    }).replaceAll('{{user}}',options.personaName??'사용자').replaceAll('{{char}}',options.characterName??'등장인물');
  // Never expose incomplete/unknown control markers, including a truncated status block.
  text=text.replace(/\{\{[\s\S]*?(?:\}\}|$)/g,'').replace(/```status[\s\S]*$/g,'').trim();
  return {text,images,statuses,endings,episodes,stats};
}
