import {isAiGenerated} from './aiDisclosure';
import {parseStoryLine} from '../media/storyLine';
import {useEffect,useRef,useState} from 'react';
import {Button} from '../../ui';
import type {ReaderMessage as MessageDto} from '../discover/readerApi';
import {getMessageBranch,getSiblingMessages} from './messageTree';
import type {StreamPreview} from './useChatSession';
import {ChatImage} from './ChatImage';
import {literalPattern} from './reading';
import {StoryImage} from '../media/StoryImage';
import {StatusPanel} from './StatusPanel';
import {EpisodeComplete,StoryEffects} from './EpisodeProgress';
import {EndingCard} from './EndingCard';
import type {Episode,StoryStat} from '../../shared/episodes';
export function MessageList({messages,activeId,preview,busy,actionsDisabled=false,regenerateDisabledReason=null,onAction,onSelect,search='',searchId=null,characters=[],episodes=[],stats=[],workId='',workTitle}:{workId?:string;workTitle?:string;episodes?:Episode[];stats?:StoryStat[];messages:MessageDto[];activeId:string|null;preview:StreamPreview;busy:boolean;actionsDisabled?:boolean;regenerateDisabledReason?:string|null;onAction:(kind:'edit'|'delete'|'regenerate'|'branch',message:MessageDto)=>void;onSelect:(id:string)=>void;search?:string;searchId?:string|null;characters?:Array<{name:string;imageUrl:string|null}>}){
 const viewport=useRef<HTMLDivElement>(null);const follow=useRef(true);const [below,setBelow]=useState(false);const branch=getMessageBranch(messages,activeId);
 function scrollToLatest(){viewport.current?.scrollTo({top:viewport.current.scrollHeight,behavior:'instant'});follow.current=true;setBelow(false);}
 useEffect(()=>{if(follow.current)scrollToLatest();else setBelow(true);},[activeId,preview.text,preview.images.length]);
 useEffect(()=>{if(searchId){const element=Array.from(viewport.current?.querySelectorAll<HTMLElement>('[data-message-id]')??[]).find(item=>item.dataset.messageId===searchId);element?.scrollIntoView({block:'nearest'});follow.current=false;}},[searchId,search]);
 return <div className="chat-scroll-wrap"><div className="chat-messages" ref={viewport} tabIndex={0} aria-label="대화 내용" onScroll={()=>{const el=viewport.current;if(el){follow.current=el.scrollHeight-el.clientHeight-el.scrollTop<90;if(follow.current)setBelow(false);}}}>
  {!branch.length&&!busy&&<div className="reader-state">첫 메시지를 보내 이야기를 시작하세요.</div>}
  {branch.map(message=>{const siblings=getSiblingMessages(messages,message);return <article className={`chat-message chat-message--${message.role}${message.id===searchId?' chat-message--found':''}`} data-message-id={message.id} data-ai-generated={isAiGenerated(message)||undefined} key={message.id}>
   <div className="chat-speaker">{message.role==='user'?'나':'이야기'}</div><div className="chat-message-content"><Narrative content={message.content} search={search} characters={characters}/></div>
   {message.images?.map((image,index)=><ChatImage key={index} {...image}/>)}{message.status&&<StatusPanel text={message.status} open={message.id===activeId}/>}<StoryEffects story={message.story} stats={stats} episodes={episodes}/>{message.episode&&<EpisodeComplete episodes={episodes} episodeId={message.episode.id}/>}{message.ending&&<EndingCard workId={workId} workTitle={workTitle} title={message.ending.title}/>}
   <div className="chat-message-tools">{message.role==='user'&&<Button variant="ghost" disabled={busy||actionsDisabled} onClick={event=>{event.currentTarget.focus();onAction('edit',message);}}>수정</Button>}<Button variant="ghost" disabled={busy||actionsDisabled} onClick={event=>{event.currentTarget.focus();onAction('delete',message);}}>삭제</Button><Button variant="ghost" disabled={busy||actionsDisabled} onClick={()=>onAction('branch',message)}>여기서 분기</Button>{message.role==='assistant'&&message.id===activeId&&messages.some(item=>item.id===message.parentMessageId&&item.role==='user')&&<Button variant="ghost" disabled={busy||actionsDisabled||!!regenerateDisabledReason} aria-describedby={regenerateDisabledReason?'chat-generation-status':undefined} title={regenerateDisabledReason??undefined} onClick={()=>onAction('regenerate',message)}>재생성</Button>}</div>
   {siblings.length>1&&<div className="chat-branches" aria-label="응답 분기"><Button variant="ghost" disabled={busy||actionsDisabled||siblings[0].id===message.id} onClick={()=>onSelect(siblings[siblings.findIndex(item=>item.id===message.id)-1].id)}>이전</Button><span>{siblings.findIndex(item=>item.id===message.id)+1} / {siblings.length}</span><Button variant="ghost" disabled={busy||actionsDisabled||siblings.at(-1)?.id===message.id} onClick={()=>onSelect(siblings[siblings.findIndex(item=>item.id===message.id)+1].id)}>다음</Button></div>}
  </article>;})}
  {(busy||preview.text)&&<article className="chat-message" data-ai-generated="true"><div className="chat-speaker">{busy?'응답하는 중…':'미확정 응답'}</div><Narrative content={preview.text} characters={characters}/></article>}
  {preview.images.map((item,index)=><ChatImage key={`${item.url}-${index}`} {...item}/>)}
  {preview.status&&<StatusPanel text={preview.status} open/>}
  <StoryEffects story={preview.story} stats={stats} episodes={episodes}/>
  {preview.episode&&<EpisodeComplete episodes={episodes} episodeId={preview.episode.id}/>}
  {preview.ending&&<EndingCard live workId={workId} title={preview.ending.title}/>}
 </div>{below&&!search&&<Button className="chat-latest" variant="secondary" onClick={scrollToLatest}>새 응답 ↓</Button>}</div>;
}
export function Highlight({text,query}:{text:string;query:string}){const pattern=literalPattern(query);if(!pattern)return <>{text}</>;const parts=[];let start=0;for(const match of text.matchAll(new RegExp(pattern.source,'giu'))){const index=match.index;parts.push(text.slice(start,index),<mark key={index}>{match[0]}</mark>);start=index+match[0].length;}parts.push(text.slice(start));return <>{parts}</>;}
export function Narrative({content,search='',characters=[]}:{content:string;search?:string;characters?:Array<{name:string;imageUrl:string|null}>}){const render=(text:string)=><Highlight text={text} query={search}/>;return <div className="chat-narrative">{content.split('\n').map((line,index)=>{const parsed=parseStoryLine(line);const dialogue=parsed.kind==='dialogue'?[line,parsed.speaker,parsed.text]:null;const character=dialogue?characters.filter(item=>item.name===dialogue[1]):[];return dialogue?<div className="chat-dialogue" key={index}><div className="chat-character-heading">{character.length===1&&character[0].imageUrl&&<StoryImage className="chat-character-portrait" url={character[0].imageUrl} alt="" zoomable={false}/>}<strong className="chat-character">{render(dialogue[1])}</strong></div><p>{render(dialogue[2])}</p></div>:<p key={index}>{parsed.kind==='narration'?<em>{render(parsed.text)}</em>:render(parsed.text||'\u00a0')}</p>;})}</div>;}
