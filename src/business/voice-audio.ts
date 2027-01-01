/** What the service hears and what it answers with, in Hz. */
export const HEARS=16_000,SPEAKS=24_000

const FRAME=HEARS*0.04
/** Collects the microphone into 40 ms frames of 16-bit PCM, off the main thread. */
const WORKLET=`registerProcessor('frames',class extends AudioWorkletProcessor{
 constructor(){super();this.frame=new Int16Array(${FRAME});this.at=0}
 process([input]){
  for(const x of input[0]??[]){
   this.frame[this.at++]=Math.max(-1,Math.min(1,x))*32767
   if(this.at===this.frame.length){this.port.postMessage(this.frame.buffer,[this.frame.buffer]);this.frame=new Int16Array(${FRAME});this.at=0}
  }
  return true
 }
})`

/** Hands over the microphone as PCM until the returned function is called. The browser removes the agent's own voice. */
export async function openMicrophone(onFrame:(pcm:Uint8Array)=>void):Promise<()=>void>{
 const stream=await navigator.mediaDevices.getUserMedia({audio:{channelCount:1,echoCancellation:true,noiseSuppression:true,autoGainControl:true}})
 const context=new AudioContext({sampleRate:HEARS})
 const close=()=>{stream.getTracks().forEach(track=>track.stop());void context.close()}
 try{
  const code=URL.createObjectURL(new Blob([WORKLET],{type:'text/javascript'}))
  await context.audioWorklet.addModule(code).finally(()=>URL.revokeObjectURL(code))
  const frames=new AudioWorkletNode(context,'frames',{numberOfOutputs:0})
  frames.port.onmessage=event=>onFrame(new Uint8Array(event.data as ArrayBuffer))
  context.createMediaStreamSource(stream).connect(frames)
  await context.resume()
  return close
 }catch(e){close();throw e}
}

export type Speaker={play:(pcm:Uint8Array)=>void;/** Drops everything not heard yet. */clear:()=>void;close:()=>void}
/** Plays the agent's audio in order. It arrives faster than it is spoken, so it queues here. */
export async function openSpeaker():Promise<Speaker>{
 const context=new AudioContext({sampleRate:SPEAKS}),queue=new Set<AudioBufferSourceNode>()
 await context.resume()
 let next=0
 return {
  play:pcm=>{
   const samples=Math.floor(pcm.byteLength/2)
   if(!samples)return
   const view=new DataView(pcm.buffer,pcm.byteOffset,pcm.byteLength),buffer=context.createBuffer(1,samples,SPEAKS),out=buffer.getChannelData(0)
   for(let i=0;i<samples;i++)out[i]=view.getInt16(i*2,true)/32768
   const source=context.createBufferSource()
   source.buffer=buffer
   source.connect(context.destination)
   source.onended=()=>{queue.delete(source)}
   next=Math.max(context.currentTime,next)
   source.start(next)
   next+=buffer.duration
   queue.add(source)
  },
  clear:()=>{queue.forEach(source=>source.stop());queue.clear();next=0},
  close:()=>void context.close(),
 }
}

const PIECE=0x8000
export function toBase64(bytes:Uint8Array){
 let text=''
 for(let i=0;i<bytes.length;i+=PIECE)text+=String.fromCharCode(...bytes.subarray(i,i+PIECE))
 return btoa(text)
}
export const fromBase64=(text:string)=>Uint8Array.from(atob(text),c=>c.charCodeAt(0))
