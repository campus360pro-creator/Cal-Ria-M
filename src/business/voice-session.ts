import type {ConversationAgent} from '@sarvam/voice-agents-sdk/browser'
import type {StartedCall,TestCallResult} from '../api/voice'
import {addLine,ReplyClock,type SpokenLine} from './voice-timing'

export type SessionState='connecting'|'listening'|'speaking'
type Hooks={onState:(state:SessionState)=>void;onLines:(lines:SpokenLine[])=>void;onEnd:(result:TestCallResult)=>void}
export type VoiceSession={end:()=>void;mute:(muted:boolean)=>void}

/** 16 kHz in and out: more detail than a phone line, and no needless conversion at the service. */
const RATE=16_000
const CONNECT_SECONDS=15
/** shortcut: fixed time for the goodbye to finish playing; use a playback-finished event once the SDK reports one. */
const GOODBYE_MS=2_500

/** A clear message for a microphone that cannot be used, before anything is billed. */
export async function checkMicrophone(){
 if(!navigator.mediaDevices)throw Error('This browser cannot use the microphone here. Open the app over https or on localhost.')
 try{(await navigator.mediaDevices.getUserMedia({audio:true})).getTracks().forEach(track=>track.stop())}
 catch(e){throw Error(e instanceof DOMException&&e.name==='NotAllowedError'?'Allow the microphone for this site, then start again.':'No working microphone was found.')}
}

/**
 * One live conversation in the browser. Audio goes straight between the browser and Sarvam; our API only hands out the
 * single-use address (`connectBase`). `onEnd` is called exactly once, whoever ends the call.
 */
export async function openSession(connectBase:string,call:StartedCall,hooks:Hooks):Promise<VoiceSession>{
 const {ConversationAgent,BrowserAudioInterface,InteractionType}=await import('@sarvam/voice-agents-sdk/browser')
 const clock=new ReplyClock()
 let lines:SpokenLine[]=[],interruptions=0,connectedAt=0,ended=false,agent:ConversationAgent|null=null
 let refuse:(reason:Error)=>void=()=>undefined
 const refused=new Promise<never>((_,reject)=>{refuse=reject})
 const since=()=>connectedAt?Math.round(performance.now()-connectedAt):0
 const finish=(endReason:TestCallResult['endReason'])=>{
  if(ended)return
  if(!connectedAt){refuse(Error('not connected'));return}
  ended=true
  window.clearTimeout(limit)
  const durationMs=since(),providerId=agent?.getInteractionId()??null
  void agent?.stop().catch(()=>undefined)
  hooks.onEnd({providerId,durationMs,endReason,transcript:lines,metrics:{replyMs:clock.replies,interruptions}})
 }
 const limit=window.setTimeout(()=>finish('time_limit'),call.maxMinutes*60_000)
 agent=new ConversationAgent({
  apiKey:'',baseUrl:connectBase,
  // The address route ignores these; the real ids and the key stay on our server.
  config:{org_id:'crm',workspace_id:'crm',app_id:'agent',user_identifier:call.call.id,user_identifier_type:'custom',interaction_type:InteractionType.CALL,input_sample_rate:RATE,output_sample_rate:RATE,
   agent_variables:call.start.variables,initial_language_name:call.start.language as never,initial_bot_message:call.start.greeting},
  audioInterface:new BrowserAudioInterface(RATE),
  audioLevelCallback:level=>{if(level.direction==='input')clock.heard(level.rms,performance.now())},
  stateCallback:state=>{
   const name=String(state)
   if(name==='connected')connectedAt=performance.now()
   if(name==='speaking')clock.spoke(performance.now())
   if(!ended&&(name==='listening'||name==='speaking'))hooks.onState(name)
  },
  transcriptCallback:async message=>{lines=addLine(lines,{speaker:String(message.role)==='user'?'caller':'agent',text:message.content,atMs:since()});hooks.onLines(lines)},
  // The agent said goodbye.
  endCallback:async()=>{if(!ended)window.setTimeout(()=>finish('agent'),GOODBYE_MS)},
  telemetryCallback:event=>{
   if(event.name==='user_interrupted')interruptions++
   if(event.name==='session_ended'||event.name==='ws_error')finish('connection')
  },
 })
 hooks.onState('connecting')
 try{
  await Promise.race([refused,agent.start().then(()=>agent?.waitForConnect(CONNECT_SECONDS)).then(ok=>{if(!ok)throw Error('timed out')})])
 }catch{
  ended=true
  window.clearTimeout(limit)
  await agent.stop().catch(()=>undefined)
  throw Error('The voice service could not be reached. Try again in a minute.')
 }
 return {end:()=>finish('caller'),mute:muted=>{if(muted)agent.mute();else agent.unmute()}}
}
