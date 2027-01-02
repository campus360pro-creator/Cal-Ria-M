'use client'
import {useEffect,useState} from 'react'
import {Building2,Check,Printer} from 'lucide-react'
import {dmy,useCRM} from '../crm'
import {plainTitle} from './model'
import {day} from '../operations-data'
import {calculate,deliveryService,findPortal,markPortalViewed} from './model'
import {DocumentPreview,inr,PackageComparison} from './quote-document'
import {Feedback,useFeedback} from './ui'

export function CustomerQuote({token}:{token:string}){
 const [ready,setReady]=useState(false),[selected,setSelected]=useState(''),[confirm,setConfirm]=useState<'Accepted'|'Rejected'|'Revision requested'|''>('')
 useCRM(s=>s.db)
 const feedback=useFeedback()
 useEffect(()=>{void Promise.resolve(useCRM.persist.rehydrate()).finally(()=>setReady(true))},[])
 useEffect(()=>{if(ready)markPortalViewed(token)},[ready,token])
 const target=ready?findPortal(token):undefined
 if(!ready)return <main className="customer-portal"><p role="status">Loading quotation…</p></main>
 if(!target)return <main className="customer-portal"><section className="panel portal-notice"><h1>Quotation unavailable</h1><p>This demo document is available only in the browser workspace that created it.</p></section></main>
 const {quote,version,brand}=target,d=version.draft,pkg=d.packages.find(p=>p.id===(selected||quote.responsePackage))??d.packages[0]
 const expired=d.validUntil<day(),open=quote.state==='Sent'&&!expired
 return <main className="customer-portal"><header className="portal-brand"><span className="brand-mark"><Building2 size={18}/></span><div><strong>{brand}</strong><small>Customer quotation · {quote.number}</small></div><button className="button" onClick={()=>window.print()}><Printer size={15}/> Print quotation</button></header>
 <div className="portal-intro"><h1>{expired?'Quotation expired':plainTitle(d)}</h1><p>{expired?'Contact the business for a current proposal.':`Prepared for ${d.customer} · Valid through ${dmy(d.validUntil)}`}</p><span className="badge">Local customer portal simulation</span></div>
 {!expired&&<><div className="portal-packages">{d.packages.map(p=><button key={p.id} className="panel" aria-pressed={pkg.id===p.id} onClick={()=>setSelected(p.id)}><span>{p.name}</span><strong>{inr(calculate(d,p).total)}</strong><small>{p.lines.filter(l=>!l.optional).length} included items</small></button>)}</div><PackageComparison draft={d}/><DocumentPreview brand={brand} number={quote.number} draft={d} pkg={pkg}/></>}
 <section className="panel portal-response"><div><strong>{open?'Your response':expired?'Link expired':quote.state}</strong><p className="muted">{open?'Select your preferred package before responding.':'Responses are recorded only in this simulated workspace.'}</p></div>{open&&<div className="page-actions"><button className="button" onClick={()=>setConfirm('Revision requested')}>Request revision</button><button className="button" onClick={()=>setConfirm('Rejected')}>Decline quotation</button><button className="button primary" onClick={()=>setConfirm('Accepted')}><Check size={15}/> Accept quotation</button></div>}
 {confirm&&<div className="business-warning"><p>Confirm {confirm.toLowerCase()} for the {pkg.name} package at {inr(calculate(d,pkg).total)}?</p><div className="page-actions"><button className="button" disabled={feedback.busy} onClick={()=>setConfirm('')}>Cancel</button><button className="button primary" disabled={feedback.busy} onClick={()=>void feedback.run(async()=>{await deliveryService.respond(token,confirm,pkg.id);setConfirm('')})}>{confirm==='Accepted'?'Confirm acceptance':'Confirm response'}</button></div></div>}<Feedback {...feedback}/><details><summary>Contact business</summary><p>Ask the representative who shared {quote.number} to confirm scope, dates or a revised price.</p></details></section>
 </main>
}
