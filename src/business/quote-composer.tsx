'use client'
import {useEffect,useRef,useState} from 'react'
import {RiArrowLeftLine,RiFileAddLine,RiFileCopyLine,RiPaletteLine} from '@remixicon/react'
import {Chip} from '@/components/base/badges/chip'
import {Button} from '@/components/base/buttons/button'
import {CommandPalette,CommandPaletteItem,CommandPaletteSection} from '@/components/base/command-palette/command-palette'
import {Drawer,DrawerBody,DrawerFooter,DrawerHeader} from '@/components/base/drawer/drawer'
import {Dropdown,DropdownItem,DropdownPopover,DropdownTrigger} from '@/components/base/dropdown/dropdown'
import {FileUpload} from '@/components/base/file-upload/file-upload'
import {Input} from '@/components/base/input/input'
import {ScrollFade,useScrollFade} from '@/components/foundations/scroll-fade/scroll-fade'
import type {Lead} from '../crm'
import {day} from '../operations-data'
import type {PriceItem,Quote,QuoteDraft,QuoteLine,QuoteTemplate} from './contracts'
import {blankLine,calculate,canApprove,createDraft,current,draftIssues,isUsablePrice,saveQuoteDefaults} from './model'
import type {QuoteProposal} from './quote-assistant'
import {QuoteCanvas} from './quote-canvas'
import {QuoteCapture} from './quote-capture'
import {copyOf,useQuoteDesk} from './quote-desk'
import {listed,type UsablePrice} from '../api/quotations'
import {QuoteDetailsPanel} from './quote-details-panel'
import {PricePicker} from './quote-price-picker'
import {ThemePicker} from './quote-design-picker'
import {useFitHeight} from './use-fit-height'
import {SplitPane} from './split-pane'
import {uid} from '../crm'
import {missingDetails,QuoteFollowUp} from './quote-followup'
import {readIntake,type Intake} from './quote-intake'
import {QuoteReferences} from './quote-references'
import {PriceSources} from './quote-price-sources'
import {DocumentPreview,inr} from './quote-document'
import {useQuoteDraft} from './quote-draft-session'
import {QuoteExport} from './quote-export'
import {priceFor} from './quote-pricing'
import {brandedTemplate,templateChoices,type Brand} from './quote-templates'
import {applyOffer,parseOffer} from './bsk-offer'
import {applyList,parseList,priceLine} from './quote-list'
import {withoutEmptySections} from './quote-sections'
import {DragBar} from './split-pane'
import {profileDraft,THEMES,withDemoRules,withTheme} from './quote-themes'
import {Feedback,navigate,Tabs,useFeedback} from './ui'

/** What is printed under the customer's name, from their lead. */
const detailsOf=(lead?:Lead)=>lead&&[lead.company,lead.phone,lead.email].filter(Boolean).join('\n').slice(0,500)||undefined

/** True until the first composer closes when the page was loaded (or reloaded) straight on a new quotation. */
let openedOnNewQuote=typeof window!=='undefined'&&window.location.hash.startsWith('#quotes/new')

function quoteExamples(industry:string){
 const examples:Record<string,string[]>={real:['Quote for a 2 BHK apartment','Include parking charges'],interiors:['Quote for modular kitchen installation','Add two site visits'],education:['Quote for an enrolment package'],health:['Estimate for a full-body check-up','Add a follow-up consultation'],loans:['Fee quote for a ₹40 lakh home loan','Add document pickup charges'],general:['Quote for 10 software licences','Add one year of support'],events:['Quote for a 100-guest event']}
 return examples[industry]??['Quote for a site visit and installation','2 hours of support at INR 2500 each']
}

export function QuoteComposer({initialLead,lead,initialDraft,quote,close,entry}:{initialLead?:string;lead?:Lead;initialDraft?:QuoteDraft;quote?:Quote;close?:()=>void;entry?:'assistant'|'edit'|'template'|'opportunity'}){
 const desk=useQuoteDesk(),{data,b,scope,workspace,notify,role,live}=desk, feedback=useFeedback()
 const profile=live?.setup?.profile
 const previous=quote?current(quote):undefined
 const original=lead??data.leads.find(l=>l.id===initialLead)
 const qualification=b.qualifications.find(q=>q.leadId===initialLead)
 const defaults=b.quoteDefaults
 const templateId=defaults?.templateId??'starter-professional'
 const defaultBrand=defaults?.brand??{name:workspace.org}
 const templateFor=(id:string,branding:Brand):QuoteTemplate=>{
  const existing=b.templates.find(t=>t.id===id&&t.status==='Active')
  return existing?{...existing,businessName:branding.name,businessContact:branding.contact??existing.businessContact,logoData:branding.logoData??existing.logoData,logoName:branding.logoName??existing.logoName}:brandedTemplate(id.replace(/^starter-/,''),branding)
 }
 const readOnly=role==='Viewer'
 const [reloaded]=useState(()=>openedOnNewQuote)
 useEffect(()=>()=>{openedOnNewQuote=false},[])
 const asksFirst=!quote&&!initialDraft&&entry==='assistant'&&!reloaded
 const session=useQuoteDraft('quotation-recovery:'+JSON.stringify([scope.workspaceId,quote?.id,previous?.number,initialLead,initialDraft?.property?.unitId]),()=>{
  if(previous)return structuredClone(previous.draft)
  if(initialDraft)return initialDraft
  const base=profile?profileDraft(profile,workspace.org,original):createDraft(original,templateFor(templateId,defaultBrand))
  // The business's own theme, else Classic.
  const ruled=!profile&&b.quoteRules?withDemoRules(base,b.quoteRules):base
  return withoutEmptySections({...ruled,...(!profile&&{terms:'',milestones:''}),template:withTheme(ruled.template,(profile?.configured?profile.theme:!profile?b.quoteRules?.theme:undefined)??'classic'),customerDetails:detailsOf(original),
   title:original?'Quotation for '+original.name:'Quotation',requirements:qualification?Object.values(qualification.answers).filter(Boolean).join(' · '):''})
 },readOnly,asksFirst)
 const {draft,update:setDraft}=session
 const isNew=!previous&&!initialDraft
 const brand:Brand={
  name:draft.template.businessName??workspace.org,contact:draft.template.businessContact,
  logoData:draft.template.logoData,logoName:draft.template.logoName
 }
 const setTemplate=(patch:Partial<QuoteTemplate>)=>setDraft(d=>({...d,template:{...d.template,...patch}}),true)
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
 const [workspaceOpen,setWorkspaceOpen]=useState(!!initialDraft||!!previous||entry==='edit')
 useEffect(()=>{
  if(session.status==='Recovered from this browser')setWorkspaceOpen(true)
 },[session.status])
 const [panel,setPanel]=useState<'branding'|'review'|null>(null)
 const [fromQuote,setFromQuote]=useState(false)
 const conversationFade=useScrollFade()
 const conversationEnd=useRef<HTMLDivElement>(null)
 const [mobile,setMobile]=useState(entry==='edit'||initialDraft||previous?'Preview':'Details')
 const [side,setSide]=useState<'Steps'|'Ask AI'>('Steps')
 const fitHeight=useFitHeight()
 const [picker,setPicker]=useState<'customer'|'price'|null>(entry==='opportunity'?'customer':null)
 const [input,setInput]=useState('')
 const [files,setFiles]=useState<File[]>([])
 const [proposal,setProposal]=useState<(QuoteProposal&{questions:string[]})|null>(null)
 useEffect(()=>{if(proposal)setSide('Ask AI')},[proposal])
 const [conversation,setConversation]=useState<{request:string;changes:string[];questions:string[];reply?:string}[]>([])
 const [savedQuote,setSavedQuote]=useState<Quote>()
 const activePackage=Math.min(active,draft.packages.length-1)
 const pkg=draft.packages[activePackage]
 const issues=draftIssues(draft)
 const chooseLead=(id:string)=>{
  const lead=data.leads.find(l=>l.id===id)
  // Live: their qualification answers arrive a moment later and fill the requirement only if it is still empty.
  if(live&&id)live.requirementsOf(id).then(text=>{if(text)setDraft(d=>d.leadId===id&&!d.requirements?{...d,requirements:text}:d)}).catch(()=>{})
  const answers=b.qualifications.find(q=>q.leadId===id)?.answers
  setDraft(d=>({...d,leadId:id,customer:lead?.name??'',customerDetails:detailsOf(lead),title:d.title==='Quotation'||d.title==='Quotation for '+d.customer?(lead?'Quotation for '+lead.name:'Quotation'):d.title,requirements:!d.requirements&&answers?Object.values(answers).filter(Boolean).join(' · '):d.requirements}))
 }
 const save=(submit:boolean)=>feedback.run(async()=>{
  let q=await desk.save(savedQuote??quote,draft,reason.trim()||(previous?'Revised quotation':'Created quotation'))
  setSavedQuote(q)
  if(submit)q=await desk.act(q,'submit')
  session.clear()
  notify(submit?'Quotation sent for owner approval':'Quotation draft saved')
  if(close)close()
  navigate('quotes',q.id)
 })
 const availableTemplates=[
  ...templateChoices.map(item=>templateFor('starter-'+item.id,brand)),
  ...b.templates.filter(item=>item.status==='Active').map(item=>templateFor(item.id,brand))
 ]
 const [references,setReferences]=useState<Intake[]>([]),[useReferences,setUseReferences]=useState(true)
 const [followUp,setFollowUp]=useState<{draft:QuoteDraft;questions:string[]}>()
 /** From the start screen: keep the prices in the files, draft from the request, then ask for what is missing. */
 const generate=()=>feedback.run(async()=>{
  // A short priced list in the BSK theme is read here, so the page comes out the same every time and no AI is used.
  const offer=draft.template.theme==='offer'?parseOffer(input):null
  if(offer){
   setDraft(d=>applyOffer(d,offer,day(15)))
   if(offer.unknown.length)notify('No saved description for: '+offer.unknown.join(', '))
   setInput('');setWorkspaceOpen(true);setMobile('Preview')
   return
  }
  // An item list (typed, pasted or read from a photo) is matched field by field here, without AI.
  const list=parseList(input)
  if(list){
   let missing=0,looked=0
   if(live&&!list.rateList)for(const line of list.lines.filter(l=>l.rate===null&&!l.unread)){
    if(priceLine(line,await live.findPrices(line.name.slice(0,200))))looked++
    else missing++
   }
   const unread=list.lines.filter(l=>l.unread).length
   setDraft(d=>applyList(d,list,/\b(gst|tax)\b/i.test(input),day(15)))
   if(looked||missing||unread)notify([looked&&`${looked} rates came from your price list, check them.`,missing&&`${missing} items need a rate.`,unread&&`${unread} lines need checking against the original.`].filter(Boolean).join(' '))
   setInput('');setWorkspaceOpen(true);setMobile('Preview')
   return
  }
  const found=useReferences?references.flatMap(f=>f.prices):[]
  const items:PriceItem[]=found.map(p=>({id:uid(),...p,effective:day(),validUntil:'',status:'Pending',version:1,source:'Uploaded file'}))
  if(items.length){
   const added=await desk.addPrices(items,'Uploaded file',canApprove(role))
   if(added)notify(`${added} prices saved to the price list${canApprove(role)?'':', waiting for approval'}`)
   setReferences([])
  }
  // "Use the previous quotation for this customer" needs the records, which only the agent looks up.
  if(live&&/\b(previous|last|earlier|same as|past)\b/i.test(input)){
   const r=await live.agent(input.slice(0,8000),[],draft,activePackage)
   if(!r.draft)throw Error(r.reply)
   setProposal({draft:r.draft,changes:[...r.changes,...(r.sources.length?['Looked at: '+r.sources.join(', ')]:[])],questions:r.questions})
   setWorkspaceOpen(true)
   return
  }
  const usable=[...items.filter(()=>canApprove(role)).map(p=>({...p,status:'Approved' as const})),...b.prices]
  const result=await desk.propose(input,draft,activePackage,availableTemplates,usable)
  // A price file without GST stores 0. That is "not stated", not "no GST", so it is asked unless the request speaks of tax.
  const taxSaid=/\b(gst|tax)\b/i.test(input)
  const asked=result.draft.packages[0].lines.map(l=>({...l,...(l.tax===0&&!taxSaid&&draft.template.showTax&&{tax:null})}))
  const proposed={...result.draft,packages:result.draft.packages.map((p,i)=>i===0?{...p,lines:asked}:p)}
  if(missingDetails(proposed).length){setFollowUp({draft:proposed,questions:result.questions});return}
  setProposal(result)
  setWorkspaceOpen(true)
 })
 /** Signed in: the agent looks up customers, earlier quotations, prices and the member's knowledge, or asks back. */
 const askAgent=async()=>{
  // A pasted item list is added line by line as written, without AI.
  const list=parseList(input)
  if(list){
   const added=applyList(draft,list,draft.template.showTax,draft.validUntil||day(15)).packages[0].lines
   const next={...draft,customer:list.customer||draft.customer,packages:draft.packages.map((p,i)=>i===0?{...p,lines:[...p.lines.filter(l=>l.description.trim()),...added]}:p)}
   setProposal({draft:next,changes:added.map(l=>`Add ${l.description} · ${l.quantity} · ${l.rate===null?'rate needed':inr(l.rate)}`),questions:[]})
   setWorkspaceOpen(true)
   return
  }
  // Only what is still unanswered goes along: an applied request sent again would be applied twice.
  const open=conversation.slice(conversation.findLastIndex(t=>!t.reply)+1).slice(-6)
  const history=open.flatMap(t=>[{role:'user' as const,text:t.request.slice(0,8000)},{role:'assistant' as const,text:t.reply!.slice(0,8000)}])
  const r=await live!.agent(input.slice(0,8000),history,draft,activePackage)
  if(!r.draft){setConversation(c=>[...c,{request:input,changes:[],questions:[],reply:r.reply}]);setInput('');return}
  setProposal({draft:r.draft,changes:[...r.changes,...(r.sources.length?['Looked at: '+r.sources.join(', ')]:[])],questions:r.questions})
  setWorkspaceOpen(true)
 }
 const propose=()=>feedback.run(async()=>{
  if(live){await askAgent();return}
  const result=await desk.propose(input,draft,activePackage,availableTemplates)
  setProposal(result)
  setWorkspaceOpen(true)
 })
 useEffect(()=>{
  const scroll=conversationEnd.current?.parentElement
  if(scroll&&(proposal||conversation.length))scroll.scrollTop=scroll.scrollHeight
 },[proposal,conversation.length])
 function applyProposal(){
  if(!proposal)return
  // A priced item whose quantity was not said counts as one, so that the total is worked out.
  const unsaid=proposal.draft.packages.flatMap(p=>p.lines).filter(l=>l.rate!==null&&!(l.quantity>0)).length
  setDraft({...proposal.draft,packages:proposal.draft.packages.map(p=>({...p,lines:p.lines.map(l=>l.rate!==null&&!(l.quantity>0)?{...l,quantity:1}:l)}))})
  if(unsaid)notify(`Quantity was not given for ${unsaid===1?'1 item':unsaid+' items'}, so 1 is used. Change it in the table.`)
  setConversation([...conversation,{request:input,changes:proposal.changes,questions:proposal.questions}])
  setProposal(null)
  setInput('')
 }
 function addPrice(item:PriceItem|undefined,extra:Partial<QuoteLine>={}){
  if(item)setDraft(d=>({...d,packages:d.packages.map((p,i)=>i===activePackage?{...p,lines:[...p.lines.filter(l=>l.description.trim()||l.rate!==null),{...blankLine(),section:p.lines.at(-1)?.section,description:item.name,unit:item.unit,tax:item.tax,cost:item.cost||undefined,hsn:item.hsn,length:item.length,width:item.width,priceItemId:item.id,...priceFor(item,desk.customerTypes,d.customerType,!!d.categoryDiscount),...extra}]}:p)}))
 }
 const addFound=(p:UsablePrice)=>addPrice(listed(p),{origin:p.origin??undefined,tax:p.taxPercent??profile?.defaultTaxPercent??null})
 const exit=()=>close?close():draft.property?navigate('estate','match~'+draft.leadId):navigate('quotes')
 const customerPicker=picker==='customer'&&<CommandPalette isOpen onOpenChange={open=>{if(!open)setPicker(null)}} shortcut={false} aria-label="Choose customer" onAction={key=>{chooseLead(String(key));setPicker(null)}}>
  <CommandPaletteSection title="CRM customers">{data.leads.map(lead=><CommandPaletteItem key={lead.id} id={lead.id} description={lead.company}>{lead.name}</CommandPaletteItem>)}</CommandPaletteSection>
 </CommandPalette>
 if(followUp)return <QuoteFollowUp draft={followUp.draft} questions={followUp.questions} onBack={()=>setFollowUp(undefined)} onDone={filled=>{setDraft(filled);setFollowUp(undefined);setInput('');setWorkspaceOpen(true);setMobile('Preview')}}/>
 if(!workspaceOpen&&session.status!=='Recovered from this browser')return <div className="quotation-entry qs-split quotation-quiet">
  <Button variant="ghost" size="small" leadingIcon={RiArrowLeftLine} onClick={exit}>Quotations</Button>
  <SplitPane store="quote-new-split" initial={32} left={<div className="quotation-entry-content qs-start">
   <div className="flex flex-col gap-2"><h1 className="text-title-1-medium text-text-primary">Let’s create your quotation.</h1><p className="text-body-regular text-text-secondary">Three quick choices, then you edit the details on the next screen.</p></div>
   <Feedback {...feedback}/>
   {session.unsaved&&<div className="business-warning" role="note"><p>You have an unsaved quotation{session.unsaved.customer?' for '+session.unsaved.customer:''}.</p><Button size="small" variant="secondary" onClick={()=>{session.resume();setWorkspaceOpen(true);setMobile('Preview')}}>Continue it</Button></div>}
   {live&&!live.setup?.assistantReady&&<p className="business-warning" role="note">The AI assistant is not set up on the server yet. You can still write quotations yourself.</p>}
   <section className="qs-step" aria-labelledby="qs-who"><span className="qs-num" aria-hidden>1</span><div className="qs-body">
    <h2 id="qs-who" className="text-headline-medium text-text-primary">Who is it for?</h2>
    <div className="flex flex-wrap items-center gap-2"><Button size="small" variant="secondary" onClick={()=>setPicker('customer')}>{draft.customer||'Choose a customer'}</Button><span className="text-body-2-regular text-text-tertiary">{draft.customer?'Linked to their lead, calls and history.':'Optional now. You can add it later.'}</span></div>
   </div></section>
   <section className="qs-step" aria-labelledby="qs-look"><span className="qs-num" aria-hidden>2</span><div className="qs-body">
    <h2 id="qs-look" className="text-headline-medium text-text-primary">Which theme?</h2>
    <ThemePicker draft={draft} onSelect={key=>setDraft(d=>({...d,template:withTheme(d.template,key)}))}/>
   </div></section>
   <section className="qs-step" aria-labelledby="qs-how"><span className="qs-num" aria-hidden>3</span><div className="qs-body">
    <h2 id="qs-how" className="text-headline-medium text-text-primary">How do you want to start?</h2>
    <div className="qs-ai">
     <p className="text-body-medium text-text-primary">Describe it and AI drafts the items and prices</p>
     <QuoteCapture label="Quote instructions" submitLabel="Generate quotation" value={input} onChange={setInput} initialAttachments={files} onAttachmentsChange={setFiles} onSubmit={()=>void generate()} busy={feedback.busy} local={!live} read={live?.read??(async file=>({kind:'text' as const,text:(await readIntake(file,null)).text.slice(0,12_000),truncated:false}))}/>
     <QuoteReferences live={live} files={references} onChange={setReferences} use={useReferences} onUse={setUseReferences}/>
     <div className="flex flex-wrap gap-2" aria-label="Example prompts">{quoteExamples(workspace.industry).map(example=><Button size="small" variant="secondary" key={example} onClick={()=>setInput(example)}>{example}</Button>)}</div>
    </div>
    <p className="qs-or text-body-2-regular text-text-tertiary">or</p>
    <div className="qs-choices">
     <button type="button" className="qs-choice" aria-label="Blank document" onClick={()=>{setWorkspaceOpen(true);setMobile('Preview')}}><RiFileAddLine size={20} aria-hidden/><span><strong>Blank document</strong><small>Add items and prices yourself</small></span></button>
     <button type="button" className="qs-choice" aria-label="Existing quotation" onClick={()=>setFromQuote(true)}><RiFileCopyLine size={20} aria-hidden/><span><strong>Existing quotation</strong><small>Copy one you sent before</small></span></button>
    </div>
   </div></section>
  </div>} right={<aside className="qs-preview" aria-label="Selected theme"><DocumentPreview thumbnail brand={workspace.org} number="Draft" draft={draft} pkg={pkg}/></aside>}/>
  {customerPicker}
  {fromQuote&&<CommandPalette isOpen shortcut={false} aria-label="Choose an existing quotation" onOpenChange={setFromQuote} onAction={key=>{
   const source=b.quotes.find(item=>item.id===key)
   if(source){
    setDraft(copyOf(source,day(profile?.validityDays??30),profile?.customerTypes))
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
    <Button size="small" variant="secondary" disabled={!session.canUndo||!!proposal} onClick={()=>session.step('undo')}>Undo</Button>
    <Button size="small" variant="secondary" disabled={!session.canRedo||!!proposal} onClick={()=>session.step('redo')}>Redo</Button>
    <Dropdown><DropdownTrigger className="button" aria-label="Change theme" isDisabled={readOnly||!!proposal}><RiPaletteLine size={16} aria-hidden/> {'Theme: '+(THEMES.find(t=>t.key===draft.template.theme)?.name??'choose one')}</DropdownTrigger><DropdownPopover aria-label="Quotation themes">
     {THEMES.map(theme=><DropdownItem key={theme.key} selected={draft.template.theme===theme.key} onSelect={()=>setDraft(d=>({...d,template:withTheme(d.template,theme.key)}))}><span className="flex flex-col"><span>{theme.name}</span><span className="text-caption-1-medium text-text-secondary">{theme.description}</span></span></DropdownItem>)}
    </DropdownPopover></Dropdown>
    <label className="tpl-check"><input type="checkbox" checked={draft.template.showTax} disabled={readOnly||!!proposal} onChange={e=>setTemplate({showTax:e.target.checked})}/>GST column</label>
    <label className="tpl-check"><input type="checkbox" checked={draft.wording?.spacing==='compact'} disabled={readOnly||!!proposal} onChange={e=>setDraft(d=>({...d,wording:{...d.wording,spacing:e.target.checked?'compact':''}}))}/>Compact spacing</label>
    {!live&&<Button size="small" variant="secondary" disabled={readOnly||!!proposal} onClick={()=>setPanel('branding')}>Branding</Button>}
    <Button size="small" variant="secondary" disabled={feedback.busy||readOnly||!!proposal} onClick={()=>void save(false)}>Save draft</Button>
    <Button size="small" disabled={readOnly||!!proposal} onClick={()=>setPanel('review')}>Review quotation</Button>
   </div>
  </header>
  <Feedback {...feedback}/>
  <div className="quote-mobile-tabs"><Tabs items={['Details','Preview']} active={mobile} onSelect={setMobile}/></div>
  <div ref={fitHeight} className="quote-studio quotation-editor-grid" data-mobile-panel={mobile}>
   <section className="quote-assistant-panel quotation-conversation" aria-label="Quotation assistant">
    <div className="qs-side-tabs" role="tablist" aria-label="Editor panel">{(['Steps','Ask AI'] as const).map(s=><button key={s} type="button" role="tab" aria-selected={side===s} onClick={()=>setSide(s)}>{s==='Steps'?'Details':'Ask AI'}</button>)}{!live&&<Chip variant="caption" color="soft">Demo mode</Chip>}</div>
    {side==='Steps'&&<fieldset className="contents" disabled={readOnly||!!proposal}><QuoteDetailsPanel desk={desk} draft={draft} pkg={pkg} change={setDraft} selectPackage={setActive} pickCustomer={()=>setPicker('customer')} issues={issues}/></fieldset>}
    {side==='Ask AI'&&<>
    <div className="relative min-h-0 flex-1">
     <div className="quotation-conversation-scroll" onScroll={conversationFade.onScroll} tabIndex={0} aria-label="Conversation history">
      {conversation.length===0&&!proposal&&<p className="text-body-regular text-text-secondary">Ask to add an item, change a quantity, or update payment terms.</p>}
      {conversation.map((turn,index)=><div key={index} className="flex flex-col gap-3"><p className="ms-4 self-end whitespace-pre-wrap rounded-xl bg-background-secondary-default px-3 py-2 text-body-regular">{turn.request}</p><div className="text-body-2-regular">{turn.reply?<p className="whitespace-pre-wrap">{turn.reply}</p>:<><strong className="text-body-2-medium">Applied to the draft</strong><ul className="list-disc ps-4">{turn.changes.map((change,i)=><li key={i}>{change}</li>)}</ul></>}{turn.questions.length>0&&<><strong className="text-body-2-medium">Still to answer</strong><ul className="list-disc ps-4">{turn.questions.map((question,i)=><li key={i}>{question}</li>)}</ul></>}</div></div>)}
      {proposal&&<section className="flex flex-col gap-2 rounded-xl border border-border-button-default p-3" aria-label="Proposed quotation changes">
       <p className="whitespace-pre-wrap text-body-regular">{input}</p>
       <h3 className="text-body-medium">{proposal.changes.length?'Proposed changes':'Nothing to change yet'}</h3>
       <ul className="list-disc ps-4 text-body-2-regular">{proposal.changes.map((change,index)=><li key={index}>{change}</li>)}</ul>
       {proposal.questions.length>0&&<div className="text-body-2-regular"><strong className="text-body-2-medium">Please confirm</strong><ul className="list-disc ps-4">{proposal.questions.map((question,index)=><li key={index}>{question}</li>)}</ul></div>}
       <p className="text-body-2-medium">Total {inr(calculate(draft,pkg).total)} → {inr(calculate(proposal.draft,proposal.draft.packages[activePackage]).total)}</p>
       <div className="flex flex-wrap gap-2"><Button size="small" disabled={!proposal.changes.length} onClick={applyProposal}>Apply changes</Button><Button size="small" variant="ghost" onClick={()=>setProposal(null)}>Discard proposal</Button></div>
      </section>}
      {!proposal&&issues.length>0&&<details className="text-body-2-regular text-text-secondary"><summary className="cursor-pointer text-body-2-medium">What still needs confirmation?</summary><ul className="mt-2 list-disc ps-4">{issues.map((issue,i)=><li key={i}>{issue}</li>)}</ul></details>}
      <div ref={conversationEnd}/>
     </div>
     <ScrollFade progress={conversationFade.progress}/>
    </div>
    {!readOnly&&<div className="qs-compose p-3"><QuoteCapture compact label="Instructions or customer message" value={input} onChange={setInput} initialAttachments={files} onAttachmentsChange={setFiles} onSubmit={()=>void propose()} busy={feedback.busy||!!proposal} read={live?.read}/></div>}
    </>}
   </section>
   <DragBar store="quote-editor-split" label="Drag to resize the editing panel"/>
   <div className="quote-document-panel">
    <QuoteCanvas><DocumentPreview brand={workspace.org} number={quote?.number??'Draft'} draft={draft} pkg={pkg} edit={readOnly||proposal?undefined:{change:setDraft,addFromPriceList:()=>setPicker('price')}}/></QuoteCanvas>
   </div>
  </div>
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
      <Input label="Document header" value={draft.template.header} onChange={header=>setTemplate({header})}/>
      <Input label="Authorised signatory" value={draft.template.signature} onChange={signature=>setTemplate({signature})}/>
      <Input label="Document footer" value={draft.template.footer} onChange={footer=>setTemplate({footer})}/>
      <Input type="color" label="Document accent" value={draft.template.color} onChange={color=>setTemplate({color})}/>
      <DocumentPreview brand={workspace.org} number={quote?.number??'Draft'} draft={draft} pkg={pkg}/>
     </div></DrawerBody>
    <DrawerFooter><Button onClick={()=>setPanel(null)}>Done</Button></DrawerFooter>
   </Drawer>}
   {panel==='review'&&<Drawer isOpen size="lg" onOpenChange={open=>{if(!open)setPanel(null)}} aria-label="Review quotation">
    <DrawerHeader title="Review quotation"/>
    <DrawerBody><div className="flex flex-col gap-4">
     <p className="text-body-medium">{draft.customer||'Customer required'} · {inr(calculate(draft,pkg).total)}</p>
     <Feedback {...feedback}/>
     {issues.length>0&&<ul className="list-disc ps-5 text-body-regular text-text-error-primary">{issues.map((issue,i)=><li key={i}>{issue}</li>)}</ul>}
     <PriceSources draft={draft}/>
     {previous&&<Input label="Change summary" hint="Shown in the version history" maxLength={300} value={reason} onChange={setReason}/>}
     <div className="flex flex-wrap gap-2">
      <Button variant="secondary" onClick={()=>{setPanel(null);setMobile('Preview')}}>Keep editing</Button>
      <Button disabled={!!issues.length||readOnly||feedback.busy} onClick={()=>void save(true)}>Request approval</Button>
     </div>
     <QuoteExport draft={draft} pkg={pkg} brand={workspace.org} number={quote?.number??'Draft'}/>
    </div></DrawerBody>
   </Drawer>}
   {live&&picker==='price'&&<PricePicker live={live} close={()=>setPicker(null)} choose={item=>{addFound(item);setPicker(null)}}/>}
   {picker&&!(live&&picker==='price')&&<CommandPalette isOpen onOpenChange={open=>{if(!open)setPicker(null)}} shortcut={false} aria-label={picker==='customer'?'Choose customer':'Choose approved item'} onAction={key=>{
    if(picker==='customer')chooseLead(String(key));else addPrice(b.prices.find(price=>price.id===key&&isUsablePrice(price)))
    setPicker(null)
   }}>
    <CommandPaletteSection title={picker==='customer'?'CRM customers':'Approved items'}>
     {picker==='customer'?data.leads.map(lead=><CommandPaletteItem key={lead.id} id={lead.id} description={lead.company}>{lead.name}</CommandPaletteItem>):b.prices.filter(isUsablePrice).map(price=><CommandPaletteItem key={price.id} id={price.id} description={inr(priceFor(price,desk.customerTypes,draft.customerType).rate??price.rate)+' / '+price.unit}>{price.name}</CommandPaletteItem>)}
    </CommandPaletteSection>
   </CommandPalette>}
 </div>
}
