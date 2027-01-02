'use client'
import {Fragment,useState} from 'react'
import {RiAddLine,RiArrowLeftLine} from '@remixicon/react'
import {Chip,type ChipColor} from '@/components/base/badges/chip'
import {Button} from '@/components/base/buttons/button'
import {useRecording,type TestCall,type Voice} from '../api/voice'
import {Empty,Feedback,Section,useFeedback} from './ui'
import {costUsd} from './voice-usage'
import {replySummary,seconds} from './voice-timing'

const word=(text:string)=>text.charAt(0).toUpperCase()+text.slice(1)

const MOODS:Record<NonNullable<TestCall['review']>['mood'],{label:string;color:ChipColor}>={interested:{label:'Interested',color:'lime'},neutral:{label:'Neutral',color:'neutral'},unsure:{label:'Unsure',color:'yellow'},frustrated:{label:'Frustrated',color:'rose'}}
const ENDS:Record<NonNullable<TestCall['endReason']>,string>={caller:'You ended it',agent:'The agent ended it',time_limit:'Time limit reached',connection:'The connection was lost'}
const clock=(ms:number)=>`${Math.floor(ms/60_000)}:${String(Math.floor(ms/1000)%60).padStart(2,'0')}`
const when=(iso:string)=>new Intl.DateTimeFormat('en-IN',{day:'numeric',month:'short',hour:'numeric',minute:'2-digit'}).format(new Date(iso))

const PHONE_WORDS={ok:'Looks right',invalid:'Not a valid number',already_saved:'Already saved in your CRM'} as const

/** The browser writes no length into its recordings; jumping past the end makes it work one out, so seeking works. */
function findLength(audio:HTMLAudioElement){
 if(Number.isFinite(audio.duration))return
 audio.addEventListener('durationchange',()=>{audio.currentTime=0},{once:true})
 audio.currentTime=Number.MAX_SAFE_INTEGER
}

function Recording({voice,call}:{voice:Voice;call:TestCall}){
 const {data,isPending,error}=useRecording(call.id),[asking,setAsking]=useState(false),feedback=useFeedback()
 const remove=()=>feedback.run(async()=>{await voice.removeRecording(call.id);setAsking(false)})
 return <section className="cp-card" aria-labelledby="va-audio"><h2 id="va-audio">Recording</h2>
  {data?<><audio controls preload="metadata" src={data} className="w-full" aria-label="Recording of this call" onLoadedMetadata={e=>findLength(e.currentTarget)}/><a className="cd-link" href={data} download={`test-call-${call.createdAt.slice(0,19).replace(/:/g,'-')}.${data.startsWith('data:audio/mp4')?'mp4':data.startsWith('data:audio/ogg')?'ogg':'webm'}`}>Download</a></>
  :<p className="muted" role="status">{error?error.message:isPending?'Loading the recording…':'No recording is kept for this call.'}</p>}
  {data&&voice.canManage&&(asking?<div className="flex flex-wrap items-center gap-2" role="alert"><span>Delete this recording for good? The transcript stays.</span><Button size="small" variant="danger" disabled={feedback.busy} onClick={()=>void remove()}>Delete recording</Button><Button size="small" variant="secondary" disabled={feedback.busy} onClick={()=>setAsking(false)}>Keep it</Button></div>:<div><Button size="small" variant="ghost" onClick={()=>setAsking(true)}>Delete recording</Button></div>)}
  <Feedback {...feedback}/>
 </section>
}

/** One test call: how fast it answered, what was said, and what to add to the knowledge. */
export function CallReview({voice,call,back,answer}:{voice:Voice;call:TestCall;back:()=>void;answer:(question:string)=>void}){
 const feedback=useFeedback(),r=call.review,times=replySummary(call.metrics?.replyMs??[]),spoke=call.transcript.some(l=>l.speaker==='caller')
 return <div className="flex flex-col gap-4">
  <div className="flex flex-wrap items-center gap-2"><Button size="small" variant="ghost" leadingIcon={RiArrowLeftLine} onClick={back}>Test calls</Button><h2 className="text-headline-medium text-text-primary">{call.language} test · {when(call.createdAt)}</h2>{r&&<Chip color={MOODS[r.mood].color}>{MOODS[r.mood].label}</Chip>}</div>
  <Feedback {...feedback}/>
  <div className="call-tiles">{([['Length',clock(call.durationMs??0),call.endReason?ENDS[call.endReason]:''],['Usual reply time',times?seconds(times.typical):'—','after you stop speaking'],['Slowest reply',times?seconds(times.slowest):'—',`${call.metrics?.replyMs.length??0} replies measured`],['Interruptions',String(call.metrics?.interruptions??0),'times you cut in']] as const).map(([label,value,sub])=><div className="panel call-tile" key={label}><span>{label}</span><strong>{value}</strong><small>{sub}</small></div>)}</div>
  <Recording voice={voice} call={call}/>
  {call.metrics?.usage&&<p className="muted">Google counted {(call.metrics.usage.textIn+call.metrics.usage.audioIn).toLocaleString('en-IN')} tokens in and {(call.metrics.usage.textOut+call.metrics.usage.audioOut).toLocaleString('en-IN')} out. At the paid list price that is about ${costUsd(call.metrics.usage).toFixed(3)}{call.durationMs?` ($${(costUsd(call.metrics.usage)/(call.durationMs/60_000)).toFixed(3)} a minute)`:''}. An estimate, not the bill.</p>}
  <div className="cp-grid">
   <section className="cp-card" aria-labelledby="va-said"><h2 id="va-said">What was said</h2>
    {call.transcript.length?<ol className="cp-chat">{call.transcript.map((l,i)=><li key={i} className={l.speaker==='agent'?'is-agent':'is-customer'}><span className="cp-who-line">{l.speaker==='agent'?'Agent':'You'} · {clock(l.atMs)}</span><p>{l.text}</p></li>)}</ol>:<Empty text="Nothing was said in this call."/>}
   </section>
   <aside className="cp-side">
    {call.customerName&&<section className="cp-card" aria-labelledby="va-who"><h2 id="va-who">Customer</h2><p>{call.customerName}</p></section>}
    {call.metrics?.phones&&call.metrics.phones.length>0&&<section className="cp-card" aria-labelledby="va-phones"><h2 id="va-phones">Phone numbers given</h2><ul className="list-disc ps-5">{call.metrics.phones.map((p,i)=><li key={i}><strong>{p.number}</strong>: {PHONE_WORDS[p.result]}{p.doNotDisturb?' · marked do not disturb':''}</li>)}</ul></section>}
    {!r&&spoke&&voice.canEdit&&<section className="cp-card"><h2>Check the answers</h2><p className="muted">See which questions the agent could not answer, and anything it said that your knowledge does not support.</p><div><Button disabled={feedback.busy} onClick={()=>void feedback.run(()=>voice.reviewCall(call.id))}>Review this call</Button></div></section>}
    {r&&<>
     <section className="cp-card" aria-labelledby="va-sum"><h2 id="va-sum">Summary</h2><p>{r.summary}</p>{r.tone&&<p>Tone: {r.tone}</p>}<p className="muted">Written by AI. Check it against the transcript.</p></section>
     {r.followUp&&<section className="cp-card" aria-labelledby="va-next"><h2 id="va-next">Visit or call back</h2><p>{r.followUp}</p></section>}
     {r.outcome&&<section className="cp-card" aria-labelledby="va-outcome"><h2 id="va-outcome">Outcome</h2><p>{r.outcome}</p>{r.frustration&&r.frustration!=='none'&&<p>Frustration: {word(r.frustration.replace('_',' '))}</p>}{r.objections&&r.objections.length>0&&<><p className="muted">Objections</p><ul className="list-disc ps-5">{r.objections.map(o=><li key={o}>{o}</li>)}</ul></>}</section>}
     <section className="cp-card" aria-labelledby="va-gaps"><h2 id="va-gaps">Not in your knowledge</h2>{r.unanswered.length?<ul className="call-list">{r.unanswered.map(q=><li key={q}><div><strong>{q}</strong></div>{voice.canEdit&&<Button size="small" variant="secondary" leadingIcon={RiAddLine} aria-label={`Add an answer for: ${q}`} onClick={()=>answer(q)}>Add answer</Button>}</li>)}</ul>:<p className="muted">The knowledge covered every question.</p>}</section>
     <section className="cp-card" aria-labelledby="va-claims"><h2 id="va-claims">Said without support</h2>{r.unsupported.length?<ul className="list-disc ps-5">{r.unsupported.map(q=><li key={q}>{q}</li>)}</ul>:<p className="muted">Nothing found.</p>}</section>
     {r.answers.length>0&&<section className="cp-card" aria-labelledby="va-found"><h2 id="va-found">What it found out</h2><dl className="grid gap-2">{r.answers.map(a=><div key={a.question}><dt className="muted">{a.question}</dt><dd>{a.answer}</dd></div>)}</dl></section>}
    </>}
   </aside>
  </div>
 </div>
}

/** Test calls, newest first. */
export function TestCalls({voice,answer,opened}:{voice:Voice;answer:(question:string)=>void;opened:string}){
 const [open,setOpen]=useState(opened),[playing,setPlaying]=useState('')
 const call=voice.calls.find(c=>c.id===open)
 if(call)return <CallReview key={call.id} voice={voice} call={call} back={()=>setOpen('')} answer={answer}/>
 const done=voice.calls.filter(c=>c.status==='completed')
 return <Section title="Test calls" sub="The latest 50. These are rehearsals, not calls to customers.">{!done.length?<Empty text="No test calls yet."/>:<ul className="call-list">{done.map(c=>{const t=replySummary(c.metrics?.replyMs??[]);return <Fragment key={c.id}><li><div><strong>{c.customerName?`${c.customerName}: `:''}{c.review?.summary||`${c.language} test call`}</strong><small>{[when(c.createdAt),c.language,clock(c.durationMs??0),t&&`usual reply ${seconds(t.typical)}`,c.startedBy].filter(Boolean).join(' · ')}</small></div>{!!c.review?.unanswered.length&&<Chip color="orange">{c.review.unanswered.length===1?'1 gap':`${c.review.unanswered.length} gaps`}</Chip>}<Button size="small" variant="secondary" aria-label={`Open the test call of ${when(c.createdAt)}`} onClick={()=>setOpen(c.id)}>Open</Button>{c.metrics?.recorded&&<Button size="small" variant="secondary" aria-expanded={playing===c.id} aria-label={`Play the recording of ${when(c.createdAt)}`} onClick={()=>setPlaying(playing===c.id?'':c.id)}>{playing===c.id?'Hide recording':'Recording'}</Button>}</li>{playing===c.id&&<li><div className="w-full"><Recording voice={voice} call={c}/></div></li>}</Fragment>})}</ul>}</Section>
}
