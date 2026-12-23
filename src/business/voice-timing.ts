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
