import {Flag,GitBranch} from 'lucide-react';
import type {Episode,StoryStat,StoryStep} from '../../shared/episodes';
import {storyState} from '../../shared/episodes';
import type {ReaderMessage} from '../discover/readerApi';

type State=ReturnType<typeof storyState>;
/** Story steps recorded on the selected branch, plus the in-flight preview. */
export function branchStory(episodes:readonly Episode[],stats:readonly StoryStat[],branch:readonly ReaderMessage[],preview?:{episode?:{id:string}|null;story?:StoryStep|null}):State{
 const steps:StoryStep[]=branch.map(m=>({episodes:m.episode?[m.episode.id]:[],choice:m.story?.choice??null,stats:m.story?.stats}));
 if(preview?.episode||preview?.story)steps.push({episodes:preview.episode?[preview.episode.id]:[],choice:preview.story?.choice??null,stats:preview.story?.stats});
 return storyState(episodes,steps,stats);
}
/** Top-of-chat progress: episode (회차), goal, a dot per episode, and story stats. */
export function EpisodeProgress({episodes,stats,state}:{episodes:readonly Episode[];stats:readonly StoryStat[];state:State}){
 if(!episodes.length&&!stats.length)return null;
 const label=state.finished?'완결':state.awaiting?'갈림길':`${state.index+1}화`;
 const title=state.finished?'이야기를 끝까지 마쳤어요':state.awaiting?state.awaiting.choice?.prompt||'선택의 순간':state.current?.title;
 return <section className="chat-episode-bar" aria-label="회차 진행">
  {!!episodes.length&&<div className="chat-episode-head">
   <span className={`chat-episode-number${state.awaiting?' is-choice':''}`}>{label}</span>
   <strong>{title}</strong>
   <ol className="chat-episode-dots" aria-label={`${state.total}화 중 ${Math.min(state.index+1,state.total)}화`}>
    {episodes.map((episode,index)=><li key={episode.id} className={state.completed.includes(episode.id)?'is-done':episode.id===state.current?.id?'is-current':undefined} title={`${index+1}화 ${episode.title}`}/>)}
   </ol>
  </div>}
  {state.current?.goal&&!state.awaiting&&!state.finished&&<p className="chat-episode-goal"><Flag size={13} aria-hidden="true"/>이번 화 목표 · {state.current.goal}</p>}
  {!!stats.length&&<ul className="chat-story-stats">{stats.map(stat=>{const value=state.stats[stat.id]??stat.initial;const span=Math.max(1,stat.max-stat.min);return <li key={stat.id}><span>{stat.label}</span><b>{value}</b><i aria-hidden="true"><em style={{width:`${((value-stat.min)/span)*100}%`}}/></i></li>;})}</ul>}
 </section>;
}
/** Decision point: picking sends the option's label as the reader's message. */
export function ChoiceCards({state,disabled,onPick}:{state:State;disabled:boolean;onPick:(label:string)=>void}){
 const choice=state.awaiting?.choice;if(!choice)return null;
 return <section className="chat-choice" aria-label="갈림길 선택">
  <p><GitBranch size={15} aria-hidden="true"/>{choice.prompt||'어떻게 할까요?'}</p>
  <div>{choice.options.map(option=><button type="button" key={option.id} disabled={disabled} onClick={()=>onPick(option.label)}>{option.label}</button>)}</div>
 </section>;
}
/** Shown on the message that completed an episode, with what comes next. */
export function EpisodeComplete({episodes,episodeId}:{episodes:readonly Episode[];episodeId:string}){
 const index=episodes.findIndex(item=>item.id===episodeId);if(index<0)return null;
 const episode=episodes[index],next=episode.choice?.options.length?null:episode.final?null:episodes[index+1];
 return <section className="chat-episode-complete">
  <span>{index+1}화 완료</span><h2>{episode.title}</h2>
  <p>{episode.choice?.options.length?'갈림길에 섰어요. 아래에서 선택해 주세요.':next?`다음 이야기 · ${index+2}화 ${next.title}`:'마지막 회차까지 마쳤어요.'}</p>
 </section>;
}
/** Stat changes and the decision recorded on one assistant message. */
export function StoryEffects({story,stats,episodes}:{story?:StoryStep|null;stats:readonly StoryStat[];episodes:readonly Episode[]}){
 if(!story)return null;
 const option=story.choice?episodes.find(e=>e.id===story.choice!.episodeId)?.choice?.options.find(o=>o.id===story.choice!.optionId):null;
 const changes=Object.entries(story.stats??{}).filter(([,delta])=>delta);
 if(!option&&!changes.length)return null;
 return <div className="chat-story-effects">{option&&<span className="is-choice"><GitBranch size={12} aria-hidden="true"/>선택 · {option.label}</span>}
  {changes.map(([id,delta])=><span key={id} className={delta>0?'is-up':'is-down'}>{stats.find(s=>s.id===id)?.label??id} {delta>0?`+${delta}`:delta}</span>)}</div>;
}
