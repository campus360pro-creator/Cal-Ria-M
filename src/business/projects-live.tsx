'use client'
import {useState,type FormEvent} from 'react'
import {ArrowLeft,ArrowRight,Plus} from 'lucide-react'
import {Dialog} from '../records'
import {useCRM} from '../crm'
import {PROJECT_STATUSES,statusLabel,useLiveProjects,type LiveProjects,type Project,type ProjectForm} from '../api/projects'
import {inr} from './quote-document'
import {Empty,Feedback,Heading,navigate,Section,Tabs,useFeedback} from './ui'

const rupees = (paise:number) => String(paise/100)
const asForm = (p?:Project,owner=''):ProjectForm => ({name:p?.name??'',amount:p?rupees(p.amountPaise):'',advance:p?rupees(p.advancePaise):'0',deadline:p?.deadline??'',status:p?statusLabel(p.status):'Planned',owner,milestones:p?.milestones??'',documents:p?.documents??''})

/** Create, edit and handover share one form; `quoteChoices` turns it into the "from an accepted quotation" form. */
function ProjectDialog({live,project,fromQuote,onClose}:{live:LiveProjects;project?:Project;fromQuote?:boolean;onClose:()=>void}){
 const feedback = useFeedback()
 const initial = asForm(project,project?live.members.nameOf(project.ownerUserId):live.members.names[0])
 const [quoteId,setQuoteId] = useState('')
 const submit = (e:FormEvent<HTMLFormElement>) => {
  e.preventDefault()
  const f = Object.fromEntries(new FormData(e.currentTarget)) as ProjectForm
  void feedback.run(async()=>{
   if(fromQuote){ if(!quoteId) throw new Error('Choose an accepted quotation.'); await live.handover(quoteId,f) }
   else if(project) await live.update(project.id,f)
   else await live.create(f)
   onClose()
  })
 }
 return <Dialog title={project?'Edit project':fromQuote?'Create from accepted quotation':'New project'} onClose={onClose}>
  <form className="dialog-form" onSubmit={submit}>
   {fromQuote&&<label>Accepted quotation<select aria-label="Accepted quotation" value={quoteId} onChange={e=>setQuoteId(e.target.value)} required><option value="">Choose a quotation</option>{live.acceptedQuotes.map(q=><option key={q.id} value={q.id}>{q.number} · {q.current.draft.title} · {inr(q.totalPaise/100)}</option>)}</select></label>}
   <div className="form-grid">
    <label>Name<input name="name" defaultValue={initial.name} required={!fromQuote} placeholder={fromQuote?'Defaults to the quotation title':undefined}/></label>
    {!fromQuote&&<label>Amount (₹)<input name="amount" type="number" min="0" step=".01" defaultValue={initial.amount} required/></label>}
    <label>Advance (₹)<input name="advance" type="number" min="0" step=".01" defaultValue={initial.advance}/></label>
    <label>Deadline<input name="deadline" type="date" defaultValue={initial.deadline}/></label>
    <label>Status<select name="status" defaultValue={initial.status}>{PROJECT_STATUSES.map(s=><option key={s[0]}>{s[0]}</option>)}</select></label>
    <label>Owner<select name="owner" defaultValue={initial.owner}>{live.members.names.map(n=><option key={n}>{n}</option>)}</select></label>
   </div>
   <label>Milestones<textarea name="milestones" rows={3} defaultValue={initial.milestones}/></label>
   <label>Documents<textarea name="documents" rows={2} defaultValue={initial.documents}/></label>
   <Feedback {...feedback}/>
   <button className="button primary" disabled={feedback.busy}>{project?'Save project':fromQuote?'Create project':'Create project'}</button>
  </form>
 </Dialog>
}

function ProjectDetail({live,project,readOnly}:{live:LiveProjects;project:Project;readOnly:boolean}){
 const feedback = useFeedback(), notify = useCRM(s=>s.notify)
 const [editing,setEditing] = useState(false)
 const owner = live.members.nameOf(project.ownerUserId)
 return <div className="business-page">
  <Heading title={project.name} description={`${statusLabel(project.status)} · ${owner}${project.deadline?` · due ${project.deadline}`:''}`} actions={<>
   <button className="button" onClick={()=>navigate('projects')}><ArrowLeft size={15}/> Projects</button>
   {project.quoteId&&<button className="button" onClick={()=>navigate('quotes',project.quoteId??'')}>View accepted quotation</button>}
   {!readOnly&&<button className="button" onClick={()=>setEditing(true)}>Edit</button>}
  </>}/>
  <div className="quote-intake">
   <Section title="Milestones and assigned work"><div className="business-form"><p className="prewrap">{project.milestones||'No milestones written yet.'}</p><button className="button" onClick={()=>navigate('tasks')}>Open task manager</button></div></Section>
   <Section title="Handover details"><div className="business-form">
    <strong>{inr(project.amountPaise/100)}</strong><p>Advance · {inr(project.advancePaise/100)}</p><p className="prewrap">{project.documents||'No documents listed.'}</p>
    <label>Project status<select value={statusLabel(project.status)} disabled={readOnly||feedback.busy} onChange={e=>void feedback.run(async()=>{await live.update(project.id,{status:e.target.value});notify('Project updated')})}>{PROJECT_STATUSES.map(s=><option key={s[0]}>{s[0]}</option>)}</select></label>
    <Feedback {...feedback}/>
    {!readOnly&&<button className="button" onClick={()=>void feedback.run(async()=>{if(!window.confirm('Delete this project?'))return;await live.remove(project.id);notify('Project deleted');navigate('projects')})}>Delete project</button>}
   </div></Section>
  </div>
  {editing&&<ProjectDialog live={live} project={project} onClose={()=>setEditing(false)}/>}
 </div>
}

/** Delivery → projects of the signed-in unit, read and written through the API. */
export function LiveProjectsPage({route='',role}:{route?:string;role:string}){
 const [view,setView] = useState('Table'),[query,setQuery] = useState(''),[status,setStatus] = useState(''),[dialog,setDialog] = useState<''|'new'|'quote'>('')
 const live = useLiveProjects({q:query.trim()||undefined,status:status?PROJECT_STATUSES.find(s=>s[0]===status)?.[1]:undefined},view==='Board'?100:10,route)
 const readOnly = role==='Viewer'
 if(!live) return null
 if(route) return live.project?<ProjectDetail live={live} project={live.project} readOnly={readOnly}/>:<div className="business-page"><Heading title="Project" description="Loading project…" actions={<button className="button" onClick={()=>navigate('projects')}><ArrowLeft size={15}/> Projects</button>}/></div>
 const rows = live.items
 return <div className="business-page">
  <Heading title="Delivery" description="Review projects handed over from accepted quotations, and the work to finish." actions={<>
   <button className="button" onClick={()=>navigate('tasks')}>Team tasks</button><button className="button" onClick={()=>navigate('calendar')}>Calendar</button><button className="button" onClick={()=>navigate('payments')}>Payments</button>
   {!readOnly&&<button className="button" onClick={()=>setDialog('quote')}>From accepted quotation</button>}
   {!readOnly&&<button className="button primary" onClick={()=>setDialog('new')}><Plus size={15}/> New project</button>}
  </>}/>
  <Tabs items={['Table','Board']} active={view} onSelect={setView}/>
  <div className="business-toolbar"><input type="search" aria-label="Search projects" placeholder="Search projects" value={query} onChange={e=>setQuery(e.target.value)}/>
   <select aria-label="Filter by status" value={status} onChange={e=>setStatus(e.target.value)}><option value="">All statuses</option>{PROJECT_STATUSES.map(s=><option key={s[0]}>{s[0]}</option>)}</select></div>
  {view==='Board'
   ?<div className="project-board">{PROJECT_STATUSES.map(s=><Section key={s[0]} title={s[0]}>{rows.filter(p=>p.status===s[1]).map(p=><button key={p.id} className="business-record" onClick={()=>navigate('projects',p.id)}><strong>{p.name}</strong><small>{live.members.nameOf(p.ownerUserId)}{p.deadline?` · ${p.deadline}`:''}</small></button>)}</Section>)}</div>
   :<Section title="Projects and jobs">{rows.length?<div className="table-wrap"><table><thead><tr><th>Project</th><th>Owner</th><th>Deadline</th><th>Value</th><th>Status</th></tr></thead><tbody>{rows.map(p=><tr key={p.id}><td><button className="text-link" onClick={()=>navigate('projects',p.id)}>{p.name}</button></td><td>{live.members.nameOf(p.ownerUserId)}</td><td>{p.deadline??'—'}</td><td>{inr(p.amountPaise/100)}</td><td>{statusLabel(p.status)}</td></tr>)}</tbody></table></div>
    :<Empty text={query||status?'No projects match these filters.':'Accepted quotations can be handed over as projects or jobs.'} action={query||status?undefined:()=>navigate('quotes','accepted')} label="View accepted quotations"/>}
    {(live.hasPrev||live.hasNext)&&<div className="op-pagination op-actions"><button className="button" disabled={!live.hasPrev} onClick={live.prev}><ArrowLeft size={14}/> Previous</button><span className="muted">Page {live.page}</span><button className="button" disabled={!live.hasNext} onClick={live.next}>Next <ArrowRight size={14}/></button></div>}
   </Section>}
  {dialog&&<ProjectDialog live={live} fromQuote={dialog==='quote'} onClose={()=>setDialog('')}/>}
 </div>
}
