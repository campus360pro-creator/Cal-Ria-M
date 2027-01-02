'use client'
import {useMemo,useState} from 'react'
import {RiPhoneFill,RiAddLine,RiArrowRightUpLine,RiArrowRightLine,RiCalendarLine,RiSparkling2Line} from '@remixicon/react'
import {Button} from '@/components/base/buttons/button'
import {money,owners,plural,templates,useCRM} from './crm'
import {business,taskSeed} from './business/model'
import {qualifiedLeads} from './report-figures'
import {day} from './operations-data'
import {useQuery} from '@tanstack/react-query'
import {api} from './api/client'
import type {Res} from './api/client'
import {useLiveLeads} from './api/leads'
import {useLiveOps} from './api/ops'
import {useCallLog} from './api/voice'
import {useRecentActivity} from './api/insights'
import {useLive} from './api/session'
import {Avatar} from './dashboard'
import dynamic from 'next/dynamic'
const LiveEstateOverview=dynamic(()=>import('./real-estate/overview-live').then(m=>m.LiveEstateOverview))

const WEEK=7*86400000
const compact=new Intl.NumberFormat('en-IN',{notation:'compact',maximumFractionDigits:1,style:'currency',currency:'INR'})
const timeAgo=(iso:string)=>{const m=Math.round((Date.now()-+new Date(iso))/60000);return m<60?`${Math.max(m,1)}m ago`:m<1440?`${Math.round(m/60)}h ago`:`${Math.round(m/1440)}d ago`}

export function Spark({values}:{values:number[]}){
 const max=Math.max(...values,1),w=120,h=36
 const pts=values.map((v,i)=>[i*(w/(values.length-1)),h-3-(v/max)*(h-8)])
 const line=pts.map(([x,y],i)=>`${i?'L':'M'}${x.toFixed(1)},${y.toFixed(1)}`).join(' ')
 return <svg className="hm-spark" viewBox={`0 0 ${w} ${h}`} aria-hidden preserveAspectRatio="none"><path d={`${line} L${w},${h} L0,${h} Z`} className="hm-spark-fill"/><path d={line} className="hm-spark-line"/></svg>
}

export function Home({go,openLead,create,onAI}:{go:(page:string,id?:string)=>void;openLead:(id:string)=>void;create:()=>void;onAI:()=>void}){
 const {workspaceId,workspaces,db,role}=useCRM()
 const w=workspaces.find(x=>x.id===workspaceId)!,local=db[workspaceId],t=templates[w.industry]
 // Signed in: leads, stages, team, tasks and calls come from the API.
 // shortcut: figures cover the newest 100 leads and 100 open tasks; use a server summary when units outgrow that.
 const live=useLive(),liveLeads=useLiveLeads(),ops=useLiveOps(),feed=useRecentActivity(),callLog=useCallLog()
 const liveTasks=useQuery({queryKey:[...(ops?.unitKey??[]),'tasks','home'],enabled:Boolean(ops),queryFn:()=>api<Res<'taskList'>>('GET',ops!.path('tasks'),{query:{status:'open',limit:100}})})
 const d=useMemo(()=>liveLeads?{...local,leads:liveLeads.leads,stages:liveLeads.stages.length?liveLeads.stages:local.stages}:local,[liveLeads,local])
 const people=liveLeads?liveLeads.ownerNames:owners
 const taskRows=ops?(liveTasks.data?.items??[]).map(ops.toRow.tasks):null
 const [range,setRange]=useState<7|30|90>(30),[owner,setOwner]=useState('')
 const m=useMemo(()=>{
  const all=d.leads.filter(l=>!owner||l.owner===owner)
  const now=Date.now(),cut=now-range*86400000,prevCut=cut-range*86400000
  const last=d.stages.at(-1)!
  const inRange=all.filter(l=>+new Date(l.created)>=cut),prev=all.filter(l=>{const x=+new Date(l.created);return x>=prevCut&&x<cut})
  const open=all.filter(l=>l.stage!==last),won=all.filter(l=>l.stage===last)
  const weeks=(f:(l:typeof d.leads[number])=>number)=>Array.from({length:8},(_,i)=>{const s=now-(8-i)*WEEK,e=s+WEEK;return all.filter(l=>{const x=+new Date(l.created);return x>=s&&x<e}).reduce((n,l)=>n+f(l),0)})
  const b=business(local,w),tasks=taskRows??taskSeed(local,w)
  // shortcut: counts the newest 50 saved calls; use a server total when a unit makes more than that in the range.
  const calls:{leadId:string;date:string}[]=callLog?callLog.filter(c=>c.status==='completed').map(c=>({leadId:c.leadId??'',date:c.createdAt})):b.calls
  const mine=owner?calls.filter(c=>all.some(l=>l.id===c.leadId)):calls
  const callsIn=mine.filter(c=>+new Date(c.date)>=cut).length
  const callWeeks=Array.from({length:8},(_,i)=>{const s=now-(8-i)*WEEK;return mine.filter(c=>{const x=+new Date(c.date);return x>=s&&x<s+WEEK}).length})
  const called=new Set(calls.map(c=>c.leadId))
  const toCall=open.filter(l=>!called.has(l.id)).length
  // Same period rule as Analytics, so the two counts agree.
  const qualified=qualifiedLeads(all.filter(l=>l.created.slice(0,10)>=day(-range)&&l.created.slice(0,10)<=day()),d.stages,b.qualifications,w.industry).length
  const callNext=[...open].sort((x,y)=>Number(called.has(x.id))-Number(called.has(y.id))||y.intent-x.intent).slice(0,5)
  const todayAll=tasks.filter(x=>x.date===day()&&x.status!=='Done')
  const soon=tasks.filter(x=>x.date>day()&&x.status!=='Done').sort((a,b)=>a.date.localeCompare(b.date))
  const today=(todayAll.length?todayAll:soon).slice(0,4),agendaToday=todayAll.length>0
  const overdue=tasks.filter(x=>x.date<day()&&x.status!=='Done').length
  // Signed in: the newest timeline entries across the unit come from the API; demo mode reads the local leads.
  const activity:{id:string;text:string;date:string;lead:{id:string;name:string}}[]=feed?feed.map(a=>({id:a.id,text:a.body?`${a.subject}: ${a.body}`:a.subject,date:a.occurredAt,lead:{id:a.leadId,name:a.leadName}})):all.flatMap(l=>l.activity.slice(0,2).map(a=>({...a,lead:l}))).sort((x,y)=>y.date.localeCompare(x.date)).slice(0,6)
  const team=people.map(o=>({name:o,count:d.leads.filter(l=>l.owner===o).length,won:won.filter(l=>l.owner===o).reduce((n,l)=>n+l.value,0)})).sort((x,y)=>y.won-x.won)
  const delta=prev.length?Math.round((inRange.length-prev.length)/prev.length*100):0
  return {qualified,agendaToday,todayCount:todayAll.length,last,inRange,open,won,weeks,callNext,today,overdue,activity,team,delta,calls:callsIn,callWeeks,toCall,called}
 },[d,local,people,taskRows,feed,callLog,w,range,owner])
 const hour=new Date().getHours(),greet=hour<12?'Good morning':hour<17?'Good afternoon':'Good evening'
 const kpis=[
  {label:t.metrics[0],value:String(m.inRange.length),note:`${m.delta>=0?'+':''}${m.delta}% vs previous`,up:m.delta>=0,spark:m.weeks(()=>1),go:()=>go('leads')},
  {label:t.metrics[1],value:compact.format(m.open.reduce((n,l)=>n+l.value,0)),note:`${m.open.length} open`,up:true,spark:m.weeks(l=>l.stage!==m.last?l.value:0),go:()=>go('deals')},
  {label:m.last,value:compact.format(m.won.reduce((n,l)=>n+l.value,0)),note:`${m.won.length} ${m.won.length===1?'record':'records'}`,up:true,spark:m.weeks(l=>l.stage===m.last?l.value:0),go:()=>go('leads')},
  {label:'Calls made',value:String(m.calls),note:`in last ${range} days`,up:true,spark:m.callWeeks,go:()=>go('telecalling')},
 ]
 const stageMax=Math.max(...d.stages.map(s=>d.leads.filter(l=>l.stage===s).length),1)
 const canCall=d.modules.includes('voice')
 return <div className="hm">
  <header className="hm-head">
   <div><p className="hm-date">{new Intl.DateTimeFormat('en-IN',{weekday:'long',day:'numeric',month:'long'}).format(new Date())}</p><h1>Overview</h1></div>
   <div className="hm-filters"><label className="hm-owner"><span className="sr-only">Team filter</span><select aria-label="Team filter" value={owner} onChange={e=>setOwner(e.target.value)}><option value="">All team</option>{people.map(o=><option key={o}>{o}</option>)}</select></label><div className="hm-range" role="group" aria-label="Date range">{([7,30,90] as const).map(r=><button key={r} type="button" aria-pressed={range===r} onClick={()=>setRange(r)}>{r} days</button>)}</div></div>
  </header>

  {live&&w.industry==='real'&&<LiveEstateOverview/>}

  <section className="hm-hero" aria-label="Today">
   <div className="hm-hero-main">
    <span className="hm-eyebrow">{greet}, {live?live.session.user.name.split(' ')[0]:'Aarav'}</span>
    <h2>{m.toCall} {m.toCall===1?'person':'people'} to call{m.todayCount?` and ${m.todayCount} ${m.todayCount===1?'appointment':'appointments'} today`:' today'}.</h2>
    <p>{m.overdue?`${m.overdue} overdue ${m.overdue===1?'task needs':'tasks need'} attention first.`:'Nothing overdue. A clean slate.'}</p>
    <div className="hm-hero-actions">
     {canCall&&<Button leadingIcon={RiPhoneFill} onClick={()=>go('telecalling')}>Start calling</Button>}
     <Button color="secondary" leadingIcon={RiAddLine} disabled={role==='Viewer'} onClick={create}>New {t.lead.toLowerCase()}</Button>
    </div>
   </div>
   <div className="hm-agenda">
    <div className="hm-card-head"><h3><RiCalendarLine size={16}/> {m.agendaToday?'Today':'Coming up'}</h3><button type="button" className="hm-link" onClick={()=>go('calendar')}>Calendar <RiArrowRightLine size={14}/></button></div>
    {m.today.length?<ol>{m.today.map(x=><li key={x.id}><i data-kind={x.kind}/><span><strong>{x.title}</strong><small>{m.agendaToday?'':new Intl.DateTimeFormat('en-IN',{weekday:'short',day:'numeric',month:'short'}).format(new Date(x.date))+' · '}{x.kind} · {x.owner}</small></span></li>)}</ol>:<p className="hm-empty">Nothing booked yet. Calls you make today can book visits here.</p>}
   </div>
  </section>

  <section className="hm-kpis" aria-label="Key metrics">{kpis.map(k=><button type="button" key={k.label} className="hm-kpi" onClick={k.go}>
   <span className="hm-kpi-label">{k.label}<RiArrowRightUpLine size={15}/></span>
   <strong>{k.value}</strong>
   <span className={`hm-chip ${k.up?'is-up':'is-down'}`}>{k.note}</span>
   <Spark values={k.spark}/>
  </button>)}</section>

  <div className="hm-grid">
   <section className="hm-card" aria-labelledby="hm-call">
    <div className="hm-card-head"><h3 id="hm-call">Call next</h3><button type="button" className="hm-link" onClick={()=>go('telecalling')}>Call desk <RiArrowRightLine size={14}/></button></div>
    {!m.callNext.length&&<p className="hm-empty">Nobody is waiting for a call.</p>}
    <ol className="hm-people">{m.callNext.map((l,i)=><li key={l.id}>
     <button type="button" className="hm-person" onClick={()=>openLead(l.id)}><Avatar name={l.name} index={i}/><span><strong>{l.name}</strong><small>{l.stage} · {l.source}{m.called.has(l.id)?'':' · not called yet'}</small></span></button>
     {!live&&<span className={`hm-heat ${l.intent>=75?'is-hot':''}`}>{l.intent}</span>}
     {canCall&&<button type="button" className="hm-call" aria-label={`Call ${l.name}`} onClick={()=>go('telecalling','call-'+l.id)}><RiPhoneFill size={15}/></button>}
    </li>)}</ol>
   </section>

   <section className="hm-card" aria-labelledby="hm-pipe">
    <div className="hm-card-head"><h3 id="hm-pipe">Pipeline</h3><button type="button" className="hm-link" onClick={()=>go('deals')}>Board <RiArrowRightLine size={14}/></button></div>
    {!live&&<p data-testid="home-qualified"><button type="button" className="hm-link" onClick={()=>go('qualification','qualified')}>Qualified in last {range} days: <strong>{m.qualified}</strong></button></p>}
    <ul className="hm-stages">{d.stages.map((s,i)=>{const items=d.leads.filter(l=>l.stage===s);return <li key={s}>
     <span className="hm-stage-name">{s}</span>
     <span className="hm-stage-bar"><i style={{inlineSize:`${Math.max(items.length/stageMax*100,4)}%`,animationDelay:`${i*70}ms`}}/></span>
     <span className="hm-stage-num"><strong>{items.length}</strong><small>{compact.format(items.reduce((n,l)=>n+l.value,0))}</small></span>
    </li>})}</ul>
   </section>

   <section className="hm-card" aria-labelledby="hm-act">
    <div className="hm-card-head"><h3 id="hm-act">Recent activity</h3></div>
    {!m.activity.length&&<p className="hm-empty">No activity yet. Notes, calls and stage changes on leads appear here.</p>}
    <ol className="hm-feed">{m.activity.map(a=><li key={a.lead.id+a.id}><button type="button" onClick={()=>openLead(a.lead.id)}><strong>{a.lead.name}</strong><span>{a.text}</span><small>{timeAgo(a.date)}</small></button></li>)}</ol>
   </section>

   <section className="hm-card" aria-labelledby="hm-team">
    <div className="hm-card-head"><h3 id="hm-team">Team</h3>{!live&&<button type="button" className="hm-link" onClick={onAI}><RiSparkling2Line size={14}/> Ask AI for a summary</button>}</div>
    <ol className="hm-team">{m.team.map((p,i)=><li key={p.name}><Avatar name={p.name} index={i+2}/><span><strong>{p.name}</strong><small>{p.count} {p.count===1?t.lead.toLowerCase():plural(t.lead.toLowerCase())}</small></span><strong className="hm-team-won">{money(p.won)}</strong></li>)}</ol>
   </section>
  </div>
 </div>
}
