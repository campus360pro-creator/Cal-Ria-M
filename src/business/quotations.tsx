'use client'
import {Dropdown,DropdownTrigger,DropdownPopover,DropdownItem} from '@/components/base/dropdown/dropdown'
import {Switch} from '@/components/base/switch/switch'
import {Chip,type ChipColor} from '@/components/base/badges/chip'
import {Button} from '@/components/base/buttons/button'
import {useEffect,useRef,useState} from 'react'
import {Copy,Mic} from 'lucide-react'
import {dateLabel,downloadCsv,owners,uid} from '../crm'
import {day} from '../operations-data'
import {Dialog} from '../records'
import {useLiveViews} from '../api/saved-views'
import {SavedViewsManager} from '../saved-views-manager'
import {getPack} from './industry'
import {actor,blankLine,calculate,canApprove,createDraft,current,deliveryService,draftIssues,isUsablePrice,opsService,quoteService,statusOf,useBusiness,saveQuoteDefaults,manageQuotation,canArchiveQuotation,canDeleteQuotation,isEditableQuotation,canReviewQuotation,saveApprovalRules,hasBelowCost} from './model'
import type {Quote,QuoteTemplate,QuoteDraft,QuoteLine,QuotePackage} from './contracts'
import {costDraft,estate,reserve} from '../real-estate/model'
import {DocumentPreview,inr,PackageComparison} from './quote-document'
import {Empty,Feedback,Heading,navigate,Section,Tabs,useFeedback,VoiceInput} from './ui'
import {PriceBooks,TemplateDesigner} from './quote-settings'
import {brandedTemplate,templateChoices,type Brand} from './quote-templates'
import {Modal,ModalBody,ModalHeader} from '@/components/base/modal/modal'
import {DatePicker} from '@/components/base/date-picker/date-picker'
import {NumberField} from '@/components/base/number-field/number-field'
import {parseDate} from '@internationalized/date'
import {RiMoreLine,RiFileAddLine,RiLayoutGridLine,RiFileCopyLine} from '@remixicon/react'
import {ScrollFade,useScrollFade} from '@/components/foundations/scroll-fade/scroll-fade'
import {QuoteCanvas} from './quote-canvas'
import {QuoteLineEditor} from './quote-line-editor'
import {Input} from '@/components/base/input/input'
import {Select,SelectItem} from '@/components/base/select/select'
import {FileUpload} from '@/components/base/file-upload/file-upload'
import {RiArrowLeftLine} from '@remixicon/react'
import {Drawer,DrawerBody,DrawerFooter,DrawerHeader} from '@/components/base/drawer/drawer'
import {CommandPalette,CommandPaletteItem,CommandPaletteSection} from '@/components/base/command-palette/command-palette'
import {QuoteCapture} from './quote-capture'
import {simulatedQuoteAssistant,type QuoteProposal} from './quote-assistant'
import {useQuoteDraft} from './quote-draft-session'
import {QuoteExport} from './quote-export'
import {QuoteInsights} from './quote-insights'

const states=['All quotations','Drafts','Pending approvals','Approved','Sent','Accepted','Rejected','Expired','Revision requested']
const stateLabel=(tab:string)=>tab==='Drafts'?'Draft':tab==='Pending approvals'?'Pending approval':tab
const matches=(q:Quote,tab:string)=>tab==='All quotations'||(tab==='Viewed'?!!q.portalViewedAt:statusOf(q)===stateLabel(tab))
const mainViews=['All quotations','Drafts','Pending approvals','Sent','Accepted']
const stateColors:Record<string,ChipColor>={'Pending approval':'yellow',Approved:'blue',Sent:'cyan',Accepted:'lime',Rejected:'rose',Expired:'orange','Revision requested':'purple'}
const formatDate=(value:string)=>value?dateLabel(value):'—'

export function Quotations({route='',openLead}:{route?:string;openLead:(id:string)=>void}){
 const ctx=useBusiness(),{b,role,workspace,scope,notify}=ctx
 const [tab,setTab]=useState('All quotations'),[search,setSearch]=useState(''),[creator,setCreator]=useState(''),[delivery,setDelivery]=useState(''),[selected,setSelected]=useState<string[]>([]),[saved,setSaved]=useState(false)
 const [deleteId,setDeleteId]=useState('')
 // Live: the member's own saved views come from the API (entity quote); demo: one view kept in the browser.
 const liveViews=useLiveViews('quote'),[viewDialog,setViewDialog]=useState<''|'save'|'manage'>(''),[viewName,setViewName]=useState('')
 const applyView=(values:{search?:string;creator?:string;delivery?:string})=>{setSearch(values.search??'');setCreator(values.creator??'');setDelivery(values.delivery??'');setSelected([])}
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
  return <QuoteComposer key={workspace.id+route} initialLead={route.startsWith('new-')?route.slice(4):undefined} entry={route==='manual'?'edit':route==='template-gallery'?'template':route==='opportunity'?'opportunity':'assistant'}/>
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
 const rows=[...visibleRows].sort((a,b)=>current(b).created.localeCompare(current(a).created))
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
 return <div className="business-page quotation-register">
  <Heading title="Quotations" description="" actions={<Button leadingIcon={RiFileAddLine} disabled={readOnly} onClick={()=>navigate('quotes','new')}>Create quotation</Button>}/>
  <Feedback {...feedback}/>
  <div className="quotation-register-controls">
   <div className="quotation-quiet flex min-w-0 flex-wrap items-center gap-1" role="group" aria-label="Quotation status filters">
    {mainViews.map(name=><Button key={name} size="small" variant={visible===name?'secondary':'ghost'} aria-pressed={visible===name} onClick={()=>select(name)}>{name}<span className="ms-2 text-caption-1-semibold text-text-secondary">{b.quotes.filter(q=>!q.archivedAt&&matches(q,name)).length}</span></Button>)}
    <Dropdown><DropdownTrigger className="button" aria-label="More quotation views">{mainViews.includes(visible)?'More views':visible}</DropdownTrigger><DropdownPopover aria-label="More quotation views" variant="compact">
     {states.filter(state=>!mainViews.includes(state)).concat('Viewed','Reports','Archived','Version history','Templates','Price books').map(view=><DropdownItem key={view} selected={visible===view} onSelect={()=>select(view)}>{view}</DropdownItem>)}
     {canApprove(role)&&<DropdownItem onSelect={()=>setRulesOpen(true)}>Approval rules</DropdownItem>}
    </DropdownPopover></Dropdown>
   </div>
  </div>
  {visible==='Reports'&&<QuoteInsights quotes={b.quotes.filter(q=>!q.archivedAt)}/>}
  {visible==='Version history'?<Section title="Version history"><ul className="business-timeline">{b.quotes.flatMap(q=>q.versions.map(v=>({q,v}))).sort((a,b)=>b.v.created.localeCompare(a.v.created)).map(({q,v})=><li key={q.id+v.number}><button className="text-link" onClick={()=>navigate('quotes',q.id)}>{q.number} · v{v.number}</button><span>{v.reason}</span><small>{v.actor} · {formatDate(v.created)}</small></li>)}</ul>{!b.quotes.length&&<Empty text="No recorded versions yet."/>}</Section>:<section className="panel business-table-panel">
   <div className="quotation-register-search">
    <Input aria-label="Search quotations" placeholder="Search customer, title or number" size="small" fieldClassName="bg-background-primary-default ring-1 ring-border-button-default" value={search} onChange={value=>{setSearch(value);setSelected([])}}/>
    <Dropdown><DropdownTrigger className="button">Filters and saved views</DropdownTrigger><DropdownPopover aria-label="Quotation filters" className="w-64">
     <div className="flex flex-col gap-3 p-3">
      <Select label="Created by" value={creator||'all'} onChange={key=>{setCreator(key==='all'?'':String(key));setSelected([])}}><SelectItem id="all">All creators</SelectItem>{[...new Set(b.quotes.map(q=>q.actor))].map(actor=><SelectItem key={actor} id={actor}>{actor}</SelectItem>)}</Select>
      <Select label="Delivery" value={delivery||'all'} onChange={key=>{setDelivery(key==='all'?'':String(key));setSelected([])}}><SelectItem id="all">All delivery states</SelectItem><SelectItem id="Delivered">Delivered</SelectItem><SelectItem id="Undelivered">Undelivered</SelectItem></Select>
     </div>
     {liveViews?<>
      <DropdownItem onSelect={()=>{setViewName('');setViewDialog('save')}}>Save view</DropdownItem>
      {liveViews.views.map(v=><DropdownItem key={v.id} onSelect={()=>applyView(v.filters)}>View: {v.name}</DropdownItem>)}
      {liveViews.views.length>0&&<DropdownItem onSelect={()=>setViewDialog('manage')}>Manage views</DropdownItem>}
     </>:<>
      <DropdownItem onSelect={()=>{localStorage.setItem('quote-view:'+workspace.id,JSON.stringify({search,creator,delivery}));setSaved(true)}}>{saved?'Update saved view':'Save view'}</DropdownItem>
      <DropdownItem onSelect={()=>{const values=JSON.parse(localStorage.getItem('quote-view:'+workspace.id)||'null') as {search:string;creator:string;delivery:string}|null;if(values)applyView(values)}}>Load saved view</DropdownItem>
     </>}
     <DropdownItem onSelect={exportRows}>Export {selected.length?'selected':'CSV'}</DropdownItem>
    </DropdownPopover></Dropdown>
   </div>
   {rows.length?<div className="table-wrap"><table className="quotation-records" aria-label="Quotation records" role="table"><thead role="rowgroup"><tr role="row"><th><input aria-label="Select all quotations" type="checkbox" checked={rows.every(q=>selected.includes(q.id))} onChange={e=>setSelected(e.target.checked?rows.map(q=>q.id):[])}/></th><th>Quotation</th><th>Customer</th><th>Amount</th><th>Status</th><th>Updated</th><th>Next step</th><th><span className="sr-only">Actions</span></th></tr></thead><tbody role="rowgroup">{rows.map(q=>{
    const v=current(q),d=v.draft
    return <tr key={q.id} role="row"><td role="cell"><input type="checkbox" aria-label={'Select '+q.number} checked={selected.includes(q.id)} onChange={e=>setSelected(prev=>e.target.checked?[...prev,q.id]:prev.filter(id=>id!==q.id))}/></td><td role="cell"><button className="business-record" onClick={()=>navigate('quotes',q.id)}><strong>{d.title}</strong><small>{q.number}</small></button><small className="quotation-mobile-customer">{d.customer||'—'} · {formatDate(v.created)}</small></td><td role="cell">{d.customer||'—'}</td><td role="cell">{inr(calculate(d,d.packages[0]).total)}</td><td role="cell"><Chip color={q.archivedAt?'neutral':stateColors[statusOf(q)]??'neutral'}>{q.archivedAt?'Archived':statusOf(q)==='Sent'?'Sent (simulation)':statusOf(q)}</Chip></td><td role="cell" className="whitespace-nowrap">{formatDate(v.created)}</td><td role="cell"><button className="text-link" aria-label={quoteNextStep(q,role)+' '+q.number} onClick={()=>navigate('quotes',q.id)}>{quoteNextStep(q,role)}</button>{q.state==='Sent'&&d.followUp&&<div className="muted">{formatDate(d.followUp)}</div>}</td><td role="cell"><Dropdown><DropdownTrigger aria-label={'Actions for '+q.number} className="button"><RiMoreLine size={17} aria-hidden/></DropdownTrigger><DropdownPopover aria-label={'Actions for '+q.number}>
     <DropdownItem onSelect={()=>navigate('quotes',q.id)}>Preview</DropdownItem>
     {!readOnly&&!q.archivedAt&&isEditableQuotation(q)&&<DropdownItem onSelect={()=>navigate('quotes','edit-'+q.id)}>Edit draft</DropdownItem>}
     {!readOnly&&<DropdownItem onSelect={()=>void manage(q,'duplicate')}>Duplicate</DropdownItem>}
     {!readOnly&&canArchiveQuotation(q)&&<DropdownItem onSelect={()=>void manage(q,q.archivedAt?'restore':'archive')}>{q.archivedAt?'Restore':'Archive'}</DropdownItem>}
     {!readOnly&&canDeleteQuotation(q)&&<DropdownItem onSelect={()=>setDeleteId(q.id)}>Delete draft</DropdownItem>}
    </DropdownPopover></Dropdown></td></tr>
   })}</tbody></table></div>:<Empty text="No quotations match this view." action={!readOnly?()=>navigate('quotes','new'):undefined} label="Create quotation"/>}
  </section>}
  {liveViews&&viewDialog==='save'&&<Dialog title="Save current view" onClose={()=>setViewDialog('')}><form className="dialog-form" onSubmit={e=>{e.preventDefault();const name=viewName.trim();if(!name)return;void feedback.run(async()=>{await liveViews.save(name,{search,creator,delivery});setViewDialog('');notify('View saved')})}}><label>View name<input required maxLength={80} value={viewName} onChange={e=>setViewName(e.target.value)} autoFocus/></label><footer className="dialog-actions"><button className="button primary">Save view</button></footer></form></Dialog>}
  {liveViews&&viewDialog==='manage'&&<Dialog title="Saved views" onClose={()=>setViewDialog('')} size="md"><SavedViewsManager views={liveViews.views} onRename={liveViews.rename} onDelete={liveViews.remove}/></Dialog>}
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

function quoteExamples(industry:string){
 const examples:Record<string,string[]>={real:['Quote for a 2 BHK apartment','Include parking charges'],interiors:['Quote for modular kitchen installation','Add two site visits'],education:['Quote for an enrolment package'],health:['Estimate for a full-body check-up','Add a follow-up consultation'],loans:['Fee quote for a ₹40 lakh home loan','Add document pickup charges'],general:['Quote for 10 software licences','Add one year of support'],events:['Quote for a 100-guest event']}
 return examples[industry]??['Quote for a site visit and installation','2 hours of support at INR 2500 each']
}

function QuoteComposer({initialLead,initialDraft,quote,close,entry}:{initialLead?:string;initialDraft?:QuoteDraft;quote?:Quote;close?:()=>void;entry?:'assistant'|'edit'|'template'|'opportunity'}){
 const ctx=useBusiness(),{data,b,scope,workspace,notify,role}=ctx, feedback=useFeedback()
 const previous=quote?current(quote):undefined
 const original=data.leads.find(l=>l.id===initialLead)
 const qualification=b.qualifications.find(q=>q.leadId===initialLead)
 const defaults=b.quoteDefaults
 const templateId=defaults?.templateId??'starter-professional'
 const defaultBrand=defaults?.brand??{name:workspace.org}
 const templateFor=(id:string,branding:Brand):QuoteTemplate=>{
  const existing=b.templates.find(t=>t.id===id&&t.status==='Active')
  return existing?{...existing,businessName:branding.name,businessContact:branding.contact??existing.businessContact,logoData:branding.logoData??existing.logoData,logoName:branding.logoName??existing.logoName}:brandedTemplate(id.replace(/^starter-/,''),branding)
 }
 const readOnly=role==='Viewer'
 const session=useQuoteDraft('quotation-recovery:'+JSON.stringify([scope.workspaceId,quote?.id,previous?.number,initialLead,initialDraft?.property?.unitId]),()=>previous?structuredClone(previous.draft):initialDraft??{...createDraft(original,templateFor(templateId,defaultBrand)),title:original?'Quotation for '+original.name:'Quotation',requirements:qualification?Object.values(qualification.answers).filter(Boolean).join(' · '):''},readOnly)
 const {draft,update:setDraft}=session
 const isNew=!previous&&!initialDraft
 const [previewId,setPreviewId]=useState('')
 const [showAllTemplates,setShowAllTemplates]=useState(false)
 const brand:Brand={
  name:draft.template.businessName??workspace.org,contact:draft.template.businessContact,
  logoData:draft.template.logoData,logoName:draft.template.logoName
 }
 const previewTemplate=previewId&&previewId!==draft.template.id?templateFor(previewId,brand):draft.template
 const previewTerms=draft.terms===draft.template.terms?previewTemplate.terms:draft.terms
 const recommendation=defaults?.templateId??({
  real:'starter-real-estate',interiors:'starter-interiors',health:'starter-healthcare',
  education:'starter-education',events:'starter-events',creative:'starter-agency',
  security:'starter-construction',services:'starter-professional'
 } as Record<string,string>)[workspace.industry]??'starter-quick'
 const choices=[
  ...templateChoices.map(item=>({id:'starter-'+item.id,description:item.fit})),
  ...b.templates.filter(item=>item.status==='Active').map(item=>({id:item.id,description:'Workspace template'}))
 ]
 const firstChoices=[recommendation,draft.template.id,'starter-quick']
 const templateRank=(id:string)=>firstChoices.includes(id)?firstChoices.indexOf(id):firstChoices.length
 choices.sort((a,b)=>templateRank(a.id)-templateRank(b.id))
 const updateBrand=(next:Brand)=>{
  setDraft(current=>({...current,template:{
   ...current.template,businessName:next.name,businessContact:next.contact,logoData:next.logoData,logoName:next.logoName??next.name
  }}))
 }
 const saveDefaults=()=>feedback.run(async()=>{
  saveQuoteDefaults(scope,{templateId:draft.template.id,brand:{...brand,name:brand.name.trim()}})
  notify('Quotation defaults saved for this workspace')
 })
 const [active,setActive]=useState(0),[reason,setReason]=useState('')
 const [workspaceOpen,setWorkspaceOpen]=useState(!!initialDraft||!!previous||entry==='edit'||entry==='template')
 useEffect(()=>{
  if(session.status==='Recovered from this browser')setWorkspaceOpen(true)
 },[session.status])
 const [panel,setPanel]=useState<'customer'|'title'|'validity'|'lines'|'line'|'terms'|'payment'|'options'|'template'|'branding'|'review'|null>(()=>entry==='template'?'template':null)
 const [lineId,setLineId]=useState('')
 const [fromQuote,setFromQuote]=useState(false)
 const conversationFade=useScrollFade()
 const conversationEnd=useRef<HTMLDivElement>(null)
 const [mobile,setMobile]=useState(entry==='edit'||entry==='template'||initialDraft||previous?'Preview':'Details')
 const [side,setSide]=useState<'Steps'|'Ask AI'>('Steps')
 const [picker,setPicker]=useState<'customer'|'price'|null>(entry==='opportunity'?'customer':null)
 const [input,setInput]=useState('')
 const [files,setFiles]=useState<File[]>([])
 const [proposal,setProposal]=useState<QuoteProposal|null>(null)
 useEffect(()=>{if(proposal)setSide('Ask AI')},[proposal])
 const [conversation,setConversation]=useState<{request:string;changes:string[]}[]>([])
 const [savedQuote,setSavedQuote]=useState<{id:string;version:number}>()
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
  setWorkspaceOpen(true)
 })
 useEffect(()=>{
  const scroll=conversationEnd.current?.parentElement
  if(scroll&&(proposal||conversation.length))scroll.scrollTop=scroll.scrollHeight
 },[proposal,conversation.length])
 function applyProposal(){
  if(!proposal)return
  setDraft(proposal.draft)
  setConversation([...conversation,{request:input,changes:proposal.changes}])
  setProposal(null)
  setInput('')
 }
 function addApprovedPrice(id:string){
  const price=b.prices.find(item=>item.id===id&&isUsablePrice(item))
  if(price)setPackage({lines:[...pkg.lines.filter(item=>item.description.trim()||item.rate!==null),{...blankLine(),description:price.name,unit:price.unit,rate:price.rate,tax:price.tax,priceSource:price.source+' · v'+price.version,cost:price.cost}]})
 }
 const editLabels={customer:'Customer details',title:'Quotation title',validity:'Quotation validity',lines:'Line items',line:'Item details',terms:'Terms and conditions',payment:'Payment schedule',options:'Quotation settings'}
 const editPanel=panel&&panel in editLabels?panel as keyof typeof editLabels:null
 const editingLine=pkg.lines.find(line=>line.id===lineId)
 const openEditor=(section:keyof typeof editLabels)=>{if(!proposal&&!readOnly)setPanel(section)}
 const exit=()=>close?close():draft.property?navigate('estate','match~'+draft.leadId):navigate('quotes')
 const customerPicker=picker==='customer'&&<CommandPalette isOpen onOpenChange={open=>{if(!open)setPicker(null)}} shortcut={false} aria-label="Choose customer" onAction={key=>{chooseLead(String(key));setPicker(null)}}>
  <CommandPaletteSection title="CRM customers">{data.leads.map(lead=><CommandPaletteItem key={lead.id} id={lead.id} description={lead.company}>{lead.name}</CommandPaletteItem>)}</CommandPaletteSection>
 </CommandPalette>
 if(!workspaceOpen&&session.status!=='Recovered from this browser')return <div className="quotation-entry quotation-quiet">
  <Button variant="ghost" size="small" leadingIcon={RiArrowLeftLine} onClick={exit}>Quotations</Button>
  <div className="quotation-entry-content qs-start">
   <div className="flex flex-col gap-2"><h1 className="text-title-1-medium text-text-primary">Let’s create your quotation.</h1><p className="text-body-regular text-text-secondary">Two quick choices, then you edit the details on the next screen.</p></div>
   <Feedback {...feedback}/>
   <section className="qs-step" aria-labelledby="qs-who"><span className="qs-num" aria-hidden>1</span><div className="qs-body">
    <h2 id="qs-who" className="text-headline-medium text-text-primary">Who is it for?</h2>
    <div className="flex flex-wrap items-center gap-2"><Button size="small" variant="secondary" onClick={()=>setPicker('customer')}>{draft.customer||'Choose a customer'}</Button><span className="text-body-2-regular text-text-tertiary">{draft.customer?'Linked to their lead, calls and history.':'Optional now. You can add it later.'}</span></div>
   </div></section>
   <section className="qs-step" aria-labelledby="qs-how"><span className="qs-num" aria-hidden>2</span><div className="qs-body">
    <h2 id="qs-how" className="text-headline-medium text-text-primary">How do you want to start?</h2>
    <div className="qs-ai">
     <p className="text-body-medium text-text-primary">Describe it and AI drafts the items and prices</p>
     <QuoteCapture label="Quote instructions" submitLabel="Generate quotation" value={input} onChange={setInput} initialAttachments={files} onAttachmentsChange={setFiles} onSubmit={attachments=>void propose(attachments)} busy={feedback.busy}/>
     <div className="flex flex-wrap gap-2" aria-label="Example prompts">{quoteExamples(workspace.industry).map(example=><Button size="small" variant="secondary" key={example} onClick={()=>setInput(example)}>{example}</Button>)}</div>
    </div>
    <p className="qs-or text-body-2-regular text-text-tertiary">or</p>
    <div className="qs-choices">
     <button type="button" className="qs-choice" aria-label="Use a template" onClick={()=>{setWorkspaceOpen(true);setMobile('Preview');setPanel('template')}}><RiLayoutGridLine size={20} aria-hidden/><span><strong>Use a template</strong><small>Start from a saved layout and items</small></span></button>
     <button type="button" className="qs-choice" aria-label="Blank document" onClick={()=>{setWorkspaceOpen(true);setMobile('Preview')}}><RiFileAddLine size={20} aria-hidden/><span><strong>Blank document</strong><small>Add items and prices yourself</small></span></button>
     <button type="button" className="qs-choice" aria-label="Existing quotation" onClick={()=>setFromQuote(true)}><RiFileCopyLine size={20} aria-hidden/><span><strong>Existing quotation</strong><small>Copy one you sent before</small></span></button>
    </div>
   </div></section>
  </div>
  {customerPicker}
  {fromQuote&&<CommandPalette isOpen shortcut={false} aria-label="Choose an existing quotation" onOpenChange={setFromQuote} onAction={key=>{
   const source=b.quotes.find(item=>item.id===key)
   if(source){
    const copy=structuredClone(current(source).draft)
    setDraft({...copy,validUntil:day(30),followUp:day(3)})
    setWorkspaceOpen(true)
    setMobile('Preview')
   }
   setFromQuote(false)
  }}><CommandPaletteSection title="Existing quotations">{b.quotes.filter(item=>!item.archivedAt).map(item=><CommandPaletteItem key={item.id} id={item.id} description={item.number}>{current(item).draft.title}</CommandPaletteItem>)}</CommandPaletteSection></CommandPalette>}
 </div>
 return <div className="quote-editor quotation-workspace">
  <header className="quotation-workspace-header quotation-quiet">
   <div className="flex min-w-0 items-center gap-2">
    <Button variant="ghost" size="small" iconOnly leadingIcon={RiArrowLeftLine} aria-label="Back" onClick={exit}/>
    <div className="min-w-0"><h1 className="truncate text-headline-medium text-text-primary">{draft.property?'Property cost sheet editor':draft.title||'Untitled quotation'}</h1><span className="text-caption-1-medium text-text-secondary" role="status">{session.status}</span></div>
   </div>
   <div className="flex flex-wrap items-center gap-1">
    <Button size="small" variant="ghost" disabled={!session.canUndo||!!proposal} onClick={()=>session.step('undo')}>Undo</Button>
    <Button size="small" variant="ghost" disabled={!session.canRedo||!!proposal} onClick={()=>session.step('redo')}>Redo</Button>
    <Button size="small" variant="ghost" disabled={readOnly||!!proposal} onClick={()=>{setPreviewId('');setShowAllTemplates(false);setPanel('template')}}>Templates</Button>
    <Button size="small" variant="secondary" disabled={feedback.busy||readOnly||!!proposal} onClick={()=>void save(false)}>Save draft</Button>
    <Button size="small" disabled={readOnly||!!proposal} onClick={()=>setPanel('review')}>Review quotation</Button>
   </div>
  </header>
  <Feedback {...feedback}/>
  <div className="quote-mobile-tabs"><Tabs items={['Details','Preview']} active={mobile} onSelect={setMobile}/></div>
  <div className="quote-studio quotation-editor-grid" data-mobile-panel={mobile}>
   <section className="quote-assistant-panel quotation-conversation" aria-label="Quotation assistant">
    <div className="qs-side-tabs" role="tablist" aria-label="Editor panel">{(['Steps','Ask AI'] as const).map(s=><button key={s} type="button" role="tab" aria-selected={side===s} onClick={()=>setSide(s)}>{s==='Steps'?'Details':'Ask AI'}</button>)}<Chip variant="caption" color="soft">Demo mode</Chip></div>
    {side==='Steps'&&<div className="qs-steps">
     <section className="qs-row"><span className="qs-num" aria-hidden>1</span><div className="qs-body"><h3>Customer</h3><p>{draft.customer||'No customer yet'}</p><Button size="small" variant="secondary" disabled={readOnly} onClick={()=>setPicker('customer')}>{draft.customer?'Change customer':'Choose a customer'}</Button></div></section>
     <section className="qs-row"><span className="qs-num" aria-hidden>2</span><div className="qs-body"><h3>Items and prices</h3>
      <ul className="qs-lines">{pkg.lines.filter(l=>l.description.trim()).map(l=><li key={l.id}><span>{l.description}</span><small>{l.quantity} × {l.rate===null?'—':inr(l.rate)}</small></li>)}</ul>
      {!pkg.lines.some(l=>l.description.trim())&&<p>No items yet</p>}
      <div className="flex flex-wrap gap-2"><Button size="small" variant="secondary" disabled={readOnly} onClick={()=>openEditor('lines')}>Edit items</Button><Button size="small" variant="ghost" disabled={readOnly} onClick={()=>setPicker('price')}>Add from price list</Button></div>
     </div></section>
     <section className="qs-row"><span className="qs-num" aria-hidden>3</span><div className="qs-body"><h3>Payment and terms</h3><p>Valid until {draft.validUntil||'—'}{draft.advance?` · advance ${inr(draft.advance)}`:''}</p><div className="flex flex-wrap gap-2"><Button size="small" variant="secondary" disabled={readOnly} onClick={()=>openEditor('payment')}>Payment schedule</Button><Button size="small" variant="ghost" disabled={readOnly} onClick={()=>openEditor('terms')}>Edit terms</Button></div></div></section>
     <div className="qs-total"><span>Grand total</span><strong>{inr(calculate(draft,pkg).total)}</strong></div>
     {issues.length>0&&<p className="text-body-2-regular text-text-secondary">Still to confirm: {issues.slice(0,2).join(' · ')}</p>}
    </div>}
    {side==='Ask AI'&&<>
    <div className="relative min-h-0 flex-1">
     <div className="quotation-conversation-scroll" onScroll={conversationFade.onScroll} tabIndex={0} aria-label="Conversation history">
      {conversation.length===0&&!proposal&&<p className="text-body-regular text-text-secondary">Ask to add an item, change a quantity, or update payment terms.</p>}
      {conversation.map((turn,index)=><div key={index} className="flex flex-col gap-3"><p className="ms-4 self-end whitespace-pre-wrap rounded-xl bg-background-secondary-default px-3 py-2 text-body-regular">{turn.request}</p><div className="text-body-2-regular"><strong className="text-body-2-medium">Applied to the draft</strong><ul className="list-disc ps-4">{turn.changes.map((change,i)=><li key={i}>{change}</li>)}</ul></div></div>)}
      {proposal&&<section className="flex flex-col gap-2 rounded-xl border border-border-button-default p-3" aria-label="Proposed quotation changes">
       <p className="whitespace-pre-wrap text-body-regular">{input}</p>
       <h3 className="text-body-medium">Proposed changes</h3>
       <ul className="list-disc ps-4 text-body-2-regular">{proposal.changes.map((change,index)=><li key={index}>{change}</li>)}</ul>
       <p className="text-body-2-medium">Total {inr(calculate(draft,pkg).total)} → {inr(calculate(proposal.draft,proposal.draft.packages[activePackage]).total)}</p>
       <div className="flex flex-wrap gap-2"><Button size="small" onClick={applyProposal}>Apply changes</Button><Button size="small" variant="ghost" onClick={()=>setProposal(null)}>Discard proposal</Button></div>
      </section>}
      {!proposal&&issues.length>0&&<details className="text-body-2-regular text-text-secondary"><summary className="cursor-pointer text-body-2-medium">What still needs confirmation?</summary><ul className="mt-2 list-disc ps-4">{issues.map((issue,i)=><li key={i}>{issue}</li>)}</ul></details>}
      <div ref={conversationEnd}/>
     </div>
     <ScrollFade progress={conversationFade.progress}/>
    </div>
    {!readOnly&&<div className="p-3"><QuoteCapture compact label="Instructions or customer message" value={input} onChange={setInput} initialAttachments={files} onAttachmentsChange={setFiles} onSubmit={attachments=>void propose(attachments)} busy={feedback.busy||!!proposal}/></div>}
    </>}
   </section>
   <div className="quote-document-panel">
    <QuoteCanvas><DocumentPreview brand={workspace.org} number={quote?.number??'Draft'} draft={draft} pkg={pkg} onEdit={readOnly||proposal?undefined:openEditor}/></QuoteCanvas>
   </div>
  </div>
  {editPanel&&<Modal isOpen size={editPanel==='lines'?'xl':'md'} onOpenChange={open=>{if(!open)setPanel(null)}} aria-label={editLabels[editPanel]}>
   <ModalHeader title={editLabels[editPanel]}/>
   <ModalBody><div className="business-form">
    {editPanel==='customer'&&<>
     <Select label="Related lead" value={draft.leadId||'manual'} onChange={key=>{if(key!=null)chooseLead(key==='manual'?'':String(key))}}><SelectItem id="manual">Enter customer manually</SelectItem>{data.leads.map(lead=><SelectItem key={lead.id} id={lead.id}>{lead.name}</SelectItem>)}</Select>
     <Input label="Customer name" value={draft.customer} onChange={value=>set('customer',value)}/>
    </>}
    {editPanel==='title'&&<Input label="Quotation title" value={draft.title} onChange={value=>set('title',value)}/>}
    {editPanel==='validity'&&<DatePicker aria-label="Valid through" value={draft.validUntil?parseDate(draft.validUntil):null} onChange={value=>set('validUntil',value?.toString()??'')}/>}
    {editPanel==='terms'&&<label>Terms and conditions<textarea rows={5} value={draft.terms} onChange={e=>set('terms',e.target.value)}/></label>}
    {editPanel==='payment'&&<><label>Payment milestones<textarea rows={4} value={draft.milestones} onChange={e=>set('milestones',e.target.value)}/></label><NumberField label="Advance (INR)" minValue={0} value={draft.advance} onChange={value=>set('advance',Number.isFinite(value)?value:0)}/></>}
    {editPanel==='lines'&&<>
     {draft.packages.length>1&&<Select label="Package" value={pkg.id} onChange={key=>setActive(Math.max(0,draft.packages.findIndex(p=>p.id===key)))}>{draft.packages.map(p=><SelectItem key={p.id} id={p.id}>{p.name||'Unnamed package'}</SelectItem>)}</Select>}
     <QuoteLineEditor draft={draft} pkg={pkg} update={setLine} add={()=>setPackage({lines:[...pkg.lines,blankLine()]})} remove={id=>setPackage({lines:pkg.lines.filter(line=>line.id!==id)})} details={id=>{setLineId(id);setPanel('line')}} price={()=>{setPanel(null);setPicker('price')}} charge={description=>setPackage({lines:[...pkg.lines,{...blankLine(),description}]})}/>
    </>}
    {editPanel==='line'&&editingLine&&<>
     <Input label="Material or labour specification" value={editingLine.specification} onChange={specification=>setLine(editingLine.id,{specification})}/>
     <Switch isSelected={editingLine.optional} onChange={optional=>setLine(editingLine.id,{optional})}>Optional item</Switch>
     <p className="text-body-2-regular text-text-secondary">{editingLine.priceSource}</p>
    </>}
    {editPanel==='options'&&<>
     <label>Customer requirements<textarea rows={3} value={draft.requirements} onChange={e=>set('requirements',e.target.value)}/></label>
     <div className="form-grid"><label>Follow-up date<input type="date" value={draft.followUp} onChange={e=>set('followUp',e.target.value)}/></label><label>Package name<input value={pkg.name} onChange={e=>setPackage({name:e.target.value})}/></label></div>
     <div className="page-actions"><button className="button" disabled={draft.packages.length>=3} onClick={()=>{const name=['Economy','Standard','Premium'].find(x=>!draft.packages.some(p=>p.name===x))??'Alternative';set('packages',[...draft.packages,{...structuredClone(pkg),id:uid(),name}]);setActive(draft.packages.length)}}><Copy size={14}/> Duplicate package</button>{draft.packages.length>1&&<button className="button danger" onClick={()=>{set('packages',draft.packages.filter(p=>p.id!==pkg.id));setActive(0)}}>Remove package</button>}</div>
     {draft.packages.length>1&&<details><summary>Compare packages</summary><PackageComparison draft={draft}/></details>}

     <div className="form-grid"><label>Overall discount %<input type="number" min="0" max="100" value={draft.discount} onChange={e=>set('discount',Number(e.target.value))}/></label><label>Advance (INR)<input type="number" min="0" value={draft.advance} onChange={e=>set('advance',Number(e.target.value))}/></label><label><input type="checkbox" checked={draft.taxInclusive} onChange={e=>set('taxInclusive',e.target.checked)}/> Tax-inclusive rates</label><label><input type="checkbox" checked={draft.round} onChange={e=>set('round',e.target.checked)}/> Round to rupee</label></div>

     <label>Warranty<textarea rows={2} value={pkg.warranty} onChange={e=>setPackage({warranty:e.target.value})}/></label>
     <label>Notes<textarea rows={2} value={draft.notes} onChange={e=>set('notes',e.target.value)}/></label>
     {previous&&<Input label="Change summary" value={reason} onChange={setReason}/>}
    </>}
    <div><Button onClick={()=>setPanel(editPanel==='line'?'lines':null)}>Done editing</Button></div>
   </div></ModalBody>
  </Modal>}
   {panel==='template'&&<Drawer isOpen size="lg" onOpenChange={open=>{if(!open)setPanel(null)}} aria-label="Choose a quotation template">
    <DrawerHeader title="Choose a quotation template"/>
    <DrawerBody>
     <p className="mb-4 text-body-regular text-text-secondary">Pick a design to preview it with your quote. Your items and prices stay on the quote.</p>
     <div className="grid grid-cols-2 gap-3" role="group" aria-label="Template designs">
      {(showAllTemplates?choices:choices.slice(0,4)).map(({id,description})=>{
       const template=id===draft.template.id?draft.template:templateFor(id,brand)
       return <Button key={id} aria-label={template.name} aria-pressed={previewTemplate.id===id} variant="secondary"
        className="h-auto w-full min-w-0 justify-start rounded-xl px-3 py-3 text-start aria-pressed:ring-2 aria-pressed:ring-border-focus-ring [&>span]:w-full [&>span]:whitespace-normal" onClick={()=>setPreviewId(id)}>
        <span className="flex w-full flex-col gap-1">
         <span aria-hidden className="flex min-h-20 flex-col justify-center gap-1 rounded-md border border-separator-border bg-background-secondary-default p-2">
          <span className="h-1 w-full rounded-full" style={{backgroundColor:template.color}}/>
          <span className="text-caption-1-semibold text-text-primary">{template.header}</span>
          <span className="h-1 w-3/4 rounded-full bg-background-tertiary-default"/>
          <span className="h-1 w-1/2 rounded-full bg-background-tertiary-default"/>
         </span>
         <span className="text-body-medium text-text-primary">{template.name}</span>
         <span className="text-body-2-regular text-text-secondary">{description}</span>
         {id===draft.template.id&&<span className="text-caption-1-semibold text-text-primary">Current template</span>}
         {id===recommendation&&id!==draft.template.id&&<span className="text-caption-1-semibold text-text-primary">Recommended for this workspace</span>}
        </span>
       </Button>
      })}
     </div>
     {choices.length>4&&<Button variant="ghost" className="mt-2" aria-expanded={showAllTemplates} onClick={()=>setShowAllTemplates(!showAllTemplates)}>{showAllTemplates?'Show fewer templates':'See all '+choices.length+' templates'}</Button>}
     <details className="mt-4 rounded-xl border border-border-button-default p-3">
      <summary className="cursor-pointer text-body-medium">Preview {previewTemplate.name}</summary>
      <DocumentPreview brand={workspace.org} number={quote?.number??'Draft'} draft={{...draft,template:previewTemplate,terms:previewTerms}} pkg={pkg}/>
     </details>
    </DrawerBody>
    <DrawerFooter>
     <Button variant="secondary" onClick={()=>setPanel('branding')}>Branding and layout</Button>
     <Button onClick={()=>{
      if(previewTemplate.id!==draft.template.id)setDraft({...draft,template:previewTemplate,terms:previewTerms})
      setPanel(null)
     }}>{previewTemplate.id===draft.template.id?'Keep current template':'Use '+previewTemplate.name}</Button>
    </DrawerFooter>
   </Drawer>}
   {panel==='branding'&&<Drawer isOpen size="lg" onOpenChange={open=>{if(!open)setPanel(null)}} aria-label="Quotation branding and layout">
    <DrawerHeader title="Branding and layout"/>
    <DrawerBody><div className="business-form">
      {isNew&&<>
       <Input label="Business name" value={brand.name} onChange={name=>{
        const next={...brand,name}
        updateBrand(next)
       }}/>
       <Input label="Business contact details" value={brand.contact??''} onChange={contact=>{
        const next={...brand,contact}
        updateBrand(next)
       }}/>
       {brand.logoData&&<Button variant="secondary" onClick={()=>{
        const next={name:brand.name,contact:brand.contact}
        updateBrand(next)
       }}>Remove business logo</Button>}
       <FileUpload allowedExtensions={['png','jpg','jpeg','webp']} maxBytes={512*1024} onUploadComplete={logo=>{
        const reader=new FileReader()
        reader.onload=()=>{
         const logoData=String(reader.result)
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
     </div></DrawerBody>
    <DrawerFooter><Button variant="secondary" onClick={()=>{setPreviewId('');setPanel('template')}}>Back to templates</Button><Button onClick={()=>setPanel(null)}>Done</Button></DrawerFooter>
   </Drawer>}
   {panel==='review'&&<Drawer isOpen size="lg" onOpenChange={open=>{if(!open)setPanel(null)}} aria-label="Review quotation">
    <DrawerHeader title="Review quotation"/>
    <DrawerBody><div className="flex flex-col gap-4">
     <p className="text-body-medium">{draft.customer||'Customer required'} · {inr(calculate(draft,pkg).total)}</p>
     <Feedback {...feedback}/>
     {issues.length>0&&<ul className="list-disc ps-5 text-body-regular text-text-error-primary">{issues.map((issue,i)=><li key={i}>{issue}</li>)}</ul>}
     <div className="flex flex-wrap gap-2">
      <Button variant="secondary" onClick={()=>setPanel('lines')}>Edit line items</Button>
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
 const [activity,setActivity]=useState(false)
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
 const status=quote.archivedAt?'Archived':statusOf(quote)
 const editLabel=quote.state==='Draft'?'Edit draft':'Create revised draft'
 const openReservation=()=>propertyReservation?navigate('estate','reservations~'+propertyReservation.id):setModal('reservation')
 const canReserve=quote.state==='Accepted'&&!!d.property&&workspace.industry==='real'&&(!!propertyReservation||!readOnly)
 const canHandover=quote.state==='Accepted'&&!quote.projectId&&!d.property&&!readOnly
 const canSubmit=!quote.archivedAt&&quote.state==='Draft'&&valid&&!readOnly
 const primary=canSubmit?{label:'Request approval',run:()=>void action('submit')}
  :pending&&reviewer?{label:'Review approval',run:()=>setModal('review')}
  :quote.state==='Approved'&&valid&&!readOnly?{label:'Simulate delivery',run:()=>setModal('delivery')}
  :canReserve?{label:propertyReservation?'Open property reservation':'Reserve property unit',run:openReservation}
  :canHandover?{label:'Review operational handover',run:()=>setModal('handover')}
  :quote.projectId?{label:'Open project',run:()=>navigate('projects',quote.projectId!)}
  :quote.portalToken?{label:'Open customer portal',run:()=>void portal()}
  :canEdit?{label:editLabel,run:()=>setEditing(true)}:null
 return <div className="business-page quotation-viewer">
  <header className="quotation-workspace-header quotation-quiet">
   <div className="flex min-w-0 items-center gap-2">
    <Button variant="ghost" size="small" iconOnly leadingIcon={RiArrowLeftLine} aria-label="All quotations" onClick={()=>navigate('quotes')}/>
    <div className="min-w-0"><h1 className="truncate text-title-3-semibold text-text-primary">{d.title||'Untitled quotation'}</h1><p className="text-body-2-regular text-text-secondary">{d.customer||'Customer required'} · {quote.number} · v{v.number}</p></div>
    <Chip color={stateColors[status]??'neutral'}>{status==='Sent'?'Sent (simulation)':status}</Chip>
   </div>
   <div className="flex flex-wrap items-center gap-2">
    <QuoteExport menu draft={d} pkg={pkg} brand={workspace.org} number={quote.number}/>
    <Dropdown><DropdownTrigger className="button" aria-label="More quotation actions"><RiMoreLine size={17} aria-hidden/> More</DropdownTrigger><DropdownPopover aria-label="More quotation actions" variant="compact">
     {canEdit&&primary?.label!==editLabel&&<DropdownItem onSelect={()=>setEditing(true)}>{editLabel}</DropdownItem>}
     {quote.portalToken&&primary?.label!=='Open customer portal'&&<DropdownItem onSelect={()=>void portal()}>Open customer portal</DropdownItem>}
     {d.leadId&&<DropdownItem onSelect={()=>openLead(d.leadId)}>View customer lead</DropdownItem>}
     <DropdownItem onSelect={()=>setActivity(true)}>Activity and versions</DropdownItem>
    </DropdownPopover></Dropdown>
    {primary&&<Button size="small" disabled={feedback.busy} onClick={primary.run}>{primary.label}</Button>}
   </div>
  </header>
  <Feedback {...feedback}/>
  {pending&&!reviewer&&<p className="text-body-2-regular text-text-secondary">Awaiting an eligible approver</p>}
  {d.packages.length>1&&<Select label="Package" value={pkg.id} onChange={key=>setSelected(String(key))}>{d.packages.map(item=><SelectItem key={item.id} id={item.id}>{item.name}</SelectItem>)}</Select>}
  <div className="quotation-viewer-canvas"><QuoteCanvas><DocumentPreview brand={workspace.org} number={quote.number} draft={d} pkg={pkg}/></QuoteCanvas></div>
  {activity&&<Drawer isOpen size="lg" aria-label="Activity and versions" onOpenChange={setActivity}>
   <DrawerHeader title="Activity and versions"/>
   <DrawerBody><div className="flex flex-col gap-4">
    <Section title="Version history" actions={quote.versions.length>1&&<Button variant="secondary" size="small" onClick={()=>{setComparison([Math.max(1,v.number-1),v.number]);setCompare(true);setActivity(false)}}>Compare versions</Button>}><ol className="business-timeline">{[...quote.versions].reverse().map(x=><li key={x.number}><strong>Version {x.number}</strong><span>{x.reason}</span><small>{x.actor} · {formatDate(x.created)}</small></li>)}</ol></Section>
    <Section title="Approval and delivery history">{quote.events.length?<ul className="business-timeline">{[...quote.events].reverse().map((e,i)=><li key={i}><strong>{e.message}</strong><span>{e.actor} · v{e.version}</span><small>{formatDate(e.date)}</small></li>)}</ul>:<Empty text="No recorded workflow actions."/>}</Section>
   </div></DrawerBody>
  </Drawer>}
  {d.packages.length>1&&<Section title="Package comparison"><PackageComparison draft={d}/></Section>}
  {compare&&<Section title="Version comparison" sub="Choose two saved document versions. Pricing is recalculated from each snapshot."><div className="business-form"><div className="form-grid">{comparison.map((number,i)=><label key={i}>{i===0?'Previous version':'Revised version'}<select value={number} onChange={e=>setComparison(c=>i===0?[Number(e.target.value),c[1]]:[c[0],Number(e.target.value)])}>{quote.versions.map(v=><option value={v.number} key={v.number}>Version {v.number} · {v.reason}</option>)}</select></label>)}</div><p className="muted">Total change · {inr(compareTotals[1]-compareTotals[0])} · Overall discount {compareVersions[0].draft.discount}% → {compareVersions[1].draft.discount}%</p><div className="quote-compare">{compareVersions.map((ver,i)=><section key={i}><h3>Version {ver.number}</h3><DocumentPreview brand={workspace.org} number={quote.number+' · v'+ver.number} draft={ver.draft} pkg={ver.draft.packages[0]}/></section>)}</div></div></Section>}
  {modal==='review'&&<Dialog title="Owner approval" onClose={()=>setModal('')}><div className="dialog-form"><div className="business-review"><strong>{d.customer} · {inr(calculate(d,pkg).total)}</strong><span>Version {v.number} · {d.discount}% overall discount</span><span>{d.packages.some(p=>p.lines.some(l=>l.cost!==undefined&&l.rate!==null&&l.rate<l.cost))?'Margin warning: a line is below cost.':'No known below-cost lines.'}</span><span>{v.reason}</span><p className="muted">Owner WhatsApp preview: Review {quote.number} for {d.customer}. Approval applies to v{v.number}.</p></div><label>{approvalNeedsNote?'Approval reason required for below-cost items':'Modification or decision notes'}<textarea value={message} onChange={e=>setMessage(e.target.value)} rows={3}/></label><button className="button" onClick={()=>setVoice(!voice)}><Mic size={15}/> {voice?'Close voice input':'Voice modification request'}</button>{voice&&<VoiceInput value={message} onChange={setMessage}/>}<Feedback {...feedback}/><div className="page-actions"><button className="button" onClick={()=>setModal('')}>Save for later</button><button className="button" disabled={feedback.busy} onClick={()=>void action('revise')}>Request modification</button><button className="button" disabled={feedback.busy} onClick={()=>void feedback.run(async()=>{await quoteService.transition(scope,{id:quote.id,expectedVersion:v.number,action:'revise',note:'Owner opened a manual revision'});setModal('');setEditing(true)})}>Edit manually</button><button className="button danger" disabled={feedback.busy} onClick={()=>void action('reject')}>Reject</button><button className="button primary" disabled={feedback.busy||!valid||(approvalNeedsNote&&!message.trim())} onClick={()=>void action('approve')}>Approve quotation</button></div></div></Dialog>}
  {modal==='delivery'&&<Dialog title="Simulate customer delivery" onClose={()=>setModal('')}><div className="dialog-form"><p>Create a local demo portal for approved version {v.number} of {quote.number}.</p><ul className="list-disc ps-5 text-body-2-regular"><li>Email and WhatsApp · integration not connected</li><li>Signature requests and payments · integration not connected</li><li>PDF and Word · available from the quotation toolbar</li><li>Demo link · opens using this browser’s saved data</li></ul><Feedback {...feedback}/><div className="dialog-actions"><button className="button primary" disabled={feedback.busy} onClick={()=>void action('deliver')}>Confirm simulated delivery</button></div></div></Dialog>}
  {modal==='reservation'&&<Dialog title="Reserve property unit" onClose={()=>setModal('')}><form className="dialog-form" onSubmit={e=>{e.preventDefault();const input=new FormData(e.currentTarget);void feedback.run(()=>{const record=reserve(scope,quote.id,String(input.get('expiry')));notify('Unit reserved and inventory updated');navigate('estate','reservations~'+record.id)})}}><p>{d.property?.projectName} · {d.property?.unitName} · {d.customer}</p><label>Reservation expiry<input name="expiry" type="date" min={day()} defaultValue={day(7)} required/></label><Feedback {...feedback}/><button className="button primary" disabled={feedback.busy}>Confirm reservation</button></form></Dialog>}
  {modal==='handover'&&<Dialog title="Operational handover" onClose={()=>setModal('')}><form className="dialog-form" onSubmit={e=>{e.preventDefault();const f=new FormData(e.currentTarget);void feedback.run(async()=>{const p=await opsService.handover(scope,quote.id,{title:String(f.get('title')),owner:String(f.get('owner')),deadline:String(f.get('deadline')),milestones:String(f.get('milestones')),documents:String(f.get('documents'))});notify('Project and related tasks created');navigate('projects',p.id)})}}><p>{d.customer} · {quote.number} · {pkg.name} · {inr(calculate(d,pkg).total)}</p><label>Project or job name<input name="title" defaultValue={getPack(workspace.industry).handover+' · '+d.customer} required/></label><div className="form-grid"><label>Responsible employee<select name="owner" defaultValue={actor}>{owners.map(owner=><option key={owner}>{owner}</option>)}</select></label><label>Project deadline<input name="deadline" type="date" min={day()} defaultValue={day(14)} required/></label></div><label>Milestones and reminders<textarea name="milestones" defaultValue={d.milestones||'Confirm scope and delivery date; review payment milestones'}/></label><label>Required documents<input name="documents" defaultValue="Accepted quotation; confirmed scope"/></label><p className="muted">Creates the operational record, a delivery task and a payment reminder. {b.projects.length} projects currently in this workspace.</p><Feedback {...feedback}/><button className="button primary" disabled={feedback.busy}>Create operational record</button></form></Dialog>}
 </div>
}
