'use client'
import {useState} from 'react'
import {ApiError} from '../api/client'
import {usePropertyReport} from '../api/real-estate'
import {inr} from '../business/quote-document'
import {Empty,Heading,navigate,Section} from '../business/ui'

const rupees = (paise:number) => inr(paise/100)
const day = (d:Date) => d.toLocaleDateString('en-CA')
const message = (e:unknown) => e instanceof ApiError?e.display:'These figures could not be loaded.'

export function LiveReportsPage({role}:{role:string}){
 const [range,setRange] = useState(()=>({from:day(new Date(Date.now()-30*86_400_000)),to:day(new Date()),projectId:''}))
 const manages = /owner|admin|manager/i.test(role)
 const live = usePropertyReport(range,manages)
 if(!live) return null
 const o = live.report.data
 const figures:[string,string][] = o?[
  ['New enquiries',String(o.enquiries)],
  ['Visits arranged / completed / missed / cancelled',`${o.visits.arranged} / ${o.visits.completed} / ${o.visits.missed} / ${o.visits.cancelled}`],
  ['Units held',String(o.holds)],
  ['Value of bookings',rupees(o.bookingsValuePaise)],
  ['Sales closed',String(o.sales)],
  ['Cancellations and expired holds',String(o.cancellations)],
  ['Money collected',rupees(o.collectedPaise)],
  ['Money refunded',rupees(o.refundedPaise)],
  ['Commission paid',rupees(o.commissionsPaidPaise)],
  ['Units now: available / reserved / booked / sold / blocked',`${o.inventory.available} / ${o.inventory.reserved} / ${o.inventory.booked} / ${o.inventory.sold} / ${o.inventory.blocked}`],
 ]:[]
 return <div className="business-page">
  <Heading title="Property reports" description="Activity between two dates, for the records you may see." actions={<button type="button" className="button" onClick={()=>navigate('estate','reservations')}>All bookings</button>}/>
  <div className="business-toolbar panel">
   <label>From<input type="date" value={range.from} max={range.to} onChange={e=>e.target.value&&setRange({...range,from:e.target.value})}/></label>
   <label>To<input type="date" value={range.to} min={range.from} onChange={e=>e.target.value&&setRange({...range,to:e.target.value})}/></label>
   <label>Project<select value={range.projectId} onChange={e=>setRange({...range,projectId:e.target.value})}><option value="">All projects</option>{live.projects.data?.map(p=><option key={p.id} value={p.id}>{p.name}</option>)}</select></label>
  </div>
  {live.report.error?<Empty text={message(live.report.error)}/>:!o?<p role="status" className="muted">Loading report…</p>:<>
   <Section title="Summary"><ul>{figures.map(([label,value])=><li key={label}>{label}: <strong>{value}</strong></li>)}</ul></Section>
   <Section title="Agent performance">{o.agents.length?<div className="table-wrap"><table><thead><tr><th>Member</th><th>New enquiries</th><th>Visits completed</th><th>Units held</th><th>Sales closed</th><th>Collected</th></tr></thead><tbody>{o.agents.map(a=><tr key={a.userId}><td>{a.name}</td><td>{a.enquiries}</td><td>{a.visitsCompleted}</td><td>{a.holds}</td><td>{a.sales}</td><td>{rupees(a.collectedPaise)}</td></tr>)}</tbody></table></div>:<p className="muted">No enquiries are assigned yet.</p>}</Section>
  </>}
  {manages&&<Section title="Data checks" sub="Statuses that do not agree with their reservations. Nothing is changed automatically.">
   {live.checks.error?<Empty text={message(live.checks.error)}/>:!live.checks.data?<p className="muted">Checking…</p>:!live.checks.data.items.length?<p className="muted">No disagreements found.</p>
    :<ul>{live.checks.data.items.map(c=><li key={c.kind+c.id}><strong>{c.label}</strong>: {c.problem}</li>)}</ul>}
  </Section>}
 </div>
}
