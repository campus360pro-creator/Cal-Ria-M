'use client'
import {navigate} from './ui'
import {calculate,current,statusOf} from './model'
import {inr} from './quote-document'
import type {Quote} from './contracts'

const order=['Draft','Pending approval','Approved','Sent','Accepted','Rejected','Expired'] as const
const tone:Record<string,string>={Draft:'var(--muted)','Pending approval':'var(--accent)',Approved:'var(--accent)',Sent:'var(--accent)',Accepted:'var(--action)',Rejected:'var(--danger)',Expired:'var(--danger)'}
const total=(q:Quote)=>{const d=current(q).draft;return calculate(d,d.packages[0]).total}

export function QuoteInsights({quotes}:{quotes:Quote[]}){
 const by=(s:string)=>quotes.filter(q=>statusOf(q)===s)
 const sum=(rows:Quote[])=>rows.reduce((n,q)=>n+total(q),0)
 const accepted=by('Accepted'),decided=accepted.length+by('Rejected').length+by('Expired').length
 const win=decided?Math.round(accepted.length/decided*100):0
 const open=quotes.filter(q=>['Pending approval','Approved','Sent'].includes(statusOf(q)))
 const maxCount=Math.max(1,...order.map(s=>by(s).length))
 const attention=quotes.filter(q=>['Pending approval','Revision requested'].includes(statusOf(q))||statusOf(q)==='Sent').slice(0,5)
 const tiles:[string,string,string][]=[['Open value',inr(sum(open)),`${open.length} quotations waiting`],['Accepted value',inr(sum(accepted)),`${accepted.length} won`],['Win rate',decided?`${win}%`:'—',decided?`of ${decided} decided`:'No decided quotes yet'],['Average size',quotes.length?inr(Math.round(sum(quotes)/quotes.length)):'—',`${quotes.length} quotations in total`]]
 return <div className="quote-insights">
  <div className="insight-tiles">{tiles.map(([label,value,sub])=><div className="panel insight-tile" key={label}><span>{label}</span><strong>{value}</strong><small>{sub}</small></div>)}</div>
  <div className="insight-grid">
   <section className="panel"><h2>Where quotations stand</h2>
    <ul className="bar-list">{order.map(s=>{const n=by(s).length;return <li key={s}><button onClick={()=>navigate('quotes',{Draft:'drafts','Pending approval':'approvals',Approved:'approved',Sent:'sent',Accepted:'accepted',Rejected:'rejected',Expired:'expired'}[s])}><span>{s}</span><i style={{inlineSize:`${n/maxCount*100}%`,background:tone[s],minInlineSize:n?4:0}}/><b>{n}</b><small>{inr(sum(by(s)))}</small></button></li>})}</ul></section>
   <section className="panel"><h2>Needs attention</h2>
    {attention.length?<ul className="attention-list">{attention.map(q=>{const d=current(q).draft;return <li key={q.id}><button onClick={()=>navigate('quotes',q.id)}><strong>{d.title||q.number}</strong><small>{d.customer||'No customer'} · {statusOf(q)} · {inr(total(q))}</small></button></li>})}</ul>:<p className="muted">Nothing is waiting on you.</p>}</section>
  </div>
 </div>
}
