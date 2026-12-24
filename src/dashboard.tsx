'use client'
import {useState} from 'react'
import {ArrowRight,CalendarDays,Clock3,Ellipsis,Filter} from 'lucide-react'
import {RiAddLine,RiMoreLine,RiPhoneLine} from '@remixicon/react'
import {ProgressBar} from '@/components/base/progress/progress'
import {Dropdown,DropdownTrigger,DropdownPopover,DropdownItem} from '@/components/base/dropdown/dropdown'
import {OrdersChartCard} from '@/components/application/dashboard/orders-chart-card'
import {RevenueChartCard} from '@/components/application/dashboard/revenue-chart-card'
import {Button} from '@/components/base/buttons/button'
import {Table,TableHeader,TableColumn,TableBody,TableRow,TableCell} from '@/components/base/table/table'
import {dateLabel,money,owners,templates,useCRM,isSeedWorkspace} from './crm'
import {business,calculate,current,taskSeed} from './business/model'
import {day,seedOperations,type OpsData} from './operations-data'
const plural2=(w:string,n:number)=>n===1?w:w+'s'
const compactINR=new Intl.NumberFormat('en-IN',{style:'currency',currency:'INR',notation:'compact',maximumFractionDigits:1})
export function Avatar({name,index=0}:{name:string;index?:number}) {return <span className={`avatar tint-${index%5}`}>{name.split(/\s+/).map(part=>part[0]).slice(0,2).join('').toUpperCase()}</span>}
export function InboxDot({index=0}:{index?:number}){return <span className={`dot dot-${index%5}`}/>}
export function Dashboard({go,openLead,create,onAI}:{go:(page:string,id?:string)=>void;openLead:(id:string)=>void;create:()=>void;onAI:()=>void}) {
 const {workspaceId,workspaces,db,role}=useCRM()
 const workspace=workspaces.find(w=>w.id===workspaceId)!
 const t=templates[workspace.industry],d=db[workspaceId]
 const [period,setPeriod]=useState(30),[owner,setOwner]=useState(''),[metric,setMetric]=useState('Leads')
 const periodLength=period*86400000
 const cutoff=Date.now()-periodLength
 const records=d.leads.filter(l=>new Date(l.created).getTime()>=cutoff&&(!owner||l.owner===owner))
 const last=d.stages.at(-1),won=records.filter(l=>l.stage===last),active=records.filter(l=>l.stage!==last)
 const sum=(items:typeof records)=>items.reduce((v,l)=>v+l.value,0)
 const prior=d.leads.filter(l=>{const ts=+new Date(l.created);return ts<cutoff&&ts>=cutoff-periodLength&&(!owner||owner===l.owner)})
 const delta=records.length-prior.length
 const cards=[
  {label:t.metrics[0],value:records.length,detail:`${delta>=0?'+':''}${delta} vs previous period`},
  {label:t.metrics[1],value:money(sum(active)),detail:`${active.length} open opportunities`},
  {label:'Revenue won',value:money(sum(won)),detail:`${won.length} closed opportunities`},
  {label:'Conversion rate',value:`${records.length?Math.round(won.length/records.length*100):0}%`,detail:`${won.length} of ${records.length} closed`},
 ]
 const widgetNames=['Leads','Pipeline','Revenue','Conversion']
 const widgets=(d.extra.settings as {widgets?:string[]}|undefined)?.widgets
 const show=(key:string)=>!widgets||widgets.includes(key)
 const series=Array.from({length:7},(_,i)=>{
   const start=cutoff+i*periodLength/7,end=cutoff+(i+1)*periodLength/7
   const group=records.filter(l=>{const time=+new Date(l.created);return time>=start&&time<end})
   const previousValue=sum(prior.filter(l=>{const time=+new Date(l.created);return time>=start-periodLength&&time<end-periodLength}))
   return {previousValue,date:new Intl.DateTimeFormat('en-IN',{day:'numeric',month:'short'}).format(start),count:group.length,qualified:group.filter(l=>d.stages.indexOf(l.stage)>=2).length,value:sum(group)}
 })
 const ops=d.extra.ops as OpsData|undefined
 const seeded=seedOperations(d.leads,owners,workspace.industry)
 const upcoming=(ops?.tasks??seeded.tasks).filter(task=>task.status==='Open'&&task.date>=day()&&(!owner||task.owner===owner)).sort((a,b)=>a.date.localeCompare(b.date)).slice(0,4)
 const marketing=(ops?.marketing??(isSeedWorkspace(workspace.id)?seeded.marketing:[])).filter(c=>+new Date(c.date)>=cutoff)
 const spend=marketing.reduce((total,c)=>total+Number(c.amount||0),0)
 const campaignLeads=marketing.reduce((total,c)=>total+Number(c.leads||0),0)
 const live=business(d,workspace),tasks=taskSeed(d,workspace).filter(task=>!owner||task.owner===owner)
 const quotationRows=live.quotes.filter(q=>+new Date(q.created)>=cutoff&&(!owner||d.leads.find(l=>l.id===current(q).draft.leadId)?.owner===owner))
 const approvals=quotationRows.filter(q=>q.state==='Pending approval'),accepted=quotationRows.filter(q=>q.state==='Accepted')
 const quotesValue=(rows:typeof quotationRows)=>rows.reduce((n,q)=>{const draft=current(q).draft;return n+calculate(draft,draft.packages.find(p=>p.id===q.responsePackage)??draft.packages[0]).total},0)
 const qualified=live.qualifications.filter(q=>q.status==='Qualified'&&records.some(l=>l.id===q.leadId))
 const callRows=live.calls.filter(c=>+new Date(c.date)>=cutoff&&(!owner||d.leads.find(l=>l.id===c.leadId)?.owner===owner))
 const schedule=tasks.filter(task=>task.date===day()&&task.status!=='Done'&&task.kind==='Appointment')
 const overdue=tasks.filter(task=>task.date<day()&&task.status!=='Done')
 const appointments=tasks.filter(task=>task.date>=day()&&task.status!=='Done'&&task.kind==='Appointment')
 const reminders=tasks.filter(task=>task.status!=='Done'&&/payment/i.test(task.title))
 const workMetrics:[string,string|number,string,string?][]=[
  ['New leads',records.length,'leads'],['Qualified leads',qualified.length,'qualification','qualified'],['Active opportunities',active.length,'deals'],
  ['Pending quotations',approvals.length,'quotes','approvals'],['Quotation value',money(quotesValue(quotationRows)),'quotes','all'],['Accepted quotation value',money(quotesValue(accepted)),'quotes','accepted'],
  ['Upcoming appointments',appointments.length,'calendar'],['Overdue tasks',overdue.length,'tasks','overdue']
 ]
 const priority=[...active].sort((a,b)=>b.intent-a.intent).slice(0,3)
 return <div className="dashboard">
  <div className="page-heading dashboard-heading"><div><div className="dashboard-date">{new Intl.DateTimeFormat('en-IN',{weekday:'long',day:'numeric',month:'long'}).format(new Date())}</div><h1>Overview</h1><p>{workspace.name} · {t.name} · Daily business command centre</p></div><div className="page-actions"><Dropdown><DropdownTrigger aria-label="Overview actions" className="customer-overflow"><RiMoreLine size={20}/></DropdownTrigger><DropdownPopover aria-label="Overview actions" variant="compact">
     {role!=='Viewer'&&d.modules.includes('quotes')&&<DropdownItem onSelect={()=>go('quotes','new')}>Create quotation</DropdownItem>}
     {role!=='Viewer'&&d.modules.includes('tasks')&&<DropdownItem onSelect={()=>go('tasks','new')}>Create task</DropdownItem>}
     {role!=='Viewer'&&d.modules.includes('calendar')&&<DropdownItem onSelect={()=>go('calendar','new')}>Schedule appointment</DropdownItem>}
     {d.modules.includes('voice')&&<DropdownItem onSelect={()=>go('telecalling')}>Start simulated calling</DropdownItem>}
     <DropdownItem onSelect={onAI}>Ask assistant</DropdownItem><DropdownItem onSelect={()=>go('settings')}>Customize overview</DropdownItem>
    </DropdownPopover></Dropdown><Button leadingIcon={RiAddLine} disabled={role==='Viewer'} onClick={create}>New {t.lead.toLowerCase()}</Button></div></div>
  <div className="dashboard-filters"><label className="filter-control"><CalendarDays size={15}/><select aria-label="Date range" value={period} onChange={e=>setPeriod(+e.target.value)}><option value={7}>Last 7 days</option><option value={30}>Last 30 days</option><option value={90}>Last 90 days</option></select></label><label className="filter-control"><Filter size={14}/><select aria-label="Team filter" value={owner} onChange={e=>setOwner(e.target.value)}><option value="">All team members</option>{owners.map(o=><option key={o}>{o}</option>)}</select></label><span className="live-label"><InboxDot/> Demo data</span></div>
  <section className="lq-hero" aria-label="Today">
   <div className="lq-hero-greet"><span className="lq-eyebrow">{new Date().getHours()<12?'Good morning':new Date().getHours()<17?'Good afternoon':'Good evening'}</span><h2>Here is your day at a glance</h2><p>{priority.length} hot {plural2(t.lead.toLowerCase(),priority.length)} to call, {schedule.length} {schedule.length===1?'visit':'visits'} today and {overdue.length} overdue {overdue.length===1?'task':'tasks'}.</p>
    <div className="lq-hero-actions">{d.modules.includes('voice')&&<Button leadingIcon={RiPhoneLine} onClick={()=>go('telecalling')}>Start calling</Button>}<Button color="secondary" onClick={()=>go('calendar')}>Open agenda</Button></div></div>
   <div className="lq-hero-stats">{([['Calls logged',callRows.length,'telecalling'],['Visits today',schedule.length,'calendar'],['Overdue',overdue.length,'tasks'],['Approvals',approvals.length,'quotes']] as [string,number,string][]).filter(([, ,pg])=>pg==='telecalling'?d.modules.includes('voice')||true:d.modules.includes(pg)).map(([label,value,pg],i)=><button key={label} className={i===2&&value?'is-alert':''} onClick={()=>go(pg)}><strong>{value}</strong><span>{label}</span></button>)}</div>
  </section>
  <div className="overview-focus">
    <section className="panel performance">
     <div className="section-heading"><div><h2>Sales performance</h2><p>{metric==='Leads'?'New and qualified records over time':'Record value compared with the preceding period'}</p></div><select aria-label="Chart metric" value={metric} onChange={e=>setMetric(e.target.value)}><option>Leads</option><option>Value</option></select></div>
     {widgetNames.some(show)&&<section aria-label="Key metrics"><dl className="overview-metrics">{cards.filter((_,index)=>show(widgetNames[index])).map(card=><div key={card.label}><dt>{card.label}</dt><dd>{card.value}</dd><dd className="metric-detail">{card.detail}</dd></div>)}</dl></section>}
     <div className="dashboard-chart-body">
      {metric==='Leads'
       ? <OrdersChartCard title="New records" data={series.map(({date,count,qualified})=>({label:date,current:count,previous:qualified}))} seriesLabels={['New records','Qualified']} comparePeriods={false} className="crm-chart"/>
       : <RevenueChartCard title="Record value" data={series.map(({date,value,previousValue})=>({label:date,current:value,previous:previousValue}))} seriesLabels={['Selected period','Prior period']} formatValue={money} formatAxis={compactINR.format} className="crm-chart"/>}
     </div>
    </section>
   <section className="panel business-section overview-queue"><div className="section-heading"><div><h2>Work queue</h2><p>Open the records behind each total</p></div></div><div className="dashboard-tile-grid">{workMetrics.filter(([, ,page])=>page==='qualification'||d.modules.includes(page)).map(([label,value,page,id])=><button key={label} onClick={()=>go(page,id)}><span>{label}</span><strong>{value}</strong><ArrowRight size={14}/></button>)}</div></section>

  </div>
  <div className="business-dashboard-grid">
   <section className="panel business-section daily-brief"><div className="section-heading"><div><h2>Daily briefing</h2><p>Simulated summary from your current records</p></div><span className="badge">Evidence from your records</span></div><div className="business-section-body"><p><strong>{approvals.length} approvals</strong>, <strong>{overdue.length} overdue tasks</strong> and <strong>{schedule.length} appointments today</strong>.</p><p className="muted">{callRows.length} simulated calls and {qualified.length} qualified leads in the selected period.</p><div className="page-actions"><button className="button" onClick={()=>go('projects')}>Open operations</button><button className="button" onClick={onAI}>Ask about this briefing</button></div></div></section>
   {d.modules.includes('quotes')&&<section className="panel business-section"><div className="section-heading"><div><h2>Quotation conversion</h2><p>Workflow totals for the selected period</p></div><button className="button" onClick={()=>go('quotes','approvals')}>Pending approvals</button></div><div className="business-section-body business-metric-stack">{(['Draft','Pending approval','Approved','Sent','Accepted'] as const).map((status,i)=>{const count=quotationRows.filter(q=>q.state===status).length;return <button key={status} onClick={()=>go('quotes',['drafts','approvals','approved','sent','accepted'][i])}><span>{status}</span><ProgressBar aria-label={status} maxValue={Math.max(1,quotationRows.length)} value={count} showValueLabel={false}/><strong>{count}</strong></button>})}</div></section>}
   <section className="panel business-section"><div className="section-heading"><div><h2>Today’s schedule</h2><p>Appointments and payment reminders</p></div><button className="button" onClick={()=>go('calendar')}>Calendar <ArrowRight size={14}/></button></div><div className="business-section-body">{[...schedule,...reminders].slice(0,5).map(task=><div className="business-list-row" key={task.id}><div><strong>{task.title}</strong><small>{task.owner} · {task.date}</small></div></div>)}{!schedule.length&&!reminders.length&&<p className="muted">No outstanding appointments or payment reminders today.</p>}</div></section>
  </div>
  <div className="dashboard-grid dashboard-middle">
    {show('Pipeline')&&<section className="panel pipeline-summary"><div className="section-heading"><div><h2>Pipeline breakdown</h2><p>Records by current stage</p></div><button className="icon-button" aria-label="Open pipeline" onClick={()=>go('deals')}><Ellipsis size={19}/></button></div><div className="pipeline-bars">{d.stages.map((stage,i)=>{const count=records.filter(l=>l.stage===stage).length;return <div key={stage}><div className="bar-label"><span><InboxDot index={i}/>{stage}</span><strong>{count}</strong></div><div className="bar-track"><div className={`bar-fill dot-${i%5}`} style={{width:`${records.length?count/records.length*100:0}%`}}/></div></div>})}</div><button className="text-link panel-link" onClick={()=>go('deals')}>View pipeline <ArrowRight size={15}/></button></section>}
   {show('Activities')&&<section className="panel"><div className="section-heading"><div><h2>Recent {t.lead.toLowerCase()} activity</h2><p>Latest records added</p></div><button className="button" onClick={()=>go('leads')}>View all <ArrowRight size={14}/></button></div><div className="table-wrap"><table className="dashboard-table"><thead><tr><th>Name</th><th>Stage</th><th>Source</th><th>Added</th></tr></thead><tbody>{records.slice(0,4).map((l,i)=><tr key={l.id}><td><button className="record-name" onClick={()=>openLead(l.id)}><Avatar name={l.name} index={i}/><span><strong>{l.name}</strong><small>{l.company}</small></span></button></td><td><span className="badge"><InboxDot index={d.stages.indexOf(l.stage)}/>{l.stage}</span></td><td>{l.source}</td><td>{dateLabel(l.created)}</td></tr>)}</tbody></table>{!records.length&&<p className="empty-state">No records in this date range.</p>}</div></section>}
  </div>
  <div className="dashboard-grid dashboard-bottom">
   {show('Recommendations')&&<section className="panel"><div className="section-heading"><div><h2>Follow-up priorities</h2><p>Open records ranked by buying intent</p></div><span className="metric-icon"><Clock3 size={16}/></span></div><div className="priority-list">{priority.map((l,i)=><button key={l.id} onClick={()=>openLead(l.id)}><Avatar name={l.name} index={i+1}/><span><strong>{l.name}</strong><small>{l.stage} · {l.owner}</small></span><span className="badge high">{l.intent} intent</span></button>)}{!priority.length&&<p className="empty-state">No open records in this date range.</p>}</div><button className="text-link panel-link" onClick={()=>go('intelligence')}>Open lead intelligence <ArrowRight size={15}/></button></section>}
   {show('Activities')&&d.modules.includes('tasks')&&<section className="panel"><div className="section-heading"><div><h2>Upcoming activities</h2><p>Scheduled follow-ups and appointments</p></div><button className="button" onClick={()=>go('tasks')}>Open tasks <ArrowRight size={14}/></button></div><div className="table-wrap"><table className="dashboard-table"><thead><tr><th>Activity</th><th>Owner</th><th>Due date</th></tr></thead><tbody>{upcoming.map(task=><tr key={task.id}><td>{task.title}</td><td>{task.owner}</td><td>{dateLabel(task.date+'T12:00:00')}</td></tr>)}</tbody></table>{!upcoming.length&&<p className="empty-state">No upcoming activities.</p>}</div></section>}
   <section className="panel"><div className="section-heading"><div><h2>Team performance</h2><p>Record volume and closed value by owner</p></div></div><div className="table-wrap"><Table aria-label="Team performance"><TableHeader><TableColumn isRowHeader>Owner</TableColumn><TableColumn>Records</TableColumn><TableColumn>Closed value</TableColumn></TableHeader><TableBody>{owners.filter(o=>!owner||owner===o).map(o=><TableRow id={o} key={o}><TableCell>{o}</TableCell><TableCell>{records.filter(l=>l.owner===o).length}</TableCell><TableCell>{money(sum(won.filter(l=>l.owner===o)))}</TableCell></TableRow>)}</TableBody></Table></div></section>
   {d.modules.includes('marketing')&&<section className="panel"><div className="section-heading"><div><h2>Marketing performance</h2><p>{marketing.length} campaigns in this period{marketing.some(c=>c.id.startsWith('campaign-'))?' · sample data':''}</p></div><button className="button" onClick={()=>go('marketing')}>View campaigns <ArrowRight size={14}/></button></div><div className="marketing-overview"><span><strong>{campaignLeads}</strong>Attributed leads</span><span><strong>{money(spend)}</strong>Spend</span><span><strong>{campaignLeads?money(spend/campaignLeads):'—'}</strong>Cost per lead</span></div></section>}
  </div>
 </div>
}
