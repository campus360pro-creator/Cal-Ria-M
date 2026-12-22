'use client'
import {useState} from 'react'
import {Button} from '@/components/base/buttons/button'
import {useQualification} from '../api/qualification'
import {useLive} from '../api/session'
import {getQuestions} from './industry'
import {pick} from './qualification-live'
import {Feedback,useFeedback} from './ui'
import {qualificationService,useBusiness} from './model'
import type {Lead} from '../crm'

/** The lead page's qualification panel: from the API when signed in, else from the demo workspace. */
export function Requirements({lead}:{lead:Lead}){
 return useLive()?<LiveRequirements key={lead.id} leadId={lead.id}/>:<DemoRequirements lead={lead}/>
}

function LiveRequirements({leadId}:{leadId:string}){
 const {role,notify}=useBusiness(),q=useQualification(leadId),feedback=useFeedback()
 const [edits,setEdits]=useState<Record<string,string>>({})
 if(!q.data)return <section className="requirements" aria-label="Qualification questions"><p role={q.error?'alert':'status'} className="muted">{q.error?'Could not load the qualification questions.':'Loading…'}</p></section>
 const {questions}=q.data.questionSet,saved=q.data.qualification,answers={...saved?.answers,...edits}
 const missing=questions.filter(x=>x.required&&!answers[x.key]?.trim())
 // A result someone chose on the qualification screen is kept; otherwise it follows the required answers.
 const status=saved&&(saved.status==='disqualified'||saved.status==='manual_review')?saved.status:missing.length?'follow_up_required':'qualified'
 const save=()=>feedback.run(async()=>{await q.save({status,answers:pick(questions,answers),evidence:saved?.evidence??null});setEdits({});notify('Requirements saved')})
 return <Panel questions={questions.map(x=>({id:x.key,label:x.label,required:x.required}))} answers={answers} missing={missing.length} locked={role==='Viewer'} disabled={!Object.keys(edits).length||feedback.busy} onChange={(id,value)=>setEdits(a=>({...a,[id]:value}))} onSave={()=>void save()}><Feedback {...feedback}/></Panel>
}

function DemoRequirements({lead}:{lead:Lead}){
 const {b,scope,workspace,role,notify}=useBusiness()
 const questions=b.questions??getQuestions(workspace.industry,b.subIndustry)
 const saved=b.qualifications.find(q=>q.leadId===lead.id)
 const [answers,setAnswers]=useState<Record<string,string>>(saved?.answers??{}),[busy,setBusy]=useState(false)
 const missing=questions.filter(q=>q.required&&!answers[q.id]?.trim())
 const status=missing.length?'Follow-up required':'Qualified'
 const dirty=JSON.stringify(answers)!==JSON.stringify(saved?.answers??{})
 const save=async()=>{setBusy(true);await qualificationService.save(scope,{leadId:lead.id,answers,status,evidence:saved?.evidence??'',next:missing.length?'Confirm missing information on a callback':'Prepare quotation or schedule an appointment',updated:new Date().toISOString()});setBusy(false);notify('Requirements saved')}
 return <Panel questions={questions} answers={answers} missing={missing.length} locked={role==='Viewer'} disabled={!dirty||busy} onChange={(id,value)=>setAnswers(a=>({...a,[id]:value}))} onSave={()=>void save()}/>
}

type PanelProps={questions:{id:string;label:string;required:boolean}[];answers:Record<string,string>;missing:number;locked:boolean;disabled:boolean;onChange:(id:string,value:string)=>void;onSave:()=>void;children?:React.ReactNode}

function Panel({questions,answers,missing,locked,disabled,onChange,onSave,children}:PanelProps){
 return <section className="requirements" aria-label="Qualification questions"><div className="customer-section-heading"><h3>What they need</h3><span className={`badge ${missing?'':'high'}`}>{missing?`${missing} required left`:'Complete'}</span></div>
  <div className="requirements-grid">{questions.map(q=><label key={q.id}>{q.label}{q.required?' *':''}<input maxLength={1000} aria-required={q.required} value={answers[q.id]??''} disabled={locked} onChange={e=>onChange(q.id,e.target.value)}/></label>)}</div>
  {children}<Button variant="secondary" disabled={disabled||locked} onClick={onSave}>Save requirements</Button></section>
}
