/** Story episodes (회차): the author fixes the order and each episode's goal; readers talk freely inside an episode. */
export interface Episode {id:string;title:string;goal:string}
/** Episode progress on one message path: completions are recorded on assistant messages in path order. */
export function episodeProgress(episodes:readonly Episode[],completedIds:readonly string[]){
 const done=new Set(completedIds);let index=0;
 while(index<episodes.length&&done.has(episodes[index].id))index++;
 return {index,total:episodes.length,current:episodes[index]??null,finished:episodes.length>0&&index>=episodes.length};
}
