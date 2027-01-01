'use client'
import {ApiError} from '../api/client'
import {useEstateReports} from '../api/real-estate'
import {inr} from '../business/quote-document'
import {Empty,navigate,Section} from '../business/ui'

const money = (paise:number) => inr(paise/100)

/** Property figures on Home, read from the database for what this person may see. */
export function LiveEstateOverview(){
 const {overview} = useEstateReports({overview:true})
 if(overview.error) return <Section title="Property sales"><Empty text={overview.error instanceof ApiError?overview.error.display:'These figures could not be loaded.'}/></Section>
 const o = overview.data
 if(!o) return <p role="status" className="muted">Loading property figures…</p>
 const figures:[string,string,string][] = [
  ['Open enquiries',String(o.openEnquiries),'leads'],
  ['Site visits, next 7 days',String(o.visitsNext7Days),'estate/visits'],
  ['Available units',`${o.units.available} · ${money(o.availableValuePaise)}`,'estate/inventory'],
  ['Held / booked / sold',`${o.held} / ${o.booked} / ${o.sold}`,'estate/reservations'],
  ['Sales value',money(o.salesValuePaise),'estate/reservations'],
  ['Collected',money(o.collectedPaise),'estate/reservations'],
  ['Overdue',money(o.overduePaise),'estate/reservations'],
  ['Cancellations waiting',String(o.cancellationsPending),'estate/reservations'],
  ['Refunds due',money(o.refundsDuePaise),'estate/reservations'],
  ['Commissions due',money(o.commissionsDuePaise),'estate/team'],
 ]
 const open = (to:string) => {const [page,record] = to.split('/');navigate(page,record)}
 return <Section title="Property sales" sub="Live figures from your inventory, bookings and payments.">
  <ul style={{display:'flex',flexWrap:'wrap',gap:8,listStyle:'none',margin:0,padding:0}} aria-label="Property figures">{figures.map(([label,figure,to])=><li key={label}><button type="button" className="button" onClick={()=>open(to)}>{label}: <strong>{figure}</strong></button></li>)}</ul>
  {o.projects.length?<div className="table-wrap"><table><thead><tr><th>Project</th><th>Available</th><th>Reserved</th><th>Booked</th><th>Sold</th><th>Sales value</th><th>Collected</th></tr></thead><tbody>{o.projects.map(p=><tr key={p.id}><td>{p.name}</td><td>{p.available}</td><td>{p.reserved}</td><td>{p.booked}</td><td>{p.sold}</td><td>{money(p.salesValuePaise)}</td><td>{money(p.collectedPaise)}</td></tr>)}</tbody></table></div>:<p className="muted">No projects yet.</p>}
 </Section>
}
