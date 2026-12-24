'use client'
import {ArrowLeft,Trash2,Upload} from 'lucide-react'
import {useState} from 'react'
import {useQuery,useQueryClient} from '@tanstack/react-query'
import type {KnowledgePreview,LiveQuotes} from '../api/quotations'
import {searchPrices} from './price-search'
import {inr} from './quote-document'
import {uid} from '../crm'
import {day} from '../operations-data'
import {useQuoteDesk} from './quote-desk'
import {Empty,Heading,navigate,useFeedback} from './ui'

const KINDS={price_list:'Price list',quotation:'Past quotation',requirement:'Customer requirement',other:'Other'} as const
const ACCEPT='.pdf,.docx,.xlsx,.csv,.txt,.png,.jpg,.jpeg,.webp,.mp3,.wav,.m4a'

/** Products of the price book and the supplier lists that fit what was searched for. */
function FoundProducts({live,q}:{live:LiveQuotes;q:string}){
 const {b}=useQuoteDesk()
 const approved=useQuery({queryKey:[...live.key,'find-prices',q],queryFn:()=>live.findPrices(q)})
 const found=[...(approved.data??[]).map(p=>({id:p.id,name:p.title,price:p.ratePaise/100,unit:p.unit,from:p.origin?`${p.origin.brand} ${p.origin.catalogue}`:'Price book'})),
  ...searchPrices(b.prices.filter(p=>p.status==='Pending'),q).slice(0,20).map(p=>({id:p.id,name:p.name,price:p.rate,unit:p.unit,from:'Price book, waiting for approval'}))]
 if(approved.isPending)return <p role="status" className="muted">Searching your prices…</p>
 return <section className="flex flex-col gap-2" aria-label="Products found"><h2 className="text-body-medium">Products</h2>
  {approved.error?<p role="alert" className="text-body-2-regular text-text-error-primary">{approved.error.message}</p>:!found.length?<p className="muted">No product with that name in your price lists.</p>:
  <ul className="m-0 flex list-none flex-col gap-1 p-0">{found.map(p=><li key={p.id} className="rounded-xl border border-border-button-default p-3"><strong>{p.name}</strong> · {inr(p.price)} / {p.unit} <span className="muted">· {p.from}</span></li>)}</ul>}
 </section>
}

/** The member's own documents, which Ask AI searches. Signed in only: the files are read on the server. */
export function QuoteKnowledge(){
 const {live,notify,role}=useQuoteDesk(),feedback=useFeedback(),client=useQueryClient()
 const [preview,setPreview]=useState<KnowledgePreview>(),[addPrices,setAddPrices]=useState(true)
 const [search,setSearch]=useState(''),[asked,setAsked]=useState('')
 const list=useQuery({queryKey:[...(live?.key??[]),'quotes','knowledge',asked],enabled:Boolean(live),queryFn:()=>live!.knowledge(asked)})
 const back=()=>navigate('quotes'),readOnly=role==='Viewer'
 if(!live)return <Empty text="Sign in to use the knowledge base. The sample-data demo has no AI to read your files." action={back} label="Back to quotations"/>
 const refresh=()=>client.invalidateQueries({queryKey:[...live.key,'quotes']})
 const priced=preview?.items.filter(i=>i.rate!==null)??[]
 const read=(file:File)=>feedback.run(async()=>setPreview(await live.readKnowledge(file)))
 const save=()=>feedback.run(async()=>{
  if(!preview)return
  await live.saveKnowledge(preview)
  const added=addPrices&&priced.length?await live.addPrices(priced.map(i=>({id:uid(),name:i.name.slice(0,200),category:'Product',unit:i.unit.slice(0,30)||'nos',cost:0,rate:i.rate!,tax:i.taxPercent??0,effective:day(),validUntil:'',status:'Pending',version:1,source:preview.name.slice(0,200)})),preview.name.slice(0,200)):0
  setPreview(undefined)
  await refresh()
  notify(`Saved ${preview.name}${added?` and added ${added} prices, waiting for approval`:''}`)
 })
 return <div className="business-page">
  <Heading title="Knowledge base" description="Your price lists, past quotations and notes. Only you can see them. Ask AI searches them when you create a quotation." actions={<button className="button" onClick={back}><ArrowLeft size={15}/> Quotations</button>}/>
  {feedback.error&&<p role="alert" className="text-body-2-regular text-text-error-primary">{feedback.error}</p>}
  {!preview&&<label className="flex flex-col items-start gap-2 rounded-xl border border-dashed border-border-button-default p-4">
   <span className="button primary"><Upload size={15}/> {feedback.busy?'Working…':'Add a file, scan or photo'}</span>
   <span className="muted">PDF, Word, Excel, CSV, text, photo or recording. One file at a time, up to 10 MB (10,240 KB) each, with no limit on how many files you save. Up to 40,000 characters of text and 500 priced items are kept from a file. You check what was read before it is saved.</span>
   <input className="sr-only" type="file" accept={ACCEPT} disabled={readOnly||feedback.busy} onChange={e=>{const file=e.target.files?.[0];e.target.value='';if(file)void read(file)}}/>
  </label>}
  {preview&&<section className="flex flex-col gap-3 rounded-xl border border-border-button-default p-4" aria-label="Check what was read">
   <h2 className="text-body-medium">Check what was read</h2>
   <label className="flex flex-col gap-1">Name<input value={preview.name} maxLength={200} onChange={e=>setPreview({...preview,name:e.target.value})}/></label>
   <label className="flex flex-col gap-1">What it is<select value={preview.kind} onChange={e=>setPreview({...preview,kind:e.target.value as KnowledgePreview['kind']})}>{Object.entries(KINDS).map(([k,v])=><option key={k} value={k}>{v}</option>)}</select></label>
   <label className="flex flex-col gap-1">Customer (if any)<input value={preview.customerName} maxLength={200} onChange={e=>setPreview({...preview,customerName:e.target.value})}/></label>
   <label className="flex flex-col gap-1">Text<textarea rows={8} maxLength={40000} value={preview.text} onChange={e=>setPreview({...preview,text:e.target.value})}/></label>
   {preview.truncated&&<p className="muted">The file is long, so only the first part was sorted. A long price list is better added in Price books.</p>}
   {preview.items.length>0&&<details><summary>{preview.items.length} items found, {priced.length} with a price</summary><ul className="max-h-60 overflow-auto">{preview.items.map((i,n)=><li key={n}>{i.name} · {i.unit||'nos'} · {i.rate===null?'no price':'₹'+i.rate.toLocaleString('en-IN')}</li>)}</ul></details>}
   {priced.length>0&&<label className="flex items-center gap-2"><input type="checkbox" checked={addPrices} onChange={e=>setAddPrices(e.target.checked)}/> Also add the priced items to Price books, waiting for approval</label>}
   <div className="flex gap-2"><button className="button primary" disabled={feedback.busy||!preview.name.trim()||!preview.text.trim()} onClick={()=>void save()}>Save to knowledge base</button><button className="button" onClick={()=>setPreview(undefined)}>Discard</button></div>
  </section>}
  <form className="flex gap-2" role="search" onSubmit={e=>{e.preventDefault();setAsked(search.trim())}}>
   <input className="flex-1" aria-label="Search the knowledge base" placeholder="Search by words or meaning" value={search} onChange={e=>setSearch(e.target.value)}/><button className="button">Search</button>
  </form>
  {list.error&&<p role="alert" className="text-body-2-regular text-text-error-primary">{list.error.message}</p>}
  {asked&&<FoundProducts key={asked} live={live} q={asked}/>}
  {asked&&list.data&&<section className="flex flex-col gap-2" aria-label="Search results">{list.data.matches.length?list.data.matches.map((m,n)=><article key={n} className="rounded-xl border border-border-button-default p-3"><strong>{m.name}</strong><p className="whitespace-pre-wrap">{m.content}</p></article>):<p className="muted">Nothing found.</p>}</section>}
  <ul className="m-0 flex list-none flex-col gap-2 p-0" aria-label="Saved documents">
   {list.data?.items.map(d=><li key={d.id} className="flex items-center justify-between gap-3 rounded-xl border border-border-button-default p-3">
    <span><strong>{d.name}</strong><br/><span className="muted">{[KINDS[d.kind],d.customerName,d.createdAt.slice(0,10)].filter(Boolean).join(' · ')}</span></span>
    <button className="button" disabled={readOnly} aria-label={'Delete '+d.name} onClick={()=>{if(confirm(`Delete ${d.name} from your knowledge base?`))void feedback.run(async()=>{await live.deleteKnowledge(d.id);await refresh()})}}><Trash2 size={15}/></button>
   </li>)}
  </ul>
  {list.data&&!list.data.items.length&&<p className="muted">Nothing saved yet.</p>}
 </div>
}
