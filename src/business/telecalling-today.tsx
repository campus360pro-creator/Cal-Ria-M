'use client'
import {Phone} from 'lucide-react'
import {dateLabel} from '../crm'
import {day} from '../operations-data'
import {taskSeed,useBusiness} from './model'
import {Empty,Section,navigate} from './ui'

type Row={id:string;name:string;company:string;phone:string;reason:string;rank:number}

export function TodayCalls({openCall,readOnly}:{openCall:(leadId:string)=>void;readOnly:boolean}){
 const {b,data,workspace}=useBusiness()
 const tasks=taskSeed(data,workspace).filter(t=>t.status!=='Done')
 const lastCall=(id:string)=>b.calls.filter(c=>c.leadId===id).sort((a,c)=>c.date.localeCompare(a.date))[0]
 const callbackTask=(id:string)=>tasks.find(t=>t.customer===id&&/callback|follow/i.test(t.title+t.kind))
 const rows:Row[]=data.leads.filter(l=>!['Won','Lost','Deal Closed'].includes(l.stage)&&!(l as {archived?:boolean}).archived).map(l=>{
  const task=callbackTask(l.id),call=lastCall(l.id)
  const due=task&&task.date<=day()
  const reason=due?`Follow-up ${task!.date<day()?'overdue':'due today'}`:call?.outcome==='Missed'?'Missed last time':call?.callback?`Callback ${call.callback}`:!call?'Never called':`Last call ${dateLabel(call.date)}`
  const rank=due?(task!.date<day()?0:1):call?.outcome==='Missed'?2:call?.callback?3:!call?4:9
  return {id:l.id,name:l.name,company:l.company,phone:l.phone,reason,rank}
 }).sort((a,c)=>a.rank-c.rank).slice(0,8)
 const connected=b.calls.filter(c=>c.outcome==='Connected').length
 const stats:[string,string,string][]=[
  ['Calls made',String(b.calls.length),'all time'],
  ['Connect rate',b.calls.length?Math.round(connected/b.calls.length*100)+'%':'—',`${connected} connected`],
  ['Average length',b.calls.length?Math.round(b.calls.reduce((n,c)=>n+c.duration,0)/b.calls.length)+'s':'—','per call'],
  ['Follow-ups due',String(tasks.filter(t=>t.date<=day()&&/callback|follow/i.test(t.title+t.kind)).length),'today or overdue']]
 return <>
  <div className="call-tiles">{stats.map(([label,value,sub])=><div className="panel call-tile" key={label}><span>{label}</span><strong>{value}</strong><small>{sub}</small></div>)}</div>
  <Section title="Call next" sub="Overdue follow-ups first, then missed calls, then people never called.">
   {rows.length?<ul className="call-list">{rows.map(r=><li key={r.id}><div><strong>{r.name}</strong><small>{r.company} · {r.phone||'No phone recorded'}</small></div><span className="badge">{r.reason}</span><button className="button primary" disabled={readOnly||!r.phone} onClick={()=>openCall(r.id)}><Phone size={14}/> Call</button><button className="button" onClick={()=>navigate('leads',r.id)}>Open lead</button></li>)}</ul>:<Empty text="No one is waiting for a call."/>}
  </Section>
 </>
}
