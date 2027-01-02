'use client'
import {useState} from 'react'
import {RiArrowLeftLine,RiMoreLine,RiSendPlaneLine} from '@remixicon/react'
import {Mic} from 'lucide-react'
import {Chip,type ChipColor} from '@/components/base/badges/chip'
import {Button} from '@/components/base/buttons/button'
import {Drawer,DrawerBody,DrawerHeader} from '@/components/base/drawer/drawer'
import {Dropdown,DropdownItem,DropdownPopover,DropdownTrigger} from '@/components/base/dropdown/dropdown'
import {Select,SelectItem} from '@/components/base/select/select'
import {dateLabel,owners} from '../crm'
import {day} from '../operations-data'
import {estate,isLapsed,reserve} from '../real-estate/model'
import {useReserve} from '../api/real-estate'
import {Dialog} from '../records'
import type {Quote} from './contracts'
import {getPack} from './industry'
import {actor,calculate,canReviewQuotation,current,deliveryService,draftIssues,hasBelowCost,isEditableQuotation,opsService,plainDraft,statusOf} from './model'
import {QuoteCanvas} from './quote-canvas'
import {QuoteComposer} from './quote-composer'
import {useQuoteDesk} from './quote-desk'
import {DocumentPreview,inr,PackageComparison} from './quote-document'
import {QuoteExport} from './quote-export'
import {SendQuote} from './quote-send'
import {PriceSources} from './quote-price-sources'
import {Empty,Feedback,navigate,Section,useFeedback,VoiceInput} from './ui'

export const stateColors:Record<string,ChipColor>={'Pending approval':'yellow',Approved:'blue',Sent:'cyan',Accepted:'lime',Rejected:'rose',Expired:'orange','Revision requested':'purple'}
export const formatDate=(value:string)=>value?dateLabel(value):'—'

export function QuoteDetail({quote,openLead}:{quote:Quote;openLead:(id:string)=>void}){
 const {scope,workspace,role,notify,b,data,act,live}=useQuoteDesk(),feedback=useFeedback()
 const reserveLive=useReserve()
 const [activity,setActivity]=useState(false)
 const [editing,setEditing]=useState(false),[modal,setModal]=useState(''),[message,setMessage]=useState(''),[compare,setCompare]=useState(false),[comparison,setComparison]=useState<[number,number]>([Math.max(1,current(quote).number-1),current(quote).number]),[selected,setSelected]=useState(''),[voice,setVoice]=useState(false)
 const v=current(quote),d=plainDraft(v.draft)
 const pkg=d.packages.find(p=>p.id===(selected||quote.responsePackage))??d.packages[0]
 const compareVersions=comparison.map(number=>quote.versions.find(v=>v.number===number)??quote.versions[0])
 const compareTotals=compareVersions.map(v=>calculate(v.draft,v.draft.packages[0]).total)
 const propertyReservation=d.property&&!live?estate(data).reservations.find(r=>r.quoteId===quote.id&&r.status!=='Cancelled'&&!isLapsed(r)):undefined
 const reviewer=canReviewQuotation(role,d,b.approvalRules)
 const approvalNeedsNote=!!b.approvalRules?.explainBelowCost&&hasBelowCost(d)
 const pending=quote.state==='Pending approval',readOnly=role==='Viewer'
 const canEdit=isEditableQuotation(quote)&&!readOnly
 const valid=!draftIssues(d).length
 const action=(id:string)=>feedback.run(async()=>{await act(quote,id,message);setModal('');setMessage('');notify('Quotation workflow updated')})
 const portal=()=>feedback.run(async()=>{const link=await deliveryService.preview(scope,quote.id,v.number);window.location.assign('/quote/'+link.token)})
 if(editing)return <QuoteComposer key={v.number} quote={quote} close={()=>setEditing(false)}/>
 const status=quote.archivedAt?'Archived':statusOf(quote)
 const editLabel=quote.state==='Draft'?'Edit draft':'Create revised draft'
 const openReservation=()=>live?void feedback.run(async()=>{await reserveLive(quote.id);navigate('estate','reservations')}):propertyReservation?navigate('estate','reservations~'+propertyReservation.id):setModal('reservation')
 const canReserve=quote.state==='Accepted'&&!!d.property&&workspace.industry==='real'&&(!!propertyReservation||!readOnly)
 const canHandover=!live&&quote.state==='Accepted'&&!quote.projectId&&!d.property&&!readOnly
 const canSubmit=!quote.archivedAt&&quote.state==='Draft'&&valid&&!readOnly
 // Whoever may approve does it in one step; anyone else asks for it.
 const mayApprove=!quote.archivedAt&&!readOnly&&reviewer&&(canSubmit||pending)
 const approveNow=()=>feedback.run(async()=>{
  const q=quote.state==='Draft'?await act(quote,'submit',''):quote
  // A below-cost line needs a written reason, which the review asks for.
  if(approvalNeedsNote){setModal('review');return}
  await act(q,'approve','');setModal('send');notify('Quotation approved')
 })
 const primary=canSubmit?{label:reviewer?'Approve quotation':'Request approval',run:()=>void(reviewer?approveNow():action('submit'))}
  :pending&&reviewer?{label:'Review approval',run:()=>setModal('review')}
  :quote.state==='Approved'&&valid&&!readOnly?{label:live?'Mark as sent':'Simulate delivery',run:()=>setModal('delivery')}
  :live&&quote.state==='Sent'&&!readOnly?{label:'Mark as accepted',run:()=>void action('accept')}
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
    <Chip color={stateColors[status]??'neutral'}>{!live&&status==='Sent'?'Sent (simulation)':status}</Chip>
   </div>
   <div className="flex flex-wrap items-center gap-2">
    <QuoteExport menu draft={d} pkg={pkg} brand={workspace.org} number={quote.number}/>
    {!quote.archivedAt&&!readOnly&&<Button variant="secondary" size="small" leadingIcon={RiSendPlaneLine} onClick={()=>setModal('send')}>Send</Button>}
    <Dropdown><DropdownTrigger className="button" aria-label="More quotation actions"><RiMoreLine size={17} aria-hidden/> More</DropdownTrigger><DropdownPopover aria-label="More quotation actions" variant="compact">
     {canEdit&&primary?.label!==editLabel&&<DropdownItem onSelect={()=>setEditing(true)}>{editLabel}</DropdownItem>}
     {live&&quote.state==='Sent'&&!readOnly&&<><DropdownItem onSelect={()=>void action('changes')}>Customer asked for changes</DropdownItem><DropdownItem onSelect={()=>void action('decline')}>Mark as declined</DropdownItem></>}
     {quote.portalToken&&primary?.label!=='Open customer portal'&&<DropdownItem onSelect={()=>void portal()}>Open customer portal</DropdownItem>}
     {d.leadId&&<DropdownItem onSelect={()=>openLead(d.leadId)}>View customer lead</DropdownItem>}
     <DropdownItem onSelect={()=>setActivity(true)}>Activity and versions</DropdownItem>
    </DropdownPopover></Dropdown>
    {primary&&<Button size="small" disabled={feedback.busy} onClick={primary.run}>{primary.label}</Button>}
   </div>
  </header>
  <Feedback {...feedback}/>
  {quote.state==='Draft'&&!quote.archivedAt&&!valid&&<p className="business-warning" role="note">It can be approved once these are filled in (use {editLabel}): {draftIssues(d).join('; ')}.</p>}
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
  {modal==='review'&&<Dialog title="Owner approval" onClose={()=>setModal('')}><div className="dialog-form"><div className="business-review"><strong>{d.customer} · {inr(calculate(d,pkg).total)}</strong><span>Version {v.number} · {d.discount}% overall discount</span><span>{d.packages.some(p=>p.lines.some(l=>l.cost!==undefined&&l.rate!==null&&l.rate<l.cost))?'Margin warning: a line is below cost.':'No known below-cost lines.'}</span><span>{v.reason}</span><PriceSources draft={d}/>{!live&&<p className="muted">Owner WhatsApp preview: Review {quote.number} for {d.customer}. Approval applies to v{v.number}.</p>}</div><label>{approvalNeedsNote?'Approval reason required for below-cost items':'Modification or decision notes'}<textarea value={message} onChange={e=>setMessage(e.target.value)} rows={3}/></label>{!live&&<button className="button" onClick={()=>setVoice(!voice)}><Mic size={15}/> {voice?'Close voice input':'Voice modification request'}</button>}{voice&&<VoiceInput value={message} onChange={setMessage}/>}<Feedback {...feedback}/><div className="page-actions"><button className="button" onClick={()=>setModal('')}>Save for later</button><button className="button" disabled={feedback.busy} onClick={()=>void action('revise')}>Request modification</button><button className="button" disabled={feedback.busy} onClick={()=>void feedback.run(async()=>{await act(quote,'revise','Owner opened a manual revision');setModal('');setEditing(true)})}>Edit manually</button><button className="button danger" disabled={feedback.busy} onClick={()=>void action('reject')}>Reject</button><button className="button primary" disabled={feedback.busy||!valid||(approvalNeedsNote&&!message.trim())} onClick={()=>void action('approve')}>Approve quotation</button></div></div></Dialog>}
  {modal==='send'&&<SendQuote draft={d} lead={data.leads.find(l=>l.id===d.leadId)} number={quote.number} total={inr(calculate(d,pkg).total)} business={workspace.org} approved={['Approved','Sent','Accepted'].includes(quote.state)} missing={quote.state==='Draft'?draftIssues(d):[]} approve={mayApprove?()=>void approveNow():undefined} close={()=>setModal('')} markSent={live&&quote.state==='Approved'&&valid?()=>setModal('delivery'):undefined}/>}
  {modal==='delivery'&&live&&<Dialog title="Mark as sent" onClose={()=>setModal('')}><div className="dialog-form"><p>Download the PDF or Word file and send it to the customer yourself. Nothing is sent from here. This records that version {v.number} went out and locks it.</p><Feedback {...feedback}/><div className="dialog-actions"><button className="button primary" disabled={feedback.busy} onClick={()=>void action('deliver')}>Mark as sent</button></div></div></Dialog>}
  {modal==='delivery'&&!live&&<Dialog title="Simulate customer delivery" onClose={()=>setModal('')}><div className="dialog-form"><p>Create a local demo portal for approved version {v.number} of {quote.number}.</p><ul className="list-disc ps-5 text-body-2-regular"><li>Email and WhatsApp · integration not connected</li><li>Signature requests and payments · integration not connected</li><li>PDF and Word · available from the quotation toolbar</li><li>Demo link · opens using this browser’s saved data</li></ul><Feedback {...feedback}/><div className="dialog-actions"><button className="button primary" disabled={feedback.busy} onClick={()=>void action('deliver')}>Confirm simulated delivery</button></div></div></Dialog>}
  {modal==='reservation'&&<Dialog title="Reserve property unit" onClose={()=>setModal('')}><form className="dialog-form" onSubmit={e=>{e.preventDefault();const input=new FormData(e.currentTarget);void feedback.run(()=>{const record=reserve(scope,quote.id,String(input.get('expiry')));notify('Unit reserved and inventory updated');navigate('estate','reservations~'+record.id)})}}><p>{d.property?.projectName} · {d.property?.unitName} · {d.customer}</p><label>Reservation expiry<input name="expiry" type="date" min={day()} defaultValue={day(7)} required/></label><Feedback {...feedback}/><button className="button primary" disabled={feedback.busy}>Confirm reservation</button></form></Dialog>}
  {modal==='handover'&&<Dialog title="Operational handover" onClose={()=>setModal('')}><form className="dialog-form" onSubmit={e=>{e.preventDefault();const f=new FormData(e.currentTarget);void feedback.run(async()=>{const p=await opsService.handover(scope,quote.id,{title:String(f.get('title')),owner:String(f.get('owner')),deadline:String(f.get('deadline')),milestones:String(f.get('milestones')),documents:String(f.get('documents'))});notify('Project and related tasks created');navigate('projects',p.id)})}}><p>{d.customer} · {quote.number} · {pkg.name} · {inr(calculate(d,pkg).total)}</p><label>Project or job name<input name="title" defaultValue={getPack(workspace.industry).handover+' · '+d.customer} required/></label><div className="form-grid"><label>Responsible employee<select name="owner" defaultValue={actor}>{owners.map(owner=><option key={owner}>{owner}</option>)}</select></label><label>Project deadline<input name="deadline" type="date" min={day()} defaultValue={day(14)} required/></label></div><label>Milestones and reminders<textarea name="milestones" defaultValue={d.milestones||'Confirm scope and delivery date; review payment milestones'}/></label><label>Required documents<input name="documents" defaultValue="Accepted quotation; confirmed scope"/></label><p className="muted">Creates the operational record, a delivery task and a payment reminder. {b.projects.length} projects currently in this workspace.</p><Feedback {...feedback}/><button className="button primary" disabled={feedback.busy}>Create operational record</button></form></Dialog>}
 </div>
}
