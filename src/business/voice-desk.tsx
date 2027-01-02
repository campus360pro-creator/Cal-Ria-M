'use client'
import {useEffect,useRef,useState} from 'react'
import {RiBookOpenLine,RiMicLine,RiMicOffLine,RiPhoneFill,RiPhoneLine,RiSparkling2Line} from '@remixicon/react'
import {Button} from '@/components/base/buttons/button'
import {useVoice,type TestCallResult,type Voice,type VoiceLanguage} from '../api/voice'
import {Avatar} from '../dashboard'
import {CheckField} from '../settings-ui'
import {useLiveLeads} from '../api/leads'
import {useBusiness} from './model'
import {Empty,Feedback,Heading,Tabs,useFeedback} from './ui'
import {blankKnowledge,KnowledgeTab,type KnowledgeDraft} from './voice-knowledge'
import {TestCalls} from './voice-review'
import {checkMicrophone,openSession,type SessionState,type VoiceSession} from './voice-session'
import {LANGUAGES,SetupTab} from './voice-setup'
import {seconds,type SpokenLine} from './voice-timing'

const TABS=['Test call','Past tests','Context','Setup']
const ROUTES:Record<string,string>={tests:TABS[1],knowledge:TABS[2],setup:TABS[3]}
const STATES:Record<SessionState,string>={connecting:'Connecting…',listening:'Listening',speaking:'Agent speaking'}

/** The AI calling agent of a signed-in workspace: talk to it, see where it falls short, teach it. */
export function VoiceDesk({route=''}:{route?:string}){
 const voice=useVoice(),{notify}=useBusiness()
 const [tab,setTab]=useState(ROUTES[route]??TABS[0]),[draft,setDraft]=useState<KnowledgeDraft|null>(null),[opened,setOpened]=useState(''),[live,setLive]=useState(false)
 if(!voice)return <Empty text="The calling agent needs a signed-in workspace."/>
 if(!voice.canView)return <Empty text="Your role does not include the calling agent. Ask an owner or administrator."/>
 if(voice.error)return <Empty text={voice.error.message}/>
 if(voice.loading||!voice.setup)return <p role="status" className="muted">Loading the calling agent…</p>
 const answer=(question:string)=>{setDraft(blankKnowledge(question.slice(0,160)));setTab(TABS[2])}
 return <div className="business-page">
  <Heading title="Calling agent" description="Teach your AI agent, talk to it here, and improve it before it speaks to customers." actions={!live&&<Button variant="secondary" leadingIcon={RiBookOpenLine} onClick={()=>{setOpened('');setTab(TABS[2])}}>Context</Button>}/>
  {route.startsWith('call-')&&<p className="business-warning" role="note">Calls to customers start once a phone number is connected. Until then you can rehearse with the agent here.</p>}
  {!live&&<Tabs items={TABS} active={tab} onSelect={name=>{setOpened('');setTab(name)}}/>}
  {tab===TABS[0]&&<TestDesk voice={voice} chosen={route.startsWith('call-')?route.slice(5):''} onLive={setLive} goTo={setTab} onSaved={id=>{setOpened(id);setTab(TABS[1])}}/>}
  {tab===TABS[1]&&<TestCalls voice={voice} opened={opened} answer={answer}/>}
  {tab===TABS[2]&&<KnowledgeTab voice={voice} draft={draft} setDraft={setDraft} notify={notify}/>}
  {tab===TABS[3]&&<SetupTab voice={voice} saved={voice.setup.profile} notify={notify}/>}
 </div>
}

/** What happens to a caller's voice and words. Keep in step with the backend's voice module README. */
function PrivacyNotice(){
 return <details className="cd-privacy"><summary>Privacy: what happens to your voice and words</summary>
  <ul>
   <li><strong>During the call</strong>, your voice goes to Google (Gemini), which runs the agent. This happens whether or not you agree to a recording.</li>
   <li><strong>The recording</strong> holds both voices for the whole call. It is made only if you agree, and kept in this workspace’s private storage.</li>
   <li><strong>Your mood</strong> is estimated by AI from your words and voice, and noted in the call summary.</li>
   <li><strong>The transcript</strong> is always saved. When the AI review is on, its text goes to Google (Gemini) for the review, with long numbers such as phone numbers hidden.</li>
   <li><strong>Who can open them:</strong> members of this workspace whose role includes the calling agent.</li>
   <li><strong>How long:</strong> until someone deletes them. A manager can delete a recording from the call’s page under Past tests. The transcript stays.</li>
   <li><strong>Someone else speaking?</strong> Ask them before you turn recording on.</li>
  </ul>
 </details>
}

function TestDesk({voice,chosen,onLive,goTo,onSaved}:{voice:Voice;chosen:string;onLive:(live:boolean)=>void;goTo:(tab:string)=>void;onSaved:(id:string)=>void}){
 const setup=voice.setup!,{profile}=setup,feedback=useFeedback(),{notify}=useBusiness(),live=useLiveLeads()
 const [leadId,setLeadId]=useState(chosen),leads=(live?.leads??[]).filter(l=>!l.noContact)
 const [language,setLanguage]=useState<VoiceLanguage>(profile.startLanguage),[phase,setPhase]=useState<SessionState|'idle'|'saving'>('idle'),[lines,setLines]=useState<SpokenLine[]>([]),[muted,setMuted]=useState(false),[secs,setSecs]=useState(0)
 /** Asked again for every call; off until the caller says yes. */
 const [agreed,setAgreed]=useState(false)
 /** A finished call that could not be saved yet. */
 const [unsaved,setUnsaved]=useState<{id:string;result:TestCallResult;recording:Promise<Blob|null>|null}|null>(null)
 const session=useRef<VoiceSession|null>(null),left=useRef(false),list=useRef<HTMLOListElement>(null)
 const talking=phase==='listening'||phase==='speaking'
 useEffect(()=>{left.current=false;return ()=>{left.current=true;session.current?.end()}},[])
 useEffect(()=>{if(!talking)return;const t=window.setInterval(()=>setSecs(s=>s+1),1000);return ()=>window.clearInterval(t)},[talking])
 useEffect(()=>{list.current?.scrollTo({top:list.current.scrollHeight})},[lines])
 const idle=()=>{session.current=null;setPhase('idle');onLive(false)}
 const save=async(id:string,result:TestCallResult,recording:Promise<Blob|null>|null)=>{
  setPhase('saving')
  try{
   const saved=await voice.finishCall(id,result)
   setUnsaved(null)
   // The call is safe without its audio, so a failed upload is reported, not treated as a failed save.
   if(recording){
    const audio=await recording
    const kept=audio?await voice.saveRecording(id,audio).then(()=>true,()=>false):false
    if(!kept)notify('The call was saved, but its recording was not.')
   }
   if(left.current)return
   idle()
   // The transcript is safe; a review that fails can be asked for again on the next screen.
   if(saved.transcript.some(l=>l.speaker==='caller'))void voice.reviewCall(id).catch(()=>undefined)
   onSaved(id)
  }catch(e){setUnsaved({id,result,recording});idle();throw e}
 }
 const start=()=>feedback.run(async()=>{
  setLines([]);setSecs(0);setMuted(false);setUnsaved(null)
  await checkMicrophone()
  setPhase('connecting');onLive(true)
  try{
   const started=await voice.startCall(language,leads.some(l=>l.id===leadId)?leadId:undefined)
   const opened=await openSession(()=>voice.connectCall(started.call.id),started.maxMinutes,agreed,{checkPhone:number=>voice.checkPhone(started.call.id,number),onState:setPhase,onLines:setLines,onEnd:(result,recording)=>void feedback.run(()=>save(started.call.id,result,agreed?recording:null))})
   session.current=opened
   if(left.current)opened.end()
  }catch(e){idle();throw e}
 })
 const mute=()=>{session.current?.mute(!muted);setMuted(!muted)}
 const clock=`${Math.floor(secs/60)}:${String(secs%60).padStart(2,'0')}`
 const sources=voice.knowledge.filter(k=>k.inUse).length
 const replies=voice.calls.flatMap(c=>c.metrics?.replyMs??[])
 return <div className="cd va">
  <section className={`cd-live is-${talking?'live':phase==='connecting'?'ringing':'idle'}`} aria-label="Test call">
   <div className="cd-who">
    <div className="cd-ring"><Avatar name={profile.agentName} index={0}/>{(phase==='connecting'||phase==='speaking')&&<><i/><i/></>}</div>
    <h2>{profile.agentName}</h2><p>AI assistant of {profile.businessName||voice.unitName}</p>
    <div className="cd-status" role="status">{phase==='idle'?'Ready to test':phase==='saving'?'Saving…':phase==='connecting'?STATES.connecting:`${muted?'You are muted':STATES[phase]} · ${clock}${agreed?' · Recording':''}`}</div>
   </div>
   <Feedback error={feedback.error} busy={false}/>
   {unsaved&&<div className="flex justify-center"><Button variant="secondary" disabled={feedback.busy} onClick={()=>void feedback.run(()=>save(unsaved.id,unsaved.result,unsaved.recording))}>Save the last call again</Button></div>}
   {phase==='idle'?<div className="cd-start">
    {setup.engine!=='ready'&&<p className="business-warning" role="note">The voice service is not connected on the server yet. You can fill in the setup and knowledge now.</p>}
    <div className="cd-lang" role="group" aria-label="Language to start in">{LANGUAGES.map(l=><button type="button" key={l} aria-pressed={language===l} onClick={()=>setLanguage(l)}>{l}</button>)}</div>
    {leads.length>0&&<label className="business-form">Customer on this call<select value={leadId} onChange={e=>setLeadId(e.target.value)}><option value="">Not chosen</option>{leads.map(l=><option key={l.id} value={l.id}>{[l.name,l.company,l.phone].filter(Boolean).join(' · ')}</option>)}</select><small className="muted">The call is saved on their enquiry, and the agent is reminded of earlier calls.</small></label>}
    <CheckField checked={agreed} onChange={setAgreed}>I agree to this call being recorded</CheckField>
    <p className="muted" role="status">{agreed?'The whole call is recorded, from the first word to the last.':'This call will not be recorded. The written transcript is still saved.'}</p>
    <Button leadingIcon={RiPhoneFill} disabled={!voice.canEdit||setup.engine!=='ready'||feedback.busy} onClick={()=>void start()}>Talk to {profile.agentName}</Button>
    <p className="muted">Uses your microphone and speaker. Play the customer with made-up details. Interrupt whenever you like.</p>
    <PrivacyNotice/>
   </div>:<>
    <ol ref={list} className="cd-transcript" aria-live="polite">{lines.map((l,i)=><li key={i} className={l.speaker==='agent'?'is-agent':'is-customer'}><small>{l.speaker==='agent'?profile.agentName:'You'}</small><span>{l.text}</span></li>)}</ol>
    <div className="cd-controls">
     <button type="button" className="cd-ctl" aria-pressed={muted} disabled={!talking} onClick={mute}>{muted?<RiMicOffLine size={18}/>:<RiMicLine size={18}/>}<span>{muted?'Unmute':'Mute'}</span></button>
     <button type="button" className="cd-ctl cd-end" disabled={!talking} onClick={()=>session.current?.end()}><RiPhoneLine size={18}/><span>End call</span></button>
    </div>
   </>}
  </section>
  <aside className="cd-assist" aria-label="Before you test">
   <header><RiSparkling2Line size={16}/><strong>What it works with</strong></header>
   <div className="cd-card"><small>Knowledge</small><p>{sources===1?'1 source':`${sources||'No'} sources`} in use.</p>{phase==='idle'&&<button type="button" className="cd-link" onClick={()=>goTo(TABS[2])}>Add or edit</button>}</div>
   <div className="cd-card"><small>It asks</small><ul>{profile.questions.map(q=><li key={q}>{q}</li>)}</ul>{phase==='idle'&&<button type="button" className="cd-link" onClick={()=>goTo(TABS[3])}>Change setup</button>}</div>
   {replies.length>0&&<div className="cd-card"><small>Average reply so far</small><p>{seconds(replies.reduce((n,x)=>n+x,0)/replies.length)} over {replies.length} replies</p></div>}
   <div className="cd-card"><small>Try this</small><ul><li>Ask something that is not in your knowledge</li><li>Cut in while it is speaking</li><li>Switch from Telugu to English halfway</li></ul></div>
  </aside>
 </div>
}
