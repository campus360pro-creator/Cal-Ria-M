/** Input louder than this is taken as the caller's voice (0–1, after the browser's noise suppression). */
const VOICED=0.02

/** Measures what the caller experiences: from their last sound to the agent's first. */
export class ReplyClock{
 readonly replies:number[]=[]
 private lastSound:number|null=null
 heard(level:number,at:number){if(level>=VOICED)this.lastSound=at}
 /** What was heard so far is not waiting for an answer. */
 forget(){this.lastSound=null}
 /** The agent became audible. Speaking first, or again without the caller having spoken, is not a reply. */
 spoke(at:number){
  if(this.lastSound===null)return
  this.replies.push(Math.max(0,Math.round(at-this.lastSound)))
  this.lastSound=null
 }
}

/** A shorter burst than this is line noise, not the agent talking. */
const MIN_PHRASE_MS=200
/** A longer silence than this ends what the agent was saying; shorter ones are pauses between words. */
const PHRASE_GAP_MS=700
/** Chunks arriving this much late still belong together. */
const JITTER_MS=150

/**
 * When the agent can really be heard. The service streams audio without a break, mostly silence with stray blips, so
 * neither the arrival of audio nor the SDK's speaking state says whether anyone is talking.
 */
export class AgentVoice{
 /** When the audio received so far finishes playing. */
 private playedTo=0
 private from=0
 private to=0
 private length=0
 chunk(loud:boolean,ms:number,at:number){
  const start=Math.max(at,this.playedTo)
  this.playedTo=start+ms
  if(!loud){if(this.length<MIN_PHRASE_MS)this.length=0;return}
  // A burst too short to be speech does not wait for more.
  if(!this.length||start-this.to>(this.length<MIN_PHRASE_MS?JITTER_MS:PHRASE_GAP_MS)){this.from=start;this.length=0}
  this.length+=ms
  this.to=this.playedTo
 }
 speaking(now:number){return this.length>=MIN_PHRASE_MS&&now<this.to+PHRASE_GAP_MS}
 /** When everything received so far will have been heard. */
 get until(){return this.playedTo}
 /** When the current phrase started playing. */
 get since(){return this.from}
 /** The caller spoke over it and playback was dropped. True when there was something to cut off. */
 cut(now:number){
  const was=this.speaking(now)
  this.playedTo=now;this.to=0;this.length=0
  return was
 }
}

/** Loud enough to be a person talking in any room. The level asked for never goes above this. */
const SPEECH=0.03
/** In a quiet room with little of the agent's voice coming back, speech this soft counts too. */
const SOFT=0.012
/** This much of it, with only short gaps, means the caller is speaking over the agent; a cough or a click is shorter. */
const SPEAKS_OVER_MS=200

/** Listens to the microphone for the caller speaking over the agent. */
export class CallerVoice{
 private over=0
 /** The room's steady noise, and what is left of the agent's voice after echo cancelling. */
 private noise=0
 private echo=0
 private falseAlarms=0
 /** When the caller last spoke up. */
 lastAt=0
 /** How loud a sound must be to count as speaking over the agent, in this room, now. */
 get needed(){return this.falseAlarms>=2?SPEECH:Math.min(SPEECH,Math.max(SOFT,this.noise*3,this.echo*2.5))}
 /** Adds a piece of microphone sound; true once the caller is speaking over the agent. */
 hears(level:number,ms:number,at:number,agentTalks:boolean){
  const loud=level>=this.needed
  if(level>=SPEECH)this.lastAt=at
  // The noise falls at once in a pause and rises slowly, so speech does not count as noise.
  if(!agentTalks)this.noise=level<this.noise?level:this.noise+(level-this.noise)*0.02
  else if(!loud)this.echo+=(level-this.echo)*0.1
  this.over=agentTalks?Math.max(0,this.over+(loud?ms:-ms/2)):0
  return this.over>=SPEAKS_OVER_MS
 }
 /** The agent was stopped and no words followed. Twice, and only a raised voice stops it for the rest of the call. */
 falseAlarm(){this.falseAlarms++}
}

/** Loudness (0–1) of 16-bit little-endian PCM. */
export function loudness(pcm:Uint8Array){
 const samples=new DataView(pcm.buffer,pcm.byteOffset,pcm.byteLength),count=Math.floor(pcm.byteLength/2)
 let sum=0
 for(let i=0;i<count;i++)sum+=(samples.getInt16(i*2,true)/32768)**2
 return count?Math.sqrt(sum/count):0
}
export const isVoiced=(level:number)=>level>=VOICED

export type SpokenLine={speaker:'caller'|'agent';text:string;atMs:number}
/**
 * Adds a piece of transcript. Pieces carry their own spaces and can split a word, so they are joined as they come.
 * `answering`: the agent is in the middle of its turn. A turn of the agent is one line; words of the caller that arrive
 * during it were said before it.
 */
export function addLine(lines:SpokenLine[],next:SpokenLine,answering=false):SpokenLine[]{
 const last=lines.at(-1)
 if(last?.speaker===next.speaker&&(next.speaker==='caller'||answering))return [...lines.slice(0,-1),{...last,text:last.text+next.text}]
 if(next.speaker==='caller'&&answering&&last)return [...addLine(lines.slice(0,-1),{...next,atMs:Math.min(next.atMs,last.atMs)}),last]
 return next.text.trim()?[...lines,{...next,text:next.text.trimStart()}]:lines
}

export function replySummary(ms:number[]){
 if(!ms.length)return null
 const sorted=[...ms].sort((a,b)=>a-b)
 return {typical:sorted[Math.floor((sorted.length-1)/2)],slowest:sorted[sorted.length-1]}
}
export const seconds=(ms:number)=>`${(ms/1000).toFixed(1)} s`
