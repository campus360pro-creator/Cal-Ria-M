'use client'
import {useEffect,useRef,useState} from 'react'
import {RiArrowLeftLine,RiFileAddLine,RiFileCopyLine,RiLayoutGridLine,RiPaletteLine} from '@remixicon/react'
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
import {DesignPicker} from './quote-design-picker'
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
import {designOf,DESIGNS,FONTS,TEXT_SIZES,profileDraft,THEMES,withDemoRules,withTheme,type DesignKey} from './quote-themes'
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
  // New quotations start in one of the five template designs: the business's own choice if it is one of them.
  const ruled=!profile&&b.quoteRules?withDemoRules(base,b.quoteRules):base
  return {...ruled,template:withTheme(ruled.template,designOf(profile?.theme)??'starlight'),customerDetails:detailsOf(original),
   title:original?'Quotation for '+original.name:'Quotation',requirements:qualification?Object.values(qualification.answers).filter(Boolean).join(' · '):''}
 },readOnly,asksFirst)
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
 const [workspaceOpen,setWorkspaceOpen]=useState(!!initialDraft||!!previous||entry==='edit'||entry==='template')
 useEffect(()=>{
  if(session.status==='Recovered from this browser')setWorkspaceOpen(true)
 },[session.status])
 const [panel,setPanel]=useState<'template'|'branding'|'review'|null>(()=>entry==='template'?'template':null)
 const [fromQuote,setFromQuote]=useState(false)
 const conversationFade=useScrollFade()
 const conversationEnd=useRef<HTMLDivElement>(null)
 const [mobile,setMobile]=useState(entry==='edit'||entry==='template'||initialDraft||previous?'Preview':'Details')
 const [side,setSide]=useState<'Steps'|'Ask AI'>('Steps')
 const [picker,setPicker]=useState<'customer'|'price'|null>(entry==='opportunity'?'customer':null)
 const [input,setInput]=useState('')
 const [files,setFiles]=useState<File[]>([])
 const [proposal,setProposal]=useState<(QuoteProposal&{questions:string[]})|null>(null)
 useEffect(()=>{if(proposal)setSide('Ask AI')},[proposal])
 const [conversation,setConversation]=useState<{request:string;changes:string[];questions:string[]}[]>([])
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
  const found=useReferences?references.flatMap(f=>f.prices):[]
  const items:PriceItem[]=found.map(p=>({id:uid(),...p,effective:day(),validUntil:'',status:'Pending',version:1,source:'Uploaded file'}))
  if(items.length){
   const added=await desk.addPrices(items,'Uploaded file',canApprove(role))
   if(added)notify(`${added} prices saved to the price list${canApprove(role)?'':', waiting for approval'}`)
   setReferences([])
  }
  const usable=[...items.filter(()=>canApprove(role)).map(p=>({...p,status:'Approved' as const})),...b.prices]
  const result=await desk.propose(input,draft,activePackage,availableTemplates,usable)
  // A price file without GST stores 0. That is "not stated", not "no GST", so it is asked unless the request speaks of tax.
  const taxSaid=/\b(gst|tax)\b/i.test(input)
  const asked=result.draft.packages[0].lines.map(l=>({...l,...(result.questions.includes(`How many of ${l.description}?`)&&{quantity:0}),...(l.tax===0&&!taxSaid&&draft.template.showTax&&{tax:null})}))
  const proposed={...result.draft,packages:result.draft.packages.map((p,i)=>i===0?{...p,lines:asked}:p)}
  if(missingDetails(proposed).length){setFollowUp({draft:proposed,questions:result.questions});return}
  setProposal(result)
  setWorkspaceOpen(true)
 })
 const propose=()=>feedback.run(async()=>{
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
  setDraft(proposal.draft)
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
 if(!workspaceOpen&&session.status!=='Recovered from this browser')return <div className="quotation-entry quotation-quiet">
  <Button variant="ghost" size="small" leadingIcon={RiArrowLeftLine} onClick={exit}>Quotations</Button>
  <div className="quotation-entry-content qs-start">
   <div className="flex flex-col gap-2"><h1 className="text-title-1-medium text-text-primary">Let’s create your quotation.</h1><p className="text-body-regular text-text-secondary">Three quick choices, then you edit the details on the next screen.</p></div>
   <Feedback {...feedback}/>
   {session.unsaved&&<div className="business-warning" role="note"><p>You have an unsaved quotation{session.unsaved.customer?' for '+session.unsaved.customer:''}.</p><Button size="small" variant="secondary" onClick={()=>{session.resume();setWorkspaceOpen(true);setMobile('Preview')}}>Continue it</Button></div>}
   {live&&!live.setup?.assistantReady&&<p className="business-warning" role="note">The AI assistant is not set up on the server yet. You can still write quotations yourself.</p>}
   <section className="qs-step" aria-labelledby="qs-who"><span className="qs-num" aria-hidden>1</span><div className="qs-body">
    <h2 id="qs-who" className="text-headline-medium text-text-primary">Who is it for?</h2>
    <div className="flex flex-wrap items-center gap-2"><Button size="small" variant="secondary" onClick={()=>setPicker('customer')}>{draft.customer||'Choose a customer'}</Button><span className="text-body-2-regular text-text-tertiary">{draft.customer?'Linked to their lead, calls and history.':'Optional now. You can add it later.'}</span></div>
   </div></section>
   <section className="qs-step" aria-labelledby="qs-look"><span className="qs-num" aria-hidden>2</span><div className="qs-body">
    <h2 id="qs-look" className="text-headline-medium text-text-primary">Which template?</h2>
    <DesignPicker draft={draft} brand={workspace.org} onSelect={key=>setDraft(d=>({...d,template:withTheme(d.template,key)}))}/>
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
     {!live&&<button type="button" className="qs-choice" aria-label="Use a template" onClick={()=>{setWorkspaceOpen(true);setMobile('Preview');setPanel('template')}}><RiLayoutGridLine size={20} aria-hidden/><span><strong>Use a template</strong><small>Start from a saved layout and items</small></span></button>}
     <button type="button" className="qs-choice" aria-label="Blank document" onClick={()=>{setWorkspaceOpen(true);setMobile('Preview')}}><RiFileAddLine size={20} aria-hidden/><span><strong>Blank document</strong><small>Add items and prices yourself</small></span></button>
     <button type="button" className="qs-choice" aria-label="Existing quotation" onClick={()=>setFromQuote(true)}><RiFileCopyLine size={20} aria-hidden/><span><strong>Existing quotation</strong><small>Copy one you sent before</small></span></button>
    </div>
   </div></section>
  </div>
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
    <Button size="small" variant="ghost" disabled={!session.canUndo||!!proposal} onClick={()=>session.step('undo')}>Undo</Button>
    <Button size="small" variant="ghost" disabled={!session.canRedo||!!proposal} onClick={()=>session.step('redo')}>Redo</Button>
    <Dropdown><DropdownTrigger className="button" aria-label="Change theme" isDisabled={readOnly||!!proposal}><RiPaletteLine size={16} aria-hidden/> {THEMES.find(t=>!t.design&&t.key===draft.template.theme)?.name??'Theme'}</DropdownTrigger><DropdownPopover aria-label="Quotation themes">
     {THEMES.filter(theme=>!theme.design).map(theme=><DropdownItem key={theme.key} selected={draft.template.theme===theme.key} onSelect={()=>setDraft(d=>({...d,template:withTheme(d.template,theme.key)}))}><span className="flex flex-col"><span>{theme.name}</span><span className="text-caption-1-medium text-text-secondary">{theme.description}</span></span></DropdownItem>)}
    </DropdownPopover></Dropdown>
    <select aria-label="Template" className="tpl-select" disabled={readOnly||!!proposal} value={designOf(draft.template.theme)??''} onChange={e=>{const key=e.target.value as DesignKey;setDraft(d=>({...d,template:withTheme(d.template,key)}))}}><option value="">Template: choose one</option>{DESIGNS.map(t=><option key={t.key} value={t.key}>Template: {t.name}</option>)}</select>
    <select aria-label="Font style" className="tpl-select tpl-select-small" disabled={readOnly||!!proposal} value={draft.template.font??''} onChange={e=>setTemplate({font:(e.target.value||undefined) as QuoteTemplate['font']})}><option value="">Font: template’s own</option>{FONTS.map(([key,name])=><option key={key} value={key}>Font: {name}</option>)}</select>
    <select aria-label="Text size" className="tpl-select tpl-select-small" disabled={readOnly||!!proposal} value={draft.template.textScale??''} onChange={e=>setTemplate({textScale:Number(e.target.value)||undefined})}><option value="">Text size: fit to page</option>{TEXT_SIZES.map(size=><option key={size} value={size}>Text size: {Math.round(size*100)}%</option>)}</select>
    {!live&&<Button size="small" variant="ghost" disabled={readOnly||!!proposal} onClick={()=>{setPreviewId('');setShowAllTemplates(false);setPanel('template')}}>Templates</Button>}
    <Button size="small" variant="secondary" disabled={feedback.busy||readOnly||!!proposal} onClick={()=>void save(false)}>Save draft</Button>
    <Button size="small" disabled={readOnly||!!proposal} onClick={()=>setPanel('review')}>Review quotation</Button>
   </div>
  </header>
  <Feedback {...feedback}/>
  <div className="quote-mobile-tabs"><Tabs items={['Details','Preview']} active={mobile} onSelect={setMobile}/></div>
  <div className="quote-studio quotation-editor-grid" data-mobile-panel={mobile}>
   <section className="quote-assistant-panel quotation-conversation" aria-label="Quotation assistant">
    <div className="qs-side-tabs" role="tablist" aria-label="Editor panel">{(['Steps','Ask AI'] as const).map(s=><button key={s} type="button" role="tab" aria-selected={side===s} onClick={()=>setSide(s)}>{s==='Steps'?'Details':'Ask AI'}</button>)}{!live&&<Chip variant="caption" color="soft">Demo mode</Chip>}</div>
    {side==='Steps'&&<fieldset className="contents" disabled={readOnly||!!proposal}><QuoteDetailsPanel desk={desk} draft={draft} pkg={pkg} change={setDraft} selectPackage={setActive} pickCustomer={()=>setPicker('customer')} issues={issues}/></fieldset>}
    {side==='Ask AI'&&<>
    <div className="relative min-h-0 flex-1">
     <div className="quotation-conversation-scroll" onScroll={conversationFade.onScroll} tabIndex={0} aria-label="Conversation history">
      {conversation.length===0&&!proposal&&<p className="text-body-regular text-text-secondary">Ask to add an item, change a quantity, or update payment terms.</p>}
      {conversation.map((turn,index)=><div key={index} className="flex flex-col gap-3"><p className="ms-4 self-end whitespace-pre-wrap rounded-xl bg-background-secondary-default px-3 py-2 text-body-regular">{turn.request}</p><div className="text-body-2-regular"><strong className="text-body-2-medium">Applied to the draft</strong><ul className="list-disc ps-4">{turn.changes.map((change,i)=><li key={i}>{change}</li>)}</ul>{turn.questions.length>0&&<><strong className="text-body-2-medium">Still to answer</strong><ul className="list-disc ps-4">{turn.questions.map((question,i)=><li key={i}>{question}</li>)}</ul></>}</div></div>)}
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
    {!readOnly&&<div className="p-3"><QuoteCapture compact label="Instructions or customer message" value={input} onChange={setInput} initialAttachments={files} onAttachmentsChange={setFiles} onSubmit={()=>void propose()} busy={feedback.busy||!!proposal} read={live?.read}/></div>}
    </>}
   </section>
   <div className="quote-document-panel">
    <QuoteCanvas><DocumentPreview brand={workspace.org} number={quote?.number??'Draft'} draft={draft} pkg={pkg} edit={readOnly||proposal?undefined:{change:setDraft,addFromPriceList:()=>setPicker('price')}}/></QuoteCanvas>
   </div>
  </div>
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
      const {taxConditions,exclusiveTerms,watermark,watermarkData}=draft.template
      if(previewTemplate.id!==draft.template.id)setDraft({...draft,template:{...previewTemplate,...(b.quoteRules&&{taxConditions,exclusiveTerms,watermark,watermarkData})},terms:previewTerms})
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
      <Input label="Document header" value={draft.template.header} onChange={header=>setTemplate({header})}/>
      <Input label="Authorised signatory" value={draft.template.signature} onChange={signature=>setTemplate({signature})}/>
      <Input label="Document footer" value={draft.template.footer} onChange={footer=>setTemplate({footer})}/>
      <Input type="color" label="Document accent" value={draft.template.color} onChange={color=>setTemplate({color})}/>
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
