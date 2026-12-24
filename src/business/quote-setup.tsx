'use client'
import {useState} from 'react'
import {RiAddLine,RiArrowLeftLine,RiDeleteBinLine} from '@remixicon/react'
import {Button} from '@/components/base/buttons/button'
import {FileUpload} from '@/components/base/file-upload/file-upload'
import {Input} from '@/components/base/input/input'
import {NumberField} from '@/components/base/number-field/number-field'
import {Switch} from '@/components/base/switch/switch'
import {uid} from '../crm'
import type {LearnedStyle,LiveQuotes,QuotationProfile} from '../api/quotations'
import type {PriceItem,QuoteLine} from './contracts'
import {blankLine,canApprove} from './model'
import {useQuoteDesk} from './quote-desk'
import {DocumentPreview,inr} from './quote-document'
import {profileDraft,THEMES} from './quote-themes'
import {QuoteCatalogues} from './quote-catalogues'
import {PriceBooks} from './quote-settings'
import {QuoteRules} from './quote-rules'
import {BrandSetup} from './quote-brand-setup'
import {Empty,Feedback,Heading,navigate,Section,Tabs,useFeedback} from './ui'

const MAX_SAMPLES=10,SAMPLE_BYTES=10*1024*1024
/** The API's limit (packages/contracts). */
const SAMPLE_CHARS=40_000
const TABS=['Business details','Style and terms','Catalogues and prices']
type Sample={id:string;name:string;text:string}
type Candidate=LearnedStyle['prices'][number]&{keep:boolean}
const SAMPLE_LINES:QuoteLine[]=[{...blankLine(),id:'a',description:'Sample item',specification:'Size, brand or finish',quantity:10,rate:1200,discount:5,tax:18},{...blankLine(),id:'b',description:'Installation',quantity:1,unit:'job',rate:4500,tax:18}]
const itemKey=(name:string,unit:string)=>`${name.trim().toLowerCase()}|${unit.trim().toLowerCase()}`
const candidateItem=(c:Candidate):PriceItem=>({id:uid(),name:c.name,category:c.category,unit:c.unit,cost:0,rate:c.ratePaise/100,tax:c.taxPercent,effective:c.effectiveFrom,validUntil:'',status:'Pending',version:1,source:'Past quotation',hsn:c.hsn??undefined,length:c.length,width:c.width})

/** One-time setup of how this business quotes. Everything stays editable, and new quotations start from it. */
export function QuoteSetup({catalogues=false}:{catalogues?:boolean}){
 const {live,role}=useQuoteDesk()
 // The demo, and members who may not change the setup, still reach the rules and the price book here.
 if(!live?.setup||!canApprove(role))return <ShortSetup prices={catalogues}/>
 return <SetupForm live={live} saved={live.setup.profile} assistantReady={live.setup.assistantReady} initialTab={catalogues?TABS[2]:undefined}/>
}

function ShortSetup({prices}:{prices:boolean}){
 const [tab,setTab]=useState(prices?TABS[2]:TABS[0])
 return <div className="business-page">
  <Heading title="Quotation setup" description="Your business details, rules and prices." actions={<Button variant="secondary" leadingIcon={RiArrowLeftLine} onClick={()=>navigate('quotes')}>Quotations</Button>}/>
  <Tabs items={[TABS[0],TABS[2]]} active={tab} onSelect={setTab}/>
  {tab===TABS[2]?<PriceBooks embedded/>:<QuoteRules embedded/>}
 </div>
}

function SetupForm({live,saved,assistantReady,initialTab}:{live:LiveQuotes;saved:QuotationProfile;assistantReady:boolean;initialTab?:string}){
 const {workspace,notify}=useQuoteDesk(),feedback=useFeedback()
 const [p,setP]=useState(saved),[samples,setSamples]=useState<Sample[]>([]),[reading,setReading]=useState(''),[prices,setPrices]=useState<Candidate[]>([]),[learned,setLearned]=useState(false),[tab,setTab]=useState(initialTab??TABS[0])
 const set=(patch:Partial<QuotationProfile>)=>setP(old=>({...old,...patch}))
 const area=(label:string,key:'rules'|'style'|'terms'|'paymentSchedule',rows:number,maxLength:number,placeholder='')=><label>{label}<textarea rows={rows} maxLength={maxLength} placeholder={placeholder} value={p[key]} onChange={e=>set({[key]:e.target.value})}/></label>
 const wording=(key:'taxConditions'|'exclusiveTerms',title:string,sub:string)=><Section title={title} sub={sub}><div className="business-form">
  <Switch isSelected={p[key].enabled} onChange={enabled=>set({[key]:{...p[key],enabled}})}>{'Print '+title.toLowerCase()}</Switch>
  <label>{title} text{!p[key].enabled&&' (switch it on to write)'}<textarea rows={4} maxLength={4000} disabled={!p[key].enabled} value={p[key].text} onChange={e=>set({[key]:{...p[key],text:e.target.value}})}/></label>
 </div></Section>
 const addSample=(file:File)=>feedback.run(async()=>{
  setReading(file.name)
  try{
   const {text}=await live.read(file)
   if(!text.trim())throw Error('Nothing could be read from '+file.name+'. If it is a scan, upload a photo of the page.')
   setSamples(old=>[...old,{id:uid(),name:file.name,text:text.slice(0,SAMPLE_CHARS)}].slice(0,MAX_SAMPLES))
  }finally{setReading('')}
 })
 const learn=()=>feedback.run(async()=>{
  const result=await live.learn(samples.map(({name,text})=>({name:name.slice(0,200),text})))
  const known=new Set(live.prices.map(item=>itemKey(item.name,item.unit)))
  set(result.profile)
  setPrices(result.prices.filter(c=>!known.has(itemKey(c.name,c.unit))).map(c=>({...c,keep:true})))
  setLearned(true)
 })
 const save=()=>feedback.run(async()=>{
  const chosen=prices.filter(c=>c.keep)
  if(chosen.length)await live.addPrices(chosen.map(candidateItem),'Past quotation')
  setPrices([])
  await live.saveProfile({...p,configured:true})
  notify(chosen.length?`Setup saved. ${chosen.length} prices are waiting for approval in Price books.`:'Quotation setup saved')
  navigate('quotes',chosen.length?'price-books':'')
 })
 const preview=profileDraft(p,workspace.org);preview.title='Sample quotation';preview.customer='Customer name';preview.packages[0].lines=SAMPLE_LINES
 return <div className="business-page">
  <Heading title="Quotation setup" description="Do this once. You can change it any time; quotations you already saved stay as they are." actions={<><Button variant="secondary" leadingIcon={RiArrowLeftLine} onClick={()=>navigate('quotes')}>Quotations</Button>{tab!==TABS[2]&&<Button disabled={feedback.busy} onClick={()=>void save()}>Save setup</Button>}</>}/>
  <Tabs items={TABS} active={tab} onSelect={setTab}/>
  <Feedback {...feedback}/>
  {tab===TABS[2]?<><PriceBooks embedded/><QuoteCatalogues/></>:<div className="quote-intake template-layout"><div className="business-sidebar">
   {tab===TABS[0]?<><BrandSetup p={p} set={set} live={live} run={feedback.run}/>
    {wording('taxConditions','Tax and conditions','GST details, tax applicability and payment-related tax conditions.')}
    {wording('exclusiveTerms','Exclusive terms','Your own special clauses, switched separately.')}
   </>:<>
   <Section title="Learn from your past quotations" sub="Upload up to 10. PDF, Word, Excel, CSV or photos."><div className="business-form">
    {!assistantReady&&<p className="business-warning" role="note">The AI assistant is not set up on the server yet. You can fill in the setup yourself.</p>}
    <p className="muted">Names, phone numbers and tax numbers in documents are hidden before the AI reads them. Photos are sent as they are, so crop out customer details. The files are not kept, only what you save here.</p>
    {assistantReady&&samples.length<MAX_SAMPLES&&!reading&&<FileUpload allowedExtensions={['pdf','docx','xlsx','csv','txt','png','jpg','jpeg','webp']} maxBytes={SAMPLE_BYTES} onUploadComplete={file=>void addSample(file)}/>}
    {reading&&<p role="status">Reading {reading}…</p>}
    {samples.map(s=><details key={s.id}><summary>{s.name}</summary><label>What was read<textarea rows={6} maxLength={SAMPLE_CHARS} value={s.text} onChange={e=>setSamples(old=>old.map(x=>x.id===s.id?{...x,text:e.target.value}:x))}/></label><Button size="small" variant="ghost" leadingIcon={RiDeleteBinLine} onClick={()=>setSamples(old=>old.filter(x=>x.id!==s.id))}>Remove {s.name}</Button></details>)}
    {samples.length>0&&<div><Button disabled={feedback.busy||!!reading} onClick={()=>void learn()}>Learn from {samples.length===1?'this quotation':`these ${samples.length} quotations`}</Button></div>}
    {learned&&<p role="status">Done. The style, terms and GST below are filled in from your quotations. Check them, then save.</p>}
    {prices.length>0&&<fieldset><legend>Prices found ({prices.filter(c=>c.keep).length} selected)</legend><p className="muted">Old prices may be out of date. Selected ones go to your price list and are used only after you approve them.</p>{prices.map((c,i)=><label key={i} className="flex items-center gap-2"><input type="checkbox" checked={c.keep} onChange={e=>setPrices(old=>old.map((x,j)=>j===i?{...x,keep:e.target.checked}:x))}/><span>{c.name} · {inr(c.ratePaise/100)} / {c.unit} · GST {c.taxPercent}%</span></label>)}</fieldset>}
   </div></Section>
   <Section title="Rules and style" sub="The AI follows these every time it drafts or edits."><div className="business-form">
    {area('Rules and instructions','rules',5,4000,'For example: always mention delivery charges; group interior items by room; never offer more than 10% discount')}
    {area('How your quotations are written','style',4,4000,'Filled in from your past quotations, or describe it yourself')}
   </div></Section>
   <Section title="Customer types and prices" sub="The first one is used unless you choose another."><div className="business-form">
    {p.customerTypes.map((type,i)=>{const change=(patch:Partial<typeof type>)=>set({customerTypes:p.customerTypes.map((t,j)=>j===i?{...t,...patch}:t)});return <div key={type.key} className="flex flex-wrap items-end gap-2"><Input label={`Customer type ${i+1}`} value={type.name} onChange={name=>change({name})}/><NumberField label={`Discount % for ${type.name||'this type'}`} minValue={0} maxValue={100} value={type.discountPercent} onChange={value=>change({discountPercent:Number.isFinite(value)?value:0})}/>{p.customerTypes.length>1&&<Button size="small" variant="ghost" iconOnly leadingIcon={RiDeleteBinLine} aria-label={`Remove ${type.name||'customer type'}`} onClick={()=>set({customerTypes:p.customerTypes.filter((_,j)=>j!==i)})}/>}</div>})}
    {p.customerTypes.length<12&&<div><Button size="small" variant="secondary" leadingIcon={RiAddLine} onClick={()=>set({customerTypes:[...p.customerTypes,{key:'type-'+uid().slice(0,8).toLowerCase().replace(/[^a-z0-9-]/g,''),name:'',discountPercent:0}]})}>Add customer type</Button></div>}
    <p className="muted">This discount applies to the standard price. For a fixed price per customer type, open the item in Price books.</p>
   </div></Section>
   <Section title="GST, payment and terms"><div className="business-form">
    <Switch isSelected={p.showTax} onChange={showTax=>set({showTax})}>Show GST on quotations</Switch>
    <Switch isSelected={p.taxInclusive} onChange={taxInclusive=>set({taxInclusive})}>Our rates already include GST</Switch>
    <div className="form-grid"><NumberField label="Usual GST %" minValue={0} maxValue={100} value={p.defaultTaxPercent??NaN} onChange={value=>set({defaultTaxPercent:Number.isFinite(value)?value:null})}/><NumberField label="Valid for (days)" minValue={1} maxValue={365} value={p.validityDays} onChange={value=>set({validityDays:Number.isFinite(value)?Math.round(value):30})}/></div>
    {area('Payment schedule','paymentSchedule',2,1000,'For example: 40% advance, 40% on material delivery, 20% on handover')}
    {area('Terms and conditions','terms',4,4000)}
   </div></Section>
   </>}
  </div>
  <div className="qs-theme-side">
   <Section title="Theme" sub="The look of new quotations. You can switch any quotation later."><div className="business-form">
    <div className="qs-themes" role="radiogroup" aria-label="Theme">{THEMES.map(t=><button key={t.key} type="button" role="radio" aria-checked={p.theme===t.key} className="qs-choice" onClick={()=>set({theme:t.key})}><span><strong>{t.name}</strong><small>{t.description}</small></span></button>)}</div>
    <Input type="color" label="Colour" value={p.color} onChange={color=>set({color})}/>
   </div></Section>
   <DocumentPreview brand={workspace.org} number="Sample" draft={preview} pkg={preview.packages[0]}/>
  </div></div>}
 </div>
}
