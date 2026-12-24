/** Input louder than this is taken as the caller's voice (0–1, after the browser's noise suppression). */
const VOICED=0.02

/** Measures what the caller experiences: from their last sound to the agent's first. */
export class ReplyClock{
 readonly replies:number[]=[]
 private lastSound:number|null=null
 heard(level:number,at:number){if(level>=VOICED)this.lastSound=at}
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
 /** When the current phrase started playing. */
 get since(){return this.from}
 /** The caller spoke over it and playback was dropped. True when there was something to cut off. */
 cut(now:number){
  const was=this.speaking(now)
  this.playedTo=now;this.to=0;this.length=0
  return was
 }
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
/** Adds a transcript message. A growing version of the last line replaces it; a further part of the same turn joins it. */
export function addLine(lines:SpokenLine[],next:SpokenLine):SpokenLine[]{
 const text=next.text.trim(),last=lines.at(-1)
 if(!text)return lines
 if(last?.speaker!==next.speaker)return [...lines,{...next,text}]
 return [...lines.slice(0,-1),{...last,text:text.startsWith(last.text)?text:`${last.text} ${text}`}]
}

export function replySummary(ms:number[]){
 if(!ms.length)return null
 const sorted=[...ms].sort((a,b)=>a-b)
 return {typical:sorted[Math.floor((sorted.length-1)/2)],slowest:sorted[sorted.length-1]}
}
export const seconds=(ms:number)=>`${(ms/1000).toFixed(1)} s`
