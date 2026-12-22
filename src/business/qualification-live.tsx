'use client'
import {useState} from 'react'
import {ArrowLeft,ArrowRight,Settings2} from 'lucide-react'
import {useQuery} from '@tanstack/react-query'
import {Button} from '@/components/base/buttons/button'
import {day} from '../operations-data'
import {Dialog} from '../records'
import {api,ApiError,keys,type Res} from '../api/client'
import {useLead,useLiveLeads} from '../api/leads'
import {useUnitMembers} from '../api/members'
import {STATUS_LABELS,useQualification,useQuestionSet,useQueue,type LiveQuestion,type QualificationStatus,type QueueTab} from '../api/qualification'
import {useLive} from '../api/session'
import {Empty,Feedback,Heading,navigate,Section,Tabs,useFeedback} from './ui'

const TABS:[string,QueueTab][] = [['Qualification queue','all'],['Unqualified','unqualified'],['Qualified','qualified'],['High priority','high_priority'],['Follow-up required','follow_up_required'],['Disqualified','disqualified'],['Manual review','manual_review']]
const message = (e:unknown) => e instanceof ApiError?e.display:'Could not load this. Try again.'
const toLines = (questions:LiveQuestion[]) => questions.map(q=>(q.required?'* ':'')+q.label).join('\n')

/** Qualification screens of a signed-in workspace: the same layout as the demo, backed by the API. */
export function LiveQualification({route,openLead,role}:{route:string;openLead:(id:string)=>void;role:string}){
 if(route&&route!=='qualified')return <Review key={route} leadId={route} openLead={openLead} readOnly={role==='Viewer'}/>
 return <Queue initial={route==='qualified'?'Qualified':'Qualification queue'} openLead={openLead}/>
}

function Queue({initial,openLead}:{initial:string;openLead:(id:string)=>void}){
 const live = useLive(), members = useUnitMembers()
 const [filter,setFilter] = useState(initial),[search,setSearch] = useState(''),[configuring,setConfiguring] = useState(false)
 const rows = useQueue(TABS.find(t=>t[0]===filter)?.[1]??'all',search)
 const canConfigure = live?.session.permissions.settings==='manage'
 return <div className="business-page"><Heading title="Lead qualification" description="Check each new lead has what you need before quoting: their requirement, budget and timing. Open a lead to ask the questions." actions={<><button className="button" onClick={()=>navigate('intelligence')}>Verification and duplicates <ArrowRight size={15}/></button><button className="button" disabled={!canConfigure} onClick={()=>setConfiguring(true)}><Settings2 size={15}/> Configure questions</button></>}/>
  <Tabs items={TABS.map(t=>t[0])} active={filter} onSelect={setFilter}/>
  <section className="panel business-table-panel"><div className="business-toolbar"><input aria-label="Search qualification queue" placeholder="Search leads…" value={search} onChange={e=>setSearch(e.target.value)}/><span className="muted">{live?.unit.segment?.name??live?.unit.industry.name}</span></div>
   <div className="table-wrap"><table><thead><tr><th>Lead</th><th>Owner</th><th>Qualification</th><th>Priority</th><th>Next action</th><th/></tr></thead><tbody>{rows.items.map(l=><tr key={l.leadId}><td><button className="text-link" onClick={()=>openLead(l.leadId)}>{l.contactName}</button></td><td>{members?.nameOf(l.ownerUserId)}</td><td><span className="badge">{l.status?STATUS_LABELS[l.status]:'Unqualified'}</span></td><td>{l.priority}</td><td>{l.nextAction??'Review customer requirements'}</td><td><button className="button" onClick={()=>navigate('qualification',l.leadId)}>Review lead</button></td></tr>)}</tbody></table></div>
   {rows.error?<p role="alert" className="form-error">{message(rows.error)}</p>:rows.loading?<p role="status" className="muted">Loading…</p>:!rows.items.length&&<Empty text="No leads match this queue."/>}
   {(rows.hasPrev||rows.hasNext)&&<div className="page-actions"><button className="button" disabled={!rows.hasPrev} onClick={rows.prev}><ArrowLeft size={14}/> Previous</button><span className="muted">Page {rows.page}</span><button className="button" disabled={!rows.hasNext} onClick={rows.next}>Next <ArrowRight size={14}/></button></div>}
  </section>
  {configuring&&<Configure onClose={()=>setConfiguring(false)}/>}
 </div>
}

function Configure({onClose}:{onClose:()=>void}){
 const live = useLive()
 const catalog = useQuery({queryKey:keys.catalog,queryFn:()=>api<Res<'industryTemplates'>>('GET','/v1/catalog/industry-templates',{query:{limit:100}})})
 const segments = catalog.data?.items.find(t=>t.key===live?.unit.industry.key)?.segments??[]
 const [segment,setSegment] = useState(live?.unit.segment?.key??''),[text,setText] = useState<string|null>(null)
 const set = useQuestionSet(segment,true), feedback = useFeedback()
 // Until the text is edited it follows the loaded set, so switching sub-industry shows that one's defaults.
 const value = text??toLines(set.data?.questions??[])
 const submit = () => feedback.run(async()=>{
  const questions = value.split('\n').map(x=>x.trim()).filter(Boolean).map(line=>{const label=line.replace(/^\*\s*/,'');return {key:set.data?.questions.find(q=>q.label===label)?.key,label,required:line.startsWith('*')}})
  if(!questions.length)throw new Error('Add at least one question.')
  await set.save({segmentKey:segment||null,questions})
  onClose()
 })
 return <Dialog title="Configure qualification questions" onClose={onClose}><form className="dialog-form" onSubmit={e=>{e.preventDefault();void submit()}}>
  <label>Sub-industry<select value={segment} onChange={e=>setSegment(e.target.value)}><option value="">All</option>{segments.map(s=><option key={s.key} value={s.key}>{s.name}</option>)}</select></label>
  <label>Questions · one per line, prefix required questions with *<textarea rows={7} value={value} disabled={set.isPending} onChange={e=>setText(e.target.value)}/></label>
  {set.error&&<p role="alert" className="form-error">{message(set.error)}</p>}<Feedback {...feedback}/><button className="button primary" disabled={feedback.busy||set.isPending}>Save configuration</button>
 </form></Dialog>
}

function Review({leadId,openLead,readOnly}:{leadId:string;openLead:(id:string)=>void;readOnly:boolean}){
 const liveLeads = useLiveLeads(), lead = useLead(liveLeads,leadId), q = useQualification(leadId)
 const back = <button className="button" onClick={()=>navigate('qualification')}><ArrowLeft size={15}/> Qualification queue</button>
 if(q.error)return <div className="business-page"><Heading title="Lead qualification" description={message(q.error)} actions={back}/></div>
 if(!q.data||!lead)return <div className="business-page"><p role="status" className="muted">Loading…</p></div>
 return <ReviewForm leadId={leadId} name={lead.lead.name} data={q.data} save={q.save} openLead={openLead} readOnly={readOnly} back={back}/>
}

type Loaded = NonNullable<ReturnType<typeof useQualification>['data']>

function ReviewForm({leadId,name,data,save,openLead,readOnly,back}:{leadId:string;name:string;data:Loaded;save:ReturnType<typeof useQualification>['save'];openLead:(id:string)=>void;readOnly:boolean;back:React.ReactNode}){
 const {questions} = data.questionSet, saved = data.qualification, feedback = useFeedback()
 const [answers,setAnswers] = useState<Record<string,string>>(saved?.answers??{}),[status,setStatus] = useState<QualificationStatus>(saved?.status??'qualified'),[evidence,setEvidence] = useState(saved?.evidence??''),[callback,setCallback] = useState('')
 const missing = questions.filter(x=>x.required&&!answers[x.key]?.trim())
 const submit = () => feedback.run(async()=>{
  await save({status,answers:pick(questions,answers),evidence:evidence||null,callbackDate:callback||undefined})
  navigate('qualification')
 })
 return <div className="business-page"><Heading title={`What does ${name} need?`} description="Ask these questions on the call. Once the starred ones are answered, the lead is ready for a quotation or appointment." actions={back}/>
  <div className="quote-intake"><Section title="Their answers" sub="Starred questions are required.">
   <form className="business-form" onSubmit={e=>{e.preventDefault();void submit()}}>
    {questions.map(x=><label key={x.key}>{x.label}{x.required?' *':''}<input aria-label={x.label} maxLength={1000} value={answers[x.key]??''} onChange={e=>setAnswers(a=>({...a,[x.key]:e.target.value}))}/></label>)}
    <label>Notes from the conversation<textarea rows={3} maxLength={2000} value={evidence} onChange={e=>setEvidence(e.target.value)} placeholder="Anything they said that matters"/></label>
    <div className="form-grid"><label>Result<select value={status} onChange={e=>setStatus(e.target.value as QualificationStatus)}>{Object.entries(STATUS_LABELS).map(([value,label])=><option key={value} value={value}>{label}</option>)}</select></label><label>Schedule callback<input type="date" min={day()} value={callback} onChange={e=>setCallback(e.target.value)}/></label></div>
    <Feedback {...feedback}/><Button type="submit" disabled={feedback.busy||readOnly||status==='qualified'&&Boolean(missing.length)}>Save qualification</Button>
   </form>
  </Section><aside className="business-sidebar"><Section title="Next step"><div className="business-form">{missing.length?<div className="business-warning">Missing · {missing.map(x=>x.label).join(', ')}</div>:<span className="badge high">Required information complete</span>}{saved&&<strong>{saved.nextAction}</strong>}<div className="page-actions"><button className="button" onClick={()=>openLead(leadId)}>Open lead</button></div></div></Section></aside></div>
 </div>
}

/** Answers to the questions currently asked; an answer to a removed question is not sent back. */
export const pick = (questions:LiveQuestion[],answers:Record<string,string>) => Object.fromEntries(questions.map(x=>[x.key,answers[x.key]?.trim()??'']).filter(([,v])=>v))
