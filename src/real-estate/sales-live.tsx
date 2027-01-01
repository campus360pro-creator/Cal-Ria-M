'use client'
import {useState,type FormEvent} from 'react'
import {Plus} from 'lucide-react'
import {ApiError} from '../api/client'
import {useUnitMembers} from '../api/members'
import {useLive} from '../api/session'
import {useLiveSales,type LiveSales,type RequirementsBody,type SiteVisit,type VisitBody} from '../api/real-estate'
import {inr} from '../business/quote-document'
import {Empty,Feedback,Heading,navigate,Section,useFeedback} from '../business/ui'
import {Dialog} from '../records'

const TYPES = [['apartment','Apartment'],['villa','Villa'],['residential_plot','Residential plot'],['commercial','Commercial'],['agricultural_land','Agricultural land'],['farmhouse','Farmhouse'],['open_venture','Open venture']] as const
const VISIT_STATUS:Record<SiteVisit['status'],string> = {link_ready:'Waiting for a time',confirmed:'Confirmed',completed:'Completed',cancelled:'Cancelled',no_show:'Missed'}
const rupees = (paise:number) => inr(paise/100)
const when = (iso:string) => new Intl.DateTimeFormat('en-IN',{dateStyle:'medium',timeStyle:'short'}).format(new Date(iso))
const message = (e:unknown) => e instanceof ApiError?e.display:e instanceof Error?e.message:'Something went wrong. Try again.'
const value = (f:FormData, name:string) => String(f.get(name)??'').trim()
const list = (v:string) => v.split(',').map(x=>x.trim()).filter(Boolean)
const paise = (v:string) => Math.round(Number(v||0)*100)
/** Runs a write and turns a server refusal into the message the form shows. */
const tell = async <T,>(fn:()=>Promise<T>) => {try{return await fn()}catch(e){throw Error(message(e))}}
/** One hour from each filled date and time input. */
const slotsFrom = (f:FormData):VisitBody['slots'] => ['first','second','third'].map(n=>value(f,n)).filter(Boolean).map(v=>({startsAt:new Date(v).toISOString(),endsAt:new Date(new Date(v).getTime()+3_600_000).toISOString()}))

function SlotInputs(){
 return <>{[['first','First time'],['second','Second time (optional)'],['third','Third time (optional)']].map(([name,label])=><label key={name}>{label}<input type="datetime-local" name={name} required={name==='first'}/></label>)}</>
}
function LinkNotice({token,onClose}:{token:string;onClose:()=>void}){
 const link = `${window.location.origin}/visit/${token}`
 const [copied,setCopied] = useState(false)
 return <Dialog title="Customer booking link" onClose={onClose}><div className="dialog-form">
  <p>Send this link to the customer. It is shown only now; offering new times makes a new one.</p>
  <label>Link<input readOnly value={link} onFocus={e=>e.currentTarget.select()}/></label>
  <button type="button" className="button primary" onClick={()=>void navigator.clipboard.writeText(link).then(()=>setCopied(true))}>{copied?'Copied':'Copy link'}</button>
  <a className="text-link" href={link} target="_blank" rel="noreferrer">Open customer booking page</a>
 </div></Dialog>
}

function BuyerPicker({live,leadId,search,setSearch,section}:{live:LiveSales;leadId:string;search:string;setSearch:(v:string)=>void;section:string}){
 const items = live.leads.data?.items??[]
 return <div className="business-toolbar panel">
  <input type="search" aria-label="Search enquiries" placeholder="Search enquiries…" value={search} onChange={e=>setSearch(e.target.value)}/>
  <select aria-label="Buyer" value={leadId} onChange={e=>navigate('estate',e.target.value?`${section}~${e.target.value}`:section)}>
   <option value="">{section==='visits'?'All buyers':'Choose a buyer'}</option>
   {live.lead.data&&!items.some(l=>l.id===leadId)&&<option value={leadId}>{live.lead.data.contact.name}</option>}
   {items.map(l=><option key={l.id} value={l.id}>{l.contact.name} · {l.stage.name}</option>)}
  </select>
 </div>
}

export function LiveEnquiriesPage({role,openLead}:{role:string;openLead:(id:string)=>void}){
 const [search,setSearch] = useState(''),[adding,setAdding] = useState(false),[assigned,setAssigned] = useState(''),[second,setSecond] = useState(false)
 const me = useLive()?.session.user.id, members = useUnitMembers()
 const live = useLiveSales('',search.trim()), feedback = useFeedback()
 if(!live) return null
 const readOnly = /viewer/i.test(role), items = live.leads.data?.items??[]
 function submit(event:FormEvent<HTMLFormElement>){
  event.preventDefault()
  const f = new FormData(event.currentTarget)
  void feedback.run(async()=>{
   const lead = await tell(()=>live!.createEnquiry({...(second?{allowDuplicate:true}:{}),contact:{name:value(f,'name'),phone:value(f,'phone'),...(value(f,'email')?{email:value(f,'email')}:{})},valuePaise:paise(value(f,'budget')),nextAction:'Collect requirements'}).catch(e=>{if(e instanceof ApiError&&e.code==='conflict')setSecond(true);throw e}))
   setAdding(false);setSecond(false)
   // A routed enquiry can belong to another agent, whose buyers this member may not be able to open.
   if(lead.ownerUserId===me) navigate('estate','match~'+lead.id)
   else setAssigned(`Enquiry saved and assigned to ${members?.items.find(m=>m.userId===lead.ownerUserId)?.name??'another agent'}.`)
  })
 }
 return <div className="business-page">
  <Heading title="Property enquiries" description="Capture a buyer, then record what they are looking for." actions={!readOnly&&<button type="button" className="button primary" onClick={()=>setAdding(true)}><Plus size={15}/> New enquiry</button>}/>
  <div className="business-toolbar panel"><input type="search" aria-label="Search enquiries" placeholder="Search by name or phone…" value={search} onChange={e=>setSearch(e.target.value)}/></div>
  {assigned&&<p className="business-warning" role="status">{assigned}</p>}
  <Section title="Enquiries" sub="Newest first, up to 50. Search to find older ones.">
   {live.leads.error?<Empty text={message(live.leads.error)}/>:live.leads.isPending?<p className="muted">Loading enquiries…</p>:items.length
    ?<div className="table-wrap"><table><thead><tr><th>Buyer</th><th>Phone</th><th>Stage</th><th>Budget</th><th>Next</th></tr></thead><tbody>{items.map(l=><tr key={l.id}><td><button type="button" className="text-link" onClick={()=>openLead(l.id)}>{l.contact.name}</button></td><td>{l.contact.phone??'—'}</td><td>{l.stage.name}</td><td>{l.valuePaise?rupees(l.valuePaise):'—'}</td><td><button type="button" className="button" onClick={()=>navigate('estate','match~'+l.id)}>Find properties</button></td></tr>)}</tbody></table></div>
    :<Empty text={search?'No enquiries match this search.':'No enquiries yet.'}/>}
  </Section>
  {adding&&<Dialog title="New property enquiry" onClose={()=>{setAdding(false);setSecond(false)}}><form className="dialog-form" onSubmit={submit} onChange={()=>setSecond(false)}>
   <label>Buyer name<input name="name" required maxLength={200}/></label>
   <label>Phone<input name="phone" type="tel" required/></label>
   <label>Email<input name="email" type="email"/></label>
   <label>Budget INR<input name="budget" type="number" min="0"/></label>
   <Feedback error={feedback.error}/>
   {second&&<p className="business-warning" role="note">Search the list for the existing enquiry. Save a second one only if this is a separate requirement.</p>}
   <button type="submit" className="button primary">{second?'Save as a second enquiry':'Save enquiry'}</button>
  </form></Dialog>}
 </div>
}

function RequirementsForm({live,readOnly}:{live:LiveSales;readOnly:boolean}){
 const feedback = useFeedback()
 const current = live.requirements.data?.requirements
 function submit(event:FormEvent<HTMLFormElement>){
  event.preventDefault()
  const f = new FormData(event.currentTarget)
  const body:RequirementsBody = {
   transaction:value(f,'transaction') as 'buy'|'rent', propertyType:(value(f,'propertyType')||null) as RequirementsBody['propertyType'],
   locations:list(value(f,'locations')), budgetMinPaise:paise(value(f,'min')), budgetMaxPaise:paise(value(f,'max')),
   bhk:value(f,'bhk')||null, minArea:value(f,'area')?Number(value(f,'area')):null, facing:value(f,'facing')||null,
   amenities:list(value(f,'amenities')), possessionBy:value(f,'possessionBy')||null, timeline:value(f,'timeline')||null,
   financing:value(f,'financing')||null, visitPreference:value(f,'visitPreference')||null, rowVersion:current?.rowVersion??null,
  }
  void feedback.run(()=>tell(()=>live.saveRequirements(body)))
 }
 const amount = (v:number|undefined) => v?v/100:''
 // Keyed by version, so a change saved elsewhere replaces what the form shows.
 return <form key={current?.rowVersion??0} className="dialog-form" onSubmit={submit}>
  <label>Buying or renting<select name="transaction" defaultValue={current?.transaction??'buy'}><option value="buy">Buying</option><option value="rent">Renting</option></select></label>
  <label>Property type<select name="propertyType" defaultValue={current?.propertyType??''}><option value="">Any</option>{TYPES.map(([v,l])=><option key={v} value={v}>{l}</option>)}</select></label>
  <label>Preferred localities (comma separated)<input name="locations" defaultValue={current?.locations.join(', ')}/></label>
  <label>Budget from INR<input name="min" type="number" min="0" defaultValue={amount(current?.budgetMinPaise)}/></label>
  <label>Budget to INR<input name="max" type="number" min="0" defaultValue={amount(current?.budgetMaxPaise)}/></label>
  <label>BHK<input name="bhk" defaultValue={current?.bhk??''}/></label>
  <label>Minimum area<input name="area" type="number" min="1" defaultValue={current?.minArea??''}/></label>
  <label>Facing<input name="facing" defaultValue={current?.facing??''}/></label>
  <label>Amenities (comma separated)<input name="amenities" defaultValue={current?.amenities.join(', ')}/></label>
  <label>Possession by<input name="possessionBy" type="date" defaultValue={current?.possessionBy??''}/></label>
  <label>Buying timeline<input name="timeline" defaultValue={current?.timeline??''}/></label>
  <label>Financing<input name="financing" defaultValue={current?.financing??''}/></label>
  <label>Visit preference<input name="visitPreference" defaultValue={current?.visitPreference??''}/></label>
  <Feedback error={feedback.error}/>
  {!readOnly&&<button type="submit" className="button primary">Save requirements</button>}
 </form>
}

function VisitDialog({live,leadId,propertyUnitId,title,onDone,onClose}:{live:LiveSales;leadId:string;propertyUnitId:string;title:string;onDone:(token:string)=>void;onClose:()=>void}){
 const members = useUnitMembers(), feedback = useFeedback()
 function submit(event:FormEvent<HTMLFormElement>){
  event.preventDefault()
  const f = new FormData(event.currentTarget)
  void feedback.run(async()=>{
   const made = await tell(()=>live.createVisit({leadId,propertyUnitId,agentUserId:value(f,'agent'),location:value(f,'location'),slots:slotsFrom(f)}))
   onDone(made.token)
  })
 }
 return <Dialog title={title} onClose={onClose}><form className="dialog-form" onSubmit={submit}>
  <label>Agent<select name="agent" required>{members?.items.map(m=><option key={m.userId} value={m.userId}>{m.name}</option>)}</select></label>
  <label>Meeting location<input name="location" required maxLength={300}/></label>
  <SlotInputs/>
  <Feedback error={feedback.error}/>
  <button type="submit" className="button primary">Create booking link</button>
 </form></Dialog>
}

export function LiveMatchingPage({leadId,role,openLead}:{leadId:string;role:string;openLead:(id:string)=>void}){
 const [search,setSearch] = useState(''),[visit,setVisit] = useState<{id:string;title:string}>(),[token,setToken] = useState('')
 const live = useLiveSales(leadId,search.trim()), feedback = useFeedback()
 if(!live) return null
 const readOnly = /viewer/i.test(role), items = live.matches.data?.items??[]
 return <div className="business-page">
  <Heading title="Find properties" description="Record what the buyer wants and compare the units that are available." actions={leadId&&<button type="button" className="button" onClick={()=>openLead(leadId)}>Open enquiry</button>}/>
  <BuyerPicker live={live} leadId={leadId} search={search} setSearch={setSearch} section="match"/>
  {!leadId?<Empty text="Choose a buyer to record requirements and see matching units." action={()=>navigate('estate','intake')} label="New enquiry"/>
  :live.requirements.error?<Empty text={message(live.requirements.error)}/>:live.requirements.isPending?<p className="muted">Loading requirements…</p>:<>
   <Section title="Requirements"><RequirementsForm live={live} readOnly={readOnly}/></Section>
   <Section title="Matching units" sub="Scored only on what the buyer stated.">
    <Feedback error={feedback.error}/>
    {live.matches.error?<Empty text={message(live.matches.error)}/>:live.matches.isPending?<p className="muted">Finding units…</p>:items.length
     ?<div className="table-wrap"><table><thead><tr><th>Unit</th><th>Project</th><th>Price</th><th>Match</th><th>Meets</th><th>Differs</th><th>Actions</th></tr></thead><tbody>{items.map(m=><tr key={m.property.id}><td>{m.property.name}{m.shortlisted&&<small> · Shortlisted</small>}</td><td>{m.project.name}<small> · {m.project.location}</small></td><td>{rupees(m.property.basePricePaise)}</td><td>{m.score}%<details><summary>Why</summary><ul>{m.checks.map(c=><li key={c.label}>{c.met?'Meets':'Misses'} {c.label} ({c.weight} points)</li>)}</ul></details></td><td>{m.reasons.join(', ')||'—'}</td><td>{m.differences.join(', ')||'—'}</td><td>{!readOnly&&<div className="op-actions"><button type="button" className="button" onClick={()=>navigate('quotes','cost-'+leadId+':'+m.property.id)}>Cost sheet</button><button type="button" className="button" onClick={()=>void feedback.run(()=>tell(()=>live.shortlist(m.property.id,!m.shortlisted)))}>{m.shortlisted?'Remove':'Shortlist'}</button><button type="button" className="button" onClick={()=>setVisit({id:m.property.id,title:`Site visit: ${m.project.name} ${m.property.name}`})}>Arrange visit</button></div>}</td></tr>)}</tbody></table></div>
     :<Empty text={live.requirements.data?.requirements?'No available units yet. Add them in Inventory.':'Save the requirements to see matching units.'}/>}
   </Section>
  </>}
  {visit&&<VisitDialog live={live} leadId={leadId} propertyUnitId={visit.id} title={visit.title} onClose={()=>setVisit(undefined)} onDone={t=>{setVisit(undefined);setToken(t)}}/>}
  {token&&<LinkNotice token={token} onClose={()=>setToken('')}/>}
 </div>
}

export function LiveVisitsPage({leadId,role,openLead}:{leadId:string;role:string;openLead:(id:string)=>void}){
 const [search,setSearch] = useState(''),[again,setAgain] = useState<SiteVisit>(),[closing,setClosing] = useState<{visit:SiteVisit;outcome:'completed'|'no_show'|'cancelled'}>(),[token,setToken] = useState('')
 const live = useLiveSales(leadId,search.trim()), feedback = useFeedback()
 if(!live) return null
 const readOnly = /viewer/i.test(role)
 const act = (fn:()=>Promise<unknown>) => void feedback.run(()=>tell(fn))
 return <div className="business-page">
  <Heading title="Site visits" description="Offer times, track confirmations and record what happened." actions={!readOnly&&<button type="button" className="button primary" onClick={()=>navigate('estate',leadId?'match~'+leadId:'match')}><Plus size={15}/> Arrange a visit</button>}/>
  <BuyerPicker live={live} leadId={leadId} search={search} setSearch={setSearch} section="visits"/>
  <Feedback error={feedback.error}/>
  <Section title="Visits">
   {live.visits.error?<Empty text={message(live.visits.error)}/>:live.visits.loading?<p className="muted">Loading visits…</p>:live.visits.items.length
    ?<div className="table-wrap"><table><thead><tr><th>Buyer</th><th>Property</th><th>Agent</th><th>Time</th><th>Status</th><th>Actions</th></tr></thead><tbody>{live.visits.items.map(v=>{
      const confirmed = v.slots.find(s=>s.status==='confirmed')
      return <tr key={v.id}><td><button type="button" className="text-link" onClick={()=>openLead(v.leadId)}>{v.leadName}</button></td><td>{v.projectName} {v.propertyName}<small> · {v.location}</small></td><td>{v.agentName}</td>
       <td>{confirmed?when(confirmed.startsAt):v.status==='link_ready'?v.slots.map(s=><div key={s.id}>{when(s.startsAt)} {!readOnly&&<button type="button" className="text-link" onClick={()=>act(()=>live.confirmVisit(v.id,s.id))}>Confirm</button>}</div>):'—'}</td>
       <td>{VISIT_STATUS[v.status]}{v.feedback&&<small> · {v.feedback}</small>}</td>
       <td>{!readOnly&&<div className="op-actions">
        {v.status==='confirmed'&&<><button type="button" className="button" onClick={()=>setClosing({visit:v,outcome:'completed'})}>Complete</button><button type="button" className="button" onClick={()=>setClosing({visit:v,outcome:'no_show'})}>Missed</button></>}
        {v.status!=='completed'&&<button type="button" className="button" onClick={()=>setAgain(v)}>Offer new times</button>}
        {(v.status==='link_ready'||v.status==='confirmed')&&<button type="button" className="button" onClick={()=>setClosing({visit:v,outcome:'cancelled'})}>Cancel visit</button>}
       </div>}</td></tr>})}</tbody></table></div>
    :<Empty text="No site visits yet. Arrange one from Find properties."/>}
   {(live.visits.hasPrev||live.visits.hasNext)&&<div className="op-pagination op-actions"><button type="button" className="button" disabled={!live.visits.hasPrev} onClick={live.visits.prev}>Previous</button><span className="muted">Page {live.visits.page}</span><button type="button" className="button" disabled={!live.visits.hasNext} onClick={live.visits.next}>Next</button></div>}
  </Section>
  {again&&<Dialog title="Offer new times" onClose={()=>setAgain(undefined)}><form className="dialog-form" onSubmit={e=>{e.preventDefault();const f=new FormData(e.currentTarget);void feedback.run(async()=>{const made=await tell(()=>live.offerTimes(again.id,slotsFrom(f)));setAgain(undefined);setToken(made.token)})}}><SlotInputs/><Feedback error={feedback.error}/><button type="submit" className="button primary">Create new link</button></form></Dialog>}
  {closing&&<Dialog title={closing.outcome==='completed'?'Complete visit':closing.outcome==='no_show'?'Mark visit missed':'Cancel visit'} onClose={()=>setClosing(undefined)}><form className="dialog-form" onSubmit={e=>{e.preventDefault();const f=new FormData(e.currentTarget);void feedback.run(async()=>{await tell(()=>live.closeVisit(closing.visit.id,closing.outcome,value(f,'note'),value(f,'followUpOn')));setClosing(undefined)})}}><label>Notes<textarea name="note" maxLength={2000}/></label><label>Follow up on (optional, creates a task for the agent)<input name="followUpOn" type="date" min={new Date().toLocaleDateString('en-CA')}/></label><Feedback error={feedback.error}/><button type="submit" className="button primary">Save</button></form></Dialog>}
  {token&&<LinkNotice token={token} onClose={()=>setToken('')}/>}
 </div>
}
