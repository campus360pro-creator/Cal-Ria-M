'use client'
import {useState} from 'react'
import {Button} from '@/components/base/buttons/button'
import {getQuestions} from './industry'
import {qualificationService,useBusiness} from './model'
import type {Lead} from '../crm'

export function Requirements({lead,readOnly}:{lead:Lead;readOnly?:string}){
 const {b,scope,workspace,role,notify}=useBusiness()
 const questions=b.questions??getQuestions(workspace.industry,b.subIndustry)
 const saved=b.qualifications.find(q=>q.leadId===lead.id)
 const [answers,setAnswers]=useState<Record<string,string>>(saved?.answers??{}),[busy,setBusy]=useState(false)
 const missing=questions.filter(q=>q.required&&!answers[q.id]?.trim())
 const status=missing.length?'Follow-up required':'Qualified'
 const dirty=JSON.stringify(answers)!==JSON.stringify(saved?.answers??{})
 const save=async()=>{setBusy(true);await qualificationService.save(scope,{leadId:lead.id,answers,status,evidence:saved?.evidence??'',next:missing.length?'Confirm missing information on a callback':'Prepare quotation or schedule an appointment',updated:new Date().toISOString()});setBusy(false);notify('Requirements saved')}
 return <section className="requirements" aria-label="Qualification questions"><div className="customer-section-heading"><h3>What they need</h3><span className={`badge ${missing.length?'':'high'}`}>{missing.length?`${missing.length} required left`:'Complete'}</span></div>
  <div className="requirements-grid">{questions.map(q=><label key={q.id}>{q.label}{q.required?' *':''}<input value={answers[q.id]??''} disabled={role==='Viewer'} onChange={e=>setAnswers(a=>({...a,[q.id]:e.target.value}))}/></label>)}</div>
  {readOnly&&<p className="muted">{readOnly}</p>}<Button variant="secondary" isDisabled={Boolean(readOnly)||!dirty||busy||role==='Viewer'} onClick={()=>void save()}>Save requirements</Button></section>
}
