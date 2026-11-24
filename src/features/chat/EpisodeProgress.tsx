import {Flag} from 'lucide-react';
import type {Episode} from '../../shared/episodes';
import {episodeProgress} from '../../shared/episodes';

/** Top-of-chat progress: which episode (회차) the reader is in, its goal, and dots for every episode. */
export function EpisodeProgress({episodes,completedIds}:{episodes:readonly Episode[];completedIds:readonly string[]}){
 if(!episodes.length)return null;
 const progress=episodeProgress(episodes,completedIds);
 return <section className="chat-episode-bar" aria-label="회차 진행">
  <div className="chat-episode-head">
   <span className="chat-episode-number">{progress.finished?'완결':`${progress.index+1}화`}</span>
   <strong>{progress.current?.title??'모든 회차를 마쳤어요'}</strong>
   <ol className="chat-episode-dots" aria-label={`${progress.total}화 중 ${Math.min(progress.index+(progress.finished?0:1),progress.total)}화`}>
    {episodes.map((episode,index)=><li key={episode.id} className={index<progress.index?'is-done':index===progress.index?'is-current':undefined} title={`${index+1}화 ${episode.title}`}/>)}
   </ol>
  </div>
  {progress.current?.goal&&<p className="chat-episode-goal"><Flag size={13} aria-hidden="true"/>이번 화 목표 · {progress.current.goal}</p>}
 </section>;
}
/** Shown on the message that completed an episode, with what comes next. */
export function EpisodeComplete({episodes,episodeId}:{episodes:readonly Episode[];episodeId:string}){
 const index=episodes.findIndex(item=>item.id===episodeId);if(index<0)return null;
 const next=episodes[index+1];
 return <section className="chat-episode-complete">
  <span>{index+1}화 완료</span><h2>{episodes[index].title}</h2>
  <p>{next?`다음 이야기 · ${index+2}화 ${next.title}`:'마지막 회차까지 마쳤어요.'}</p>
 </section>;
}
