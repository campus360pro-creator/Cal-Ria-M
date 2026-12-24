'use client'
import {day} from '../operations-data'
import {ArrowRight,Phone,PhoneCall,PhoneMissed,Timer,CalendarClock} from 'lucide-react'
import {useBusiness} from './model'
import {navigate} from './ui'

const viewDate=(value:string)=>new Intl.DateTimeFormat('en-IN',{day:'numeric',month:'short'}).format(new Date(value))
const clock=(seconds:number)=>`${Math.floor(seconds/60)}:${String(Math.round(seconds%60)).padStart(2,'0')}`

/** Calls landing page: how calling is going, who to call next, and the latest conversations. */
export function CallsOverview({onOpenDesk}:{onOpenDesk:()=>void}){
 const {b,data}=useBusiness()
 const calls=[...b.calls].sort((x,y)=>y.date.localeCompare(x.date))
 const connected=calls.filter(c=>c.outcome==='Connected'),missed=calls.filter(c=>c.outcome==='Missed')
 const today=day()
 const callbacks=calls.filter(c=>c.callback&&c.callback>=today).sort((x,y)=>x.callback!.localeCompare(y.callback!))
 const avg=connected.length?connected.reduce((n,c)=>n+c.duration,0)/connected.length:0
 const rate=calls.length?Math.round(connected.length/calls.length*100):0
 const called=new Set(calls.map(c=>c.leadId))
 const last=data.stages.at(-1)
 const next=data.leads.filter(l=>!called.has(l.id)&&l.stage!==last).sort((x,y)=>y.intent-x.intent).slice(0,5)
 const outcomes=[['Connected',connected.length,'ok'],['Callback requested',calls.filter(c=>c.outcome==='Callback requested').length,'warn'],['Missed',missed.length,'bad']] as const
 const languages=[...new Set(calls.map(c=>c.language))].map(language=>({language,count:calls.filter(c=>c.language===language).length})).sort((x,y)=>y.count-x.count)
 const kpis=[
  {label:'Calls made',value:String(calls.length),note:'all simulated calls',icon:Phone},
  {label:'Connected',value:`${rate}%`,note:`${connected.length} of ${calls.length} answered`,icon:PhoneCall},
  {label:'Average talk time',value:clock(avg),note:'on connected calls',icon:Timer},
  {label:'Callbacks due',value:String(callbacks.length),note:callbacks[0]?`next on ${viewDate(callbacks[0].callback!)}`:'none scheduled',icon:CalendarClock},
 ]
 return <div className="co">
  <section className="hm-kpis" aria-label="Calling summary">{kpis.map(k=>{const I=k.icon;return <div key={k.label} className="hm-kpi co-kpi">
   <span className="hm-kpi-label">{k.label}<I size={15} aria-hidden/></span><strong>{k.value}</strong><span className="hm-chip">{k.note}</span>
  </div>})}</section>

  <div className="hm-grid hm-grid-wide">
   <section className="hm-card" aria-labelledby="co-next">
    <div className="hm-card-head"><h3 id="co-next">Call next</h3><button type="button" className="hm-link" onClick={onOpenDesk}>Open call desk <ArrowRight size={14}/></button></div>
    <ol className="hm-people">{next.map(l=><li key={l.id}><button type="button" className="hm-person" onClick={onOpenDesk}>
     <span className="hm-alert is-soft">{l.name.split(' ').map(n=>n[0]).join('').slice(0,2)}</span>
     <span><strong>{l.name}</strong><small>{l.stage} · {l.source} · never called</small></span>
     <span className={'co-heat'+(l.intent>=75?' is-hot':l.intent>=50?' is-warm':'')}>{l.intent}</span>
    </button></li>)}</ol>
    {!next.length&&<p className="hm-empty-dark">Everyone has been called at least once.</p>}
   </section>
   <section className="hm-card" aria-labelledby="co-out">
    <div className="hm-card-head"><h3 id="co-out">How calls ended</h3></div>
    <div className="co-split" aria-hidden>{outcomes.map(([name,count,tone])=>count>0&&<i key={name} className={'is-'+tone} style={{flexGrow:count}}/>)}</div>
    <ul className="co-legend">{outcomes.map(([name,count,tone])=><li key={name}><span className={'cp-dot is-'+tone}/>{name}<strong>{count}</strong></li>)}</ul>
    <h4 className="co-sub">Languages</h4>
    <ul className="hm-stages">{languages.map(x=><li key={x.language}><span className="hm-stage-name">{x.language}</span><span className="hm-stage-bar"><i style={{inlineSize:`${Math.max(8,x.count/Math.max(1,calls.length)*100)}%`}}/></span><span className="hm-stage-num"><strong>{x.count}</strong></span></li>)}</ul>
   </section>
  </div>

  <section className="hm-card" aria-labelledby="co-recent">
   <div className="hm-card-head"><h3 id="co-recent">Recent calls</h3><span className="muted">Open a call to read the conversation</span></div>
   <ol className="co-recent">{calls.slice(0,6).map(c=><li key={c.id}><button type="button" onClick={()=>navigate('telecalling',c.id)}>
    <span className={'co-icon is-'+(c.outcome==='Connected'?'ok':c.outcome==='Missed'?'bad':'warn')}>{c.outcome==='Missed'?<PhoneMissed size={15}/>:<PhoneCall size={15}/>}</span>
    <span className="co-main"><strong>{c.customer}</strong><small>{c.summary}</small></span>
    <span className="co-when"><strong>{c.outcome}</strong><small>{viewDate(c.date)} · {clock(c.duration)} · {c.language}</small></span>
    <ArrowRight size={15} aria-hidden/>
   </button></li>)}</ol>
   {!calls.length&&<p className="hm-empty-dark">No calls yet. Start one from the call desk.</p>}
  </section>
 </div>
}
