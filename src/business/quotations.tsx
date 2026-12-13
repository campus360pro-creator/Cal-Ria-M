'use client'
import {Dropdown,DropdownTrigger,DropdownPopover,DropdownItem} from '@/components/base/dropdown/dropdown'
import {Button} from '@/components/base/buttons/button'
import {RiArrowRightLine} from '@remixicon/react'
import {useState} from 'react'
import Image from 'next/image'
import {ArrowLeft,ArrowRight,Check,ChevronRight,Copy,Download,ImagePlus,Mic,Plus,Printer,Send,Trash2} from 'lucide-react'
import {dateLabel,downloadCsv,owners,uid} from '../crm'
import {day} from '../operations-data'
import {Dialog} from '../records'
import {getPack} from './industry'
import {actor,blankLine,calculate,canApprove,createDraft,current,deliveryService,draftIssues,isUsablePrice,opsService,quoteAI,quoteService,statusOf,useBusiness} from './model'
import type {Quote,QuoteTemplate,QuoteDraft,QuoteLine,QuoteMode,QuotePackage} from './contracts'
import {costDraft,estate,reserve} from '../real-estate/model'
import {DocumentPreview,inr,PackageComparison} from './quote-document'
import {Empty,Feedback,Heading,navigate,Section,Tabs,useFeedback,useObjectURL,VoiceInput} from './ui'
import {PriceBooks,TemplateDesigner} from './quote-settings'
import {QuoteStart} from './quote-start'
import {QuoteInsights} from './quote-insights'

const states=['All quotations','Drafts','Pending approvals','Approved','Sent','Accepted','Rejected','Expired','Revision requested']
const stateLabel=(tab:string)=>tab==='Drafts'?'Draft':tab==='Pending approvals'?'Pending approval':tab
const matches=(q:Quote,tab:string)=>tab==='All quotations'||statusOf(q)===stateLabel(tab)
const mainViews=['Overview','All quotations','Drafts','Pending approvals','Accepted']
const formatDate=(value:string)=>value?dateLabel(value):'—'
const numberOrNull=(v:string)=>v===''?null:Number(v)

export function Quotations({route='',openLead}:{route?:string;openLead:(id:string)=>void}){
 const ctx=useBusiness(),{b,role,workspace}=ctx
 const [tab,setTab]=useState('Overview'),[search,setSearch]=useState(''),[creator,setCreator]=useState(''),[delivery,setDelivery]=useState(''),[selected,setSelected]=useState<string[]>([]),[saved,setSaved]=useState(false)
 const readOnly=role==='Viewer'
 const q=b.quotes.find(x=>x.id===route)
 if(route.startsWith('cost-')&&workspace.industry==='real'){
  const [lead,unit]=route.slice(5).split(':')
  try{return <QuoteComposer key={route} initialLead={lead} initialDraft={costDraft(estate(ctx.data),ctx.data,lead,unit)}/>}
  catch(error){return <Empty text={error instanceof Error?error.message:'Cost sheet unavailable'} action={()=>navigate('estate','match~'+lead)} label="Back to property matching"/>}
 }
 if(route==='new'||route.startsWith('new-'))return <QuoteStart key={route} initialLead={route.slice(4)}>{(lead,template)=><QuoteComposer key={route+lead} initialLead={lead} template={template}/>}</QuoteStart>
 if(route==='templates')return <TemplateDesigner/>
 if(route==='price-books')return <PriceBooks/>
 if(q)return <QuoteDetail key={q.id} quote={q} openLead={openLead}/>
 if(route&&!['approvals','drafts','accepted','all','sent','approved','rejected','expired','revisions','history'].includes(route))return <Empty text="Quotation unavailable in this workspace." action={()=>navigate('quotes')} label="Back to quotations"/>
 const linkedTab:Record<string,string>={approvals:'Pending approvals',drafts:'Drafts',accepted:'Accepted',all:'All quotations',sent:'Sent',approved:'Approved',rejected:'Rejected',expired:'Expired',revisions:'Revision requested',history:'Version history'}
 const visible=linkedTab[route]??tab
 const visibleRows=b.quotes.filter(q=>{
   const v=current(q),d=v.draft
   return (visible==='Overview'||visible==='Version history'||matches(q,visible))&&(!creator||q.actor===creator)&&(!delivery||(delivery==='Delivered')===!!q.deliveredVersion)&&[q.number,d.title,d.customer,q.industry].join(' ').toLowerCase().includes(search.trim().toLowerCase())
 })
 const exportRows=()=>downloadCsv('quotations.csv',[['Number','Title','Customer','Industry','Version','Amount INR','Status','Follow-up'],...visibleRows.filter(q=>!selected.length||selected.includes(q.id)).map(q=>{const v=current(q);return [q.number,v.draft.title,v.draft.customer,q.industry,v.number,calculate(v.draft,v.draft.packages[0]).total,statusOf(q),v.draft.followUp]})])
 function select(name:string){
  setSelected([])
  if(name==='Templates')navigate('quotes','templates')
  else if(name==='Price books')navigate('quotes','price-books')
  else {setTab(name);if(route)navigate('quotes',Object.keys(linkedTab).find(key=>linkedTab[key]===name)??'')}
 }
 return <div className="business-page">
  <Heading title="Quotations" description={`${workspace.name} · Draft, review and deliver customer proposals`} actions={<><button className="button" onClick={exportRows}><Download size={15}/> Export {selected.length?'selected':''}</button><button className="button primary" disabled={readOnly} onClick={()=>navigate('quotes','new')}><Plus size={17}/> Create quotation</button></>}/>
  <div className="quote-view-bar"><Tabs items={mainViews} active={visible} onSelect={select}/>
   <Dropdown><DropdownTrigger className="button" aria-label="More quotation views">{mainViews.includes(visible)?'More views':visible}</DropdownTrigger><DropdownPopover aria-label="More quotation views" variant="compact">
    {states.filter(state=>!mainViews.includes(state)).concat('Version history','Templates','Price books').map(view=><DropdownItem key={view} selected={visible===view} onSelect={()=>select(view)}>{view}</DropdownItem>)}
   </DropdownPopover></Dropdown>
  </div>
  {visible==='Overview'&&<QuoteInsights quotes={b.quotes}/>}
  {visible==='Version history'?<Section title="Version history"><ul className="business-timeline">{b.quotes.flatMap(q=>q.versions.map(v=>({q,v}))).sort((a,b)=>b.v.created.localeCompare(a.v.created)).map(({q,v})=><li key={q.id+v.number}><button className="text-link" onClick={()=>navigate('quotes',q.id)}>{q.number} · v{v.number}</button><span>{v.reason}</span><small>{v.actor} · {formatDate(v.created)}</small></li>)}</ul>{!b.quotes.length&&<Empty text="No recorded versions yet."/>}</Section>:<section className="panel business-table-panel">
   <div className="business-toolbar"><label className="inline-search"><input aria-label="Search quotations" placeholder="Search quotations…" value={search} onChange={e=>{setSearch(e.target.value);setSelected([])}}/></label><select aria-label="Filter quotation creator" value={creator} onChange={e=>{setCreator(e.target.value);setSelected([])}}><option value="">All creators</option>{[...new Set(b.quotes.map(q=>q.actor))].map(a=><option key={a}>{a}</option>)}</select><select aria-label="Filter quotation delivery" value={delivery} onChange={e=>{setDelivery(e.target.value);setSelected([])}}><option value="">All delivery states</option><option>Delivered</option><option>Undelivered</option></select><button className="button" onClick={()=>{localStorage.setItem('quote-view:'+workspace.id,JSON.stringify({search,creator,delivery}));setSaved(true)}}>{saved?'View saved':'Save view'}</button><button className="button" onClick={()=>{const values=JSON.parse(localStorage.getItem('quote-view:'+workspace.id)||'null') as {search:string;creator:string;delivery:string}|null;if(values){setSearch(values.search);setCreator(values.creator);setDelivery(values.delivery);setSelected([])}}}>Load saved view</button><span className="muted">{selected.length?selected.length+' selected':visibleRows.length+' quotations'}</span></div>
   {visibleRows.length?<div className="table-wrap"><table><thead><tr><th><input aria-label="Select all quotations" type="checkbox" checked={visibleRows.every(q=>selected.includes(q.id))} onChange={e=>setSelected(e.target.checked?visibleRows.map(q=>q.id):[])}/></th><th>Quotation</th><th>Customer</th><th>Lead</th><th>Industry</th><th>Created</th><th>Created by</th><th>Version</th><th>Amount</th><th>Workflow</th><th>Delivery</th><th>Response</th><th>Follow-up</th></tr></thead><tbody>{visibleRows.map(q=>{
    const v=current(q),d=v.draft
    return <tr key={q.id}><td><input type="checkbox" aria-label={'Select '+q.number} checked={selected.includes(q.id)} onChange={e=>setSelected(prev=>e.target.checked?[...prev,q.id]:prev.filter(id=>id!==q.id))}/></td><td><button className="business-record" onClick={()=>navigate('quotes',q.id)}><strong>{d.title}</strong><small>{q.number}</small></button></td><td>{d.customer||'—'}</td><td>{d.leadId?<button className="text-link" onClick={()=>openLead(d.leadId)}>View lead</button>:'—'}</td><td>{q.industry}</td><td>{formatDate(q.created)}</td><td>{q.actor}</td><td>v{v.number}</td><td>{inr(calculate(d,d.packages[0]).total)}</td><td><span className="badge">{statusOf(q)}</span></td><td>{q.deliveredVersion?(q.portalViewedAt?'Viewed · v':'Simulated · v')+q.deliveredVersion:'—'}</td><td>{q.deliveredVersion&&q.state!=='Sent'?q.state:'—'}</td><td>{formatDate(d.followUp)}</td></tr>
   })}</tbody></table></div>:<Empty text="No quotations match this view." action={!readOnly?()=>navigate('quotes','new'):undefined} label="Create quotation"/>}
  </section>}
 </div>
}

function QuoteComposer({initialLead,initialDraft,template,quote,close}:{initialLead?:string;initialDraft?:QuoteDraft;template?:QuoteTemplate;quote?:Quote;close?:()=>void}){
 const ctx=useBusiness(),{data,b,scope,workspace,notify,role}=ctx, feedback=useFeedback()
 const previous=quote?current(quote):undefined
 const original=data.leads.find(l=>l.id===initialLead)
 const qualification=b.qualifications.find(q=>q.leadId===initialLead)
 const [draft,setDraft]=useState<QuoteDraft>(()=>previous?structuredClone(previous.draft):initialDraft??{...createDraft(original,template??b.templates.find(t=>t.status==='Active')),requirements:qualification?Object.values(qualification.answers).filter(Boolean).join(' · '):''})
 const [mode,setMode]=useState<QuoteMode>('Text'),[editing,setEditing]=useState(!!previous||!!initialDraft),[input,setInput]=useState(''),[file,setFile]=useState<File>(),[sourceFile,setSourceFile]=useState(''),[active,setActive]=useState(0),[left,setLeft]=useState(()=>typeof window==='undefined'||window.innerWidth>640),[right,setRight]=useState(true),[reason,setReason]=useState(''),[modify,setModify]=useState(false),[insight,setInsight]=useState('')
 const preview=useObjectURL(mode==='Image'?file:undefined)
 const pkg=draft.packages[active]
 const issues=draftIssues(draft)
 const set=<K extends keyof QuoteDraft>(key:K,value:QuoteDraft[K])=>setDraft(d=>({...d,[key]:value}))
 const setPackage=(update:Partial<QuotePackage>)=>setDraft(d=>({...d,packages:d.packages.map((p,i)=>i===active?{...p,...update}:p)}))
 const setLine=(id:string,update:Partial<QuoteLine>)=>setPackage({lines:pkg.lines.map(l=>l.id===id?{...l,...update}:l)})
 const chooseLead=(id:string)=>setDraft(d=>({...d,leadId:id,customer:data.leads.find(l=>l.id===id)?.name??d.customer}))
 function pickFile(selected?:File){
  if(selected&&(!['image/jpeg','image/png','image/webp'].includes(selected.type)||selected.size>15*1024*1024)){feedback.setError('Choose a JPG, PNG or WebP image under 15 MB.');return}
  setFile(selected);feedback.setError('')
 }
 const save=(submit:boolean)=>feedback.run(async()=>{
   let q=await quoteService.save(scope,{id:quote?.id,expectedVersion:previous?.number,draft,reason:reason.trim()||(previous?'Revised quotation':'Created from '+mode.toLowerCase()+' input')})
   if(submit)q=await quoteService.transition(scope,{id:q.id,expectedVersion:current(q).number,action:'submit'})
   notify(submit?'Quotation sent for owner approval':'Quotation draft saved')
   if(close)close()
   navigate('quotes',q.id)
 })
 const generate=()=>feedback.run(async()=>{
  if(mode==='Manual'){setEditing(true);return}
  const result=await quoteAI.generate({scope,mode,description:input,draft:sourceFile?{...draft,notes:'Supporting attachment · '+sourceFile}:draft})
  setDraft(result.draft);setInsight(result.missing.join(' · '));setEditing(true)
 })
 const changeMode=(value:string)=>{setMode(value as QuoteMode);setInput('');setFile(undefined);feedback.setError('')}
 if(!editing)return <div className="business-page">
   <Heading title="Create quotation" description={`${getPack(workspace.industry).scope} · Choose how to capture the request`} actions={<button className="button" onClick={()=>navigate('quotes')}><ArrowLeft size={15}/> Quotations</button>}/>
   <div className="quote-intake"><Section title="Capture customer requirements" sub="Every input method opens the same structured editor."><Tabs items={['Text','Voice','Image','Manual']} active={mode} onSelect={changeMode}/><div className="business-form intake-content">
    <label>Related lead<select value={draft.leadId} onChange={e=>chooseLead(e.target.value)}><option value="">Select a lead or enter customer manually</option>{data.leads.map(l=><option value={l.id} key={l.id}>{l.name}</option>)}</select></label>
    {mode==='Text'&&<><label>Requirements<textarea rows={6} value={input} onChange={e=>setInput(e.target.value)} placeholder="Describe the scope. Use a new line for each item." /></label><span className="muted">Example: Site visit; Supply and installation; On-site handover.</span><div className="form-grid"><label>Supporting attachment<input type="file" onChange={e=>setSourceFile(e.target.files?.[0]?.name??'')}/></label><label>Reference previous quotation<select defaultValue="" onChange={e=>{const q=b.quotes.find(q=>q.id===e.target.value);if(q)setInput(current(q).draft.requirements||current(q).draft.packages[0].lines.map(l=>l.description).join('\n'))}}><option value="">No reference</option>{b.quotes.map(q=><option value={q.id} key={q.id}>{q.number} · {current(q).draft.title}</option>)}</select></label></div></>}
    {mode==='Voice'&&<VoiceInput value={input} onChange={setInput}/>}
    {mode==='Image'&&<><label className="quote-drop" onDragOver={e=>e.preventDefault()} onDrop={e=>{e.preventDefault();pickFile(e.dataTransfer.files[0])}}><ImagePlus size={20}/> Drop a photograph or choose a file<input type="file" accept="image/jpeg,image/png,image/webp" onChange={e=>pickFile(e.target.files?.[0])}/></label>{preview&&<><Image unoptimized width={420} height={180} className="quote-image" src={preview} alt="Uploaded quotation notes preview"/><button className="button" onClick={()=>setInput('Site measurement; Confirm material and finish; Installation scope')}>Load sample extraction</button></>}<label>Review extracted requirements<textarea rows={4} value={input} onChange={e=>setInput(e.target.value)}/></label><p className="muted">Demo extraction. Material, quantities, rates and taxes need confirmation.</p></>}
    {mode==='Manual'&&<p className="muted">Enter items and confirmed prices directly in the document editor.</p>}
    <Feedback {...feedback}/><Button trailingIcon={RiArrowRightLine} disabled={feedback.busy||role==='Viewer'||(mode!=='Manual'&&!input.trim())} onClick={()=>void generate()}>{mode==='Manual'?'Open quotation editor':'Generate simulated draft'}</Button>
   </div></Section><Section title="Preparation checklist"><ul className="business-checklist"><li><Check size={15}/> Confirm customer and scope</li><li><Check size={15}/> Verify rates, quantities and taxes</li><li><Check size={15}/> Obtain owner approval before delivery</li></ul></Section></div>
 </div>
 return <div className="business-page quote-editor">
  <Heading title={previous?'Revise quotation':draft.property?'Property cost sheet editor':'Quotation editor'} description={quote?`${quote.number} · Based on version ${previous?.number}`:'Build and verify the customer document'} actions={<><button className="button" onClick={()=>close?close():draft.property?navigate('estate','match~'+draft.leadId):setEditing(false)}><ArrowLeft size={15}/> Back</button><button className="button" onClick={()=>setLeft(!left)}>{left?'Hide':'Show'} context</button><button className="button" onClick={()=>setRight(!right)}>{right?'Hide':'Show'} preview</button><button className="button" disabled={feedback.busy||role==='Viewer'} onClick={()=>void save(false)}>Save draft</button><button className="button primary" disabled={feedback.busy||issues.length>0||role==='Viewer'} onClick={()=>void save(true)}>Request approval</button></>}/>
  <Feedback {...feedback}/>
  <div className="quote-editor-layout" data-context={left} data-preview={right}>
   {left&&<Section title="Customer context"><div className="business-form"><label>Related lead<select value={draft.leadId} onChange={e=>chooseLead(e.target.value)}><option value="">No linked lead</option>{data.leads.map(l=><option value={l.id} key={l.id}>{l.name}</option>)}</select></label><label>Customer name<input value={draft.customer} onChange={e=>set('customer',e.target.value)}/></label><label>Requirements<textarea rows={5} value={draft.requirements} onChange={e=>set('requirements',e.target.value)}/></label>{b.calls.filter(c=>c.leadId===draft.leadId).slice(0,2).map(c=><button key={c.id} className="text-link" onClick={()=>navigate('telecalling',c.id)}>Call · {c.language} <ArrowRight size={13}/></button>)}<button className="button" onClick={()=>setModify(!modify)}><Mic size={15}/> {modify?'Close voice notes':'Voice modification notes'}</button>{modify&&<><VoiceInput value={input} onChange={setInput}/><button className="button" onClick={()=>{if(input.trim())set('requirements',draft.requirements+'\n'+input.trim());setModify(false)}}>Apply transcript to context</button></>}</div></Section>}
   <Section title="Document and line items" sub={insight||'Approved book prices carry their source and version.'}>
    <div className="business-form">
     {draft.property&&<div className="business-warning"><strong>{draft.property.projectName} · {draft.property.unitName}</strong><p>{draft.property.area} {draft.property.measure} · Review price and applicable taxes before approval. The advance is the booking amount.</p></div>}
     <label>Quotation title<input value={draft.title} onChange={e=>set('title',e.target.value)}/></label>
     <div className="form-grid"><label>Document template<select value={draft.template.id} onChange={e=>{const t=b.templates.find(t=>t.id===e.target.value);if(t)setDraft(d=>({...d,template:{...t},terms:t.terms}))}}>{[draft.template,...b.templates.filter(t=>t.status==='Active'&&t.id!==draft.template.id)].map(t=><option key={t.id} value={t.id}>{t.name} · v{t.version}</option>)}</select></label><label>Valid through<input type="date" value={draft.validUntil} onChange={e=>set('validUntil',e.target.value)}/></label><label>Follow-up date<input type="date" value={draft.followUp} onChange={e=>set('followUp',e.target.value)}/></label><label>Package name<input value={pkg.name} onChange={e=>setPackage({name:e.target.value})}/></label></div>
     <div className="page-actions">{draft.packages.map((p,i)=><button key={p.id} className="button" aria-pressed={active===i} onClick={()=>setActive(i)}>{p.name||'Unnamed package'}</button>)}<button className="button" disabled={draft.packages.length>=3} onClick={()=>{const name=['Economy','Standard','Premium'].find(x=>!draft.packages.some(p=>p.name===x))??'Alternative';set('packages',[...draft.packages,{...structuredClone(pkg),id:uid(),name}]);setActive(draft.packages.length)}}><Copy size={14}/> Duplicate package</button>{draft.packages.length>1&&<button className="button danger" onClick={()=>{set('packages',draft.packages.filter(p=>p.id!==pkg.id));setActive(0)}}>Remove package</button>}</div>
     {draft.packages.length>1&&<details><summary>Compare packages</summary><PackageComparison draft={draft}/></details>}
     <label>Add approved price item<select value="" onChange={e=>{const p=b.prices.find(p=>p.id===e.target.value);if(p)setPackage({lines:[...pkg.lines.filter(l=>l.description.trim()||l.rate!==null),{...blankLine(),description:p.name,unit:p.unit,rate:p.rate,tax:p.tax,priceSource:p.source+' · v'+p.version,cost:p.cost}]})}}><option value="">Choose an active price</option>{b.prices.filter(isUsablePrice).map(p=><option key={p.id} value={p.id}>{p.name} · {inr(p.rate)}</option>)}</select></label>
     {pkg.lines.map((line,i)=><fieldset className="quote-line" key={line.id}><legend>Item {i+1}</legend><div className="quote-line-head"><label>Description<input aria-label={`Item ${i+1} description`} value={line.description} onChange={e=>setLine(line.id,{description:e.target.value})}/></label><button className="icon-button" aria-label={`Remove item ${i+1}`} disabled={pkg.lines.length===1} onClick={()=>setPackage({lines:pkg.lines.filter(l=>l.id!==line.id)})}><Trash2 size={16}/></button></div><div className="quote-line-grid">
      <label>Quantity<input aria-label={`Item ${i+1} quantity`} type="number" min="0.01" step="any" value={line.quantity} onChange={e=>setLine(line.id,{quantity:Number(e.target.value)})}/></label><label>Unit<input aria-label={`Item ${i+1} unit`} value={line.unit} onChange={e=>setLine(line.id,{unit:e.target.value})}/></label><label>Rate (INR)<input aria-label={`Item ${i+1} rate`} type="number" min="0" step="0.01" value={line.rate??''} onChange={e=>setLine(line.id,{rate:numberOrNull(e.target.value),priceSource:'Manual entry'})}/></label><label>Tax %<input aria-label={`Item ${i+1} tax`} type="number" min="0" max="100" step="0.01" value={line.tax??''} onChange={e=>setLine(line.id,{tax:numberOrNull(e.target.value),priceSource:'Manual entry'})}/></label><label>Discount %<input aria-label={`Item ${i+1} discount`} type="number" min="0" max="100" step="0.01" value={line.discount} onChange={e=>setLine(line.id,{discount:Number(e.target.value)})}/></label>
     </div><label>Material or labour specification<input value={line.specification} onChange={e=>setLine(line.id,{specification:e.target.value})}/></label><label><input type="checkbox" checked={line.optional} onChange={e=>setLine(line.id,{optional:e.target.checked})}/> Optional item</label><small className="muted">{line.priceSource}{line.cost!==undefined&&line.rate!==null&&line.rate<line.cost?' · Below cost':''}</small></fieldset>)}
     {draft.property&&<label>Add property charge<select value="" onChange={e=>{if(e.target.value)setPackage({lines:[...pkg.lines,{...blankLine(),description:e.target.value}]})}}><option value="">Select charge category</option>{['Parking charges','Amenities charges','Floor-rise charges','Maintenance charges','Other charges'].map(s=><option key={s}>{s}</option>)}</select></label>}
     <button className="button" onClick={()=>setPackage({lines:[...pkg.lines,blankLine()]})}><Plus size={15}/> Add line</button>
     <div className="form-grid"><label>Overall discount %<input type="number" min="0" max="100" value={draft.discount} onChange={e=>set('discount',Number(e.target.value))}/></label><label>Advance (INR)<input type="number" min="0" value={draft.advance} onChange={e=>set('advance',Number(e.target.value))}/></label><label><input type="checkbox" checked={draft.taxInclusive} onChange={e=>set('taxInclusive',e.target.checked)}/> Tax-inclusive rates</label><label><input type="checkbox" checked={draft.round} onChange={e=>set('round',e.target.checked)}/> Round to rupee</label></div>
     <label>Payment milestones<textarea rows={2} value={draft.milestones} onChange={e=>set('milestones',e.target.value)}/></label><label>Warranty<textarea rows={2} value={pkg.warranty} onChange={e=>setPackage({warranty:e.target.value})}/></label><label>Terms and conditions<textarea rows={3} value={draft.terms} onChange={e=>set('terms',e.target.value)}/></label><label>Notes<textarea rows={2} value={draft.notes} onChange={e=>set('notes',e.target.value)}/></label>{previous&&<label>Change summary<input value={reason} onChange={e=>setReason(e.target.value)}/></label>}
     {!!issues.length&&<div className="business-warning"><strong>Approval requires</strong><ul>{issues.map((issue,i)=><li key={i}>{issue}</li>)}</ul></div>}
     <div className="page-actions"><button className="button" disabled={feedback.busy||role==='Viewer'} onClick={()=>void save(false)}>Save draft</button><Button disabled={feedback.busy||!!issues.length||role==='Viewer'} onClick={()=>void save(true)}>Request approval</Button></div>
    </div>
   </Section>
   {right&&<aside className="quote-live"><DocumentPreview brand={workspace.org} number={quote?.number??'Draft'} draft={draft} pkg={pkg}/></aside>}
  </div>
 </div>
}

function QuoteDetail({quote,openLead}:{quote:Quote;openLead:(id:string)=>void}){
 const {scope,workspace,role,notify,b,data}=useBusiness(),feedback=useFeedback()
 const [editing,setEditing]=useState(false),[modal,setModal]=useState(''),[message,setMessage]=useState(''),[compare,setCompare]=useState(false),[comparison,setComparison]=useState<[number,number]>([Math.max(1,current(quote).number-1),current(quote).number]),[selected,setSelected]=useState(''),[voice,setVoice]=useState(false)
 const v=current(quote),d=v.draft
 const pkg=d.packages.find(p=>p.id===(selected||quote.responsePackage))??d.packages[0]
 const compareVersions=comparison.map(number=>quote.versions.find(v=>v.number===number)??quote.versions[0])
 const compareTotals=compareVersions.map(v=>calculate(v.draft,v.draft.packages[0]).total)
 const propertyReservation=d.property?estate(data).reservations.find(r=>r.quoteId===quote.id&&r.status!=='Cancelled'&&(r.status!=='Reserved'||r.expiry>=day())):undefined
 const pending=quote.state==='Pending approval',readOnly=role==='Viewer'
 const canEdit=['Draft','Approved','Revision requested','Rejected'].includes(quote.state)&&!readOnly
 const valid=!draftIssues(d).length
 const action=(id:string)=>feedback.run(async()=>{await quoteService.transition(scope,{id:quote.id,expectedVersion:v.number,action:id,note:message});setModal('');setMessage('');notify('Quotation workflow updated')})
 const portal=()=>feedback.run(async()=>{const link=await deliveryService.preview(scope,quote.id,v.number);window.location.assign('/quote/'+link.token)})
 if(editing)return <QuoteComposer key={v.number} quote={quote} close={()=>setEditing(false)}/>
 return <div className="business-page">
  <button className="text-link" onClick={()=>navigate('quotes')}><ArrowLeft size={15}/> All quotations</button>
  <Heading title={d.title||'Untitled quotation'} description={`${quote.number} · v${v.number} · ${d.customer||'Customer required'} · ${statusOf(quote)}`} actions={<>
   {canEdit&&<button className="button" onClick={()=>setEditing(true)}>{quote.state==='Draft'?'Edit draft':'Create revised draft'}</button>}
   {quote.state==='Draft'&&<button className="button primary" disabled={!valid||readOnly||feedback.busy} onClick={()=>void action('submit')}>Request approval</button>}
   {pending&&canApprove(role)&&<button className="button primary" onClick={()=>setModal('review')}>Review approval</button>}
   {quote.state==='Approved'&&<button className="button primary" disabled={!valid||readOnly} onClick={()=>setModal('delivery')}><Send size={15}/> Simulate delivery</button>}
   {quote.portalToken&&<button className="button" onClick={()=>void portal()}>Open customer portal <ArrowRight size={15}/></button>}
   {quote.state==='Accepted'&&d.property&&workspace.industry==='real'&&(propertyReservation?<button className="button" onClick={()=>navigate('estate','reservations~'+propertyReservation.id)}>Open property reservation</button>:<button className="button primary" disabled={readOnly} onClick={()=>setModal('reservation')}>Reserve property unit</button>)}
   {quote.state==='Accepted'&&!quote.projectId&&!d.property&&<button className="button primary" disabled={readOnly} onClick={()=>setModal('handover')}>Review operational handover</button>}
   {quote.projectId&&<button className="button" onClick={()=>navigate('projects',quote.projectId)}>Open project</button>}
   <button className="button" onClick={()=>window.print()}><Printer size={15}/> Print</button>
  </>}/>
  <Feedback {...feedback}/>
  <div className="quote-detail-layout"><DocumentPreview brand={workspace.org} number={quote.number} draft={d} pkg={pkg}/>
   <aside className="business-sidebar"><Section title="Quotation details"><div className="business-form"><strong>{inr(calculate(d,pkg).total)}</strong>{d.leadId&&<button className="text-link" onClick={()=>openLead(d.leadId)}>View customer lead <ArrowRight size={14}/></button>}<label>Package<select value={pkg.id} onChange={e=>setSelected(e.target.value)}>{d.packages.map(p=><option key={p.id} value={p.id}>{p.name}</option>)}</select></label><small className="muted">{d.template.name} · template v{d.template.version}</small>{!valid&&<ul className="business-warning">{draftIssues(d).map((i,index)=><li key={index}>{i}</li>)}</ul>}</div></Section>
   <Section title="Version history" actions={quote.versions.length>1&&<button className="button" onClick={()=>{if(!compare)setComparison([Math.max(1,v.number-1),v.number]);setCompare(!compare)}}>{compare?'Hide comparison':'Compare versions'}</button>}><ol className="business-timeline">{[...quote.versions].reverse().map(x=><li key={x.number}><strong>Version {x.number}</strong><span>{x.reason}</span><small>{x.actor} · {formatDate(x.created)}</small></li>)}</ol></Section>
   <Section title="Approval and delivery history">{quote.events.length?<ul className="business-timeline">{[...quote.events].reverse().map((e,i)=><li key={i}><strong>{e.message}</strong><span>{e.actor} · v{e.version}</span><small>{formatDate(e.date)}</small></li>)}</ul>:<Empty text="No recorded workflow actions."/>}</Section></aside>
  </div>
  {d.packages.length>1&&<Section title="Package comparison"><PackageComparison draft={d}/></Section>}
  {compare&&<Section title="Version comparison" sub="Choose two saved document versions. Pricing is recalculated from each snapshot."><div className="business-form"><div className="form-grid">{comparison.map((number,i)=><label key={i}>{i===0?'Previous version':'Revised version'}<select value={number} onChange={e=>setComparison(c=>i===0?[Number(e.target.value),c[1]]:[c[0],Number(e.target.value)])}>{quote.versions.map(v=><option value={v.number} key={v.number}>Version {v.number} · {v.reason}</option>)}</select></label>)}</div><p className="muted">Total change · {inr(compareTotals[1]-compareTotals[0])} · Overall discount {compareVersions[0].draft.discount}% → {compareVersions[1].draft.discount}%</p><div className="quote-compare">{compareVersions.map((ver,i)=><section key={i}><h3>Version {ver.number}</h3><DocumentPreview brand={workspace.org} number={quote.number+' · v'+ver.number} draft={ver.draft} pkg={ver.draft.packages[0]}/></section>)}</div></div></Section>}
  {modal==='review'&&<Dialog title="Owner approval" onClose={()=>setModal('')}><div className="dialog-form"><div className="business-review"><strong>{d.customer} · {inr(calculate(d,pkg).total)}</strong><span>Version {v.number} · {d.discount}% overall discount</span><span>{d.packages.some(p=>p.lines.some(l=>l.cost!==undefined&&l.rate!==null&&l.rate<l.cost))?'Margin warning: a line is below cost.':'No known below-cost lines.'}</span><span>{v.reason}</span><p className="muted">Owner WhatsApp preview: Review {quote.number} for {d.customer}. Approval applies to v{v.number}.</p></div><label>Modification or decision notes<textarea value={message} onChange={e=>setMessage(e.target.value)} rows={3}/></label><button className="button" onClick={()=>setVoice(!voice)}><Mic size={15}/> {voice?'Close voice input':'Voice modification request'}</button>{voice&&<VoiceInput value={message} onChange={setMessage}/>}<Feedback {...feedback}/><div className="page-actions"><button className="button" onClick={()=>setModal('')}>Save for later</button><button className="button" disabled={feedback.busy} onClick={()=>void action('revise')}>Request modification</button><button className="button" disabled={feedback.busy} onClick={()=>void feedback.run(async()=>{await quoteService.transition(scope,{id:quote.id,expectedVersion:v.number,action:'revise',note:'Owner opened a manual revision'});setModal('');setEditing(true)})}>Edit manually</button><button className="button danger" disabled={feedback.busy} onClick={()=>void action('reject')}>Reject</button><button className="button primary" disabled={feedback.busy||!valid} onClick={()=>void action('approve')}>Approve quotation</button></div></div></Dialog>}
  {modal==='delivery'&&<Dialog title="Simulate customer delivery" onClose={()=>setModal('')}><div className="dialog-form"><p>Create a local demo portal for approved version {v.number} of {quote.number}. No email or WhatsApp message is sent.</p><Feedback {...feedback}/><div className="dialog-actions"><button className="button primary" disabled={feedback.busy} onClick={()=>void action('deliver')}>Confirm simulated delivery</button></div></div></Dialog>}
  {modal==='reservation'&&<Dialog title="Reserve property unit" onClose={()=>setModal('')}><form className="dialog-form" onSubmit={e=>{e.preventDefault();const input=new FormData(e.currentTarget);void feedback.run(()=>{const record=reserve(scope,quote.id,String(input.get('expiry')));notify('Unit reserved and inventory updated');navigate('estate','reservations~'+record.id)})}}><p>{d.property?.projectName} · {d.property?.unitName} · {d.customer}</p><label>Reservation expiry<input name="expiry" type="date" min={day()} defaultValue={day(7)} required/></label><Feedback {...feedback}/><button className="button primary" disabled={feedback.busy}>Confirm reservation</button></form></Dialog>}
  {modal==='handover'&&<Dialog title="Operational handover" onClose={()=>setModal('')}><form className="dialog-form" onSubmit={e=>{e.preventDefault();const f=new FormData(e.currentTarget);void feedback.run(async()=>{const p=await opsService.handover(scope,quote.id,{title:String(f.get('title')),owner:String(f.get('owner')),deadline:String(f.get('deadline')),milestones:String(f.get('milestones')),documents:String(f.get('documents'))});notify('Project and related tasks created');navigate('projects',p.id)})}}><p>{d.customer} · {quote.number} · {pkg.name} · {inr(calculate(d,pkg).total)}</p><label>Project or job name<input name="title" defaultValue={getPack(workspace.industry).handover+' · '+d.customer} required/></label><div className="form-grid"><label>Responsible employee<select name="owner" defaultValue={actor}>{owners.map(owner=><option key={owner}>{owner}</option>)}</select></label><label>Project deadline<input name="deadline" type="date" min={day()} defaultValue={day(14)} required/></label></div><label>Milestones and reminders<textarea name="milestones" defaultValue={d.milestones||'Confirm scope and delivery date; review payment milestones'}/></label><label>Required documents<input name="documents" defaultValue="Accepted quotation; confirmed scope"/></label><p className="muted">Creates the operational record, a delivery task and a payment reminder. {b.projects.length} projects currently in this workspace.</p><Feedback {...feedback}/><button className="button primary" disabled={feedback.busy}>Create operational record</button></form></Dialog>}
 </div>
}
