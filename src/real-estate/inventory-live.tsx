'use client'
import {useState,type FormEvent} from 'react'
import {ArrowLeft,ArrowRight,Download,Plus,Upload} from 'lucide-react'
import {ApiError} from '../api/client'
import {useLiveInventory,useMilestones,type LiveInventoryApi,type ProjectBody,type PropertyProject,type PropertyUnit,type UnitBody,type UnitHistory} from '../api/real-estate'
import {inr} from '../business/quote-document'
import {Empty,Feedback,Heading,navigate,Section,useFeedback} from '../business/ui'
import {dateLabel,downloadCsv} from '../crm'
import {Dialog} from '../records'

const TYPES = [['apartment','Apartment'],['villa','Villa'],['residential_plot','Residential plot'],['commercial','Commercial'],['agricultural_land','Agricultural land'],['farmhouse','Farmhouse'],['open_venture','Open venture']] as const
const STATUSES = [['available','Available'],['reserved','Reserved'],['blocked','Blocked'],['booked','Booked'],['sold','Sold']] as const
const label = (list:readonly (readonly [string,string])[], v:string) => list.find(x=>x[0]===v)?.[1]??v
const rupees = (paise:number) => inr(paise/100)
const paise = (v:string) => Math.round(Number(v)*100)
const message = (e:unknown) => e instanceof ApiError?e.display:e instanceof Error?e.message:'Something went wrong. Try again.'
const value = (form:FormData, name:string) => String(form.get(name)??'').trim()
const orNull = (form:FormData, name:string) => value(form,name)||null

function Pager({list}:{list:{page:number;hasPrev:boolean;hasNext:boolean;next:()=>void;prev:()=>void}}){
 if(!list.hasPrev&&!list.hasNext) return null
 return <div className="op-pagination op-actions"><button type="button" className="button" disabled={!list.hasPrev} onClick={list.prev}><ArrowLeft size={14}/> Previous</button><span className="muted">Page {list.page}</span><button type="button" className="button" disabled={!list.hasNext} onClick={list.next}>Next <ArrowRight size={14}/></button></div>
}

function ProjectDialog({live,project,onClose}:{live:LiveInventoryApi;project?:PropertyProject;onClose:()=>void}){
 const feedback = useFeedback()
 function submit(event:FormEvent<HTMLFormElement>){
  event.preventDefault()
  const f = new FormData(event.currentTarget), amount = value(f,'bookingAmount')
  const body:ProjectBody = {
   name:value(f,'name'), location:value(f,'location'), propertyType:value(f,'propertyType') as ProjectBody['propertyType'],
   builder:orNull(f,'builder'), reraNumber:orNull(f,'reraNumber'), possessionDate:orNull(f,'possessionDate'),
   amenities:value(f,'amenities').split(',').map(x=>x.trim()).filter(Boolean), bookingAmountPaise:amount?paise(amount):null,
  }
  void feedback.run(async()=>{try{await live.saveProject(body,project)}catch(e){throw Error(message(e))}onClose()})
 }
 return <Dialog title={project?'Project details':'New property project'} onClose={onClose}><form className="dialog-form" onSubmit={submit}>
  <label>Project name<input name="name" required maxLength={200} defaultValue={project?.name}/></label>
  <label>Location<input name="location" required maxLength={300} defaultValue={project?.location}/></label>
  <label>Property type<select name="propertyType" defaultValue={project?.propertyType??'apartment'}>{TYPES.map(([v,l])=><option key={v} value={v}>{l}</option>)}</select></label>
  <label>Builder<input name="builder" maxLength={200} defaultValue={project?.builder??''}/></label>
  <label>RERA reference<input name="reraNumber" maxLength={100} defaultValue={project?.reraNumber??''}/></label>
  <label>Possession date<input name="possessionDate" type="date" defaultValue={project?.possessionDate??''}/></label>
  <label>Amenities (comma separated)<input name="amenities" defaultValue={project?.amenities.join(', ')}/></label>
  <label>Booking amount INR<input name="bookingAmount" type="number" min="1" step="0.01" defaultValue={project?.bookingAmountPaise?project.bookingAmountPaise/100:''}/></label>
  <Feedback error={feedback.error}/>
  <button className="button primary" type="submit">Save project</button>
 </form></Dialog>
}

function UnitDialog({live,unit,canEdit,canManage,onClose}:{live:LiveInventoryApi;unit?:PropertyUnit;canEdit:boolean;canManage:boolean;onClose:()=>void}){
 const feedback = useFeedback()
 const [history,setHistory] = useState<UnitHistory[]>()
 const byHand = !unit||unit.status==='available'||unit.status==='blocked'
 function submit(event:FormEvent<HTMLFormElement>){
  event.preventDefault()
  const f = new FormData(event.currentTarget)
  const body:Partial<UnitBody> = {
   name:value(f,'name'), tower:value(f,'tower'), block:value(f,'block'), floor:Number(value(f,'floor')||0), bhk:orNull(f,'bhk'),
   area:Number(value(f,'area')), areaUnit:value(f,'areaUnit') as UnitBody['areaUnit'], facing:orNull(f,'facing'), basePricePaise:paise(value(f,'price')),
   ...(byHand?{status:value(f,'status') as UnitBody['status']}:{}),
  }
  void feedback.run(async()=>{try{await live.saveUnit(body,unit)}catch(e){throw Error(message(e))}onClose()})
 }
 const act = (fn:()=>Promise<unknown>) => void feedback.run(async()=>{try{await fn()}catch(e){throw Error(message(e))}})
 return <Dialog title={unit?`Unit ${unit.name}`:'Add property unit'} onClose={onClose}><form className="dialog-form" onSubmit={submit}>
  <label>Unit or plot name<input name="name" required maxLength={100} defaultValue={unit?.name}/></label>
  <label>Tower<input name="tower" maxLength={60} defaultValue={unit?.tower}/></label>
  <label>Block<input name="block" maxLength={60} defaultValue={unit?.block}/></label>
  <label>Floor<input name="floor" type="number" min="0" max="300" defaultValue={unit?.floor??0}/></label>
  <label>BHK<input name="bhk" maxLength={20} defaultValue={unit?.bhk??''}/></label>
  <label>Area<input name="area" type="number" min="0.01" step="0.01" required defaultValue={unit?.area}/></label>
  <label>Area unit<select name="areaUnit" defaultValue={unit?.areaUnit??'sq_ft'}><option value="sq_ft">sq ft</option><option value="sq_yd">sq yd</option></select></label>
  <label>Facing<input name="facing" maxLength={40} defaultValue={unit?.facing??''}/></label>
  <label>Base price INR<input name="price" type="number" min="0" step="0.01" required defaultValue={unit?unit.basePricePaise/100:''}/></label>
  {byHand
   ?<label>Inventory status<select name="status" defaultValue={unit?.status??'available'}><option value="available">Available</option><option value="blocked">Blocked</option></select></label>
   :<p className="muted">Status: {label(STATUSES,unit.status)}. It is set by the booking and cannot be changed here.</p>}
  <Feedback error={feedback.error}/>
  {canEdit&&<button className="button primary" type="submit">Save unit</button>}
  {unit&&canManage&&<button type="button" className="button" onClick={()=>act(async()=>{await live.archiveUnit(unit);onClose()})}>{unit.archived?'Restore unit':'Archive unit'}</button>}
  {unit&&<button type="button" className="button" onClick={()=>act(async()=>setHistory((await live.history(unit.id)).items))}>Show history</button>}
  {history&&<ul className="business-timeline">{history.map(h=><li key={h.id}><span>{h.fromStatus?`${label(STATUSES,h.fromStatus)} → `:''}{label(STATUSES,h.toStatus)} · {rupees(h.toPricePaise)} · {h.reason}</span><small>{dateLabel(h.occurredAt)}</small></li>)}</ul>}
 </form></Dialog>
}

/** Splits one CSV line; a quoted cell may hold commas and doubled quotes. */
function cells(line:string){
 const out:string[] = []
 let cell = '', quoted = false
 for(let i=0;i<line.length;i++){
  const c = line[i]
  if(quoted&&c==='"'&&line[i+1]==='"'){cell+='"';i++}
  else if(c==='"')quoted=!quoted
  else if(c===','&&!quoted){out.push(cell.trim());cell=''}
  else cell+=c
 }
 return [...out,cell.trim()]
}
const HEADERS = ['Unit','Tower','Block','Floor','Area','Measure','Price INR','BHK','Facing']
function readRows(text:string):UnitBody[]{
 const lines = text.replace(/^\uFEFF/,'').trim().split(/\r?\n/)
 const head = cells(lines[0]??'').map(h=>h.toLowerCase())
 const column = (row:string[], name:string) => row[head.indexOf(name.toLowerCase())]??''
 if(['Unit','Area','Price INR'].some(h=>!head.includes(h.toLowerCase())))throw Error(`The first line must name the columns: ${HEADERS.join(', ')}.`)
 if(lines.length<2)throw Error('The file has no units.')
 if(lines.length>501)throw Error('Import at most 500 units at a time.')
 return lines.slice(1).map((line,i)=>{
  const row = cells(line), area = Number(column(row,'Area')), price = column(row,'Price INR')
  if(!column(row,'Unit')||!(area>0)||price===''||!(Number(price)>=0))throw Error(`Row ${i+1}: unit name, a positive area and a price are needed.`)
  return {name:column(row,'Unit'),tower:column(row,'Tower'),block:column(row,'Block'),floor:Number(column(row,'Floor')||0),area,
   areaUnit:/yd|yard/i.test(column(row,'Measure'))?'sq_yd':'sq_ft',basePricePaise:paise(price),bhk:column(row,'BHK')||null,facing:column(row,'Facing')||null}
 })
}

function ImportDialog({live,onClose}:{live:LiveInventoryApi;onClose:()=>void}){
 const feedback = useFeedback()
 const [rows,setRows] = useState<UnitBody[]>([])
 return <Dialog title="Bulk import units" onClose={onClose}><div className="dialog-form">
  <p className="muted">CSV columns: {HEADERS.join(', ')}. All rows are added, or none.</p>
  <label>Inventory CSV<input type="file" accept=".csv,text/csv" onChange={e=>{const file=e.target.files?.[0];if(!file)return;setRows([]);void feedback.run(async()=>setRows(readRows(await file.text())))}}/></label>
  <Feedback error={feedback.error}/>
  <button type="button" className="button primary" disabled={!rows.length} onClick={()=>void feedback.run(async()=>{try{await live.importUnits(rows)}catch(e){throw Error(message(e))}onClose()})}>Import {rows.length||''} units</button>
 </div></Dialog>
}

function Milestones({projectId,canManage}:{projectId:string;canManage:boolean}){
 const milestones = useMilestones(projectId), feedback = useFeedback()
 const [name,setName] = useState(''),[planned,setPlanned] = useState(''),[dates,setDates] = useState<Record<string,string>>({})
 const items = milestones.list.data?.items??[], today = new Date().toLocaleDateString('en-CA')
 const run = (fn:()=>Promise<unknown>) => void feedback.run(async()=>{try{await fn()}catch(e){throw Error(e instanceof ApiError?e.display:'Something went wrong. Try again.')}})
 return <Section title="Construction progress" sub="Completing a milestone makes the instalments linked to it due. Leave empty for a ready-to-move project.">
  {items.length?<ul>{items.map(m=><li key={m.id} className="op-actions"><strong>{m.name}</strong>{m.completedOn?<span>Completed {m.completedOn}</span>:<>
   <span>{m.progress}% done{m.plannedOn?` · planned ${m.plannedOn}`:''}</span>{m.delayed&&<strong role="status">Delayed</strong>}{canManage&&<><label>Planned<input type="date" value={m.plannedOn??''} onChange={e=>run(()=>milestones.update(m.id,{plannedOn:e.target.value||null}))}/></label><label>Progress %<input key={m.progress} type="number" min="0" max="99" step="1" defaultValue={m.progress} onBlur={e=>{const progress=Math.min(99,Math.max(0,Math.round(Number(e.target.value))));if(progress!==m.progress)run(()=>milestones.update(m.id,{progress}))}}/></label><input type="date" aria-label={`Completion date of ${m.name}`} max={today} value={dates[m.id]??today} onChange={e=>setDates({...dates,[m.id]:e.target.value})}/><button type="button" className="button" onClick={()=>run(()=>milestones.complete(m.id,dates[m.id]??today))}>Mark complete</button></>}</>}</li>)}</ul>:<p className="muted">No milestones.</p>}
  {canManage&&<form className="op-actions" onSubmit={e=>{e.preventDefault();run(async()=>{await milestones.add(name.trim(),planned);setName('');setPlanned('')})}}><input aria-label="Milestone name" placeholder="Milestone name" value={name} required maxLength={200} onChange={e=>setName(e.target.value)}/><input type="date" aria-label="Planned date" value={planned} onChange={e=>setPlanned(e.target.value)}/><button type="submit" className="button">Add milestone</button></form>}
  <Feedback error={feedback.error}/>
 </Section>
}

export function LiveInventoryPage({projectId,role}:{projectId:string;role:string}){
 const [search,setSearch] = useState(''),[status,setStatus] = useState(''),[archived,setArchived] = useState(false)
 const [projectDialog,setProjectDialog] = useState<PropertyProject|'new'>(),[unitDialog,setUnitDialog] = useState<PropertyUnit|'new'>(),[upload,setUpload] = useState(false)
 const feedback = useFeedback()
 // The server enforces these; here they only decide which buttons are offered.
 const canEdit = !/viewer/i.test(role), canManage = canEdit&&!/executive|agent/i.test(role)
 const q = search.trim()||undefined
 const live = useLiveInventory(projectId, projectId?{q,status:status||undefined,archived:archived?'true':undefined}:{q,status:archived?'archived':undefined})
 if(!live) return null
 const project = live.project

 function exportUnits(){
  void feedback.run(async()=>{
   const all = await live!.allUnits()
   downloadCsv('property-inventory.csv',[[...HEADERS,'Status'],...all.map(u=>[u.name,u.tower,u.block,u.floor,u.area,u.areaUnit==='sq_yd'?'sq yd':'sq ft',u.basePricePaise/100,u.bhk??'',u.facing??'',label(STATUSES,u.status)])])
  })
 }

 if(projectId&&!project) return <div className="business-page"><Heading title="Project" description={live.projectLoading?'Loading project…':live.projectError?message(live.projectError):'This project was not found.'} actions={<button type="button" className="button" onClick={()=>navigate('estate','inventory')}><ArrowLeft size={15}/> All projects</button>}/></div>

 return <div className="business-page">
  <Heading title={project?.name??'Projects and property inventory'} description={project?`${project.location} · ${label(TYPES,project.propertyType)}${project.builder?` · ${project.builder}`:''}`:'Manage project availability, prices and documentation.'} actions={<>
   {project?<>
    <button type="button" className="button" onClick={()=>navigate('estate','inventory')}>All projects</button>
    {canManage&&<button type="button" className="button" onClick={()=>setProjectDialog(project)}>Edit project</button>}
    {canManage&&<button type="button" className="button" onClick={()=>void feedback.run(async()=>{try{await live.setArchived(project,project.status!=='archived')}catch(e){throw Error(message(e))}})}>{project.status==='archived'?'Restore project':'Archive project'}</button>}
    <button type="button" className="button" onClick={exportUnits}><Download size={15}/> Export CSV</button>
    {canEdit&&<button type="button" className="button" onClick={()=>setUpload(true)}><Upload size={15}/> Import units</button>}
    {canEdit&&<button type="button" className="button primary" onClick={()=>setUnitDialog('new')}><Plus size={15}/> Add unit</button>}
   </>:<>
    {canEdit&&<button type="button" className="button" onClick={()=>void feedback.run(async()=>{await live.exportUnits()})}><Download size={15}/> Export all units</button>}
    {canManage&&<button type="button" className="button primary" onClick={()=>setProjectDialog('new')}><Plus size={15}/> New project</button>}
   </>}
  </>}/>
  <Feedback error={feedback.error}/>
  <div className="business-toolbar panel">
   <input type="search" aria-label="Search property inventory" placeholder={project?'Search units, towers and blocks…':'Search projects or locations…'} value={search} onChange={e=>setSearch(e.target.value)}/>
   {project&&<select aria-label="Filter by availability" value={status} onChange={e=>setStatus(e.target.value)}><option value="">All statuses</option>{STATUSES.map(([v,l])=><option key={v} value={v}>{l}</option>)}</select>}
   <label><input type="checkbox" checked={archived} onChange={e=>setArchived(e.target.checked)}/> {project?'Include archived units':'Archived projects'}</label>
  </div>

  {project
   ?<Section title="Units" sub={project.bookingAmountPaise?`Booking amount ${rupees(project.bookingAmountPaise)}`:'Booking amount not set'}>
    {live.units.error?<Empty text={message(live.units.error)}/>:live.units.loading?<p className="muted">Loading units…</p>:live.units.items.length
     ?<div className="table-wrap"><table><thead><tr><th>Unit</th><th>Tower / Block</th><th>Floor</th><th>BHK</th><th>Area</th><th>Facing</th><th>Price</th><th>Status</th></tr></thead><tbody>{live.units.items.map(u=><tr key={u.id}><td><button type="button" className="text-link" onClick={()=>setUnitDialog(u)}>{u.name}</button>{u.archived&&<small> (archived)</small>}</td><td>{[u.tower,u.block].filter(Boolean).join(' / ')||'—'}</td><td>{u.floor}</td><td>{u.bhk??'—'}</td><td>{u.area} {u.areaUnit==='sq_yd'?'sq yd':'sq ft'}</td><td>{u.facing??'—'}</td><td>{rupees(u.basePricePaise)}</td><td>{label(STATUSES,u.status)}</td></tr>)}</tbody></table></div>
     :<Empty text={q||status?'No units match these filters.':'No units yet. Add one, or import a CSV.'}/>}
    <Pager list={live.units}/>
   </Section>
   :<Section title="Projects">
    {live.projects.error?<Empty text={message(live.projects.error)}/>:live.projects.loading?<p className="muted">Loading projects…</p>:live.projects.items.length
     ?<div className="table-wrap"><table><thead><tr><th>Project</th><th>Location</th><th>Type</th><th>Available</th><th>Reserved</th><th>Booked</th><th>Sold</th></tr></thead><tbody>{live.projects.items.map(p=><tr key={p.id}><td><button type="button" className="text-link" onClick={()=>navigate('estate','inventory~'+p.id)}>{p.name}</button></td><td>{p.location}</td><td>{label(TYPES,p.propertyType)}</td><td>{p.unitCounts.available}</td><td>{p.unitCounts.reserved}</td><td>{p.unitCounts.booked}</td><td>{p.unitCounts.sold}</td></tr>)}</tbody></table></div>
     :<Empty text={q?'No projects match this search.':archived?'No archived projects.':'No projects yet. Add your first project.'}/>}
    <Pager list={live.projects}/>
   </Section>}

  {project&&<Milestones projectId={project.id} canManage={canManage}/>}
  {projectDialog&&<ProjectDialog live={live} project={projectDialog==='new'?undefined:projectDialog} onClose={()=>setProjectDialog(undefined)}/>}
  {unitDialog&&<UnitDialog live={live} unit={unitDialog==='new'?undefined:unitDialog} canEdit={canEdit} canManage={canManage} onClose={()=>setUnitDialog(undefined)}/>}
  {upload&&<ImportDialog live={live} onClose={()=>setUpload(false)}/>}
 </div>
}
