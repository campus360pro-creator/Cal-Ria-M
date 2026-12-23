'use client'
import {useState} from 'react'
import {RiFileAddLine,RiListCheck3,RiMoreLine,RiSettings3Line} from '@remixicon/react'
import {Chip} from '@/components/base/badges/chip'
import {Button} from '@/components/base/buttons/button'
import {Drawer,DrawerBody,DrawerHeader} from '@/components/base/drawer/drawer'
import {Dropdown,DropdownItem,DropdownPopover,DropdownTrigger} from '@/components/base/dropdown/dropdown'
import {Input} from '@/components/base/input/input'
import {Select,SelectItem} from '@/components/base/select/select'
import {Switch} from '@/components/base/switch/switch'
import {useLead,useLiveLeads} from '../api/leads'
import {useLiveQuote} from '../api/quotations'
import {useLiveViews} from '../api/saved-views'
import {downloadCsv} from '../crm'
import {costDraft,estate} from '../real-estate/model'
import {Dialog} from '../records'
import {SavedViewsManager} from '../saved-views-manager'
import type {Quote} from './contracts'
import {calculate,canApprove,canArchiveQuotation,canDeleteQuotation,current,isEditableQuotation,statusOf} from './model'
import {QuoteComposer} from './quote-composer'
import {useQuoteDesk} from './quote-desk'
import {formatDate,QuoteDetail,stateColors} from './quote-detail'
import {inr} from './quote-document'
import {QuoteInsights} from './quote-insights'
import {QuoteRules} from './quote-rules'
import {PriceBooks,TemplateDesigner} from './quote-settings'
import {QuoteSetup} from './quote-setup'
import {Empty,Feedback,Heading,navigate,Section,useFeedback} from './ui'

const states=['All quotations','Drafts','Pending approvals','Approved','Sent','Accepted','Rejected','Expired','Revision requested']
const stateLabel=(tab:string)=>tab==='Drafts'?'Draft':tab==='Pending approvals'?'Pending approval':tab
const matches=(q:Quote,tab:string)=>tab==='All quotations'||(tab==='Viewed'?!!q.portalViewedAt:statusOf(q)===stateLabel(tab))
const mainViews=['All quotations','Drafts','Pending approvals','Sent','Accepted']

const LIVE_ID=/^(edit-)?[0-9a-f]{8}-[0-9a-f-]{27}$/

/** A saved quotation with all its versions, loaded by id so a link works wherever it sits in the list. */
function LiveQuote({id,editing,openLead}:{id:string;editing:boolean;openLead:(id:string)=>void}){
 const {role}=useQuoteDesk(),{quote,loading,error}=useLiveQuote(id)
 if(loading)return <p role="status" className="muted">Loading quotation…</p>
 if(!quote)return <Empty text={error?.message??'Quotation unavailable in this workspace.'} action={()=>navigate('quotes')} label="Back to quotations"/>
 if(editing&&role!=='Viewer'&&isEditableQuotation(quote))return <QuoteComposer key={quote.id} quote={quote} entry="edit"/>
 return <QuoteDetail quote={quote} openLead={openLead}/>
}

/** "Create quotation" from a lead: waits for the lead, which may not be among the recent ones already loaded. */
function NewForLead({leadId}:{leadId:string}){
 const found=useLead(useLiveLeads(),leadId)
 if(found===undefined)return <p role="status" className="muted">Loading customer…</p>
 return <QuoteComposer initialLead={leadId} lead={found?.lead}/>
}

export function Quotations({route='',openLead}:{route?:string;openLead:(id:string)=>void}){
 const ctx=useQuoteDesk(),{b,role,workspace,notify,live}=ctx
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
 if(ctx.loading)return <p role="status" className="muted">Loading quotations…</p>
 if(ctx.error)return <Empty text={ctx.error.message}/>
 if(route.startsWith('cost-')&&workspace.industry==='real'){
  const [lead,unit]=route.slice(5).split(':')
  try{return <QuoteComposer key={route} initialLead={lead} initialDraft={costDraft(estate(ctx.data),ctx.data,lead,unit)}/>}
  catch(error){return <Empty text={error instanceof Error?error.message:'Cost sheet unavailable'} action={()=>navigate('estate','match~'+lead)} label="Back to property matching"/>}
 }
 if(route==='new'||route.startsWith('new-')||route==='manual'||route==='template-gallery'||route==='opportunity'){
  if(readOnly)return <Empty text="Your workspace access is read-only."/>
  if(live&&route.startsWith('new-'))return <NewForLead key={route} leadId={route.slice(4)}/>
  return <QuoteComposer key={workspace.id+route} initialLead={route.startsWith('new-')?route.slice(4):undefined} entry={route==='manual'?'edit':route==='template-gallery'?'template':route==='opportunity'?'opportunity':'assistant'}/>
 }
 if(live&&(route==='setup'||route==='templates'||route==='catalogues'))return <QuoteSetup key={route} catalogues={route==='catalogues'}/>
 if(route==='templates')return <TemplateDesigner/>
 if(route==='rules')return <QuoteRules/>
 if(route==='price-books')return <PriceBooks/>
 if(live&&LIVE_ID.test(route))return <LiveQuote key={route} id={route.replace(/^edit-/,'')} editing={route.startsWith('edit-')} openLead={openLead}/>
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
  const changed=await ctx.manage(quote,action)
  notify(action==='duplicate'?'Quotation duplicated':action==='archive'?'Quotation archived':action==='restore'?'Quotation restored':'Draft deleted')
  if(action==='duplicate'&&changed)navigate('quotes',changed.id)
 })
 const exportRows=()=>downloadCsv('quotations.csv',[['Number','Title','Customer','Industry','Version','Amount INR','Status','Follow-up'],...visibleRows.filter(q=>!selected.length||selected.includes(q.id)).map(q=>{const v=current(q);return [q.number,v.draft.title,v.draft.customer,q.industry,v.number,calculate(v.draft,v.draft.packages[0]).total,statusOf(q),v.draft.followUp]})])
 function select(name:string){
  setSelected([])
  if(name==='Templates')navigate('quotes','templates')
  else if(name==='Price books')navigate('quotes','price-books')
  else if(name==='Supplier catalogues')navigate('quotes','catalogues')
  else if(name==='Reports'||name==='Archived')navigate('quotes',name.toLowerCase())
  else {setTab(name);if(route)navigate('quotes',Object.keys(linkedTab).find(key=>linkedTab[key]===name)??'')}
 }
 return <div className="business-page quotation-register">
  <Heading title="Quotations" description="" actions={<><Button variant="secondary" leadingIcon={RiListCheck3} onClick={()=>navigate('quotes','rules')}>Rules</Button>{live&&canApprove(role)&&<Button variant="secondary" leadingIcon={RiSettings3Line} onClick={()=>navigate('quotes','setup')}>Quotation setup</Button>}<Button leadingIcon={RiFileAddLine} disabled={readOnly} onClick={()=>navigate('quotes','new')}>Create quotation</Button></>}/>
  {live&&!live.setup?.profile.configured&&canApprove(role)&&<section className="qs-step" aria-label="Finish quotation setup"><div className="qs-body"><h2 className="text-headline-medium text-text-primary">Set up your quotations once</h2><p className="text-body-2-regular text-text-secondary">Add your details, upload a few past quotations and set your rules. Every new quotation then starts in your style.</p><Button size="small" onClick={()=>navigate('quotes','setup')}>Start setup</Button></div></section>}
  <Feedback {...feedback}/>
  <div className="quotation-register-controls">
   <div className="quotation-quiet flex min-w-0 flex-wrap items-center gap-1" role="group" aria-label="Quotation status filters">
    {mainViews.map(name=><Button key={name} size="small" variant={visible===name?'secondary':'ghost'} aria-pressed={visible===name} onClick={()=>select(name)}>{name}<span className="ms-2 text-caption-1-semibold text-text-secondary">{b.quotes.filter(q=>!q.archivedAt&&matches(q,name)).length}</span></Button>)}
    <Dropdown><DropdownTrigger className="button" aria-label="More quotation views">{mainViews.includes(visible)?'More views':visible}</DropdownTrigger><DropdownPopover aria-label="More quotation views" variant="compact">
     {states.filter(state=>!mainViews.includes(state)).concat(live?['Reports','Archived','Price books','Supplier catalogues']:['Viewed','Reports','Archived','Version history','Templates','Price books']).map(view=><DropdownItem key={view} selected={visible===view} onSelect={()=>select(view)}>{view}</DropdownItem>)}
     {canApprove(role)&&<DropdownItem onSelect={()=>{setThreshold(String(b.approvalRules?.ownerAbove??0));setExplain(!!b.approvalRules?.explainBelowCost);setRulesOpen(true)}}>Approval rules</DropdownItem>}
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
    return <tr key={q.id} role="row"><td role="cell"><input type="checkbox" aria-label={'Select '+q.number} checked={selected.includes(q.id)} onChange={e=>setSelected(prev=>e.target.checked?[...prev,q.id]:prev.filter(id=>id!==q.id))}/></td><td role="cell"><button className="business-record" onClick={()=>navigate('quotes',openId(q,readOnly))}><strong>{d.title}</strong><small>{q.number}</small></button><small className="quotation-mobile-customer">{d.customer||'—'} · {formatDate(v.created)}</small></td><td role="cell">{d.customer||'—'}</td><td role="cell">{inr(calculate(d,d.packages[0]).total)}</td><td role="cell"><Chip color={q.archivedAt?'neutral':stateColors[statusOf(q)]??'neutral'}>{q.archivedAt?'Archived':!live&&statusOf(q)==='Sent'?'Sent (simulation)':statusOf(q)}</Chip></td><td role="cell" className="whitespace-nowrap">{formatDate(v.created)}</td><td role="cell"><button className="text-link" aria-label={quoteNextStep(q,role)+' '+q.number} onClick={()=>navigate('quotes',openId(q,readOnly))}>{quoteNextStep(q,role)}</button>{openId(q,readOnly)!==q.id&&<button className="text-link ms-3" aria-label={'Preview '+q.number} onClick={()=>navigate('quotes',q.id)}>Preview</button>}{q.state==='Sent'&&d.followUp&&<div className="muted">{formatDate(d.followUp)}</div>}</td><td role="cell"><Dropdown><DropdownTrigger aria-label={'Actions for '+q.number} className="button"><RiMoreLine size={17} aria-hidden/></DropdownTrigger><DropdownPopover aria-label={'Actions for '+q.number}>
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
    <Button disabled={feedback.busy||!threshold.trim()} onClick={()=>void feedback.run(async()=>{
     await ctx.saveRules({ownerAbove:Number(threshold),explainBelowCost:explain})
     setRulesOpen(false);notify('Approval rules saved')
    })}>Save approval rules</Button>
   </div></DrawerBody>
  </Drawer>}
  {deleteId&&<Dialog title="Permanently delete draft?" onClose={()=>setDeleteId('')}><p>This removes the archived draft and its version history.</p><div className="page-actions"><Button variant="secondary" onClick={()=>setDeleteId('')}>Cancel</Button><Button onClick={()=>{const target=b.quotes.find(item=>item.id===deleteId);setDeleteId('');if(target)void manage(target,'delete')}}>Delete draft</Button></div></Dialog>}
 </div>
}

/** A draft opens where it can be worked on; everything else opens as the finished page. */
const openId=(quote:Quote,readOnly:boolean)=>!readOnly&&!quote.archivedAt&&statusOf(quote)==='Draft'?'edit-'+quote.id:quote.id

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
