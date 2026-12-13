'use client'
import {Dropdown,DropdownTrigger,DropdownPopover,DropdownItem} from '@/components/base/dropdown/dropdown'
import {Switch} from '@/components/base/switch/switch'
import {Chip,type ChipColor} from '@/components/base/badges/chip'
import {Button} from '@/components/base/buttons/button'
import {useEffect,useRef,useState} from 'react'
import {ArrowLeft,ArrowRight,Copy,Download,Mic,Plus,Send} from 'lucide-react'
import {dateLabel,downloadCsv,owners,uid} from '../crm'
import {day} from '../operations-data'
import {Dialog} from '../records'
import {getPack} from './industry'
import {actor,blankLine,calculate,canApprove,createDraft,current,deliveryService,draftIssues,isUsablePrice,opsService,quoteService,statusOf,useBusiness,saveQuoteDefaults,manageQuotation,canArchiveQuotation,canDeleteQuotation,isEditableQuotation,canReviewQuotation,saveApprovalRules,hasBelowCost} from './model'
import type {Quote,QuoteTemplate,QuoteDraft,QuoteLine,QuotePackage} from './contracts'
import {costDraft,estate,reserve} from '../real-estate/model'
import {DocumentPreview,inr,PackageComparison} from './quote-document'
import {Empty,Feedback,Heading,navigate,Section,Tabs,useFeedback,VoiceInput} from './ui'
import {PriceBooks,TemplateDesigner} from './quote-settings'
import {brandedTemplate,templateChoices,type Brand} from './quote-templates'
import {Input} from '@/components/base/input/input'
import {Select,SelectItem} from '@/components/base/select/select'
import {FileUpload} from '@/components/base/file-upload/file-upload'
import {RiAddLine,RiArrowLeftLine,RiDeleteBinLine} from '@remixicon/react'
import {Drawer,DrawerBody,DrawerHeader} from '@/components/base/drawer/drawer'
import {CommandPalette,CommandPaletteItem,CommandPaletteSection} from '@/components/base/command-palette/command-palette'
import {QuoteCapture} from './quote-capture'
import {simulatedQuoteAssistant,type QuoteProposal} from './quote-assistant'
import {useQuoteDraft} from './quote-draft-session'
import {QuoteExport} from './quote-export'
import {QuoteInsights} from './quote-insights'

const states=['All quotations','Drafts','Pending approvals','Approved','Sent','Accepted','Rejected','Expired','Revision requested']
const stateLabel=(tab:string)=>tab==='Drafts'?'Draft':tab==='Pending approvals'?'Pending approval':tab
const matches=(q:Quote,tab:string)=>tab==='All quotations'||(tab==='Viewed'?!!q.portalViewedAt:statusOf(q)===stateLabel(tab))
const mainViews=['Recent','All quotations','Drafts','Pending approvals','Sent','Viewed','Accepted']
const stateColors:Record<string,ChipColor>={'Pending approval':'yellow',Approved:'blue',Sent:'cyan',Accepted:'lime',Rejected:'rose',Expired:'orange','Revision requested':'purple'}
const formatDate=(value:string)=>value?dateLabel(value):'—'
const numberOrNull=(v:string)=>v===''?null:Number(v)

export function Quotations({route='',openLead}:{route?:string;openLead:(id:string)=>void}){
 const ctx=useBusiness(),{b,role,workspace,scope,notify}=ctx
 const [tab,setTab]=useState('Recent'),[search,setSearch]=useState(''),[creator,setCreator]=useState(''),[delivery,setDelivery]=useState(''),[selected,setSelected]=useState<string[]>([]),[saved,setSaved]=useState(false)
 const [seed,setSeed]=useState<{text:string;files:File[]}>({text:'',files:[]})
 const [prompt,setPrompt]=useState('')
 const [deleteId,setDeleteId]=useState('')
 const [rulesOpen,setRulesOpen]=useState(false)
 const [threshold,setThreshold]=useState(String(b.approvalRules?.ownerAbove??0))
 const [explain,setExplain]=useState(!!b.approvalRules?.explainBelowCost)
 const feedback=useFeedback()
 const readOnly=role==='Viewer'
 const q=b.quotes.find(x=>x.id===route)
 if(route.startsWith('cost-')&&workspace.industry==='real'){
  const [lead,unit]=route.slice(5).split(':')
  try{return <QuoteComposer key={route} initialLead={lead} initialDraft={costDraft(estate(ctx.data),ctx.data,lead,unit)}/>}
  catch(error){return <Empty text={error instanceof Error?error.message:'Cost sheet unavailable'} action={()=>navigate('estate','match~'+lead)} label="Back to property matching"/>}
 }
 if(route==='new'||route.startsWith('new-')||route==='manual'||route==='template-gallery'||route==='opportunity'){
  if(readOnly)return <Empty text="Your workspace access is read-only."/>
  return <QuoteComposer key={workspace.id+route} initialLead={route.startsWith('new-')?route.slice(4):undefined} seed={route==='new'?seed:undefined} onSeedUsed={()=>setSeed({text:'',files:[]})} entry={route==='manual'?'edit':route==='template-gallery'?'template':route==='opportunity'?'opportunity':'assistant'}/>
 }
 if(route==='templates')return <TemplateDesigner/>
 if(route==='price-books')return <PriceBooks/>
 if(route.startsWith('edit-')){
  const target=b.quotes.find(item=>item.id===route.slice(5))
  if(target&&!readOnly&&isEditableQuotation(target))return <QuoteComposer key={target.id} quote={target} entry="edit"/>
 }
 if(q)return <QuoteDetail key={q.id} quote={q} openLead={openLead}/>
 if(route&&!['approvals','drafts','accepted','all','sent','approved','rejected','expired','revisions','history','viewed','reports','archived'].includes(route))return <Empty text="Quotation unavailable in this workspace." action={()=>navigate('quotes')} label="Back to quotations"/>
 const linkedTab:Record<string,string>={approvals:'Pending approvals',drafts:'Drafts',accepted:'Accepted',all:'All quotations',sent:'Sent',approved:'Approved',rejected:'Rejected',expired:'Expired',revisions:'Revision requested',history:'Version history',reports:'Reports',archived:'Archived',viewed:'Viewed'}
 const visible=linkedTab[route]??tab
 const visibleRows=b.quotes.filter(q=>{
   const v=current(q),d=v.draft
   return (visible==='Archived'?!!q.archivedAt:!q.archivedAt&&(visible==='Recent'||visible==='Reports'||visible==='Version history'||matches(q,visible)))&&(!creator||q.actor===creator)&&(!delivery||(delivery==='Delivered')===!!q.deliveredVersion)&&[q.number,d.title,d.customer,q.industry].join(' ').toLowerCase().includes(search.trim().toLowerCase())
 })
 const rows=visible==='Recent'?[...visibleRows].sort((a,b)=>current(b).created.localeCompare(current(a).created)).slice(0,8):visibleRows
 const manage=(quote:Quote,action:'archive'|'restore'|'delete'|'duplicate')=>feedback.run(async()=>{
  const changed=manageQuotation(scope,quote.id,current(quote).number,action)
  notify(action==='duplicate'?'Quotation duplicated':action==='archive'?'Quotation archived':action==='restore'?'Quotation restored':'Draft deleted')
  if(action==='duplicate'&&changed)navigate('quotes',changed.id)
 })
 const exportRows=()=>downloadCsv('quotations.csv',[['Number','Title','Customer','Industry','Version','Amount INR','Status','Follow-up'],...visibleRows.filter(q=>!selected.length||selected.includes(q.id)).map(q=>{const v=current(q);return [q.number,v.draft.title,v.draft.customer,q.industry,v.number,calculate(v.draft,v.draft.packages[0]).total,statusOf(q),v.draft.followUp]})])
 function select(name:string){
  setSelected([])
  if(name==='Templates')navigate('quotes','templates')
  else if(name==='Price books')navigate('quotes','price-books')
  else if(name==='Reports'||name==='Archived')navigate('quotes',name.toLowerCase())
  else {setTab(name);if(route)navigate('quotes',Object.keys(linkedTab).find(key=>linkedTab[key]===name)??'')}
 }
 return <div className="business-page">
  <Heading title="Quotations" description={`${workspace.name} · Draft, review and deliver customer proposals`} actions={<><button className="button" onClick={exportRows}><Download size={15}/> Export {selected.length?'selected':''}</button><button className="button primary" disabled={readOnly} onClick={()=>{setSeed({text:'',files:[]});navigate('quotes','new')}}><Plus size={17}/> Create quotation</button></>}/>
  <Feedback {...feedback}/>
  {visible==='Recent'&&!readOnly&&<section className="quote-home-capture flex flex-col gap-4 rounded-3xl bg-background-secondary-default p-5" aria-labelledby="quote-home-create">
   <h2 className="text-title-2-medium text-text-primary" id="quote-home-create">What are we quoting today?</h2>
   <QuoteCapture value={prompt} onChange={setPrompt} onSubmit={files=>{setSeed({text:prompt,files});setPrompt('');navigate('quotes','new')}}/>
   <div className="flex flex-wrap gap-2">
    <Button variant="secondary" onClick={()=>navigate('quotes','manual')}>Start from scratch</Button>
    <Button variant="secondary" onClick={()=>navigate('quotes','template-gallery')}>Use a template</Button>
    <Button variant="secondary" onClick={()=>navigate('quotes','opportunity')}>Create from a CRM opportunity</Button>
   </div>
  </section>}
  {visible==='Recent'&&<div className="flex flex-wrap gap-3">{['Draft','Pending approval','Sent','Accepted'].map(status=><div className="rounded-xl border border-border-button-default px-4 py-2" key={status}><span className="text-body-2-regular text-text-secondary">{status} </span><strong className="text-body-medium">{b.quotes.filter(q=>!q.archivedAt&&statusOf(q)===status).length}</strong></div>)}</div>}
  <div className="quote-view-bar"><Tabs items={mainViews} active={visible} onSelect={select}/>
   <Dropdown><DropdownTrigger className="button" aria-label="More quotation views">{mainViews.includes(visible)?'More views':visible}</DropdownTrigger><DropdownPopover aria-label="More quotation views" variant="compact">
    {states.filter(state=>!mainViews.includes(state)).concat('Reports','Archived','Version history','Templates','Price books').map(view=><DropdownItem key={view} selected={visible===view} onSelect={()=>select(view)}>{view}</DropdownItem>)}
    {canApprove(role)&&<DropdownItem onSelect={()=>setRulesOpen(true)}>Approval rules</DropdownItem>}
   </DropdownPopover></Dropdown>
  </div>
  {visible==='Reports'&&<QuoteInsights quotes={b.quotes.filter(q=>!q.archivedAt)}/>}
  {visible==='Version history'?<Section title="Version history"><ul className="business-timeline">{b.quotes.flatMap(q=>q.versions.map(v=>({q,v}))).sort((a,b)=>b.v.created.localeCompare(a.v.created)).map(({q,v})=><li key={q.id+v.number}><button className="text-link" onClick={()=>navigate('quotes',q.id)}>{q.number} · v{v.number}</button><span>{v.reason}</span><small>{v.actor} · {formatDate(v.created)}</small></li>)}</ul>{!b.quotes.length&&<Empty text="No recorded versions yet."/>}</Section>:<section className="panel business-table-panel">
   <div className="business-toolbar"><label className="inline-search"><input aria-label="Search quotations" placeholder="Search quotations…" value={search} onChange={e=>{setSearch(e.target.value);setSelected([])}}/></label><select aria-label="Filter quotation creator" value={creator} onChange={e=>{setCreator(e.target.value);setSelected([])}}><option value="">All creators</option>{[...new Set(b.quotes.map(q=>q.actor))].map(a=><option key={a}>{a}</option>)}</select><select aria-label="Filter quotation delivery" value={delivery} onChange={e=>{setDelivery(e.target.value);setSelected([])}}><option value="">All delivery states</option><option>Delivered</option><option>Undelivered</option></select><button className="button" onClick={()=>{localStorage.setItem('quote-view:'+workspace.id,JSON.stringify({search,creator,delivery}));setSaved(true)}}>{saved?'View saved':'Save view'}</button><button className="button" onClick={()=>{const values=JSON.parse(localStorage.getItem('quote-view:'+workspace.id)||'null') as {search:string;creator:string;delivery:string}|null;if(values){setSearch(values.search);setCreator(values.creator);setDelivery(values.delivery);setSelected([])}}}>Load saved view</button><span className="muted">{selected.length?selected.length+' selected':visibleRows.length+' quotations'}</span></div>
   {rows.length?<div className="table-wrap"><table><thead><tr><th><input aria-label="Select all quotations" type="checkbox" checked={rows.every(q=>selected.includes(q.id))} onChange={e=>setSelected(e.target.checked?rows.map(q=>q.id):[])}/></th><th>Quotation</th><th>Customer</th><th>Amount</th><th>Status</th><th>Next step</th><th><span className="sr-only">Actions</span></th></tr></thead><tbody>{rows.map(q=>{
    const v=current(q),d=v.draft
    return <tr key={q.id}><td><input type="checkbox" aria-label={'Select '+q.number} checked={selected.includes(q.id)} onChange={e=>setSelected(prev=>e.target.checked?[...prev,q.id]:prev.filter(id=>id!==q.id))}/></td><td><button className="business-record" onClick={()=>navigate('quotes',q.id)}><strong>{d.title}</strong><small>{q.number}</small></button></td><td>{d.customer||'—'}</td><td>{inr(calculate(d,d.packages[0]).total)}</td><td><Chip color={q.archivedAt?'neutral':stateColors[statusOf(q)]??'neutral'}>{q.archivedAt?'Archived':statusOf(q)==='Sent'?'Sent (simulation)':statusOf(q)}</Chip></td><td><button className="text-link" aria-label={quoteNextStep(q,role)+' '+q.number} onClick={()=>navigate('quotes',q.id)}>{quoteNextStep(q,role)}</button>{q.state==='Sent'&&d.followUp&&<div className="muted">{formatDate(d.followUp)}</div>}</td><td><Dropdown><DropdownTrigger aria-label={'Actions for '+q.number} className="button">Actions</DropdownTrigger><DropdownPopover aria-label={'Actions for '+q.number}>
     <DropdownItem onSelect={()=>navigate('quotes',q.id)}>Preview</DropdownItem>
     {!readOnly&&!q.archivedAt&&isEditableQuotation(q)&&<DropdownItem onSelect={()=>navigate('quotes','edit-'+q.id)}>Edit draft</DropdownItem>}
     {!readOnly&&<DropdownItem onSelect={()=>void manage(q,'duplicate')}>Duplicate</DropdownItem>}
     {!readOnly&&canArchiveQuotation(q)&&<DropdownItem onSelect={()=>void manage(q,q.archivedAt?'restore':'archive')}>{q.archivedAt?'Restore':'Archive'}</DropdownItem>}
     {!readOnly&&canDeleteQuotation(q)&&<DropdownItem onSelect={()=>setDeleteId(q.id)}>Delete draft</DropdownItem>}
    </DropdownPopover></Dropdown></td></tr>
   })}</tbody></table></div>:<Empty text="No quotations match this view." action={!readOnly?()=>navigate('quotes','new'):undefined} label="Create quotation"/>}
  </section>}
  {rulesOpen&&<Drawer isOpen onOpenChange={setRulesOpen} aria-label="Approval rules">
   <DrawerHeader title="Approval rules"/>
   <DrawerBody><div className="flex flex-col gap-4">
    <Input label="Require owner review at or above (INR)" value={threshold} onChange={setThreshold} hint="Enter zero to allow standard administrator approval."/>
    <Switch isSelected={explain} onChange={setExplain}>Require a reason for below-cost pricing</Switch>
    <Feedback {...feedback}/>
    <Button disabled={feedback.busy||!threshold.trim()} onClick={()=>void feedback.run(()=>{
     saveApprovalRules(scope,{ownerAbove:Number(threshold),explainBelowCost:explain})
     setRulesOpen(false);notify('Approval rules saved')
    })}>Save approval rules</Button>
   </div></DrawerBody>
  </Drawer>}
  {deleteId&&<Dialog title="Permanently delete draft?" onClose={()=>setDeleteId('')}><p>This removes the archived draft and its version history.</p><div className="page-actions"><Button variant="secondary" onClick={()=>setDeleteId('')}>Cancel</Button><Button onClick={()=>{const target=b.quotes.find(item=>item.id===deleteId);setDeleteId('');if(target)void manage(target,'delete')}}>Delete draft</Button></div></Dialog>}
 </div>
}

function quoteNextStep(quote:Quote,role:string){
 if(role==='Viewer'||quote.archivedAt)return 'View quotation'
 switch(statusOf(quote)){
  case 'Draft':return 'Continue draft'
  case 'Pending approval':return canApprove(role)?'Review approval':'View approval status'
  case 'Approved':return 'Open to send'
  case 'Sent':return 'Open for follow-up'
  case 'Revision requested':return 'Review feedback'
  default:return 'View quotation'
 }
}

function QuoteComposer({initialLead,initialDraft,quote,close,seed,entry,onSeedUsed}:{initialLead?:string;initialDraft?:QuoteDraft;quote?:Quote;close?:()=>void;seed?:{text:string;files:File[]};onSeedUsed?:()=>void;entry?:'assistant'|'edit'|'template'|'opportunity'}){
 const ctx=useBusiness(),{data,b,scope,workspace,notify,role}=ctx, feedback=useFeedback()
 const previous=quote?current(quote):undefined
 const original=data.leads.find(l=>l.id===initialLead)
 const qualification=b.qualifications.find(q=>q.leadId===initialLead)
 const defaults=b.quoteDefaults
 const [templateId,setTemplateId]=useState(()=>defaults?.templateId??'starter-professional')
 const [brand,setBrand]=useState<Brand>(()=>defaults?.brand??{name:workspace.org})
 const templateFor=(id:string,branding:Brand):QuoteTemplate=>{
  const existing=b.templates.find(t=>t.id===id&&t.status==='Active')
  return existing?{...existing,businessName:branding.name,businessContact:branding.contact??existing.businessContact,logoData:branding.logoData??existing.logoData,logoName:branding.logoName??existing.logoName}:brandedTemplate(id.replace(/^starter-/,''),branding)
 }
 const readOnly=role==='Viewer'
 const session=useQuoteDraft('quotation-recovery:'+JSON.stringify([scope.workspaceId,quote?.id,previous?.number,initialLead,initialDraft?.property?.unitId]),()=>previous?structuredClone(previous.draft):initialDraft??{...createDraft(original,templateFor(templateId,brand)),title:original?'Quotation for '+original.name:'Quotation',requirements:qualification?Object.values(qualification.answers).filter(Boolean).join(' · '):''},readOnly)
 const {draft,update:setDraft}=session
 const isNew=!previous&&!initialDraft
 const applyTemplate=(id:string,branding:Brand,replaceTerms:boolean)=>{
  const template=templateFor(id,branding)
  setDraft(d=>({...d,template,terms:replaceTerms?template.terms:d.terms}))
 }
 const saveDefaults=()=>feedback.run(async()=>{
  saveQuoteDefaults(scope,{templateId,brand:{...brand,name:brand.name.trim()}})
  notify('Quotation defaults saved for this workspace')
 })
 const [active,setActive]=useState(0),[reason,setReason]=useState('')
 const [panel,setPanel]=useState<'edit'|'template'|'review'|null>(()=>entry==='template'?'template':entry==='edit'||!!initialDraft||!!previous?'edit':null)
 const [mobile,setMobile]=useState('Assistant')
 const [picker,setPicker]=useState<'customer'|'price'|null>(entry==='opportunity'?'customer':null)
 const [input,setInput]=useState(seed?.text??'')
 const [files,setFiles]=useState<File[]>(seed?.files??[])
 const [proposal,setProposal]=useState<QuoteProposal|null>(null)
 const [conversation,setConversation]=useState<{request:string;changes:string[]}[]>([])
 const [savedQuote,setSavedQuote]=useState<{id:string;version:number}>()
 const submittedSeed=useRef(false)
 const activePackage=Math.min(active,draft.packages.length-1)
 const pkg=draft.packages[activePackage]
 const issues=draftIssues(draft)
 const set=<K extends keyof QuoteDraft>(key:K,value:QuoteDraft[K])=>setDraft(d=>({...d,[key]:value}),true)
 const setPackage=(update:Partial<QuotePackage>)=>setDraft(d=>({...d,packages:d.packages.map((p,i)=>i===activePackage?{...p,...update}:p)}))
 const setLine=(id:string,update:Partial<QuoteLine>)=>setPackage({lines:pkg.lines.map(l=>l.id===id?{...l,...update}:l)})
 const chooseLead=(id:string)=>{
  const lead=data.leads.find(l=>l.id===id)
  const answers=b.qualifications.find(q=>q.leadId===id)?.answers
  setDraft(d=>({...d,leadId:id,customer:lead?.name??'',title:d.title==='Quotation'||d.title==='Quotation for '+d.customer?(lead?'Quotation for '+lead.name:'Quotation'):d.title,requirements:!d.requirements&&answers?Object.values(answers).filter(Boolean).join(' · '):d.requirements}))
 }
 const save=(submit:boolean)=>feedback.run(async()=>{
  let q=await quoteService.save(scope,{id:savedQuote?.id??quote?.id,expectedVersion:savedQuote?.version??previous?.number,draft,reason:reason.trim()||(previous?'Revised quotation':'Created quotation')})
  setSavedQuote({id:q.id,version:current(q).number})
  if(submit)q=await quoteService.transition(scope,{id:q.id,expectedVersion:current(q).number,action:'submit'})
  session.clear()
  notify(submit?'Quotation sent for owner approval':'Quotation draft saved')
  if(close)close()
  navigate('quotes',q.id)
 })
 const availableTemplates=[
  ...templateChoices.map(item=>templateFor('starter-'+item.id,brand)),
  ...b.templates.filter(item=>item.status==='Active').map(item=>templateFor(item.id,brand))
 ]
 const propose=(attachments:File[],instructions=input)=>feedback.run(async()=>{
  const result=await simulatedQuoteAssistant.propose({instructions,attachments,draft,packageIndex:activePackage,prices:b.prices,templates:availableTemplates})
  setProposal(result)
 })
 useEffect(()=>{
  if(session.ready&&seed?.text&&!submittedSeed.current){
   submittedSeed.current=true
   void propose(seed.files,seed.text)
   onSeedUsed?.()
  }
 })
 function applyProposal(){
  if(!proposal)return
  setDraft(proposal.draft)
  setTemplateId(proposal.draft.template.id)
  setConversation([...conversation,{request:input,changes:proposal.changes}])
  setProposal(null)
  setInput('')
 }
 function addApprovedPrice(id:string){
  const price=b.prices.find(item=>item.id===id&&isUsablePrice(item))
  if(price)setPackage({lines:[...pkg.lines.filter(item=>item.description.trim()||item.rate!==null),{...blankLine(),description:price.name,unit:price.unit,rate:price.rate,tax:price.tax,priceSource:price.source+' · v'+price.version,cost:price.cost}]})
 }
 const assistant=<section aria-labelledby="quote-assistant-heading" className="flex min-w-0 flex-col gap-4">
   <h2 id="quote-assistant-heading" className="text-title-3-semibold text-text-primary">Quotation assistant</h2>
   {draft.customer?<p className="text-body-regular text-text-secondary">Prepared for {draft.customer}</p>:<Button variant="secondary" disabled={readOnly||!!proposal} onClick={()=>setPicker('customer')}>Choose a CRM customer</Button>}
   <div aria-live="polite" className="flex flex-col gap-3">{conversation.map((turn,index)=><article key={index} className="rounded-xl bg-background-secondary-default p-3">
    <p className="whitespace-pre-wrap text-body-medium">{turn.request}</p>
    <ul className="mt-2 list-disc ps-5 text-body-2-regular text-text-secondary">{turn.changes.map((change,i)=><li key={i}>{change}</li>)}</ul>
   </article>)}</div>
   {!readOnly&&<QuoteCapture label="Instructions or customer message" value={input} onChange={setInput} initialAttachments={files} onAttachmentsChange={setFiles} onSubmit={attachments=>void propose(attachments)} busy={feedback.busy||!!proposal}/>}
   {proposal&&<section className="flex flex-col gap-3 rounded-3xl border border-border-button-default p-4" aria-label="Proposed quotation changes">
    <h3 className="text-headline-medium">Review proposed changes</h3>
    <ul className="list-disc ps-5 text-body-regular">{proposal.changes.map((change,index)=><li key={index}>{change}</li>)}</ul>
    <p className="text-body-medium">Total {inr(calculate(draft,pkg).total)} → {inr(calculate(proposal.draft,proposal.draft.packages[activePackage]).total)}</p>
    <div className="flex flex-wrap gap-2"><Button onClick={applyProposal}>Apply changes</Button><Button variant="secondary" onClick={()=>setProposal(null)}>Discard proposal</Button></div>
   </section>}
   <div className="flex flex-wrap gap-2">{draft.customer&&<Button variant="secondary" disabled={readOnly||!!proposal} onClick={()=>setPicker('customer')}>Change customer</Button>}<Button variant="secondary" disabled={readOnly||!!proposal} onClick={()=>setPanel('edit')}>Edit document</Button><Button variant="secondary" disabled={readOnly||!!proposal} onClick={()=>setPicker('price')}>Add from price book</Button></div>
   {!!issues.length&&<section className="rounded-xl bg-background-secondary-default p-4">
    <h3 className="text-headline-medium">What still needs confirmation?</h3>
    <ul className="mt-2 list-disc ps-5 text-body-2-regular">{issues.map((issue,i)=><li key={i}>{issue}</li>)}</ul>
   </section>}
  </section>
 return <div className="business-page quote-editor">
  <Heading title={previous?'Revise quotation':draft.property?'Property cost sheet editor':'What are we quoting today?'} description={session.status} actions={<>
   <Button variant="secondary" leadingIcon={RiArrowLeftLine} onClick={()=>close?close():draft.property?navigate('estate','match~'+draft.leadId):navigate('quotes')}>Back</Button>
   <Button variant="secondary" disabled={!session.canUndo||!!proposal} onClick={()=>session.step('undo')}>Undo</Button>
   <Button variant="secondary" disabled={!session.canRedo||!!proposal} onClick={()=>session.step('redo')}>Redo</Button>
   <Button variant="secondary" disabled={readOnly||!!proposal} onClick={()=>setPanel('template')}>Templates</Button>
   <Button variant="secondary" disabled={feedback.busy||readOnly||!!proposal} onClick={()=>void save(false)}>Save draft</Button>
   <Button disabled={readOnly||!!proposal} onClick={()=>setPanel('review')}>Review quotation</Button>
  </>}/>
  <Feedback {...feedback}/>
  <div className="quote-mobile-tabs"><Tabs items={readOnly?['Assistant','Preview']:['Assistant','Edit','Preview']} active={panel==='edit'?'Edit':mobile} onSelect={value=>{if(value==='Edit'){if(!proposal)setPanel('edit')}else setMobile(value)}}/></div>
  <div className="quote-studio" data-mobile-panel={mobile}>
   <div className="quote-assistant-panel">{assistant}</div>
   <aside className="quote-document-panel" aria-label="Quotation preview"><DocumentPreview brand={workspace.org} number={quote?.number??'Draft'} draft={draft} pkg={pkg}/></aside>
  </div>
  {panel==='edit'&&<Drawer isOpen size="lg" onOpenChange={open=>{if(!open)setPanel(null)}} aria-label="Edit quotation">
   <DrawerHeader title="Edit quotation"/>
   <DrawerBody><div className="business-form">
     <Select label="Related lead" value={draft.leadId||'manual'} onChange={key=>{if(key!=null)chooseLead(key==='manual'?'':String(key))}}>
      <SelectItem id="manual">Enter customer manually</SelectItem>
      {data.leads.map(lead=><SelectItem key={lead.id} id={lead.id}>{lead.name}</SelectItem>)}
     </Select>
     <Input label="Customer name" value={draft.customer} onChange={value=>set('customer',value)}/>
     {draft.property&&<div className="business-warning"><strong>{draft.property.projectName} · {draft.property.unitName}</strong><p>{draft.property.area} {draft.property.measure} · Review price and applicable taxes before approval. The advance is the booking amount.</p></div>}
     {draft.packages.length>1&&<div className="page-actions" aria-label="Packages">{draft.packages.map((p,i)=><Button key={p.id} variant="secondary" aria-pressed={active===i} onClick={()=>setActive(i)}>{p.name||'Unnamed package'}</Button>)}</div>}
     <Button variant="secondary" onClick={()=>{setPanel(null);setPicker('price')}}>Add approved price item</Button>
     {pkg.lines.map((line,i)=><fieldset className="quote-line" key={line.id}><legend>Item {i+1}</legend><div className="quote-line-head"><Input label="Description" value={line.description} onChange={value=>setLine(line.id,{description:value})}/><Button iconOnly variant="ghost" leadingIcon={RiDeleteBinLine} aria-label={`Remove item ${i+1}`} disabled={pkg.lines.length===1} onClick={()=>setPackage({lines:pkg.lines.filter(l=>l.id!==line.id)})}/></div><div className="quote-line-grid">
      <label>Quantity<input aria-label={`Item ${i+1} quantity`} type="number" min="0.01" step="any" value={line.quantity} onChange={e=>setLine(line.id,{quantity:Number(e.target.value)})}/></label><label>Rate (INR)<input aria-label={`Item ${i+1} rate`} type="number" min="0" step="0.01" value={line.rate??''} onChange={e=>setLine(line.id,{rate:numberOrNull(e.target.value),priceSource:'Manual entry'})}/></label><label>Tax %<input aria-label={`Item ${i+1} tax`} type="number" min="0" max="100" step="0.01" value={line.tax??''} onChange={e=>setLine(line.id,{tax:numberOrNull(e.target.value),priceSource:'Manual entry'})}/></label>
     </div><details><summary>Item options</summary><div className="business-form mt-2"><label>Unit<input aria-label={`Item ${i+1} unit`} value={line.unit} onChange={e=>setLine(line.id,{unit:e.target.value})}/></label><label>Discount %<input aria-label={`Item ${i+1} discount`} type="number" min="0" max="100" step="0.01" value={line.discount} onChange={e=>setLine(line.id,{discount:Number(e.target.value)})}/></label><label>Material or labour specification<input value={line.specification} onChange={e=>setLine(line.id,{specification:e.target.value})}/></label><label><input type="checkbox" checked={line.optional} onChange={e=>setLine(line.id,{optional:e.target.checked})}/> Optional item</label><small className="muted">{line.priceSource}{line.cost!==undefined&&line.rate!==null&&line.rate<line.cost?' · Below cost':''}</small></div></details></fieldset>)}
     {draft.property&&<label>Add property charge<select value="" onChange={e=>{if(e.target.value)setPackage({lines:[...pkg.lines,{...blankLine(),description:e.target.value}]})}}><option value="">Select charge category</option>{['Parking charges','Amenities charges','Floor-rise charges','Maintenance charges','Other charges'].map(s=><option key={s}>{s}</option>)}</select></label>}
     <Button variant="secondary" leadingIcon={RiAddLine} onClick={()=>setPackage({lines:[...pkg.lines,blankLine()]})}>Add item</Button>
     <details className="rounded-xl border border-border-button-default p-4"><summary className="cursor-pointer text-body-medium">More options</summary><div className="business-form mt-4">
     <Input label="Quotation title" value={draft.title} onChange={value=>set('title',value)}/>
     <label>Customer requirements<textarea rows={3} value={draft.requirements} onChange={e=>set('requirements',e.target.value)}/></label>
     <div className="form-grid"><label>Valid through<input type="date" value={draft.validUntil} onChange={e=>set('validUntil',e.target.value)}/></label><label>Follow-up date<input type="date" value={draft.followUp} onChange={e=>set('followUp',e.target.value)}/></label><label>Package name<input value={pkg.name} onChange={e=>setPackage({name:e.target.value})}/></label></div>
     <div className="page-actions"><button className="button" disabled={draft.packages.length>=3} onClick={()=>{const name=['Economy','Standard','Premium'].find(x=>!draft.packages.some(p=>p.name===x))??'Alternative';set('packages',[...draft.packages,{...structuredClone(pkg),id:uid(),name}]);setActive(draft.packages.length)}}><Copy size={14}/> Duplicate package</button>{draft.packages.length>1&&<button className="button danger" onClick={()=>{set('packages',draft.packages.filter(p=>p.id!==pkg.id));setActive(0)}}>Remove package</button>}</div>
     {draft.packages.length>1&&<details><summary>Compare packages</summary><PackageComparison draft={draft}/></details>}

     <div className="form-grid"><label>Overall discount %<input type="number" min="0" max="100" value={draft.discount} onChange={e=>set('discount',Number(e.target.value))}/></label><label>Advance (INR)<input type="number" min="0" value={draft.advance} onChange={e=>set('advance',Number(e.target.value))}/></label><label><input type="checkbox" checked={draft.taxInclusive} onChange={e=>set('taxInclusive',e.target.checked)}/> Tax-inclusive rates</label><label><input type="checkbox" checked={draft.round} onChange={e=>set('round',e.target.checked)}/> Round to rupee</label></div>
     <label>Payment milestones<textarea rows={2} value={draft.milestones} onChange={e=>set('milestones',e.target.value)}/></label><label>Warranty<textarea rows={2} value={pkg.warranty} onChange={e=>setPackage({warranty:e.target.value})}/></label><label>Terms and conditions<textarea rows={3} value={draft.terms} onChange={e=>set('terms',e.target.value)}/></label><label>Notes<textarea rows={2} value={draft.notes} onChange={e=>set('notes',e.target.value)}/></label>{previous&&<label>Change summary<input value={reason} onChange={e=>setReason(e.target.value)}/></label>}
     </div></details>
     <Button onClick={()=>setPanel(null)}>Done editing</Button>
    </div></DrawerBody>
   </Drawer>}
   {panel==='template'&&<Drawer isOpen size="lg" onOpenChange={open=>{if(!open)setPanel(null)}} aria-label="Quotation templates">
    <DrawerHeader title="Quotation templates"/>
    <DrawerBody>
     <div className="business-form mt-4">
      <div role="group" aria-label="Document template" className="grid grid-cols-2 gap-2">
       {[...templateChoices.map(item=>({id:'starter-'+item.id,name:item.label,description:item.fit})),...b.templates.filter(t=>t.status==='Active').map(t=>({id:t.id,name:t.name,description:t.header}))].map(item=><Button key={item.id} className="min-w-0 justify-start" variant={draft.template.id===item.id?'primary':'secondary'} aria-pressed={draft.template.id===item.id} title={item.description} onClick={()=>{
        setTemplateId(item.id)
        applyTemplate(item.id,isNew?brand:{name:draft.template.businessName??workspace.org,logoData:draft.template.logoData,logoName:draft.template.logoName},draft.terms===draft.template.terms)
       }}>{item.name}</Button>)}
      </div>
      {isNew&&<>
       <Input label="Business name" value={brand.name} onChange={name=>{
        const next={...brand,name}
        setBrand(next);applyTemplate(draft.template.id,next,false)
       }}/>
       <Input label="Business contact details" value={brand.contact??''} onChange={contact=>{
        const next={...brand,contact}
        setBrand(next);applyTemplate(draft.template.id,next,false)
       }}/>
       {brand.logoData&&<Button variant="secondary" onClick={()=>{
        const next={name:brand.name,contact:brand.contact}
        setBrand(next);applyTemplate(draft.template.id,next,false)
       }}>Remove business logo</Button>}
       <FileUpload allowedExtensions={['png','jpg','jpeg','webp']} maxBytes={512*1024} onUploadComplete={logo=>{
        const reader=new FileReader()
        reader.onload=()=>{
         const logoData=String(reader.result)
         setBrand(current=>({...current,logoData,logoName:logo.name}))
         setDraft(current=>({...current,template:{...current.template,logoData,logoName:logo.name}}))
        }
        reader.readAsDataURL(logo)
       }}/>
       <Button variant="secondary" disabled={feedback.busy||readOnly||!brand.name.trim()} onClick={()=>void saveDefaults()}>Save as workspace defaults</Button>
      </>}
      <Input label="Document header" value={draft.template.header} onChange={header=>set('template',{...draft.template,header})}/>
      <Input label="Authorised signatory" value={draft.template.signature} onChange={signature=>set('template',{...draft.template,signature})}/>
      <Input label="Document footer" value={draft.template.footer} onChange={footer=>set('template',{...draft.template,footer})}/>
      <Input type="color" label="Document accent" value={draft.template.color} onChange={color=>set('template',{...draft.template,color})}/>
      <DocumentPreview brand={workspace.org} number={quote?.number??'Draft'} draft={draft} pkg={pkg}/>
      <Button onClick={()=>setPanel(null)}>Done with templates</Button>
     </div>
    </DrawerBody>
   </Drawer>}
   {panel==='review'&&<Drawer isOpen size="lg" onOpenChange={open=>{if(!open)setPanel(null)}} aria-label="Review quotation">
    <DrawerHeader title="Review quotation"/>
    <DrawerBody><div className="flex flex-col gap-4">
     <p className="text-body-medium">{draft.customer||'Customer required'} · {inr(calculate(draft,pkg).total)}</p>
     <Feedback {...feedback}/>
     {issues.length>0&&<ul className="list-disc ps-5 text-body-regular text-text-error-primary">{issues.map((issue,i)=><li key={i}>{issue}</li>)}</ul>}
     <div className="flex flex-wrap gap-2">
      <Button variant="secondary" onClick={()=>setPanel('edit')}>Edit details</Button>
      <Button disabled={!!issues.length||readOnly||feedback.busy} onClick={()=>void save(true)}>Request approval</Button>
     </div>
     <QuoteExport draft={draft} pkg={pkg} brand={workspace.org} number={quote?.number??'Draft'}/>
    </div></DrawerBody>
   </Drawer>}
   {picker&&<CommandPalette isOpen onOpenChange={open=>{if(!open)setPicker(null)}} shortcut={false} aria-label={picker==='customer'?'Choose customer':'Choose approved item'} onAction={key=>{
    if(picker==='customer')chooseLead(String(key));else addApprovedPrice(String(key))
    setPicker(null)
   }}>
    <CommandPaletteSection title={picker==='customer'?'CRM customers':'Approved items'}>
     {picker==='customer'?data.leads.map(lead=><CommandPaletteItem key={lead.id} id={lead.id} description={lead.company}>{lead.name}</CommandPaletteItem>):b.prices.filter(isUsablePrice).map(price=><CommandPaletteItem key={price.id} id={price.id} description={inr(price.rate)}>{price.name}</CommandPaletteItem>)}
    </CommandPaletteSection>
   </CommandPalette>}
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
 const reviewer=canReviewQuotation(role,d,b.approvalRules)
 const approvalNeedsNote=!!b.approvalRules?.explainBelowCost&&hasBelowCost(d)
 const pending=quote.state==='Pending approval',readOnly=role==='Viewer'
 const canEdit=isEditableQuotation(quote)&&!readOnly
 const valid=!draftIssues(d).length
 const action=(id:string)=>feedback.run(async()=>{await quoteService.transition(scope,{id:quote.id,expectedVersion:v.number,action:id,note:message});setModal('');setMessage('');notify('Quotation workflow updated')})
 const portal=()=>feedback.run(async()=>{const link=await deliveryService.preview(scope,quote.id,v.number);window.location.assign('/quote/'+link.token)})
 if(editing)return <QuoteComposer key={v.number} quote={quote} close={()=>setEditing(false)}/>
 return <div className="business-page">
  <button className="text-link" onClick={()=>navigate('quotes')}><ArrowLeft size={15}/> All quotations</button>
  <Heading title={d.title||'Untitled quotation'} description={`${quote.number} · v${v.number} · ${d.customer||'Customer required'} · ${quote.archivedAt?'Archived':statusOf(quote)==='Sent'?'Sent (simulation)':statusOf(quote)}`} actions={<>
   {canEdit&&<button className="button" onClick={()=>setEditing(true)}>{quote.state==='Draft'?'Edit draft':'Create revised draft'}</button>}
   {!quote.archivedAt&&quote.state==='Draft'&&<button className="button primary" disabled={!valid||readOnly||feedback.busy} onClick={()=>void action('submit')}>Request approval</button>}
   {pending&&!reviewer&&<span className="text-body-2-regular text-text-secondary">Awaiting an eligible approver</span>}
   {pending&&reviewer&&<button className="button primary" onClick={()=>setModal('review')}>Review approval</button>}
   {quote.state==='Approved'&&<button className="button primary" disabled={!valid||readOnly} onClick={()=>setModal('delivery')}><Send size={15}/> Simulate delivery</button>}
   {quote.portalToken&&<button className="button" onClick={()=>void portal()}>Open customer portal <ArrowRight size={15}/></button>}
   {quote.state==='Accepted'&&d.property&&workspace.industry==='real'&&(propertyReservation?<button className="button" onClick={()=>navigate('estate','reservations~'+propertyReservation.id)}>Open property reservation</button>:<button className="button primary" disabled={readOnly} onClick={()=>setModal('reservation')}>Reserve property unit</button>)}
   {quote.state==='Accepted'&&!quote.projectId&&!d.property&&<button className="button primary" disabled={readOnly} onClick={()=>setModal('handover')}>Review operational handover</button>}
   {quote.projectId&&<button className="button" onClick={()=>navigate('projects',quote.projectId)}>Open project</button>}
   <QuoteExport draft={d} pkg={pkg} brand={workspace.org} number={quote.number}/>
  </>}/>
  <Feedback {...feedback}/>
  <div className="quote-detail-layout"><DocumentPreview brand={workspace.org} number={quote.number} draft={d} pkg={pkg}/>
   <aside className="business-sidebar"><Section title="Quotation details"><div className="business-form"><strong>{inr(calculate(d,pkg).total)}</strong>{d.leadId&&<button className="text-link" onClick={()=>openLead(d.leadId)}>View customer lead <ArrowRight size={14}/></button>}<label>Package<select value={pkg.id} onChange={e=>setSelected(e.target.value)}>{d.packages.map(p=><option key={p.id} value={p.id}>{p.name}</option>)}</select></label><small className="muted">{d.template.name} · template v{d.template.version}</small>{!valid&&<ul className="business-warning">{draftIssues(d).map((i,index)=><li key={index}>{i}</li>)}</ul>}</div></Section>
   <Section title="Version history" actions={quote.versions.length>1&&<button className="button" onClick={()=>{if(!compare)setComparison([Math.max(1,v.number-1),v.number]);setCompare(!compare)}}>{compare?'Hide comparison':'Compare versions'}</button>}><ol className="business-timeline">{[...quote.versions].reverse().map(x=><li key={x.number}><strong>Version {x.number}</strong><span>{x.reason}</span><small>{x.actor} · {formatDate(x.created)}</small></li>)}</ol></Section>
   <Section title="Approval and delivery history">{quote.events.length?<ul className="business-timeline">{[...quote.events].reverse().map((e,i)=><li key={i}><strong>{e.message}</strong><span>{e.actor} · v{e.version}</span><small>{formatDate(e.date)}</small></li>)}</ul>:<Empty text="No recorded workflow actions."/>}</Section></aside>
  </div>
  {d.packages.length>1&&<Section title="Package comparison"><PackageComparison draft={d}/></Section>}
  {compare&&<Section title="Version comparison" sub="Choose two saved document versions. Pricing is recalculated from each snapshot."><div className="business-form"><div className="form-grid">{comparison.map((number,i)=><label key={i}>{i===0?'Previous version':'Revised version'}<select value={number} onChange={e=>setComparison(c=>i===0?[Number(e.target.value),c[1]]:[c[0],Number(e.target.value)])}>{quote.versions.map(v=><option value={v.number} key={v.number}>Version {v.number} · {v.reason}</option>)}</select></label>)}</div><p className="muted">Total change · {inr(compareTotals[1]-compareTotals[0])} · Overall discount {compareVersions[0].draft.discount}% → {compareVersions[1].draft.discount}%</p><div className="quote-compare">{compareVersions.map((ver,i)=><section key={i}><h3>Version {ver.number}</h3><DocumentPreview brand={workspace.org} number={quote.number+' · v'+ver.number} draft={ver.draft} pkg={ver.draft.packages[0]}/></section>)}</div></div></Section>}
  {modal==='review'&&<Dialog title="Owner approval" onClose={()=>setModal('')}><div className="dialog-form"><div className="business-review"><strong>{d.customer} · {inr(calculate(d,pkg).total)}</strong><span>Version {v.number} · {d.discount}% overall discount</span><span>{d.packages.some(p=>p.lines.some(l=>l.cost!==undefined&&l.rate!==null&&l.rate<l.cost))?'Margin warning: a line is below cost.':'No known below-cost lines.'}</span><span>{v.reason}</span><p className="muted">Owner WhatsApp preview: Review {quote.number} for {d.customer}. Approval applies to v{v.number}.</p></div><label>{approvalNeedsNote?'Approval reason required for below-cost items':'Modification or decision notes'}<textarea value={message} onChange={e=>setMessage(e.target.value)} rows={3}/></label><button className="button" onClick={()=>setVoice(!voice)}><Mic size={15}/> {voice?'Close voice input':'Voice modification request'}</button>{voice&&<VoiceInput value={message} onChange={setMessage}/>}<Feedback {...feedback}/><div className="page-actions"><button className="button" onClick={()=>setModal('')}>Save for later</button><button className="button" disabled={feedback.busy} onClick={()=>void action('revise')}>Request modification</button><button className="button" disabled={feedback.busy} onClick={()=>void feedback.run(async()=>{await quoteService.transition(scope,{id:quote.id,expectedVersion:v.number,action:'revise',note:'Owner opened a manual revision'});setModal('');setEditing(true)})}>Edit manually</button><button className="button danger" disabled={feedback.busy} onClick={()=>void action('reject')}>Reject</button><button className="button primary" disabled={feedback.busy||!valid||(approvalNeedsNote&&!message.trim())} onClick={()=>void action('approve')}>Approve quotation</button></div></div></Dialog>}
  {modal==='delivery'&&<Dialog title="Simulate customer delivery" onClose={()=>setModal('')}><div className="dialog-form"><p>Create a local demo portal for approved version {v.number} of {quote.number}.</p><ul className="list-disc ps-5 text-body-2-regular"><li>Email and WhatsApp · integration not connected</li><li>Signature requests and payments · integration not connected</li><li>PDF and Word · available from the quotation toolbar</li><li>Demo link · opens using this browser’s saved data</li></ul><Feedback {...feedback}/><div className="dialog-actions"><button className="button primary" disabled={feedback.busy} onClick={()=>void action('deliver')}>Confirm simulated delivery</button></div></div></Dialog>}
  {modal==='reservation'&&<Dialog title="Reserve property unit" onClose={()=>setModal('')}><form className="dialog-form" onSubmit={e=>{e.preventDefault();const input=new FormData(e.currentTarget);void feedback.run(()=>{const record=reserve(scope,quote.id,String(input.get('expiry')));notify('Unit reserved and inventory updated');navigate('estate','reservations~'+record.id)})}}><p>{d.property?.projectName} · {d.property?.unitName} · {d.customer}</p><label>Reservation expiry<input name="expiry" type="date" min={day()} defaultValue={day(7)} required/></label><Feedback {...feedback}/><button className="button primary" disabled={feedback.busy}>Confirm reservation</button></form></Dialog>}
  {modal==='handover'&&<Dialog title="Operational handover" onClose={()=>setModal('')}><form className="dialog-form" onSubmit={e=>{e.preventDefault();const f=new FormData(e.currentTarget);void feedback.run(async()=>{const p=await opsService.handover(scope,quote.id,{title:String(f.get('title')),owner:String(f.get('owner')),deadline:String(f.get('deadline')),milestones:String(f.get('milestones')),documents:String(f.get('documents'))});notify('Project and related tasks created');navigate('projects',p.id)})}}><p>{d.customer} · {quote.number} · {pkg.name} · {inr(calculate(d,pkg).total)}</p><label>Project or job name<input name="title" defaultValue={getPack(workspace.industry).handover+' · '+d.customer} required/></label><div className="form-grid"><label>Responsible employee<select name="owner" defaultValue={actor}>{owners.map(owner=><option key={owner}>{owner}</option>)}</select></label><label>Project deadline<input name="deadline" type="date" min={day()} defaultValue={day(14)} required/></label></div><label>Milestones and reminders<textarea name="milestones" defaultValue={d.milestones||'Confirm scope and delivery date; review payment milestones'}/></label><label>Required documents<input name="documents" defaultValue="Accepted quotation; confirmed scope"/></label><p className="muted">Creates the operational record, a delivery task and a payment reminder. {b.projects.length} projects currently in this workspace.</p><Feedback {...feedback}/><button className="button primary" disabled={feedback.busy}>Create operational record</button></form></Dialog>}
 </div>
}
