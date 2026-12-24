'use client'
import {useState} from 'react'
import {useUnitMembers} from './api/members'
import type {Analytics} from './api/insights'
import {money as rupees} from './crm'

const PERIODS = [['7','Last 7 days'],['30','Last 30 days'],['90','Last 90 days'],['365','Last 12 months']] as const
export const LIVE_PERIODS = PERIODS
const MODES = ['Attribution','Sales','Team','Communication'] as const
const TYPE_LABELS:Record<string,string> = {call:'Calls',email:'Emails',whatsapp:'WhatsApp',sms:'SMS',note:'Notes',visit:'Visits'}
const inr = (paise:number) => rupees(paise/100)
const change = (now:number,before:number) => before?`${now>=before?'+':''}${Math.round(100*(now-before)/before)}% vs previous`:'No earlier leads to compare'

type Bar = {name:string;value:number}
const Bars = ({rows,peak}:{rows:Bar[];peak:number}) => rows.length
 ? <>{rows.map(r=><div className="op-bar-row" key={r.name}><span>{r.name}</span><div className="op-bar-track"><i style={{width:100*r.value/Math.max(1,peak)+'%'}}/></div><strong>{r.value}</strong></div>)}</>
 : <p className="op-muted">No activity for this selection.</p>

/** Figures computed by the API from this unit's own leads, tasks, quotations and timeline. */
export function LiveAnalyticsView({data,compare}:{data:Analytics;compare:boolean}){
 const members = useUnitMembers()
 const [mode,setMode] = useState<(typeof MODES)[number]>('Attribution')
 const {totals,funnel,tasks,quotes} = data
 const series:Bar[] = mode==='Sales' ? data.stages.map(s=>({name:s.name,value:s.leads}))
  : mode==='Team' ? data.owners.map(o=>({name:members?.nameOf(o.ownerUserId)??'Unassigned',value:o.leads}))
  : mode==='Communication' ? data.communication.map(c=>({name:TYPE_LABELS[c.type]??c.type,value:c.count}))
  : data.sources.map(s=>({name:s.name,value:s.leads}))
 const peak = Math.max(1,...series.map(s=>s.value))
 const top = data.sources[0]
 const metrics:[string,string,string?][] = [
  ['New leads',String(totals.newLeads),change(totals.newLeads,totals.previousNewLeads)],
  ['Open pipeline',inr(totals.openValuePaise),`${totals.openLeads} open now`],
  ['Won',inr(totals.wonValuePaise),`${totals.wonLeads} won`],
  ['Win rate',totals.winRatePercent===null?'—':totals.winRatePercent+'%',`${totals.wonLeads} won, ${totals.lostLeads} lost`],
 ]
 const funnelRows = [['Leads',funnel.created],['Moved past first stage',funnel.progressed],['Won',funnel.won]] as const
 return <div className="op-analytics">
  <div className="op-metrics op-panel">{metrics.map(([name,value,note])=><div key={name}><p>{name}</p><strong>{value}</strong>{note&&<p className="op-muted">{note}</p>}</div>)}</div>
  <div className="op-metrics op-panel" aria-label="Tasks and quotations">{([
   ['Open tasks',String(tasks.open),`${tasks.overdue} overdue`],
   ['Tasks completed',String(tasks.completedInPeriod),'in this period'],
   ['Quotations',String(quotes.created),`${quotes.sent} sent, ${quotes.accepted} accepted`],
   ['Accepted value',inr(quotes.acceptedValuePaise),'quotations accepted'],
  ] as const).map(([name,value,note])=><div key={name}><p>{name}</p><strong>{value}</strong><p className="op-muted">{note}</p></div>)}</div>
  <div className="op-report-grid">
   <section className="op-panel op-report"><header><h2>Performance breakdown</h2><select aria-label="Report dimension" value={mode} onChange={e=>setMode(e.target.value as (typeof MODES)[number])}>{MODES.map(m=><option key={m}>{m}</option>)}</select></header>
    <Bars rows={series} peak={peak}/>
    {mode==='Sales'&&<p className="op-muted">Pipeline value now {inr(data.stages.reduce((n,s)=>n+s.valuePaise,0))} across all stages.</p>}
    {mode==='Team'&&data.owners.length>0&&<p className="op-muted">Leads created in the period. Won value: {data.owners.map(o=>`${members?.nameOf(o.ownerUserId)??'Unassigned'} ${inr(o.wonValuePaise)}`).join(' · ')}</p>}
   </section>
   <section className="op-panel op-report"><header><h2>Lead funnel</h2></header>
    {funnelRows.map(([name,value])=><div className="op-bar-row" key={name}><span>{name}</span><div className="op-bar-track"><i style={{width:funnel.created?100*value/funnel.created+'%':0}}/></div><strong>{value}</strong></div>)}
    <p className="op-muted">{funnel.created?(100*funnel.won/funnel.created).toFixed(1)+'% of leads created in this period are won.':'No leads were created in this period.'}</p>
   </section>
  </div>
  {top&&<div className="op-insight op-panel"><strong>From your records</strong><p>{top.sourceId?`${top.name} brought the most leads in this period`:'Most leads in this period have no source set'} ({top.leads}{top.won?`, ${top.won} won`:''}).{' '}Spend and cost per lead appear here once campaigns are connected.</p></div>}
  {compare&&<div className="op-panel op-insight"><strong>Previous {data.days} days</strong><p>{totals.previousNewLeads} new leads</p></div>}
 </div>
}

/** The rows of the Export button: section, name, value. */
export function analyticsRows(data:Analytics,nameOf:(id:string|null)=>string):(string|number)[][]{
 return [
  ['Section','Name','Value'],
  ['Totals','New leads',data.totals.newLeads],['Totals','Open leads',data.totals.openLeads],['Totals','Open pipeline (INR)',data.totals.openValuePaise/100],
  ['Totals','Won leads',data.totals.wonLeads],['Totals','Won value (INR)',data.totals.wonValuePaise/100],['Totals','Lost leads',data.totals.lostLeads],
  ...data.stages.map(s=>['Stage',s.name,s.leads] as (string|number)[]),
  ...data.sources.map(s=>['Source',s.name,s.leads] as (string|number)[]),
  ...data.owners.map(o=>['Team',nameOf(o.ownerUserId),o.leads] as (string|number)[]),
  ...data.communication.map(c=>['Communication',TYPE_LABELS[c.type]??c.type,c.count] as (string|number)[]),
 ]
}
