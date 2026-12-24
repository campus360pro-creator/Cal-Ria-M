import type {ConversationAgent} from '@sarvam/voice-agents-sdk/browser'
import type {StartedCall,TestCallResult} from '../api/voice'
import {recordCall} from './voice-recording'
import {addLine,AgentVoice,isVoiced,loudness,ReplyClock,type SpokenLine} from './voice-timing'

export type SessionState='connecting'|'listening'|'speaking'
type Hooks={onState:(state:SessionState)=>void;onLines:(lines:SpokenLine[])=>void;/** `recording` resolves to the audio of both sides, or null when it was not or could not be recorded. */
 onEnd:(result:TestCallResult,recording:Promise<Blob|null>)=>void}
export type VoiceSession={end:()=>void;mute:(muted:boolean)=>void}

/** 16 kHz in and out: more detail than a phone line, and no needless conversion at the service. */
const RATE=16_000
const CONNECT_SECONDS=15
/** shortcut: fixed time for the goodbye to finish playing; use a playback-finished event once the SDK reports one. */
const GOODBYE_MS=2_500
/** How often the screen catches up with who is talking. */
const WATCH_MS=100

/** A clear message for a microphone that cannot be used, before anything is billed. */
export async function checkMicrophone(){
 if(!navigator.mediaDevices)throw Error('This browser cannot use the microphone here. Open the app over https or on localhost.')
 try{(await navigator.mediaDevices.getUserMedia({audio:true})).getTracks().forEach(track=>track.stop())}
 catch(e){throw Error(e instanceof DOMException&&e.name==='NotAllowedError'?'Allow the microphone for this site, then start again.':'No working microphone was found.')}
}

/**
 * One live conversation in the browser. Audio goes straight between the browser and Sarvam; our API only hands out the
 * single-use address (`connectBase`). `onEnd` is called exactly once, whoever ends the call. With `record`, both voices
 * are recorded from the first word to the last, however long the call runs.
 */
export async function openSession(connectBase:string,call:StartedCall,record:boolean,hooks:Hooks):Promise<VoiceSession>{
 const {ConversationAgent,BrowserAudioInterface,InteractionType}=await import('@sarvam/voice-agents-sdk/browser')
 const clock=new ReplyClock(),voice=new AgentVoice(),recorder=record?await recordCall(RATE):null
 let lines:SpokenLine[]=[],interruptions=0,connectedAt=0,ended=false,muted=false,watch=0,agent:ConversationAgent|null=null
 let refuse:(reason:Error)=>void=()=>undefined
 const refused=new Promise<never>((_,reject)=>{refuse=reject})
 const since=()=>connectedAt?Math.round(performance.now()-connectedAt):0
 const finish=(endReason:TestCallResult['endReason'])=>{
  if(ended)return
  if(!connectedAt){refuse(Error('not connected'));return}
  ended=true
  window.clearTimeout(limit)
  window.clearInterval(watch)
  const durationMs=since(),providerId=agent?.getInteractionId()??null
  void agent?.stop().catch(()=>undefined)
  hooks.onEnd({providerId,durationMs,endReason,transcript:lines,metrics:{replyMs:clock.replies,interruptions}},recorder?.stop()??Promise.resolve(null))
 }
 const limit=window.setTimeout(()=>finish('time_limit'),call.maxMinutes*60_000)
 /** The microphone, also listened to here: the SDK stops reporting its level while it believes the agent is talking. */
 class Microphone extends BrowserAudioInterface{
  override start(send:Parameters<InstanceType<typeof BrowserAudioInterface>['start']>[0]){
   return super.start((audio,frames)=>{
    const now=performance.now()
    // Sound picked up while the agent talks is mostly its own voice from the speaker.
    if(!muted&&!voice.speaking(now))clock.heard(loudness(audio as Uint8Array),now)
    return send(audio,frames)
   })
  }
 }
 const update=()=>{
  if(ended||!connectedAt)return
  const now=performance.now(),speaking=voice.speaking(now)
  if(speaking){
   clock.spoke(voice.since)
   // The service sends no transcript of the greeting it is given to say.
   if(!lines.some(line=>line.speaker==='agent')){lines=[{speaker:'agent',text:call.start.greeting,atMs:since()},...lines];hooks.onLines(lines)}
  }
  hooks.onState(speaking?'speaking':'listening')
 }
 agent=new ConversationAgent({
  apiKey:'',baseUrl:connectBase,
  // The address route ignores these; the real ids and the key stay on our server.
  config:{org_id:'crm',workspace_id:'crm',app_id:'agent',user_identifier:call.call.id,user_identifier_type:'custom',interaction_type:InteractionType.CALL,input_sample_rate:RATE,output_sample_rate:RATE,
   agent_variables:call.start.variables,initial_language_name:call.start.language as never,initial_bot_message:call.start.greeting},
  audioInterface:new Microphone(RATE),
  audioCallback:async message=>{
   const audio=Uint8Array.from(atob(message.audio_base64??''),c=>c.charCodeAt(0))
   if(!audio.length)return
   voice.chunk(isVoiced(loudness(audio)),audio.length/2/RATE*1000,performance.now())
   recorder?.agent(audio)
  },
  stateCallback:state=>{if(String(state)==='connected'&&!connectedAt){connectedAt=performance.now();watch=window.setInterval(update,WATCH_MS);update()}},
  transcriptCallback:async message=>{lines=addLine(lines,{speaker:String(message.role)==='user'?'caller':'agent',text:message.content,atMs:since()});hooks.onLines(lines)},
  // The agent said goodbye.
  endCallback:async()=>{if(!ended)window.setTimeout(()=>finish('agent'),GOODBYE_MS)},
  telemetryCallback:event=>{
   // Sent whenever the caller starts talking; it is an interruption only if the agent was talking.
   if(event.name==='user_interrupted'){
    recorder?.cut()
    if(voice.cut(performance.now())){interruptions++;update()}
   }
   // The service also ends a call itself, for instance after a long silence: then endCallback has it, goodbye included.
   if((event.name==='session_ended'&&!('initiatedBy' in event.properties&&event.properties.initiatedBy==='agent'))||event.name==='ws_error')finish('connection')
  },
 })
 hooks.onState('connecting')
 try{
  await Promise.race([refused,agent.start().then(()=>agent?.waitForConnect(CONNECT_SECONDS)).then(ok=>{if(!ok)throw Error('timed out')})])
 }catch{
  ended=true
  window.clearTimeout(limit)
  window.clearInterval(watch)
  await agent.stop().catch(()=>undefined)
  void recorder?.stop()
  throw Error('The voice service could not be reached. Try again in a minute.')
 }
 return {end:()=>finish('caller'),mute:next=>{muted=next;recorder?.mute(next);if(next)agent.mute();else agent.unmute()}}
}
