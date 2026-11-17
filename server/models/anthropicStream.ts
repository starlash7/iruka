import type {ModelEvent} from '../core/interfaces.ts';
import {object,tokens,readSseFrames} from './sseFrames.ts';
const metadata=new Set(['ping','content_block_stop']);
/** Anthropic Messages SSE: only text deltas and final token totals cross the boundary. */
export async function* readAnthropicStream(body:ReadableStream<Uint8Array>,signal:AbortSignal,maxCharacters:number):AsyncGenerator<ModelEvent> {
  let started=false,stopped=false,inputTokens=0,outputTokens=0,stopReason:unknown,text='';
  for await(const {name,data} of readSseFrames(body,signal)){
    if(stopped||typeof data.type!=='string'||(name&&name!==data.type))throw Error('Invalid provider event');
    if(data.type==='message_start'){
      if(started)throw Error('Duplicate provider start');started=true;
      const usage=object(object(data.message).usage);
      inputTokens=tokens(usage.input_tokens)+tokens(usage.cache_creation_input_tokens??0)+tokens(usage.cache_read_input_tokens??0);
      outputTokens=tokens(usage.output_tokens??0);
    }else if(!started)throw Error('Missing provider start');
    else if(data.type==='content_block_start'){if(object(data.content_block).type!=='text')throw Error('Unsupported provider content');}
    else if(data.type==='content_block_delta'){
      const delta=object(data.delta);if(delta.type!=='text_delta'||typeof delta.text!=='string')throw Error('Unsupported provider delta');
      text+=delta.text;if(text.length>maxCharacters)throw Error('Provider output too long');
      yield {type:'delta',text:delta.text};
    }else if(data.type==='message_delta'){stopReason=object(data.delta).stop_reason;outputTokens=tokens(object(data.usage).output_tokens);}
    else if(data.type==='message_stop')stopped=true;
    else if(!metadata.has(data.type))throw Error('Provider failed or returned unsupported event');
  }
  // max_tokens, refusal and pause are incomplete answers and fail closed like OpenAI's incomplete status.
  if(!stopped||!text||(stopReason!=='end_turn'&&stopReason!=='stop_sequence'))throw Error('Incomplete provider response');
  signal.throwIfAborted();yield {type:'usage',inputTokens,outputTokens};
}
