import type {CallAddress,TestCallResult} from '../api/voice'
import {fromBase64,HEARS,openMicrophone,openSpeaker,SPEAKS,toBase64} from './voice-audio'
import {Goodbye,FAREWELL} from './voice-goodbye'
import {asSpoken,LanguageCheck} from './voice-language'
import {MoodTrack,readingOf} from './voice-emotion'
import {recordCall} from './voice-recording'
import {addUsage,noUsage,type UsageMetadata} from './voice-usage'
import {addLine,AgentVoice,CallerVoice,isVoiced,loudness,ReplyClock,type SpokenLine} from './voice-timing'

export type SessionState='connecting'|'listening'|'speaking'
type PhoneCheck=NonNullable<TestCallResult['metrics']['phones']>[number]
type Hooks={checkPhone:(number:string)=>Promise<Omit<PhoneCheck,'atMs'|'number'>&{number:string|null}>;onState:(state:SessionState)=>void;onLines:(lines:SpokenLine[])=>void;/** `recording` resolves to the audio of both sides, or null when it was not or could not be recorded. */
 onEnd:(result:TestCallResult,recording:Promise<Blob|null>)=>void}
export type VoiceSession={end:()=>void;mute:(muted:boolean)=>void}

const CONNECT_MS=15_000
/** How often the screen catches up with who is talking. */
const WATCH_MS=100
/** After the agent hangs up: at least this long for its goodbye to arrive, then a quiet moment in which the caller can still go on. */
const GOODBYE_MS=1_500,GRACE_MS=3_000
/** Once the caller has confirmed: time for the agent's goodbye to start, then a breath after it. */
const CLOSING_MS=3_000,BREATH_MS=600
/** A caller who speaks up again gets an answer, which comes within this time. */
const ANSWER_MS=1_800
/** A caller who thanked and then says nothing has left. */
const LEFT_MS=4_000
/** Silence after the agent's own goodbye ends the call. */
const PARTED_MS=3_000
/** After a thank-you the agent may still have a question, such as whether to book: the caller gets longer to answer it. */
const ASKED_MS=10_000
const asks=(text='')=>/[?？]\s*["”']?\s*$/.test(text)
const LEFT='[The caller thanked you and is now silent: the conversation is over. Say one short, warm goodbye in the language of the call. Ask nothing.]'
/** This much talking in that moment keeps the call open; a short "bye" does not. */
const GOES_ON_MS=600
/** Never hangs up this soon after a sound from the caller: they may be in the middle of a word. */
const MID_WORD_MS=700
/** The model speaks only when spoken to; its instructions say what to answer to this. */
const CONNECTED='[The call has connected.]'
/** The silent tool the agent notes the caller's mood with. */
const MOOD_TOOL='note_mood',PHONE_TOOL='check_phone'
/** Now and then the model notes the mood and then says nothing. After this long it is asked for its answer. */
const OWED_MS=1_500
const ANSWER_NOW='[You noted the mood but have not answered the caller. Answer what they said now, aloud.]'
/** The one limit for a caller who says nothing, muted or not: after this long the agent says something, and after the second time unanswered it closes the call. */
const SILENT_MS=10_000,MOST_NUDGES=2
/** A sound this recent may be the caller starting to speak, so the agent waits; steady noise is not waited for longer than this. */
const SOUND_MS=1_500,NOISE_MS=4_000
/** A goodbye that steady noise would otherwise keep open. */
const LONGEST_CLOSING_MS=12_000
const mutedNote=(language:string|null)=>`[The caller's microphone is muted, so you cannot hear them. Say one short, friendly sentence in ${language??'the language of the call'}: it seems they are on mute, and ask them to unmute.]`
const mutedEndNote=(language:string|null)=>`[The caller has stayed muted and you cannot hear them. Close the call now in ${language??'the language of the call'}: one or two short, warm sentences that fit what you were talking about, and say you can talk again another time. Ask nothing.]`
const silentNote=(language:string|null)=>`[The caller has been silent for a while. Say one short, friendly sentence in ${language??'the language of the call'}: ask something that fits what you were talking about, without repeating yourself, or if nothing was said yet, ask how you can help.]`
/** How long an answer is held back while its language is checked; its first words usually come with its first sound. */
const HOLD_MS=350
/** The caller's words follow within this time when they really did speak over the agent. */
const WORDS_MS=3_000
const wrongLanguageNote=(language:string)=>`[The caller spoke ${language}. Your answer was in another language and was not played. Give the same answer again now, entirely in ${language}. Do not mention this.]`

type ServerMessage={
 setupComplete?:object
 serverContent?:{modelTurn?:{parts?:{inlineData?:{data:string}}[]};inputTranscription?:{text?:string};outputTranscription?:{text?:string};interrupted?:boolean;generationComplete?:boolean;turnComplete?:boolean}
 toolCall?:{functionCalls?:{id:string;name:string;args?:Record<string,unknown>}[]}
 usageMetadata?:UsageMetadata
}

/** A clear message for a microphone that cannot be used, before anything is billed. */
export async function checkMicrophone(){
 if(!navigator.mediaDevices)throw Error('This browser cannot use the microphone here. Open the app over https or on localhost.')
 try{(await navigator.mediaDevices.getUserMedia({audio:true})).getTracks().forEach(track=>track.stop())}
 catch(e){throw Error(e instanceof DOMException&&e.name==='NotAllowedError'?'Allow the microphone for this site, then start again.':'No working microphone was found.')}
}

/**
 * One live conversation in the browser with Google's Live API. Audio goes straight between the browser and Google; our
 * API only hands out the single-use address (`connect`), whose token already holds the agent's instructions. `onEnd` is
 * called exactly once, whoever ends the call. With `record`, both voices are recorded from the first word to the last.
 */
export async function openSession(connect:()=>Promise<CallAddress>,maxMinutes:number,record:boolean,hooks:Hooks):Promise<VoiceSession>{
 const clock=new ReplyClock(),voice=new AgentVoice(),caller=new CallerVoice(),language=new LanguageCheck(),goodbye=new Goodbye()
 let answering=false,judged=false,closingAt=0
 let mutedAt=0,muteClosing=false
 /** When the caller last said actual words: noise alone does not count as an answer. */
 let wordsAt=0
 const moods=new MoodTrack(),usage=noUsage(),phones:PhoneCheck[]=[]
 /** What the caller has said since the last mood note. */
 let unNoted='',heardAgentAt=0,owedSince=0
 /** When the caller was last taken to speak over the agent, until words arrive. */
 let stoppedAt=0
 /** Sound of an answer whose language is not known yet. */
 let held:Uint8Array[]=[],heldAt=0,dropping=false
 let lines:SpokenLine[]=[],interruptions=0,connectedAt=0,ended=false,muted=false,watch=0,limit=0,hangUp:{id:string;name:string;at:number;talkedMs:number;talkedAt:number}|null=null,agentTurn=false,sending=false,nudges=0,nudgedAt=0
 let socket:WebSocket|null=null
 const open:(()=>void)[]=[]
 const closeAll=()=>{window.clearInterval(watch);window.clearTimeout(limit);open.splice(0).forEach(close=>close());if(socket){socket.onclose=null;socket.close()}}
 const send=(message:object)=>{if(socket?.readyState===WebSocket.OPEN)socket.send(JSON.stringify(message))}
 /** The caller has more to say: the agent's hanging up is taken back, and it is told so. */
 const stay=()=>{
  if(!hangUp)return
  send({toolResponse:{functionResponses:[{id:hangUp.id,name:hangUp.name,response:{result:'Not hung up: the caller is still talking. Go on with the conversation.'}}]}})
  hangUp=null
 }
 /** Drops what the agent has not said yet. */
 let silence:()=>void=()=>undefined
 const since=()=>Math.round(performance.now()-connectedAt)
 hooks.onState('connecting')
 try{
  const speaker=await openSpeaker()
  open.push(speaker.close)
  open.push(await openMicrophone(pcm=>{
   if(!connectedAt||ended||muted)return
   const now=performance.now()
   const level=loudness(pcm),ms=pcm.length/2/HEARS*1000,speaksOver=caller.hears(level,ms,now,now<voice.until)
   // Stopped here at once, without waiting for the service to notice. What it still sends of this answer is thrown away.
   if(speaksOver){if(now<voice.until)stoppedAt=now;if(sending)dropping=true;silence()}
   // Sound picked up while the agent talks is mostly its own voice from the speaker.
   if(!voice.speaking(now)){
    clock.heard(level,now)
    if(hangUp&&isVoiced(level)){hangUp.talkedAt=now;hangUp.talkedMs+=ms;if(hangUp.talkedMs>=GOES_ON_MS)stay()}
   }
   send({realtimeInput:{audio:{mimeType:`audio/pcm;rate=${HEARS}`,data:toBase64(pcm)}}})
  }))
  const recorder=record?await recordCall(SPEAKS):null
  if(recorder)open.push(()=>void recorder.stop())
  const finish=(endReason:TestCallResult['endReason'])=>{
   if(ended)return
   ended=true
   const durationMs=since(),recording=recorder?.stop()??Promise.resolve(null)
   if(recorder)open.pop()
   closeAll()
   hooks.onEnd({providerId:null,durationMs,endReason,transcript:readable().filter(line=>line.text.trim()).slice(-2000),metrics:{replyMs:clock.replies.slice(-200),interruptions:Math.min(interruptions,1000),emotions:moods.points.slice(-200),usage,phones}},recording)
  }
  const play=(audio:Uint8Array)=>{
   voice.chunk(isVoiced(loudness(audio)),audio.length/2/SPEAKS*1000,performance.now())
   speaker.play(audio)
   recorder?.agent(audio)
  }
  const release=()=>{held.splice(0).forEach(play);update()}
  silence=()=>{
   held=[]
   speaker.clear()
   recorder?.cut()
   if(voice.cut(performance.now()))interruptions++
   update()
  }
  const update=()=>{
   if(ended)return
   const now=performance.now(),speaking=voice.speaking(now)
   if(stoppedAt&&now-stoppedAt>=WORDS_MS){stoppedAt=0;caller.falseAlarm()}
   if(held.length&&now-heldAt>=HOLD_MS){held.splice(0).forEach(play)}
   if(speaking)clock.spoke(voice.since)
   hooks.onState(speaking?'speaking':'listening')
   if(hangUp&&now>=Math.max(hangUp.at+GOODBYE_MS,voice.until+(goodbye.closing?BREATH_MS:GRACE_MS),hangUp.talkedAt+MID_WORD_MS))finish('agent')
   if(goodbye.closing&&!sending&&!held.length&&now>=Math.max(closingAt+CLOSING_MS,voice.until+BREATH_MS,Math.min(caller.lastAt+ANSWER_MS,closingAt+LONGEST_CLOSING_MS)))finish('agent')
   if(goodbye.leaving&&!goodbye.closing&&!hangUp&&!sending&&now-Math.max(voice.until,caller.lastAt)>=(asks(lines.findLast(line=>line.speaker==='agent')?.text)?ASKED_MS:LEFT_MS)){
    goodbye.closing=true
    closingAt=now
    clock.forget()
    send({clientContent:{turns:[{role:'user',parts:[{text:LEFT}]}],turnComplete:true}})
   }
   const last=lines.at(-1)
   if(last?.speaker==='agent'&&FAREWELL.test(last.text.trim())&&!asks(last.text)&&lines.some(line=>line.speaker==='caller')&&!hangUp&&!muted&&!sending&&!held.length&&now-Math.max(voice.until,caller.lastAt)>=PARTED_MS)return finish('agent')
   const prompt=(text:string)=>{clock.forget();send({clientContent:{turns:[{role:'user',parts:[{text}]}],turnComplete:true}})}
   const free=!hangUp&&!sending&&!held.length&&!speaking&&!goodbye.closing
   // Muted or simply silent: the same limit, counted from the last thing either side said.
   const quiet=voice.until||muted?now-Math.max(voice.until,wordsAt,nudgedAt,muted?mutedAt:0):0
   if(free&&!goodbye.leaving&&!owedSince&&quiet>=SILENT_MS&&(muted||now-caller.lastAt>=SOUND_MS||quiet>=SILENT_MS+NOISE_MS)){
    if(nudges<MOST_NUDGES){
     nudges++
     nudgedAt=now
     prompt((muted?mutedNote:silentNote)(language.caller))
    }else{
     goodbye.closing=true
     muteClosing=muted
     closingAt=now
     prompt(muted?mutedEndNote(language.caller):LEFT)
    }
   }
   if(owedSince&&!hangUp&&!sending&&!held.length&&now-Math.max(owedSince,caller.lastAt)>=OWED_MS){
    owedSince=0
    send({clientContent:{turns:[{role:'user',parts:[{text:ANSWER_NOW}]}],turnComplete:true}})
   }
  }
  /** The caller's Hindi is shown in Hindi letters, whatever letters the service wrote it in. */
 const readable=()=>lines.map(line=>line.speaker==='caller'?{...line,text:asSpoken(line.text)}:line)
 const said=(who:SpokenLine['speaker'],text='')=>{if(text){lines=addLine(lines,{speaker:who,text,atMs:since()},agentTurn);hooks.onLines(readable())}}
  const receive=(m:ServerMessage)=>{
   const content=m.serverContent
   // What the caller said can arrive after the answer to it has started.
   said('caller',content?.inputTranscription?.text)
   if(content?.inputTranscription?.text){stoppedAt=0;language.heard(content.inputTranscription.text);if(/\p{L}|\p{N}/u.test(content.inputTranscription.text.replace(/<[^>]*>/g,''))){nudges=0;wordsAt=performance.now()}unNoted+=content.inputTranscription.text;if(!judged)goodbye.heard(content.inputTranscription.text)}
   if(m.usageMetadata)addUsage(usage,m.usageMetadata)
   if(!dropping&&(answering||content?.outputTranscription?.text||content?.modelTurn?.parts?.some(part=>part.inlineData))){
    answering=true
    // Once for each answer: a late piece of the same "bye" is not a second one.
    if(!judged&&goodbye.waiting){judged=true;if(goodbye.answered())closingAt=performance.now()}
   }
   if(content?.outputTranscription?.text&&!dropping){language.said(content.outputTranscription.text);said('agent',content.outputTranscription.text);agentTurn=true}
   for(const part of content?.modelTurn?.parts??[]){
    if(!part.inlineData)continue
    sending=true
    if(dropping)continue
    heardAgentAt=performance.now();owedSince=0
    if(!held.length)heldAt=performance.now()
    held.push(fromBase64(part.inlineData.data))
   }
   const over=Boolean(content?.interrupted||content?.generationComplete||content?.turnComplete)
   if(over)sending=false
   if(!dropping){
    const verdict=language.verdict(over)
    if(verdict==='wrong'&&language.caller){
     // Nothing of it, or very little, has been heard: it is thrown away and asked for again.
     speaker.clear()
     recorder?.cut()
     voice.cut(performance.now())
     held=[]
     if(lines.at(-1)?.speaker==='agent'){lines=lines.slice(0,-1);hooks.onLines(readable())}
     agentTurn=false
     dropping=sending
     send({clientContent:{turns:[{role:'user',parts:[{text:wrongLanguageNote(language.caller)}]}],turnComplete:true}})
    }else if(held.length&&(verdict==='right'||over))release()
   }
   if(over)dropping=false
   if(content?.interrupted){silence();stay()}
   if(content?.interrupted||content?.turnComplete){agentTurn=answering=judged=false;language.next()}
   for(const call of m.toolCall?.functionCalls??[]){
    if(call.name===PHONE_TOOL){
     const spoken=String(call.args?.number??'').slice(0,60),answer=(response:object)=>send({toolResponse:{functionResponses:[{id:call.id,name:call.name,response}]}})
     void hooks.checkPhone(spoken).then(found=>{
      if(phones.length<20)phones.push({atMs:since(),number:found.number??spoken.slice(0,30),result:found.result,doNotDisturb:found.doNotDisturb})
      answer({result:found.result,number:found.number})
     },()=>answer({result:'unchecked',note:'The check is not available. Take the number and read it back.'}))
     continue
    }
    // A reply that ends in a question waits for its answer, whatever the model asked for.
    if(call.name!==MOOD_TOOL&&asks(lines.at(-1)?.speaker==='agent'?lines.at(-1)?.text:'')){send({toolResponse:{functionResponses:[{id:call.id,name:call.name,response:{result:'Not hung up: you asked a question. Wait for the answer.'}}]}});continue}
    if(call.name!==MOOD_TOOL){hangUp={id:call.id,name:call.name,at:performance.now(),talkedMs:0,talkedAt:0};continue}
    // Answered "silently" once the agent is answering, so the note does not make it speak twice. When the note comes
    // first, the model tends to wait for this response, so it is told to carry on.
    const unanswered=!answering&&!held.length&&performance.now()>=voice.until&&heardAgentAt<=caller.lastAt
    send({toolResponse:{functionResponses:[{id:call.id,name:call.name,response:{result:'noted'},scheduling:unanswered?'WHEN_IDLE':'SILENT'}]}})
    if(unanswered)owedSince=performance.now()
    const reading=readingOf(call.args)
    // A note with nothing said since the last one is about the agent's own prompts, not the caller.
    if(!reading||!unNoted.trim())continue
    moods.add(reading,since(),unNoted.trim().split(/\s+/).length)
    unNoted=''
   }
  }
  const {url,model}=await connect()
  await new Promise<void>((resolve,reject)=>{
   const failed=(why='')=>reject(Error(/quota/i.test(why)?'The Gemini usage limit is reached. Wait a while, or check the plan of the key in Google AI Studio.':'The voice service could not be reached. Try again in a minute.'))
   const timer=window.setTimeout(()=>failed(),CONNECT_MS)
   const ws=socket=new WebSocket(url)
   // Messages come as binary frames; read in order, which reading blobs would not promise.
   ws.binaryType='arraybuffer'
   const decoder=new TextDecoder()
   ws.onopen=()=>send({setup:{model}})
   ws.onclose=event=>{if(connectedAt)finish('connection');else{window.clearTimeout(timer);failed(event.reason)}}
   ws.onmessage=event=>{
    if(ended)return
    const message=JSON.parse(typeof event.data==='string'?event.data:decoder.decode(event.data as ArrayBuffer)) as ServerMessage
    if(!message.setupComplete){receive(message);return}
    window.clearTimeout(timer)
    connectedAt=performance.now()
    watch=window.setInterval(update,WATCH_MS)
    // With no limit set, the call still ends where Google would cut the connection.
    limit=window.setTimeout(()=>finish('time_limit'),(maxMinutes||55)*60_000)
    send({clientContent:{turns:[{role:'user',parts:[{text:CONNECTED}]}],turnComplete:true}})
    update()
    resolve()
   }
  })
  return {end:()=>finish('caller'),mute:next=>{
   muted=next
   recorder?.mute(next)
   nudges=0;nudgedAt=0;wordsAt=performance.now()
   if(next){mutedAt=wordsAt;send({realtimeInput:{audioStreamEnd:true}});return}
   // Back before the goodbye finished: the call goes on.
   if(muteClosing)goodbye.closing=muteClosing=false
  }}
 }catch(e){
  ended=true
  closeAll()
  throw e
 }
}
