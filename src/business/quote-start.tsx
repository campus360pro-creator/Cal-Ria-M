'use client'
import {useState} from 'react'
import {Button} from '@/components/base/buttons/button'
import {RiArrowRightLine,RiArrowLeftLine} from '@remixicon/react'
import {Mic,ImagePlus} from 'lucide-react'
import {cx} from '@/utils/cx'
import {useBusiness} from './model'
import {brandedTemplate,templateChoices} from './quote-templates'
import type {QuoteTemplate} from './contracts'
import {navigate} from './ui'

const steps=['Customer','Template','Review'] as const

export function QuoteStart({initialLead,children}:{initialLead:string;children:(lead:string,template:QuoteTemplate)=>React.ReactNode}){
 const {data,workspace}=useBusiness()
 const [step,setStep]=useState<number>(initialLead?1:0),[lead,setLead]=useState(initialLead),[query,setQuery]=useState(''),[tpl,setTpl]=useState('professional')
 const [name,setName]=useState(workspace.name),[logo,setLogo]=useState<{data:string;name:string}>()
 const [done,setDone]=useState<QuoteTemplate|null>(null)
 const person=data.leads.find(l=>l.id===lead)
 const matches=data.leads.filter(l=>`${l.name} ${l.company}`.toLowerCase().includes(query.trim().toLowerCase())).slice(0,8)
 const template=brandedTemplate(tpl,{name,logoData:logo?.data,logoName:logo?.name})
 const readLogo=(file?:File)=>{if(!file)return;const r=new FileReader();r.onload=()=>setLogo({data:String(r.result),name:file.name});r.readAsDataURL(file)}
 if(done)return <>{children(lead,done)}</>
 return <div className="business-page quote-start">
  <header className="page-heading"><div><h1>New quotation</h1><p>Three steps. Then add the work as text, by voice or from a photo.</p></div><Button variant="secondary" onClick={()=>navigate('quotes')}>Cancel</Button></header>
  <ol className="quote-steps" aria-label="Progress">{steps.map((s,i)=><li key={s} aria-current={i===step?'step':undefined} className={cx(i<step&&'is-done')}>{i+1}. {s}</li>)}</ol>
  {step===0&&<section className="panel quote-step"><h2>Who is it for?</h2>
   <input aria-label="Search customers" placeholder="Search by name or company" value={query} onChange={e=>setQuery(e.target.value)}/>
   <ul className="pick-list">{matches.map(l=><li key={l.id}><button aria-pressed={lead===l.id} onClick={()=>{setLead(l.id);setStep(1)}}><strong>{l.name}</strong><small>{l.company} · {l.stage}</small></button></li>)}</ul>
   {!matches.length&&<p className="muted">No match. Add the customer under Leads first.</p>}
   <div className="other-ways"><span className="badge">Simulated</span><span><Mic size={14}/> Voice agent drafts it from a call</span><span><ImagePlus size={14}/> Draft from a photo or rough sketch</span><small className="muted">Both are available inside the next screen once a customer is chosen. AI is not connected yet.</small></div>
  </section>}
  {step===1&&<section className="panel quote-step"><h2>Pick a template</h2>
   <div className="brand-row"><label>Business name<input value={name} onChange={e=>setName(e.target.value)}/></label><label>Logo<input type="file" accept="image/*" onChange={e=>readLogo(e.target.files?.[0])}/></label></div>
   <div className="template-grid" role="radiogroup" aria-label="Quotation template">{templateChoices.map(t=>{const b=brandedTemplate(t.id,{name,logoData:logo?.data,logoName:logo?.name});return <button key={t.id} role="radio" aria-checked={tpl===t.id} className="template-card" onClick={()=>setTpl(t.id)}>
    <span className="mini-doc" style={{borderTopColor:t.color,fontFamily:b.typeface==='Serif'?'Georgia,serif':'inherit',flexDirection:b.logoPosition==='Right'?'column':'column'}}><span className="mini-head" style={{justifyContent:b.logoPosition==='Right'?'flex-end':'flex-start'}}>{logo?<img src={logo.data} alt="" height={18}/>:<i style={{background:t.color}}/>}<b>{name}</b></span><em style={{color:t.color}}>{b.header}</em><u/><u/><u className="short"/></span>
    <strong>{t.label}</strong><small>{t.fit}</small></button>})}</div>
   <footer className="dialog-actions"><Button variant="secondary" leadingIcon={RiArrowLeftLine} onClick={()=>setStep(0)}>Back</Button><Button trailingIcon={RiArrowRightLine} onClick={()=>setStep(2)}>Continue</Button></footer>
  </section>}
  {step===2&&<section className="panel quote-step"><h2>Review</h2>
   <dl className="review-list"><dt>Customer</dt><dd>{person?`${person.name} · ${person.company}`:'Not chosen'}</dd><dt>Template</dt><dd>{template.name}</dd><dt>Business</dt><dd>{name||'—'}{logo?` · logo ${logo.name}`:''}</dd></dl>
   <footer className="dialog-actions"><Button variant="secondary" leadingIcon={RiArrowLeftLine} onClick={()=>setStep(1)}>Back</Button><Button isDisabled={!person} trailingIcon={RiArrowRightLine} onClick={()=>setDone(template)}>Start the quotation</Button></footer>
  </section>}
 </div>
}
