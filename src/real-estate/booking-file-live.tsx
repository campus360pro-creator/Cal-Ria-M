'use client'
import {useState,type FormEvent,type ReactNode} from 'react'
import {ApiError} from '../api/client'
import {useBookingFile,type BookingFile,type BookingFileApi} from '../api/real-estate'
import {useUnitMembers} from '../api/members'
import {asBase64} from '../api/stored-files'
import {inr} from '../business/quote-document'
import {Empty,Feedback,Heading,navigate,Section,useFeedback} from '../business/ui'

const KINDS = [['kyc','KYC (identity and address)'],['agreement','Sale agreement'],['loan','Home loan'],['registration','Registration'],['handover','Handover'],['other','Other']] as const
const LOAN = [['not_needed','No loan'],['applied','Applied'],['sanctioned','Sanctioned'],['disbursed','Disbursed'],['rejected','Rejected']] as const
const PRIORITIES = [['low','Low'],['medium','Medium'],['high','High'],['urgent','Urgent']] as const
const today = () => new Date().toLocaleDateString('en-CA')
const value = (f:FormData, name:string) => String(f.get(name)??'').trim()
const paise = (v:string) => v?Math.round(Number(v)*100):null
const amount = (v:number|null) => v===null?'':v/100
const message = (e:unknown) => e instanceof ApiError?e.display:e instanceof Error?e.message:'Something went wrong. Try again.'
const tell = async <T,>(fn:()=>Promise<T>) => {try{return await fn()}catch(e){throw Error(message(e))}}

/** One part of the booking file. A refusal from the server shows under the form that caused it. */
function Part({title,done,children,label,send,readOnly}:{title:string;done?:string;children?:ReactNode;label?:string;send?:(f:FormData,form:HTMLFormElement)=>Promise<unknown>;readOnly?:boolean}){
 const feedback = useFeedback()
 function submit(event:FormEvent<HTMLFormElement>){
  event.preventDefault()
  const form = event.currentTarget, data = new FormData(form)
  void feedback.run(()=>tell(()=>send!(data,form)))
 }
 return <Section title={title} sub={done}><form className="dialog-form" onSubmit={submit}>{children}<Feedback error={feedback.error}/>{label&&!readOnly&&<button type="submit" className="button primary">{label}</button>}</form></Section>
}

/** Where one kind of paper stands: the best of what was uploaded for it. */
const documentState = (file:BookingFile,kind:string) => {
 const mine = file.documents.filter(d=>d.kind===kind)
 return mine.some(d=>d.status==='verified')?'Verified':mine.some(d=>d.status==='pending')?'Waiting to be checked':mine.length?'Rejected, upload again':'Missing'
}

function Documents({live,file,readOnly,manages}:{live:BookingFileApi;file:BookingFile;readOnly:boolean;manages:boolean}){
 const feedback = useFeedback()
 const run = (fn:()=>Promise<unknown>) => void feedback.run(()=>tell(fn))
 async function download(id:string){
  const doc = await live.download(id)
  const bytes = Uint8Array.from(atob(doc.data),c=>c.charCodeAt(0))
  const url = URL.createObjectURL(new Blob([bytes],{type:doc.mediaType}))
  const a = document.createElement('a'); a.href = url; a.download = doc.name; a.click()
  URL.revokeObjectURL(url)
 }
 return <Part title="Documents" done={file.kycVerifiedAt?'KYC complete':'KYC not complete'} label="Upload document" readOnly={readOnly} send={async(f,form)=>{
  const picked = f.get('file') as File
  if(!picked?.size) throw Error('Choose a file.')
  if(picked.size>10*1024*1024) throw Error('Use a file of at most 10 MB.')
  await live.send('POST','documents',{kind:value(f,'kind'),fileName:picked.name,data:await asBase64(picked)})
  form.reset()
 }}>
  <ul>{KINDS.filter(([k])=>k!=='other'&&k!=='handover'&&!(k==='loan'&&(file.loanStatus===null||file.loanStatus==='not_needed'))).map(([k,l])=><li key={k}>{l}: <strong>{documentState(file,k)}</strong></li>)}</ul>
  {file.documents.length?<div className="table-wrap"><table><thead><tr><th>Document</th><th>Type</th><th>Status</th><th>Actions</th></tr></thead><tbody>{file.documents.map(d=><tr key={d.id}>
   <td>{d.name}</td><td>{KINDS.find(k=>k[0]===d.kind)?.[1]}</td><td>{d.status==='pending'?'Waiting to be checked':d.status==='verified'?'Verified':'Rejected'}</td>
   <td><div className="op-actions"><button type="button" className="button" onClick={()=>run(()=>download(d.id))}>Download</button>
    {manages&&d.status!=='verified'&&<button type="button" className="button" onClick={()=>run(()=>live.send('POST',`documents/${d.id}/decision`,{verified:true}))}>Verify</button>}
    {manages&&d.status!=='rejected'&&<button type="button" className="button" onClick={()=>run(()=>live.send('POST',`documents/${d.id}/decision`,{verified:false}))}>Reject</button>}
   </div></td></tr>)}</tbody></table></div>:<p className="muted">No documents yet.</p>}
  {!readOnly&&<><label>Document type<select name="kind">{KINDS.map(([v,l])=><option key={v} value={v}>{l}</option>)}</select></label><label>File (PDF, JPG, PNG or WebP)<input type="file" name="file" accept=".pdf,.jpg,.jpeg,.png,.webp"/></label></>}
  {manages&&!file.kycVerifiedAt&&<button type="button" className="button" onClick={()=>run(()=>live.send('POST','kyc-verified'))}>Mark KYC complete</button>}
  <Feedback error={feedback.error}/>
 </Part>
}

export function LiveBookingFilePage({reservationId,role,openLead}:{reservationId:string;role:string;openLead:(id:string)=>void}){
 const live = useBookingFile(reservationId), feedback = useFeedback(), members = useUnitMembers()
 const [applicants,setApplicants] = useState<BookingFile['coApplicants']>(),[items,setItems] = useState<BookingFile['checklist']>(),[added,setAdded] = useState('')
 if(!live) return null
 const back = <button type="button" className="button" onClick={()=>navigate('estate','reservations')}>All bookings</button>
 if(live.file.error) return <div className="business-page"><Heading title="Booking file" description={message(live.file.error)} actions={back}/></div>
 const file = live.file.data, r = live.reservation.data
 if(!file||live.reservation.isPending) return <p role="status" className="muted">Loading booking file…</p>
 const manages = /owner|admin|manager/i.test(role)
 const open = r?.status==='booked'||r?.status==='closed', readOnly = /viewer/i.test(role)||!open
 const run = (fn:()=>Promise<unknown>) => void feedback.run(()=>tell(fn))
 const people = applicants??file.coApplicants, checklist = items??file.checklist
 const person = (i:number,patch:Partial<BookingFile['coApplicants'][number]>) => setApplicants(people.map((x,j)=>j===i?{...x,...patch}:x))
 const issues = (kind:'snag'|'service') => file.issues.filter(i=>i.kind===kind)
 const issueList = (kind:'snag'|'service') => issues(kind).map(i=><div key={i.id} className="business-list-row"><div><strong>{i.description}</strong><small>{i.status==='open'?'Open':i.status==='in_progress'?'In progress':`Resolved: ${i.resolution}`}{i.underWarranty?' · Under warranty':''}{i.category?` · ${i.category}`:''}{i.dueOn?` · due ${i.dueOn}`:''}{i.assigneeUserId?` · ${members?.nameOf(i.assigneeUserId)}`:''}</small></div>
  {!readOnly&&i.status!=='resolved'&&<div className="op-actions">
   <label>Priority<select value={i.priority} onChange={e=>run(()=>live.send('PATCH',`issues/${i.id}`,{priority:e.target.value}))}>{PRIORITIES.map(([v,l])=><option key={v} value={v}>{l}</option>)}</select></label>
   <label>Assigned to<select value={i.assigneeUserId??''} onChange={e=>run(()=>live.send('PATCH',`issues/${i.id}`,{assigneeUserId:e.target.value||null}))}><option value="">Nobody</option>{members?.items.map(m=><option key={m.userId} value={m.userId}>{m.name}</option>)}</select></label>
   <label>Due<input type="date" value={i.dueOn??''} onChange={e=>run(()=>live.send('PATCH',`issues/${i.id}`,{dueOn:e.target.value||null}))}/></label>
   {kind==='service'&&<label>Type<select value={i.category??''} onChange={e=>run(()=>live.send('PATCH',`issues/${i.id}`,{category:e.target.value||null}))}><option value="">Not set</option><option value="warranty">Warranty</option><option value="maintenance">Maintenance</option><option value="other">Other</option></select></label>}
   {i.status==='open'&&<button type="button" className="button" onClick={()=>run(()=>live.send('PATCH',`issues/${i.id}`,{status:'in_progress'}))}>Start work</button>}
  </div>}
  {!readOnly&&i.status!=='resolved'&&<button type="button" className="button" onClick={()=>{const note=window.prompt('What was done?')?.trim();if(note)run(()=>live.send('POST',`issues/${i.id}/resolve`,{resolution:note}))}}>Resolve</button>}</div>)
 return <div className="business-page">
  <Heading title={r?`Booking file · ${r.projectName} ${r.propertyName}`:'Booking file'} description={r?`${r.leadName} · ${open?(r.status==='closed'?'Sold':'Booked'):'Closed to changes'}`:''} actions={<>{back}{r&&<button type="button" className="button" onClick={()=>openLead(r.leadId)}>Open enquiry</button>}</>}/>
  <Feedback error={feedback.error}/>
  <Part title="Buyers" label="Save co-applicants" readOnly={readOnly} send={()=>live.send('PUT','applicants',{coApplicants:people.map(x=>({...x,phone:x.phone||null}))}).then(()=>setApplicants(undefined))}>
   <p>Primary buyer: {r?.leadName}</p>
   {people.map((x,i)=><div key={i} className="op-actions"><label>Co-applicant name<input required value={x.name} onChange={e=>person(i,{name:e.target.value})}/></label><label>Relation<input required value={x.relation} onChange={e=>person(i,{relation:e.target.value})}/></label><label>Phone<input value={x.phone??''} onChange={e=>person(i,{phone:e.target.value})}/></label>{!readOnly&&<button type="button" className="text-link" onClick={()=>setApplicants(people.filter((_,j)=>j!==i))}>Remove</button>}</div>)}
   {!readOnly&&people.length<6&&<button type="button" className="button" onClick={()=>setApplicants([...people,{name:'',relation:'',phone:null}])}>Add co-applicant</button>}
  </Part>
  <Documents live={live} file={file} readOnly={readOnly} manages={manages&&open}/>
  <Part key={'agr'+file.rowVersion} title="Sale agreement" done={file.agreementSignedOn?`Signed ${file.agreementSignedOn}`:'Needs KYC and the agreement document'} label="Save agreement" readOnly={readOnly} send={f=>live.send('PUT','agreement',{agreementNumber:value(f,'number'),agreementSignedOn:value(f,'signed')})}>
   <label>Agreement number<input name="number" required defaultValue={file.agreementNumber??''}/></label>
   <label>Signed on<input name="signed" type="date" required defaultValue={file.agreementSignedOn??''}/></label>
  </Part>
  <Part key={'loan'+file.rowVersion} title="Home loan" label="Save loan status" readOnly={readOnly} send={f=>live.send('PUT','loan',{loanStatus:value(f,'status'),loanBank:value(f,'bank')||null,loanAmountPaise:paise(value(f,'amount')),loanReference:value(f,'reference')||null})}>
   <label>Loan status<select name="status" defaultValue={file.loanStatus??'not_needed'}>{LOAN.map(([v,l])=><option key={v} value={v}>{l}</option>)}</select></label>
   <label>Bank<input name="bank" defaultValue={file.loanBank??''}/></label>
   <label>Loan amount INR<input name="amount" type="number" min="0" step="0.01" defaultValue={amount(file.loanAmountPaise)}/></label>
   <label>Reference<input name="reference" defaultValue={file.loanReference??''}/></label>
  </Part>
  <Part key={'reg'+file.rowVersion} title="Registration" done={file.registeredOn?`Registered ${file.registeredOn}`:'Needs the sale agreement'} label="Save registration" readOnly={readOnly} send={f=>live.send('PUT','registration',{registrationNumber:value(f,'number'),registeredOn:value(f,'on'),registrationOffice:value(f,'office')||null,stampDutyPaise:paise(value(f,'stamp')),registrationFeePaise:paise(value(f,'fee'))})}>
   <label>Registration number<input name="number" required defaultValue={file.registrationNumber??''}/></label>
   <label>Registered on<input name="on" type="date" required defaultValue={file.registeredOn??''}/></label>
   <label>Sub-registrar office<input name="office" defaultValue={file.registrationOffice??''}/></label>
   <label>Stamp duty INR<input name="stamp" type="number" min="0" step="0.01" defaultValue={amount(file.stampDutyPaise)}/></label>
   <label>Registration fee INR<input name="fee" type="number" min="0" step="0.01" defaultValue={amount(file.registrationFeePaise)}/></label>
   {(file.stampDutyPaise!==null||file.registrationFeePaise!==null)&&<p>Registration costs: {inr(((file.stampDutyPaise??0)+(file.registrationFeePaise??0))/100)}</p>}
  </Part>
  <Section title="Construction" sub="Milestones are updated on the project in Inventory.">{file.milestones.length?<ul>{file.milestones.map(m=><li key={m.id}>{m.name}: {m.completedOn?`completed ${m.completedOn}`:`${m.progress}% done${m.plannedOn?`, planned ${m.plannedOn}`:''}`}</li>)}</ul>:<p className="muted">Ready to move: no construction milestones.</p>}</Section>
  <Part key={'ins'+file.rowVersion} title="Inspection and snags" done={file.inspectedOn?`Inspected ${file.inspectedOn}`:'Needs registration and completed construction'} label="Save inspection" readOnly={readOnly} send={f=>live.send('PUT','inspection',{inspectedOn:value(f,'on'),inspectionNote:value(f,'note')||null})}>
   <label>Inspected on<input name="on" type="date" required max={today()} defaultValue={file.inspectedOn??''}/></label>
   <label>Inspection notes<textarea name="note" defaultValue={file.inspectionNote??''}/></label>
  </Part>
  <Section title="Snags">
   {issueList('snag')}
   {!readOnly&&!file.handedOverOn&&<form className="op-actions" onSubmit={e=>{e.preventDefault();run(async()=>{await live.send('POST','issues',{kind:'snag',description:added});setAdded('')})}}><input aria-label="Snag" placeholder="Describe the snag" required value={added} onChange={e=>setAdded(e.target.value)}/><button type="submit" className="button">Log snag</button></form>}
  </Section>
  <Part key={'pos'+file.rowVersion} title="Possession" done={file.possessionOn?`Given ${file.possessionOn}`:'Needs a closed sale, an inspection and no open snags'} label={file.possessionOn?undefined:'Confirm possession'} readOnly={readOnly||!manages} send={f=>live.send('POST','possession',{possessionOn:value(f,'on')})}>
   {!file.possessionOn&&<label>Possession date<input name="on" type="date" required defaultValue={today()}/></label>}
  </Part>
  <Part title="Handover checklist" done={file.handedOverOn?`Handed over ${file.handedOverOn}`:undefined} label={file.handedOverOn?undefined:'Save checklist'} readOnly={readOnly} send={()=>live.send('PUT','checklist',{checklist}).then(()=>setItems(undefined))}>
   {checklist.map((c,i)=><div key={i} className="op-actions"><label><input type="checkbox" checked={c.done} disabled={readOnly||!!file.handedOverOn} onChange={e=>setItems(checklist.map((x,j)=>j===i?{...x,done:e.target.checked}:x))}/> {c.item}</label>{!readOnly&&!file.handedOverOn&&<button type="button" className="text-link" onClick={()=>setItems(checklist.filter((_,j)=>j!==i))}>Remove</button>}</div>)}
   {!readOnly&&!file.handedOverOn&&<div className="op-actions"><input aria-label="Checklist item" id="checklist-item" placeholder="Add an item, e.g. Keys"/><button type="button" className="button" onClick={()=>{const input=document.getElementById('checklist-item') as HTMLInputElement;if(input.value.trim()){setItems([...checklist,{item:input.value.trim(),done:false}]);input.value=''}}}>Add item</button></div>}
  </Part>
  {!file.handedOverOn&&manages&&<Part title="Handover" label="Complete handover" readOnly={readOnly} send={f=>live.send('POST','handover',{handedOverOn:value(f,'on'),warrantyUntil:value(f,'warranty')||null,acceptedBy:value(f,'acceptedBy'),acceptanceNote:value(f,'acceptanceNote')||null})}>
   <label>Handover date<input name="on" type="date" required defaultValue={today()}/></label>
   <label>Warranty until<input name="warranty" type="date"/></label>
   <label>Accepted by (customer)<input name="acceptedBy" required maxLength={200} defaultValue={r?.leadName}/></label>
   <label>Customer remarks<textarea name="acceptanceNote" maxLength={2000}/></label>
  </Part>}
  {file.handedOverOn&&file.acceptedBy&&<p>Accepted by {file.acceptedBy}{file.acceptanceNote?`: ${file.acceptanceNote}`:''}</p>}
  {file.handedOverOn&&<Section title="After-sales service" sub={file.warrantyUntil?`Warranty until ${file.warrantyUntil}`:'No warranty date recorded'}>
   {issueList('service')}
   {!readOnly&&<form className="op-actions" onSubmit={e=>{e.preventDefault();run(async()=>{await live.send('POST','issues',{kind:'service',description:added});setAdded('')})}}><input aria-label="Service request" placeholder="Describe the request" required value={added} onChange={e=>setAdded(e.target.value)}/><button type="submit" className="button">Log request</button></form>}
  </Section>}
  {!open&&<Empty text="This booking file takes no changes."/>}
 </div>
}
