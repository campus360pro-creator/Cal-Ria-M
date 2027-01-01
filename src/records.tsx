'use client'
import {useMemo,useRef,useState,type ReactNode} from 'react'
import {Modal,ModalHeader,ModalBody,type ModalSize} from '@/components/base/modal/modal'
import {Avatar as BoardAvatar} from '@/components/base/avatar/avatar'
import {Tabs,TabList,Tab,TabPanel} from '@/components/base/tabs/tabs'
import {Chip} from '@/components/base/badges/chip'
import {Meter} from '@/components/base/meter/meter'
import {Accordion,AccordionItem} from '@/components/base/accordion/accordion'
import {Dropdown,DropdownTrigger,DropdownPopover,DropdownItem} from '@/components/base/dropdown/dropdown'
import {FileUpload} from '@/components/base/file-upload/file-upload'
import {RiMoreLine,RiEditLine,RiStarLine,RiPhoneLine,RiArrowRightLine} from '@remixicon/react'
import {estate} from './real-estate/model'
import {finalStage,isRuled,missingFor,needsApproval,reachedStages} from './domain-rules'
import {Button} from '@/components/base/buttons/button'
import {SearchField} from '@/components/base/search-field/search-field'
import {InputBase} from '@/components/base/input/input'
import {useForm} from 'react-hook-form'
import {getCoreRowModel,getSortedRowModel,useReactTable,type ColumnDef,type SortingState} from '@tanstack/react-table'
import {ArrowDown,ArrowLeft,ArrowRight,ArrowUp,Check,Columns3,Download,Filter,GitBranch,LayoutList,Plus,Search,Table2,Trash2,Upload} from 'lucide-react'
import {dateLabel,downloadCsv,leadInput,type Lead,type LeadInput,mockCRM,money,plural,owners,sources,templates,uid,useCRM,visibleFields} from './crm'
import {business,canApprove,current,taskSeed} from './business/model'
import {navigate} from './business/ui'
import {Requirements} from './business/lead-requirements'
import {Avatar,InboxDot} from './dashboard'
import {useFlip} from './flip'
import {day,seedOperations,type OpsData} from './operations-data'
import type {Workspace,WorkspaceData} from './crm'
import {LEAD_SORTS,leadExportRequest,leadTasks,useLead,useLeadActions,useLeadPage,useLeadTimeline,useLiveLeads,type LeadPool} from './api/leads'
import {ApiError} from './api/client'
import {useLiveViews} from './api/saved-views'
import {downloadFromApi} from './api/shell'
import {SavedViewsManager} from './saved-views-manager'
import {contactErrors,type ContactErrors} from './validation/contact'
import {FieldError,invalidProps} from './validation/field-error'

const errorText=(e:unknown)=>e instanceof ApiError?e.display:'Something went wrong. Try again.'
/** Shown on lead actions that have no API yet, so live mode never fakes a save. */
const NOT_LIVE='Not available for live records yet'

function useData(){
 const state=useCRM(), workspace=state.workspaces.find(w=>w.id===state.workspaceId)!
 // Live mode (signed in): leads and stages come from the API for the selected business unit; the rest stays demo data.
 const liveLeads=useLiveLeads(), local=state.db[state.workspaceId]
 const d=liveLeads?{...local,leads:liveLeads.leads,stages:liveLeads.stages.length?liveLeads.stages:local.stages}:local
 // Demo builders (calls, quotations, tasks, property data) get no leads in live mode, so nothing invented attaches to real records.
 const demo=liveLeads?{...local,leads:[]}:d
 return {...state,workspace,t:templates[workspace.industry],d,demo,liveLeads,scope:{workspaceId:workspace.id,organisationId:workspace.org}}
}
export function Dialog({title,onClose,children,size="lg"}:{title:string;onClose:()=>void;children:ReactNode;size?:ModalSize}) {
 return <Modal isOpen onOpenChange={open=>{if(!open)onClose()}} aria-label={title} size={size}>
  <ModalHeader title={title} closeLabel="Close dialog"/>
  <ModalBody className="p-0">{children}</ModalBody>
 </Modal>
}

type Suggest={text:string;from:string}
/** What this record still lacks before `target`, from the workspace's own qualifications, payments and quotations. */
function blockers(data:WorkspaceData,workspace:Workspace,lead:Lead,target:string,approvedNow=false){
 if(!isRuled(workspace.industry))return []
 const b=business(data,workspace)
 const ops={...seedOperations(data.leads,owners,workspace.industry),...(data.extra.ops as OpsData|undefined)}
 const bookings=ops.bookings.filter(x=>x.customer===lead.id&&x.status!=='Cancelled')
 const paid=(id:string)=>ops.payments.filter(p=>p.booking===id&&p.status==='Paid').reduce((sum,p)=>sum+Number(p.amount),0)
 const held=workspace.industry==='real'?estate(data).reservations.filter(r=>r.leadId===lead.id):[]
 return missingFor(workspace.industry,lead,target,data.stages,{
  booked:held.some(r=>r.status==='Booked'||r.status==='Closed'),
  closed:held.some(r=>r.status==='Closed'),
  qualification:b.qualifications.find(q=>q.leadId===lead.id)?.status,
  // The whole fee, on every admission of this record that has not been cancelled.
  paidFee:!!bookings.length&&bookings.every(x=>Number(x.amount)>0&&paid(x.id)>=Number(x.amount)),
  acceptedQuote:b.quotes.some(q=>!q.archivedAt&&q.state==='Accepted'&&current(q).draft.leadId===lead.id),
  approvedNow,
 })
}
export function StageMoveDialog({ids,target,onClose,pool}:{ids:string[];target:string;onClose:()=>void;pool?:LeadPool}){
 const {d:data,demo,workspace,role,patch,notify,liveLeads}=useData(),related=business(demo,workspace),actions=useLeadActions()
 const [approved,setApproved]=useState(false)
 // Live: the leads come from the screen that opened the dialog (a list page or the lead page) with their row versions.
 const d=pool?{...data,leads:pool.leads}:data
 const [error,setError]=useState(''),[busy,setBusy]=useState(false)
 const leads=d.leads.filter(l=>ids.includes(l.id)),lead=leads[0]
 const [mode,setMode]=useState<'Manual'|'Auto'>('Manual'),[outcome,setOutcome]=useState(''),[next,setNext]=useState(''),[autoStage,setAutoStage]=useState('')
 const call=related.calls.filter(c=>c.leadId===lead.id).sort((a,b)=>b.date.localeCompare(a.date))[0]
 const note=lead.activity.find(a=>a.text.startsWith('Note:'))
 const source=(call?.summary||note?.text.replace('Note: ','')||'').trim()
 const outcomes:Suggest[]=[...(call?[{text:call.summary,from:'Latest call'}]:[]),...(note?[{text:note.text.replace('Note: ',''),from:'Latest note'}]:[]),{text:`Customer agreed to move to ${target}.`,from:'Standard'},{text:'Customer asked for more time.',from:'Standard'}].filter(x=>x.text)
 const nexts:Suggest[]=[...(call?.callback?[{text:`Call back ${call.callback}`,from:'Latest call'}]:[]),...(call?.requirements?[{text:`Send options for: ${call.requirements}`,from:'Latest call'}]:[]),{text:'Call to confirm details',from:'Standard'},{text:'Send quotation',from:'Standard'},{text:'Book a site visit or demo',from:'Standard'}]
 const lower=source.toLowerCase()
 const proposed=/not interested|no longer|cancel|too expensive|lost/.test(lower)?d.stages.find(s=>/lost/i.test(s)):/quote|price|proposal|estimate/.test(lower)?d.stages.find(s=>/proposal|quot|negotiat/i.test(s)):undefined
 const auto={outcome:source?(source.length>160?source.slice(0,157)+'…':source):`No recent call or note found for ${lead.name}.`,next:call?.callback?`Call back ${call.callback}`:/quote|price/.test(lower)?'Send quotation':'Call to confirm details',stage:proposed??target}
 const chosenStage=autoStage||auto.stage
 // Live records are checked by the server; the sample workspaces are checked here.
 const missingFrom=(st:string)=>liveLeads?[]:leads.flatMap(l=>blockers(demo,workspace,l,st,approved).map(text=>leads.length>1?`${l.name}: ${text}`:text))
 const stageNow=mode==='Manual'?target:chosenStage,missing=missingFrom(stageNow)
 const asksApproval=needsApproval(workspace.industry)&&stageNow===finalStage(workspace.industry,d.stages)&&leads.some(l=>!l.approval)
 const rules=<>{asksApproval&&<label className="check-label"><input type="checkbox" checked={approved} disabled={!canApprove(role)} onChange={e=>setApproved(e.target.checked)}/>I approve starting treatment{canApprove(role)?'':' (only an Owner or Admin can)'}</label>}
  {missing.length>0&&<div role="alert" className="business-warning"><strong>Not ready for {stageNow}:</strong><ul>{missing.map(text=><li key={text}>{text}</li>)}</ul></div>}</>
 const confirm=(o:string,n:string,st:string)=>{
  if(missingFrom(st).length)return
  if(liveLeads){
   setBusy(true);setError('')
   actions.move(liveLeads,pool??{leads:d.leads,byId:liveLeads.byId},ids,st,o,n,mode==='Auto',asksApproval&&approved).then(()=>{notify(`${leads.length===1?lead.name:leads.length+' records'} moved to ${st}`);onClose()},e=>setError(errorText(e))).finally(()=>setBusy(false))
   return
  }
  const when=new Date().toISOString()
  const approval=approved&&st===finalStage(workspace.industry,d.stages)&&needsApproval(workspace.industry)?{by:role,date:when}:undefined
  patch(prev=>({...prev,leads:prev.leads.map(l=>ids.includes(l.id)?{...l,stage:st,reached:[...reachedStages(l,prev.stages).add(st)],...(approval?{approval}:{}),custom:{...l.custom,'next-action':n},activity:[{id:uid(),text:`Moved from ${l.stage} to ${st}. Outcome: ${o}. Next: ${n}${mode==='Auto'?' (suggested automatically, confirmed by you)':''}`,date:when},...l.activity]}:l)}))
  notify(`${leads.length===1?lead.name:leads.length+' records'} moved to ${st}`);onClose()
 }
 const ready=!!outcome.trim()&&!!next.trim()
 const chips=(items:Suggest[],set:(t:string)=>void,label:string)=><div className="suggest-chips" role="group" aria-label={label}>{items.map(x=><button type="button" key={x.from+x.text} className="suggest-chip" onClick={()=>set(x.text)}><small>{x.from}</small>{x.text.length>70?x.text.slice(0,67)+'…':x.text}</button>)}</div>
 return <Dialog title={leads.length===1?`Move ${lead.name}`:`Move ${leads.length} records`} onClose={onClose} size="lg"><div className="dialog-form stage-move">
  <p className="muted">{leads.length===1?`${lead.stage} → `:'To '}<strong>{target}</strong>. Record what happened so the next person knows.</p>
  <div className="segmented" role="group" aria-label="How to fill this in">{(['Manual','Auto'] as const).map(m=><button type="button" key={m} aria-pressed={mode===m} onClick={()=>setMode(m)}>{m==='Manual'?'Write it myself':'Fill it for me'}</button>)}</div>
  {mode==='Manual'?<>
   <label>What was the outcome? <span className="req">Required</span><textarea rows={3} value={outcome} onChange={e=>setOutcome(e.target.value)} placeholder="e.g. Liked the plan, wants a quotation"/></label>
   {chips(outcomes,setOutcome,'Suggested outcomes')}
   <label>What is the next action? <span className="req">Required</span><input value={next} onChange={e=>setNext(e.target.value)} placeholder="e.g. Send quotation by Friday"/></label>
   {chips(nexts,setNext,'Suggested next actions')}
   {rules}{error&&<p role="alert" className="form-error">{error}</p>}<footer className="dialog-actions"><button type="button" className="button" onClick={onClose}>Cancel</button><button type="button" className="button primary" disabled={!ready||busy||missing.length>0} onClick={()=>confirm(outcome.trim(),next.trim(),target)}>Move to {target}</button></footer>
  </>:<>
   <div className="auto-box"><span className="badge">Simulated suggestion</span>
    <dl><dt>Outcome</dt><dd>{auto.outcome}</dd><dt>Next action</dt><dd>{auto.next}</dd><dt>Suggested stage</dt><dd><select aria-label="Suggested stage" value={chosenStage} onChange={e=>setAutoStage(e.target.value)}>{d.stages.map(s=><option key={s}>{s}</option>)}</select></dd></dl>
    <p className="muted">Based on {call?'the latest call summary':note?'the latest note':'the stage you chose'}. Nothing moves until you confirm.</p></div>
   {rules}{error&&<p role="alert" className="form-error">{error}</p>}<footer className="dialog-actions"><button type="button" className="button" onClick={onClose}>Don’t move</button><button type="button" className="button primary" disabled={busy||missing.length>0} onClick={()=>confirm(auto.outcome,auto.next,chosenStage)}>Confirm move to {chosenStage}</button></footer>
  </>}
 </div></Dialog>
}
export function LeadEditor({record,onClose,onSave}:{record?:Lead;onClose:()=>void;onSave:(id:string)=>void}) {
 const {d,demo,workspace,t,scope,notify,liveLeads}=useData(),actions=useLeadActions(),one=useLead(liveLeads,record?.id??'')
 // A new enquiry starts at the first stage in the domains with stage rules.
 const startsFirst=!record&&isRuled(workspace.industry)&&!(liveLeads&&workspace.industry==='real')
 const sourceOptions=liveLeads?liveLeads.sourceNames:sources
 const ownerOptions=liveLeads?liveLeads.ownerNames:owners
 const {register,handleSubmit}=useForm<LeadInput>({defaultValues:record??{stage:d.stages[0],owner:liveLeads?liveLeads.live.session.user.name:owners[0],source:sourceOptions[0]??'',value:0}})
 const contactLocked=Boolean(liveLeads&&record)
 const [custom,setCustom]=useState(record?.custom??{}),[tags,setTags]=useState(record?.tags.join(', ')??''),[error,setError]=useState(''),[duplicateConfirmed,setDuplicateConfirmed]=useState(false),[invalid,setInvalid]=useState<ContactErrors>({})
 const submit=handleSubmit(async input=>{
   // Locked contact details belong to the customer record: they are not saved from here, so not checked here.
   const contact=contactLocked?{email:'',phone:''}:{email:input.email?.trim()??'',phone:input.phone?.trim()??''}
   const wrong=contactErrors(contact)
   setInvalid(wrong)
   if(wrong.email||wrong.phone){setError('');return}
   const parsed=leadInput.safeParse({...input,...contact})
   if(!parsed.success){setError(parsed.error.issues[0].message);return}
   const v=parsed.data
   const duplicate=!liveLeads&&d.leads.find(l=>l.id!==record?.id&&((v.email&&l.email.toLowerCase()===v.email.toLowerCase())||(v.phone&&l.phone.replace(/\D/g,'')===v.phone.replace(/\D/g,''))))
   if(duplicate&&!duplicateConfirmed){setError(`Possible duplicate of ${duplicate.name}. Review the details and submit again to confirm.`);setDuplicateConfirmed(true);return}
   // Live: the server finds people of this business unit with the same phone or email. A new record asks once.
   if(liveLeads&&!record&&!duplicateConfirmed){
    const match=await actions.duplicates(v).then(items=>items[0],()=>undefined)
    if(match){setError(`Possible duplicate of ${match.contact.name}${match.leads[0]?` (${match.leads[0].stageName})`:''}. Review the details and submit again to confirm.`);setDuplicateConfirmed(true);return}
   }
   const tagList=tags.split(',').map(s=>s.trim()).filter(Boolean)
   if(liveLeads){
    const existing=record&&one?.raw
    if(record&&!existing){setError('Still loading this record. Try again in a moment.');return}
    try{
     const created=existing?await actions.update(existing,liveLeads,v,tagList):await actions.create(liveLeads,v,tagList,duplicateConfirmed)
     notify(`${t.lead} ${record?'updated':'created'}`);onSave(existing?existing.id:(created as {id:string}).id)
    }catch(e){if(e instanceof ApiError&&e.code==='conflict')setDuplicateConfirmed(true);setError(errorText(e))}
    return
   }
   const time=new Date().toISOString()
   const stage=startsFirst?d.stages[0]:v.stage
   if(record&&stage!==record.stage){
    const missing=blockers(demo,workspace,record,stage)
    if(missing.length){setError(`Not ready for ${stage}. ${missing.join(' ')}`);return}
   }
   const reached=record?[...reachedStages(record,d.stages).add(stage)]:[stage]
   const saved={...{id:uid(),intent:50,risk:0,verified:false,created:time},...record,...v,stage,reached,custom,tags:tags.split(',').map(s=>s.trim()).filter(Boolean),activity:[{id:uid(),text:record?'Updated record':'Created record',date:time},...(record?.activity??[])]}
   try{await mockCRM.save(scope,saved);notify(`${t.lead} ${record?'updated':'created'}`);onSave(saved.id)}catch{setError('The record could not be saved. Try again.')}
 })
 return <Dialog title={`${record?'Edit':'New'} ${t.lead.toLowerCase()}`} onClose={onClose}><form onSubmit={submit} onChange={()=>setDuplicateConfirmed(false)} className="dialog-form"><div className="form-grid">
   <label>Name<InputBase required disabled={contactLocked} {...register('name')}/></label><label>Company<input {...register('company')}/></label>
   <div><label>Email<input type="text" inputMode="email" autoCapitalize="none" disabled={contactLocked} {...invalidProps('lead-email-error',invalid.email)} {...register('email')}/></label><FieldError id="lead-email-error" message={invalid.email}/></div>
   <div><label>Phone<input type="tel" disabled={contactLocked} {...invalidProps('lead-phone-error',invalid.phone)} {...register('phone')}/></label><FieldError id="lead-phone-error" message={invalid.phone}/></div>
   {contactLocked&&<p className="muted">Name, email and phone belong to the customer record: change them under Customers.</p>}
   {contactLocked?<label>Stage<input value={record?.stage??''} readOnly/><input type="hidden" {...register('stage')}/><span className="muted">Change the stage on the enquiry page: it asks what happened.</span></label>:startsFirst?<label>Stage<input value={d.stages[0]} readOnly/><span className="muted">New records start here. Move it from the record page.</span></label>:<label>Stage<select {...register('stage')}>{d.stages.map(s=><option key={s}>{s}</option>)}</select></label>}<label>Owner<select {...register('owner')}>{(record&&!ownerOptions.includes(record.owner)?[record.owner,...ownerOptions]:ownerOptions).map(x=><option key={x}>{x}</option>)}</select></label>
   <label>Source<select {...register('source')}>{sourceOptions.map(x=><option key={x}>{x}</option>)}</select></label><label>Value (INR)<input type="number" min="0" required {...register('value',{valueAsNumber:true})}/></label>
   {!liveLeads&&visibleFields(d).map(f=><label key={f.id}>{f.label}{f.type==='select'?<select required={f.required} value={custom[f.id]??''} onChange={e=>setCustom({...custom,[f.id]:e.target.value})}><option value="">Select an option</option>{f.options?.map(o=><option key={o}>{o}</option>)}</select>:<input required={f.required} type={f.type} value={custom[f.id]??''} onChange={e=>setCustom({...custom,[f.id]:e.target.value})}/>}</label>)}
   <label>Tags<input value={tags} onChange={e=>setTags(e.target.value)} placeholder="Separate tags with commas"/></label></div>
   {error&&<p role="alert" className="form-error">{error}</p>}<footer className="dialog-actions"><Button variant="secondary" onClick={onClose}>Cancel</Button><Button type="submit">{record?'Save changes':'Create record'}</Button></footer>
 </form></Dialog>
}
const columns=['Company','Stage','Owner','Source','Value','Intent','Verification'] as const
type Column=typeof columns[number]
type Filters={query:string;stage:string;owner:string;source:string;verification:string}
type SavedView={name:string;filters:Filters}
const defaultFilters={query:'',stage:'',owner:'',source:'',verification:''}
const sortColumns:ColumnDef<Lead>[]=(['name','company','stage','owner','source','value','intent','verified','created'] as const).map(accessorKey=>({accessorKey}))
function parseCsv(raw:string) {
 const rows:string[][]=[]
 let row:string[]=[], cell='', quoted=false
 for(let i=0;i<raw.length;i++){
  const c=raw[i]
  if(c==='"'){if(quoted&&raw[i+1]==='"'){cell+='"';i++}else quoted=!quoted}
  else if(!quoted&&(c===','||c==='\n'||c==='\r')){
    row.push(cell);cell=''
    if(c!==','){if(c==='\r'&&raw[i+1]==='\n')i++;rows.push(row);row=[]}
  }else cell+=c
 }
 if(quoted)throw new Error('Close all quoted values before importing.')
 if(row.length||cell)rows.push([...row,cell])
 return rows.filter(r=>r.some(Boolean))
}
export function Records({deals,openLead,create}:{deals:boolean;openLead:(id:string)=>void;create:()=>void}) {
 const {d:data,t,scope,role,patch,notify,liveLeads}=useData(),actions=useLeadActions()
 const [view,setView]=useState(deals?'Board':'Table'),[filters,setFilters]=useState(defaultFilters),[showFilters,setShowFilters]=useState(false),[showCols,setShowCols]=useState(false),[visible,setVisible]=useState<Column[]>([...columns]),[sorting,setSorting]=useState<SortingState>([{id:'created',desc:true}]),[page,setPage]=useState(0),[selected,setSelected]=useState<string[]>([]),[dialog,setDialog]=useState(''),[viewName,setViewName]=useState(''),[importRows,setImportRows]=useState<string[][]>([]),[importError,setImportError]=useState(''),[over,setOver]=useState('')
 // Live: one server page (table: 10, board and list: 100) with search, filters, sort and paging done by the API.
 const livePage=useLeadPage(liveLeads,filters,sorting[0],view==='Table'?10:100)
 const d=livePage?{...data,leads:livePage.leads}:data
 const pool:LeadPool|undefined=livePage?{leads:livePage.leads,byId:livePage.byId}:undefined
 const ownerOptions=liveLeads?liveLeads.ownerNames:owners
 const countOf=(stage:string)=>livePage?livePage.countOf(stage):d.leads.filter(l=>l.stage===stage).length
 const boardRef=useRef<HTMLDivElement>(null),[dragId,setDragId]=useState('')
 useFlip(boardRef,d.leads.map(l=>l.id+l.stage).join())
 // Live: the member's own saved views from the API (private to them); demo: kept in the local data.
 const liveViews=useLiveViews('lead')
 const quickViews=liveViews?liveViews.views.map(v=>({name:v.name,filters:{...defaultFilters,...v.filters}})):(d.extra.leadViews as SavedView[]|undefined)??[]
 const matching=useMemo(()=>livePage?d.leads:d.leads.filter(l=>(!filters.stage||l.stage===filters.stage)&&(!filters.owner||l.owner===filters.owner)&&(!filters.source||l.source===filters.source)&&(!filters.verification||l.verified===(filters.verification==='verified'))&&[l.name,l.company,l.email,l.phone,...l.tags].join(' ').toLowerCase().includes(filters.query.toLowerCase())),[d.leads,filters,livePage])
 // TanStack Table supplies the same ordered rows to the table, board and list.
 const table=useReactTable({data:matching,columns:sortColumns,state:{sorting},autoResetAll:false,getCoreRowModel:getCoreRowModel(),getSortedRowModel:getSortedRowModel()})
 const filtered=table.getRowModel().rows.map(row=>row.original)
 const sort=sorting[0]
 const limit=10,pageCount=Math.max(1,Math.ceil(filtered.length/limit)),currentPage=Math.min(page,pageCount-1),shown=livePage?filtered:filtered.slice(currentPage*limit,(currentPage+1)*limit)
 const setFilter=(key:keyof Filters,value:string)=>{setFilters(f=>({...f,[key]:value}));setPage(0);setSelected([])}
 const sortable=(key:keyof Lead)=>!livePage||key in LEAD_SORTS
 const sortBy=(key:keyof Lead)=>{if(sortable(key))setSorting([{id:key,desc:sort.id===key?!sort.desc:false}])}
 const switchView=(v:string)=>{setView(v);setSelected([])}
 const [pending,setPending]=useState<{ids:string[];stage:string}|null>(null)
 const move=(ids:string[],key:'stage'|'owner',value:string)=>{
   if(role==='Viewer'||!value||!ids.length)return
   if(key==='stage'){const changing=ids.filter(id=>d.leads.find(l=>l.id===id)?.stage!==value);if(changing.length)setPending({ids:changing,stage:value});return}
   if(liveLeads&&pool){
    void actions.assign(pool,ids,liveLeads.members.idOf(value)).then(()=>notify(`${ids.length} record${ids.length===1?'':'s'} updated`),e=>notify(errorText(e)))
    return
   }
   patch(prev=>({...prev,leads:prev.leads.map(l=>ids.includes(l.id)&&l[key]!==value?{...l,[key]:value,activity:[{id:uid(),text:`Assigned to ${value}`,date:new Date().toISOString()},...l.activity]}:l)}))
   notify(`${ids.length} record${ids.length===1?'':'s'} updated`)
 }
 const colKey:Record<Column,keyof Lead>={Company:'company',Stage:'stage',Owner:'owner',Source:'source',Value:'value',Intent:'intent',Verification:'verified'}
 const csv=()=>{if(liveLeads){const r=leadExportRequest(liveLeads,filters,selected,liveLeads.live.unit.id);void downloadFromApi(r.path,r.query);return};downloadCsv('crm-records.csv',[['Name','Company','Email','Phone','Stage','Owner','Source','Value'],...filtered.filter(l=>!selected.length||selected.includes(l.id)).map(l=>[l.name,l.company,l.email,l.phone,l.stage,l.owner,l.source,l.value])])}
 const readImport=async(file?:File)=>{
   setImportRows([]);setImportError('')
   if(!file)return
   try{
     const [header,...rows]=parseCsv((await file.text()).replace(/^\uFEFF/,''))
     if(!header||!rows.length)throw new Error('Provide a CSV with a header and at least one data row.')
     const indexes=['name','company','email','phone'].map(key=>header.findIndex(x=>x.trim().toLowerCase()===key))
     if(indexes[0]===-1)throw new Error('The CSV needs a Name column.')
     setImportRows(rows.map(r=>indexes.map(i=>r[i]?.trim()??'')).filter(r=>r[0]).slice(0,500))
   }catch(e){setImportError(e instanceof Error?e.message:'Could not read CSV.')}
 }
 const importRecords=()=>{
   if(!importRows.length)return
   const now=new Date().toISOString()
   const seen=new Set(d.leads.map(l=>l.email.toLowerCase()).filter(Boolean))
   const rows:Lead[]=[]
   let invalidRows=0
   for(const [name,company,email,phone] of importRows){
     const wrong=contactErrors({email,phone})
     if(wrong.email||wrong.phone){invalidRows++;continue}
     if(email&&seen.has(email.toLowerCase()))continue
     if(email)seen.add(email.toLowerCase())
     rows.push({id:uid(),name,company,email,phone,owner:owners[0],source:'CSV import',stage:d.stages[0],intent:50,risk:0,value:0,verified:false,custom:{},tags:[],created:now,activity:[{id:uid(),text:'Imported via CSV',date:now}]})
   }
   patch(prev=>({...prev,leads:[...rows,...prev.leads]}));setDialog('');notify(`Imported ${rows.length} records · ${importRows.length-rows.length-invalidRows} duplicate emails skipped${invalidRows?` · ${invalidRows} with an invalid email or phone skipped`:''}`)
 }
 const renderValue=(l:Lead,c:Column)=>{
   if(c==='Stage')return <span className="badge"><InboxDot index={d.stages.indexOf(l.stage)}/>{l.stage}</span>
   if(c==='Value')return <span className="lq-num">{money(l.value)}</span>
   if(c==='Verification')return <span className={`badge ${l.verified?'high':''}`}>{l.verified?<Check size={12}/>:null}{l.verified?'Verified':'Unverified'}</span>
   if(c==='Intent')return <span className="lq-intent" data-level={l.intent>=75?'hot':l.intent>=50?'warm':'cool'} aria-label={`Intent ${l.intent} out of 100`}><span className="lq-track"><i style={{inlineSize:`${l.intent}%`}}/></span><b>{l.intent}</b></span>
   return String(l[colKey[c]]||'—')
 }
 const toggleOne=(id:string)=>setSelected(s=>s.includes(id)?s.filter(x=>x!==id):[...s,id])
 const allShown=shown.length>0&&shown.every(l=>selected.includes(l.id))
 return <>
   <div className="page-heading"><div><h1>{deals?`${t.deal} pipeline`:plural(t.lead)}</h1><p>{deals?'Manage stages and track opportunity value.':'Manage prospects, ownership and qualification in one place.'}</p></div><div className="page-actions"><button className="button" onClick={csv}><Download size={15}/> Export</button><button className="button" disabled={role==='Viewer'||Boolean(liveLeads)} title={liveLeads?NOT_LIVE:undefined} onClick={()=>{setImportRows([]);setImportError('');setDialog('import')}}><Upload size={15}/> Import</button><button className="button primary" disabled={role==='Viewer'} onClick={create}><Plus size={16}/> New {t.lead.toLowerCase()}</button></div></div>
   <div className="lq-stage-strip" role="group" aria-label="Filter by stage"><button type="button" aria-pressed={!filters.stage} onClick={()=>setFilter('stage','')}><span>All</span><strong>{livePage?livePage.total:d.leads.length}</strong></button>{d.stages.map((stage,i)=><button type="button" key={stage} aria-pressed={filters.stage===stage} onClick={()=>setFilter('stage',filters.stage===stage?'':stage)}><InboxDot index={i}/><span>{stage} <strong>{countOf(stage)}</strong></span></button>)}</div>
   {deals&&<div className="deal-summary panel"><span><strong>{money(filtered.reduce((n,l)=>n+l.value,0))}</strong> Pipeline value</span><span><strong>{money(filtered.reduce((n,l)=>n+l.value*(['Lost','On Hold'].includes(l.stage)?0:l.stage==='Deal Closed'?1:Math.max(0.15,(d.stages.indexOf(l.stage)+1)/d.stages.length)),0))}</strong> Weighted forecast</span><span><strong>{filtered.length}</strong> Opportunities</span></div>}
   <div className="record-toolbar">
     <div className="segmented" aria-label="Record view">{([['Table',Table2],['Board',GitBranch],['List',LayoutList]] as const).map(([v,Icon])=><button key={v} aria-pressed={view===v} onClick={()=>switchView(v)}><Icon size={15}/> {v}</button>)}</div>
     <SearchField shape="rounded" aria-label="Search records" placeholder="Search records…" value={filters.query} onChange={value=>setFilter('query',value)}/>
     <button className="button" aria-expanded={showFilters} onClick={()=>setShowFilters(!showFilters)}><Filter size={14}/> Filters</button>
     {view==='Table'&&<button className="button" aria-expanded={showCols} onClick={()=>setShowCols(!showCols)}><Columns3 size={15}/> Columns</button>}
     <select aria-label="Saved views" value="" onChange={e=>{const item=quickViews.find(v=>v.name===e.target.value);setFilters(item?.filters??defaultFilters);setPage(0);setSelected([])}}><option value="">Saved views</option><option value="all">All records</option>{quickViews.map(v=><option key={v.name}>{v.name}</option>)}</select>
     <button className="button" onClick={()=>{setViewName('');setDialog('view')}}>Save view</button>
   {quickViews.length>0&&<button className="button" onClick={()=>setDialog('views')}>Manage views</button>}
   </div>
   {showFilters&&<div className="filter-row"><select aria-label="Filter by stage" value={filters.stage} onChange={e=>setFilter('stage',e.target.value)}><option value="">All stages</option>{d.stages.map(s=><option key={s}>{s}</option>)}</select><select aria-label="Filter by owner" value={filters.owner} onChange={e=>setFilter('owner',e.target.value)}><option value="">All owners</option>{(liveLeads?liveLeads.members.names:owners).map(o=><option key={o}>{o}</option>)}</select><select aria-label="Filter by source" value={filters.source} onChange={e=>setFilter('source',e.target.value)}><option value="">All sources</option>{(liveLeads?liveLeads.sourceNames:sources).map(o=><option key={o}>{o}</option>)}</select><select aria-label="Filter by verification" disabled={Boolean(liveLeads)} title={liveLeads?NOT_LIVE:undefined} value={filters.verification} onChange={e=>setFilter('verification',e.target.value)}><option value="">All verification statuses</option><option value="verified">Verified</option><option value="unverified">Unverified</option></select><button className="button" onClick={()=>{setFilters(defaultFilters);setPage(0);setSelected([])}}>Clear filters</button></div>}
   {showCols&&view==='Table'&&<div className="filter-row">{columns.map(c=><label className="check-label" key={c}><input type="checkbox" checked={visible.includes(c)} onChange={()=>setVisible(visible.includes(c)?visible.filter(x=>x!==c):[...visible,c])}/>{c}</label>)}</div>}
   {!!selected.length&&<div className="filter-row selection"><strong>{selected.length} selected</strong><select aria-label="Bulk assign" value="" onChange={e=>move(selected,'owner',e.target.value)}><option value="">Assign owner</option>{ownerOptions.map(o=><option key={o}>{o}</option>)}</select><select aria-label="Bulk stage" value="" onChange={e=>move(selected,'stage',e.target.value)}><option value="">Change stage</option>{d.stages.map(s=><option key={s}>{s}</option>)}</select><button className="button danger" disabled={role==='Viewer'} onClick={()=>setDialog('delete')}><Trash2 size={15}/> Delete</button></div>}
   {view==='Board'?<div className="board" ref={boardRef}>{d.stages.map((stage,i)=>{
     const records=filtered.filter(l=>l.stage===stage)
     return <section className={`board-column ${over===stage?'drop-active':''}`} key={stage} onDragOver={e=>{e.preventDefault();setOver(stage)}} onDragLeave={e=>{if(!(e.relatedTarget instanceof Node)||!e.currentTarget.contains(e.relatedTarget))setOver('')}} onDrop={e=>{e.preventDefault();setOver('');move([e.dataTransfer.getData('text/plain')],'stage',stage)}}>
       <header><span><InboxDot index={i}/>{stage}</span><span className="badge">{records.length}</span></header><p>{money(records.reduce((n,l)=>n+l.value,0))}</p>
       {records.map((l,j)=><article data-flip={l.id} className={`board-record panel${dragId===l.id?' is-dragging':''}`} draggable={role!=='Viewer'} onDragStart={e=>{e.dataTransfer.effectAllowed='move';e.dataTransfer.setData('text/plain',l.id);setDragId(l.id)}} onDragEnd={()=>{setOver('');setDragId('')}} key={l.id}><button className="record-name" onClick={()=>openLead(l.id)}><Avatar name={l.name} index={j}/><span><strong>{l.name}</strong><small>{l.company}</small></span></button>{l.custom['next-action']&&<p className="next-line">Next: {l.custom['next-action']}</p>}<div><strong>{money(l.value)}</strong><select disabled={role==='Viewer'} aria-label={`Move ${l.name}`} value={l.stage} onChange={e=>move([l.id],'stage',e.target.value)}>{d.stages.map(s=><option key={s}>{s}</option>)}</select></div></article>)}
       {!records.length&&<p className="board-empty">No records in this stage</p>}
     </section>})}</div>:<section className="panel record-panel">
     {view==='Table'?<div className="table-wrap"><table><thead><tr><th><input type="checkbox" aria-label="Select page" checked={allShown} onChange={()=>setSelected(s=>allShown?s.filter(id=>!shown.some(l=>l.id===id)):[...new Set([...s,...shown.map(l=>l.id)])])}/></th><th><button disabled={!sortable('name')} onClick={()=>sortBy('name')}>Name {sort.id==='name'&&(sort.desc?<ArrowDown size={12}/>:<ArrowUp size={12}/>)}</button></th>{columns.filter(c=>visible.includes(c)).map(c=><th key={c}><button disabled={!sortable(colKey[c])} onClick={()=>sortBy(colKey[c])}>{c} {sort.id===colKey[c]&&(sort.desc?<ArrowDown size={12}/>:<ArrowUp size={12}/>)}</button></th>)}</tr></thead><tbody>{shown.map((l,i)=><tr key={l.id}><td><input type="checkbox" aria-label={`Select ${l.name}`} checked={selected.includes(l.id)} onChange={()=>toggleOne(l.id)}/></td><td><button className="record-name" onClick={()=>openLead(l.id)}><Avatar name={l.name} index={i}/><span><strong>{l.name}</strong><small>{l.email}</small></span></button></td>{columns.filter(c=>visible.includes(c)).map(c=><td key={c}>{renderValue(l,c)}</td>)}</tr>)}</tbody></table></div>:<div className="record-list">{shown.map((l,i)=><article key={l.id}><button className="record-name" onClick={()=>openLead(l.id)}><Avatar name={l.name} index={i}/><span><strong>{l.name}</strong><small>{l.company} · {l.owner}</small></span></button>{renderValue(l,'Stage')}{money(l.value)}</article>)}</div>}
     {!shown.length&&<div className="empty-state"><Search size={24}/><strong>No matching records</strong><span>Change your filters or add a record.</span></div>}
     {livePage?<footer className="pagination"><span>Page {livePage.page} · {livePage.matching} records{livePage.fetching?" · loading…":""}</span><div><button className="button" aria-label="Previous page" disabled={!livePage.hasPrev} onClick={livePage.prev}><ArrowLeft size={15}/></button><button className="button" aria-label="Next page" disabled={!livePage.hasNext} onClick={livePage.next}><ArrowRight size={15}/></button></div></footer>:<footer className="pagination"><span>{filtered.length?currentPage*limit+1:0}–{Math.min((currentPage+1)*limit,filtered.length)} of {filtered.length} records</span><div><button className="button" aria-label="Previous page" disabled={!currentPage} onClick={()=>setPage(currentPage-1)}><ArrowLeft size={15}/></button><button className="button" aria-label="Next page" disabled={currentPage+1>=pageCount} onClick={()=>setPage(currentPage+1)}><ArrowRight size={15}/></button></div></footer>}
   </section>}
   {pending&&<StageMoveDialog ids={pending.ids} target={pending.stage} pool={pool} onClose={()=>setPending(null)}/>}
   {dialog==='delete'&&<Dialog title="Delete records?" onClose={()=>setDialog('')}><div className="dialog-form"><p>Delete {selected.length} selected records from this workspace?</p><footer className="dialog-actions"><button className="button" onClick={()=>setDialog('')}>Cancel</button><button className="button danger" onClick={async()=>{try{await (liveLeads?actions.remove(selected):mockCRM.remove(scope,selected));setSelected([]);setDialog('');notify('Records deleted')}catch(e){notify(errorText(e))}}}>Delete records</button></footer></div></Dialog>}
   {dialog==='views'&&<Dialog title="Saved views" onClose={()=>setDialog('')} size="md"><SavedViewsManager
     views={liveViews?liveViews.views:quickViews.map(v=>({id:v.name,name:v.name}))}
     onRename={(id,name)=>liveViews?liveViews.rename(id,name):patch(prev=>({...prev,extra:{...prev.extra,leadViews:quickViews.map(v=>v.name===id?{...v,name}:v)}}))}
     onDelete={id=>liveViews?liveViews.remove(id):patch(prev=>({...prev,extra:{...prev.extra,leadViews:quickViews.filter(v=>v.name!==id)}}))}/></Dialog>}
   {dialog==='view'&&<Dialog title="Save current view" onClose={()=>setDialog('')}><form className="dialog-form" onSubmit={e=>{e.preventDefault();const name=viewName.trim();if(!name||name==='all')return;if(liveViews){liveViews.save(name,filters).then(()=>{setDialog('');notify('View saved')},err=>notify(errorText(err)));return};patch(prev=>({...prev,extra:{...prev.extra,leadViews:[...quickViews.filter(v=>v.name!==name),{name,filters}]}}));setDialog('');notify('View saved')}}><label>View name<input required value={viewName} onChange={e=>setViewName(e.target.value)} autoFocus/></label><footer className="dialog-actions"><button className="button primary">Save view</button></footer></form></Dialog>}
   {dialog==='import'&&<Dialog title="Import records from CSV" onClose={()=>setDialog('')}><div className="dialog-form"><p className="muted">Use Name, Company, Email and Phone columns. Preview up to 500 rows.</p><label>CSV file<input type="file" accept=".csv,text/csv" onChange={e=>void readImport(e.target.files?.[0])}/></label>{importError&&<p role="alert" className="form-error">{importError}</p>}{!!importRows.length&&<div className="table-wrap"><table><thead><tr><th>Name</th><th>Company</th><th>Email</th><th>Phone</th></tr></thead><tbody>{importRows.slice(0,6).map((r,i)=><tr key={i}>{r.map((c,j)=><td key={j}>{c}</td>)}</tr>)}</tbody></table></div>}<footer className="dialog-actions"><button className="button primary" disabled={!importRows.length} onClick={importRecords}>Import {importRows.length||''} records</button></footer></div></Dialog>}
 </>
}
export function RecordDetail({id,onClose,onEdit,onAI,onFavourite,favourite}:{id:string;onClose:()=>void;onEdit:()=>void;onAI:()=>void;onFavourite:()=>void;favourite:boolean}){
 const {d,demo,t,workspace,role,patch,notify,liveLeads}=useData(),actions=useLeadActions(),timeline=useLeadTimeline(liveLeads?id:'')
 const one=useLead(liveLeads,id)
 const found=liveLeads?one?.lead:d.leads.find(l=>l.id===id),record=found&&liveLeads?{...found,activity:timeline.data??[]}:found
 const [tab,setTab]=useState('Timeline'),[filter,setFilter]=useState('all'),[note,setNote]=useState(''),[taskDate,setTaskDate]=useState(''),[moveTo,setMoveTo]=useState('')
 if(!record&&liveLeads&&one===undefined)return <div className="empty-state" role="status">Loading record…</div>
 if(!record)return <div className="empty-state">This record is unavailable.<button className="button" onClick={onClose}>Back to records</button></div>
 const related=business(demo,workspace)
 const liveLog=(text:string)=>{
  const report=(e:unknown)=>notify(errorText(e)),apiLead=one?.raw
  if(text.startsWith('Note: '))return void actions.note(id,text.slice(6)).catch(report)
  if(text.startsWith('Done: ')&&apiLead)return void actions.completeNext(apiLead).catch(report)
  notify(NOT_LIVE)
 }
 const log=(text:string,update:Partial<Lead>={})=>liveLeads?liveLog(text):patch(prev=>({...prev,leads:prev.leads.map(l=>l.id===id?{...l,...update,activity:[{id:uid(),text,date:new Date().toISOString()},...l.activity]}:l)}))
 const followUp=()=>{
   const title=`Follow up with ${record.name}`
   if(liveLeads)return void actions.followUp(id,title,taskDate).then(()=>{notify('Follow-up scheduled');setTaskDate('')},e=>notify(errorText(e)))
   const activity={id:uid(),text:`Scheduled follow-up for ${dateLabel(taskDate)}`,date:new Date().toISOString()}
   patch(prev=>{
     const ops=(prev.extra.ops as OpsData|undefined)??{}
     const task={id:uid(),title,owner:record.owner,status:'Open',date:taskDate,kind:'Follow-up',priority:'Normal',customer:id,reminder:'On due date',recurrence:'Once'}
     const tasks=ops.tasks??seedOperations(prev.leads,owners,workspace.industry).tasks
     return {...prev,leads:prev.leads.map(l=>l.id===id?{...l,activity:[activity,...l.activity]}:l),extra:{...prev.extra,ops:{...ops,tasks:[task,...tasks]}}}
   })
   notify('Follow-up scheduled')
   setTaskDate('')
 }
 const quotes=related.quotes.filter(q=>!q.archivedAt&&current(q).draft.leadId===id)
 const calls=related.calls.filter(call=>call.leadId===id)
 const tasks=liveLeads?leadTasks(one?.raw,liveLeads.members.nameOf):taskSeed(demo,workspace).filter(task=>task.customer===id)
 const upcoming=tasks.filter(task=>task.status!=='Done').sort((a,b)=>a.date.localeCompare(b.date))
 const property=workspace.industry==='real'?estate(demo):undefined
 const units=property?.units.filter(unit=>property.shortlists[id]?.includes(unit.id))??[]
 const visits=property?.visits.filter(visit=>visit.leadId===id)??[]
 const properties=property?.requirements[id]
 const reservation=property?.reservations.find(item=>item.leadId===id&&item.status!=='Cancelled')
 const journey=['Enquiry','Qualification','Matching','Site visit','Negotiation','Quotation','Reservation','Booking','Closed']
 const stagePosition:Record<string,number>={'New Lead':0,Contacted:0,Qualified:1,Interested:2,'Properties Shared':2,'Site Visit Scheduled':3,'Site Visit Completed':3,Negotiation:4,Booking:7,'Deal Closed':8}
 const stageProgress=stagePosition[record.stage]
 const journeyPosition=stageProgress===undefined?undefined:Math.max(stageProgress,reservation?.status==='Closed'?8:reservation?.status==='Booked'?7:reservation?6:quotes.length?5:0)

 // Files and scores of real leads have no API yet; showing the sample ones would mislead.
 const tabs=liveLeads?['Timeline','Related']:['Timeline','Documents','Related']
 type Entry={id:string;kind:'note'|'call'|'followup'|'quote'|'visit'|'doc'|'update';text:string;sub?:string;date:string;open?:()=>void}
 const kindOf=(text:string):Entry['kind']=>text.startsWith('Note:')?'note':text.startsWith('Scheduled follow-up')?'followup':/^(Call|Email|WhatsApp):/.test(text)?'call':text.startsWith('Document:')?'doc':'update'
 const entries:Entry[]=[
  ...record.activity.map(x=>({id:x.id,kind:kindOf(x.text),text:x.text,date:x.date})),
  ...calls.map(c=>({id:c.id,kind:'call' as const,text:'Call · '+c.outcome,sub:c.summary,date:c.date,open:()=>navigate('telecalling',c.id)})),
  ...quotes.map(q=>({id:q.id,kind:'quote' as const,text:`Quotation ${q.number} · ${q.state}`,sub:current(q).draft.title,date:q.created,open:()=>navigate('quotes',q.id)})),
  ...visits.map(v=>({id:v.id,kind:'visit' as const,text:'Site visit · '+v.status,sub:v.location,date:v.slot||new Date().toISOString(),open:()=>navigate('estate','visits~'+v.id)})),
 ].sort((x,y)=>+new Date(y.date)-+new Date(x.date))
 const filters:[string,string,(e:Entry)=>boolean][]=[['all','All',()=>true],['note','Notes',e=>e.kind==='note'],['call','Calls',e=>e.kind==='call'],['followup','Follow-ups',e=>e.kind==='followup'],['deal','Quotes and visits',e=>e.kind==='quote'||e.kind==='visit'],['doc','Documents',e=>e.kind==='doc']]
 const shown=entries.filter(filters.find(f=>f[0]===filter)![2])
 const kindLabel:Record<Entry['kind'],string>={note:'Note',call:'Call',followup:'Follow-up',quote:'Quote',visit:'Visit',doc:'Document',update:'Update'}
 /** Live records have no calling yet: dial on this device and keep what was said as a note. */
 const call=()=>{
  if(record.noContact){notify('This person asked not to be contacted. Do not call or message them.');return}
  if(!liveLeads){navigate('telecalling','call-'+id);return}
  if(!record.phone){notify('Add a phone number to this record first');return}
  window.location.href='tel:'+record.phone.replace(/[^+0-9]/g,'');setTab('Timeline');setNote(text=>text||'Call: ')
 }
 const nextText=record.custom['next-action']
 const next:{title:string;why:string;label:string;run:()=>void}=nextText?{title:nextText,why:'Agreed when this lead last moved stage.',label:'Mark done',run:()=>log('Done: '+nextText,{custom:{...record.custom,'next-action':''}})}
  :!calls.length&&record.activity.length<=1?{title:'Make first contact',why:`${record.name} has not been contacted yet. A call in the first day gets the most replies.`,label:'Call now',run:call}
  :upcoming[0]?{title:upcoming[0].title,why:'Due '+dateLabel(upcoming[0].date+'T12:00:00'),label:'Open task',run:()=>navigate('tasks',upcoming[0].id)}
  :!quotes.length&&['Qualified','Interested','Negotiation','Proposal'].includes(record.stage)?{title:'Send a quotation',why:'The lead is ready for a price.',label:'Create quotation',run:()=>navigate('quotes','new-'+id)}
  :{title:'Plan the next follow-up',why:'No follow-up is scheduled.',label:'Schedule',run:()=>setTab('Timeline')}
 const initials=record.name.split(/\s+/).map(part=>part[0]).slice(0,2).join('').toUpperCase()
 return <article className="customer-workspace">
  <button className="text-link detail-back" onClick={onClose}><ArrowLeft size={15}/> Back to {plural(t.lead.toLowerCase())}</button>
  <header className="customer-header">
   <BoardAvatar initials={initials} size="lg" color="blue"/>
   <div className="customer-identity"><h1>{record.name}</h1><p>{[record.company||t.lead,record.stage].join(' · ')}</p><div className="customer-contact">{record.noContact&&<strong role="note">Do not disturb</strong>}{record.email&&!record.noContact&&<a href={'mailto:'+record.email}>{record.email}</a>}{record.phone&&record.noContact&&<span>{record.phone}</span>}{record.phone&&!record.noContact&&<a href={'tel:'+record.phone}>{record.phone}</a>}</div></div>
   <div className="page-actions">
    <Button variant="secondary" leadingIcon={RiPhoneLine} disabled={role==='Viewer'} onClick={call}>Call</Button>
    <Button variant="secondary" iconOnly leadingIcon={RiStarLine} aria-label={favourite?'Remove favourite':'Add favourite'} aria-pressed={favourite} onClick={onFavourite}/>
    <Dropdown><DropdownTrigger className="customer-overflow" aria-label="More lead actions"><RiMoreLine size={20}/></DropdownTrigger><DropdownPopover variant="compact" aria-label="Lead actions">
     {!liveLeads&&<DropdownItem onSelect={onAI}>Ask Copilot</DropdownItem>}
     <DropdownItem onSelect={()=>navigate('inbox')}>Customer inbox</DropdownItem>
     <DropdownItem onSelect={()=>navigate('calendar','new-'+id)}>Schedule appointment</DropdownItem>
     <DropdownItem onSelect={()=>navigate('quotes','new-'+id)}>Create quotation</DropdownItem>
     {property&&<DropdownItem onSelect={()=>navigate('estate','match~'+id)}>Property qualification and matching</DropdownItem>}
    </DropdownPopover></Dropdown>
    <Button leadingIcon={RiEditLine} disabled={role==='Viewer'} onClick={onEdit}>Edit record</Button>
   </div>
  </header>
  <div className="customer-layout">
   <div className="customer-main">
   <section className="customer-panel customer-next-action" aria-label="Recommended next action"><div><h2>Next action</h2><p><strong>{next.title}</strong></p><p className="muted">{next.why}</p></div><Button disabled={role==='Viewer'} onClick={next.run}>{next.label}</Button></section>
   <ol className="stage-track" aria-label="Stage">{d.stages.map(st=><li key={st}><button aria-current={st===record.stage?'step':undefined} disabled={role==='Viewer'||st===record.stage} onClick={()=>setMoveTo(st)}>{st}</button></li>)}</ol>
   <section className="customer-panel customer-history">
    <Tabs aria-label="Customer workspace" selectedKey={tab} onSelectionChange={key=>setTab(String(key))}>
     <TabList aria-label="Customer workspace views" className="overflow-x-auto">{tabs.map(name=><Tab key={name} id={name}>{name}</Tab>)}</TabList>
     <TabPanel key={tab} id={tab} className="customer-tab-panel">
      {tab==='Timeline'&&<>
       {role!=='Viewer'&&<form className="composer" onSubmit={e=>{e.preventDefault();if(note.trim()){log('Note: '+note.trim());setNote('');notify('Note added')}}}><label className="sr-only" htmlFor="composer-note">Write a note</label><textarea id="composer-note" rows={2} value={note} onChange={e=>setNote(e.target.value)} placeholder={`Write a note about ${record.name}…`}/><div className="composer-actions"><Button type="submit" disabled={!note.trim()}>Save note</Button><Button variant="secondary" leadingIcon={RiPhoneLine} onClick={()=>navigate('telecalling','call-'+id)}>Log a call</Button></div></form>}
       {role!=='Viewer'&&<form className="customer-follow-up" onSubmit={e=>{e.preventDefault();followUp()}}><label>Follow-up date<input type="date" min={day()} value={taskDate} onChange={e=>setTaskDate(e.target.value)} required/></label><Button type="submit" variant="secondary">Schedule follow-up</Button></form>}
       {upcoming.length>0&&<ul className="customer-related" aria-label="Upcoming">{upcoming.slice(0,3).map(task=><li key={task.id}><button onClick={()=>navigate('tasks',task.id)}>{task.title}<small>{dateLabel(task.date+'T12:00:00')} · {task.owner}</small></button></li>)}</ul>}
       <div className="timeline-filters" role="group" aria-label="Filter timeline">{filters.map(([key,label,test])=><button key={key} aria-pressed={filter===key} onClick={()=>setFilter(key)}>{label} <span className="quick-count">{entries.filter(test).length}</span></button>)}</div>
       <ul className="timeline">{shown.map(entry=><li key={entry.kind+entry.id}><InboxDot/><div><strong>{entry.open?<button className="text-link" onClick={entry.open}>{entry.text}</button>:entry.text}</strong><small><span className="kind-tag">{kindLabel[entry.kind]}</span> {dateLabel(entry.date)}{entry.sub?` · ${entry.sub}`:''}</small></div></li>)}</ul>
       {!shown.length&&<p className="muted">Nothing here yet. Write a note or schedule a follow-up to start the history.</p>}
      </>}
      {tab==='Documents'&&<>{role!=='Viewer'&&<><p className="muted">Attach a document reference. This demo records the filename locally.</p><FileUpload onUploadComplete={file=>log('Document: '+file.name)}/></>}<ul className="timeline">{entries.filter(e=>e.kind==='doc').map(entry=><li key={entry.id}><InboxDot/><div><strong>{entry.text.replace('Document: ','')}</strong><small>{dateLabel(entry.date)}</small></div></li>)}</ul></>}
      {tab==='Related'&&<div className="customer-relationships">
       <section><h3>Quotations</h3><ul className="customer-related">{quotes.map(q=><li key={q.id}><button onClick={()=>navigate('quotes',q.id)}>{q.number} · {q.state}<small>{current(q).draft.title}</small></button></li>)}</ul>{!quotes.length&&<p className="muted">No quotations yet.</p>}<Button variant="secondary" onClick={()=>navigate('quotes','new-'+id)}>Create quotation</Button></section>
       <section><h3>Appointments</h3><ul className="customer-related">{tasks.filter(task=>task.kind==='Appointment').map(task=><li key={task.id}><button onClick={()=>navigate('calendar',task.id)}>{task.title}<small>{task.date} · {task.status}</small></button></li>)}{visits.map(visit=><li key={visit.id}><button onClick={()=>navigate('estate','visits~'+visit.id)}>Site visit · {visit.status}<small>{visit.location}</small></button></li>)}</ul></section>
       {property&&<section><h3>Shortlisted properties</h3><ul className="customer-related">{units.map(unit=><li key={unit.id}><button onClick={()=>navigate('estate','inventory~'+unit.projectId)}>{property.projects.find(p=>p.id===unit.projectId)?.name} · {unit.name}<small>{money(unit.price)}</small></button></li>)}</ul><Button variant="secondary" onClick={()=>navigate('estate','match~'+id)}>Find more properties</Button></section>}
      </div>}
     </TabPanel>
    </Tabs>
   </section>
    <section className="customer-panel">
     <Accordion defaultExpandedKeys={['requirements']}>
      <AccordionItem id="requirements" title="Customer requirements"><dl className="customer-fields">
       {visibleFields(d).filter(field=>record.custom[field.id]).map(field=><div key={field.id}><dt>{field.label}</dt><dd>{record.custom[field.id]}</dd></div>)}
       {properties&&<><div><dt>Preferred locations</dt><dd>{properties.locations}</dd></div><div><dt>Budget</dt><dd>{money(properties.min)} – {money(properties.max)}</dd></div></>}
       <div><dt>Source</dt><dd>{record.source}</dd></div>{record.tags.length>0&&<div><dt>Tags</dt><dd>{record.tags.join(', ')}</dd></div>}
      </dl></AccordionItem>
     </Accordion>
     <Requirements lead={record}/>
    </section>
   </div>
   <aside className="customer-rail">
    <section className="customer-panel customer-next">
     <h2>Sales status</h2>
     <div className="customer-meta"><span>Assigned to</span><strong>{record.owner||'Unassigned'}</strong></div>
     <div className="customer-meta"><span>Opportunity value</span><strong>{money(record.value)}</strong></div>
     <p className="muted">Change the stage from the track above. You will be asked what happened.</p>
    </section>
    {property&&<section className="customer-panel customer-next">
     <h2>Property journey</h2>
     <ol className="customer-journey" aria-label="Property sales milestones">{journey.map((step,index)=><li key={step} aria-current={index===journeyPosition?'step':undefined}>{step}</li>)}</ol>
     <Button variant="secondary" trailingIcon={RiArrowRightLine} onClick={()=>navigate('estate',reservation?'reservations~'+reservation.id:'match~'+id)}>{reservation?'View reservation or booking':'Review property matches'}</Button>
    </section>}
    {!liveLeads&&<section className="customer-panel customer-evidence">
     <div className="customer-section-heading"><h2>Lead signals</h2><Chip variant="subtle" color="neutral">Simulated</Chip></div>
     <Meter value={record.intent} label="Buying intent" tone="accent"/>
     <Meter value={record.risk} label="Fraud risk" tone={record.risk>=70?'error':record.risk>=40?'warning':'success'}/>
     <Chip variant="subtle" color={record.verified?'lime':'neutral'}>{record.verified?'Verified contact':'Unverified contact'}</Chip>
     <Accordion><AccordionItem title="Score evidence"><p>These demo scores track buying intent, fraud risk and contact verification independently.</p><Button variant="secondary" onClick={onAI}>Ask Copilot</Button></AccordionItem></Accordion>
    </section>}

   </aside>
  </div>
 {moveTo&&<StageMoveDialog ids={[id]} target={moveTo} pool={one?.pool} onClose={()=>setMoveTo('')}/>}
 </article>
}
