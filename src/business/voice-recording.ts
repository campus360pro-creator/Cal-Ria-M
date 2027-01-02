/** Enough for two voices; the longest call, 55 minutes, stays under 8 MB. */
const BITS_PER_SECOND=16_000

export type CallRecorder={
 /** Adds audio the agent sent (16-bit PCM), after whatever of its audio is still waiting to play. */
 agent:(pcm:Uint8Array)=>void
 /** The caller spoke over the agent: what had not played yet is left out. */
 cut:()=>void
 mute:(muted:boolean)=>void
 /** The finished file, or null when nothing could be recorded. Safe to call once. */
 stop:()=>Promise<Blob|null>
}

/**
 * Both sides of one call mixed into a single audio file, as the caller heard it. Null where the browser cannot record;
 * the call itself goes on without it.
 */
export async function recordCall(rate:number):Promise<CallRecorder|null>{
 if(typeof MediaRecorder==='undefined')return null
 let mic:MediaStream|undefined,context:AudioContext|undefined
 try{
  mic=await navigator.mediaDevices.getUserMedia({audio:{echoCancellation:true,noiseSuppression:true}})
  context=new AudioContext()
  const mix=context.createMediaStreamDestination()
  context.createMediaStreamSource(mic).connect(mix)
  const recorder=new MediaRecorder(mix.stream,{audioBitsPerSecond:BITS_PER_SECOND}),parts:Blob[]=[]
  recorder.ondataavailable=event=>{if(event.data.size)parts.push(event.data)}
  recorder.start(1_000)
  return running(context,mic,mix,recorder,parts,rate)
 }catch{
  mic?.getTracks().forEach(track=>track.stop())
  void context?.close()
  return null
 }
}

function running(context:AudioContext,mic:MediaStream,mix:MediaStreamAudioDestinationNode,recorder:MediaRecorder,parts:Blob[],rate:number):CallRecorder{
 const waiting=new Set<AudioBufferSourceNode>()
 let next=0
 return {
  agent:pcm=>{
   const samples=Math.floor(pcm.byteLength/2)
   if(!samples||recorder.state!=='recording')return
   const view=new DataView(pcm.buffer,pcm.byteOffset,pcm.byteLength),buffer=context.createBuffer(1,samples,rate),out=buffer.getChannelData(0)
   for(let i=0;i<samples;i++)out[i]=view.getInt16(i*2,true)/32768
   const source=context.createBufferSource()
   source.buffer=buffer
   source.connect(mix)
   source.onended=()=>{waiting.delete(source)}
   next=Math.max(context.currentTime,next)
   source.start(next)
   next+=buffer.duration
   waiting.add(source)
  },
  cut:()=>{waiting.forEach(source=>source.stop());waiting.clear();next=0},
  mute:muted=>{mic.getAudioTracks().forEach(track=>{track.enabled=!muted})},
  stop:()=>new Promise(resolve=>{
   const done=()=>{
    mic.getTracks().forEach(track=>track.stop())
    void context.close()
    resolve(parts.length?new Blob(parts,{type:recorder.mimeType}):null)
   }
   if(recorder.state==='inactive'){done();return}
   recorder.onstop=done
   recorder.stop()
  }),
 }
}
