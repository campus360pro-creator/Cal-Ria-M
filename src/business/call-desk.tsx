'use client'
import {useEffect,useMemo,useState} from 'react'
import {RiPhoneLine,RiPhoneFill,RiMicOffLine,RiMicLine,RiPauseLine,RiUserShared2Line,RiSparkling2Line,RiArrowRightLine} from '@remixicon/react'
import {Button} from '@/components/base/buttons/button'
import {money} from '../crm'
import {Avatar} from '../dashboard'
import {callingService,useBusiness} from './model'
import {getPack} from './industry'
import {navigate} from './ui'
import type {CallLanguage} from './contracts'

type Phase='idle'|'ringing'|'live'|'saving'
const script=(name:string,first:string)=>[
 {who:'AI agent',text:`Namaste ${first}, this is the Cal-Ria-M desk calling about your enquiry. Is this a good time?`},
 {who:name,text:'Yes, go ahead. I filled the form last week.'},
 {who:'AI agent',text:'Thank you. Are you looking to move in soon, or planning for later this year?'},
 {who:name,text:'Within three months ideally. Budget is the main concern.'},
 {who:'AI agent',text:'Understood. Shall I book a site visit this weekend so you can compare options?'},
 {who:name,text:'Saturday morning works. Please send the details on WhatsApp.'},
]
const clock=(s:number)=>`${Math.floor(s/60)}:${String(s%60).padStart(2,'0')}`

export function CallDesk({readOnly}:{readOnly:boolean}){
 const {b,data,scope,workspace,notify}=useBusiness()
 const queue=useMemo(()=>{
  const last=data.stages.at(-1),called=new Set(b.calls.map(c=>c.leadId))
  return data.leads.filter(l=>l.stage!==last).sort((x,y)=>Number(called.has(x.id))-Number(called.has(y.id))||y.intent-x.intent).slice(0,8)
 },[data.leads,data.stages,b.calls])
 const [id,setId]=useState(''),[phase,setPhase]=useState<Phase>('idle'),[secs,setSecs]=useState(0),[lines,setLines]=useState(0),[muted,setMuted]=useState(false),[held,setHeld]=useState(false),[consent,setConsent]=useState(false),[language,setLanguage]=useState<CallLanguage>('English')
 const lead=data.leads.find(l=>l.id===(id||queue[0]?.id))
 const talk=lead?script(lead.name,lead.name.split(' ')[0]):[]
 useEffect(()=>{
  if(phase==='ringing'){const t=setTimeout(()=>setPhase('live'),1800);return ()=>clearTimeout(t)}
  if(phase!=='live'||held)return
  const t=setInterval(()=>{setSecs(s=>s+1);},1000)
  return ()=>clearInterval(t)
 },[phase,held])
 useEffect(()=>{if(phase==='live'&&!held)setLines(Math.min(talk.length,1+Math.floor(secs/3)))},[secs,phase,held,talk.length])
 const pick=(next:string)=>{if(phase!=='idle')return;setId(next);setConsent(false);setSecs(0);setLines(0)}
 const start=()=>{setSecs(0);setLines(0);setMuted(false);setHeld(false);setPhase('ringing')}
 const end=async()=>{
  if(!lead)return
  setPhase('saving')
  try{const result=await callingService.simulate(scope,{leadId:lead.id,language,consent:true,duration:Math.max(secs,1),transcript:talk.slice(0,Math.max(lines,1)).map((l,i)=>({offset:Math.min(i*3,secs),text:l.text,speaker:l.who==='AI agent'?'AI agent':'Customer'})),summary:lines>=talk.length?`${lead.name} wants to move within three months, is price-sensitive, and agreed to a Saturday site visit.`:`Call ended early after ${lines} lines; follow up to finish qualification.`});notify(`Call with ${lead.name} saved`);setPhase('idle');navigate('telecalling',result.id)}
  catch{setPhase('live');notify('Could not save the call. Try again.')}
 }
 const questions=getPack(workspace.industry).questions.slice(0,4)
 const prior=lead?b.calls.filter(c=>c.leadId===lead.id):[]
 if(!queue.length||!lead)return <section className="panel cd-empty"><strong>No one to call right now</strong><span>Every open lead has been called. New enquiries will appear here.</span></section>
 return <div className="cd">
  <aside className="cd-queue" aria-label="Call queue">
   <header><strong>Up next</strong><span>{queue.length} in queue</span></header>
   <ol>{queue.map((l,i)=><li key={l.id}><button type="button" aria-current={l.id===lead.id?'true':undefined} disabled={phase!=='idle'&&l.id!==lead.id} onClick={()=>pick(l.id)}>
    <Avatar name={l.name} index={i}/><span className="cd-q-main"><strong>{l.name}</strong><small>{l.stage} · {l.source}</small></span><span className={`cd-heat ${l.intent>=75?'is-hot':l.intent>=50?'is-warm':''}`}>{l.intent}</span>
   </button></li>)}</ol>
  </aside>

  <section className={`cd-live is-${phase}`} aria-label="Current call">
   <div className="cd-who">
    <div className="cd-ring"><Avatar name={lead.name} index={queue.findIndex(l=>l.id===lead.id)}/>{(phase==='ringing'||phase==='live')&&<><i/><i/></>}</div>
    <h2>{lead.name}</h2>
    <p dir="ltr">{lead.phone}</p>
    <div className="cd-tags"><span>{lead.stage}</span><span>{money(lead.value)}</span><span>Intent {lead.intent}/100</span></div>
    <div className="cd-status" role="status">{phase==='idle'?'Ready to call':phase==='ringing'?'Ringing…':phase==='saving'?'Saving call…':held?`On hold · ${clock(secs)}`:`Live · ${clock(secs)}`}</div>
   </div>

   {phase==='idle'?<div className="cd-start">
     <div className="cd-lang" role="group" aria-label="Language for this call">{(['English','Hindi','Telugu','Mixed'] as CallLanguage[]).map(l=><button type="button" key={l} aria-pressed={language===l} onClick={()=>setLanguage(l)}>{l}</button>)}</div>
     <label className="cd-consent"><input type="checkbox" checked={consent} onChange={e=>setConsent(e.target.checked)}/> Customer agreed to be contacted (simulation)</label>
     <Button leadingIcon={RiPhoneFill} disabled={!consent||readOnly} onClick={start}>Call {lead.name.split(' ')[0]}</Button>
    </div>
   :<>
    <ol className="cd-transcript" aria-live="polite">{talk.slice(0,lines).map((line,i)=><li key={i} className={line.who==='AI agent'?'is-agent':'is-customer'}><small>{line.who}</small><span>{line.text}</span></li>)}{phase==='live'&&lines<talk.length&&!held&&<li className="cd-typing" aria-hidden><i/><i/><i/></li>}</ol>
    <div className="cd-controls">
     <button type="button" className="cd-ctl" aria-pressed={muted} onClick={()=>setMuted(!muted)} disabled={phase!=='live'}>{muted?<RiMicOffLine size={18}/>:<RiMicLine size={18}/>}<span>{muted?'Unmute':'Mute'}</span></button>
     <button type="button" className="cd-ctl" aria-pressed={held} onClick={()=>setHeld(!held)} disabled={phase!=='live'}><RiPauseLine size={18}/><span>{held?'Resume':'Hold'}</span></button>
     <button type="button" className="cd-ctl" onClick={()=>notify('Handed over to you. The AI agent is now listening only.')} disabled={phase!=='live'}><RiUserShared2Line size={18}/><span>Take over</span></button>
     <button type="button" className="cd-ctl cd-end" onClick={end} disabled={phase==='saving'}><RiPhoneLine size={18}/><span>End and save</span></button>
    </div>
   </>}
  </section>

  <aside className="cd-assist" aria-label="AI assist">
   <header><RiSparkling2Line size={16}/><strong>AI assist</strong></header>
   <div className="cd-card"><small>Why call now</small><p>{lead.intent>=75?'High buying intent':'Moderate intent'} from {lead.source}. {prior.length?`Called ${prior.length} time${prior.length>1?'s':''} before; last outcome ${prior[0].outcome.toLowerCase()}.`:'Not called yet.'}</p></div>
   <div className="cd-card"><small>Ask about</small><ul>{questions.map(q=><li key={q.label}>{q.label}</li>)}</ul></div>
   <div className="cd-card"><small>If they say “too expensive”</small><p>Offer a smaller unit or a staggered payment plan, then book a visit to compare.</p></div>
   <button type="button" className="cd-link" onClick={()=>navigate('leads',lead.id)}>Open full lead <RiArrowRightLine size={14}/></button>
  </aside>
 </div>
}
