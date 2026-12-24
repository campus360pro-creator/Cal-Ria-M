'use client'
import {useState} from 'react'
import {ArrowRight,FileText} from 'lucide-react'
import {useMemorySearch,type MemoryKind,type MemorySource} from '../api/insights'
import {Empty,Heading,navigate,Section} from './ui'

const KINDS:[MemoryKind|'','All sources'|string][] = [['','All sources'],['knowledge','Knowledge'],['price','Approved prices'],['catalogue','Catalogues'],['quote','Reviewed quotations']]
const LABEL:Record<MemoryKind,string> = {knowledge:'Knowledge in use',price:'Approved price',catalogue:'Approved catalogue',quote:'Reviewed quotation'}
/** Where each kind of source is managed. */
const target = (s:MemorySource):[string,string?] => s.kind==='quote'?['quotes',s.id]:s.kind==='knowledge'?['knowledge']:['quotes','catalogues']
const date = (iso:string) => new Intl.DateTimeFormat('en-IN',{day:'numeric',month:'short',year:'numeric'}).format(new Date(iso))

/** Business memory when signed in: keyword search over what this business has approved, read from the API. */
export function LiveBusinessMemory(){
 const [query,setQuery]=useState(''),[kind,setKind]=useState<MemoryKind|''>('')
 const found=useMemorySearch(query,kind)
 const items=found.data?.items??[]
 const hidden=found.data?.hiddenKinds??[]
 return <div className="business-page"><Heading title="Business memory" description="Approved sources of this workspace: knowledge in use, approved prices and catalogues, reviewed quotations." actions={<button className="button" onClick={()=>navigate('knowledge')}>Manage documents and test a question <ArrowRight size={15}/></button>}/>
  <Section title="Workspace sources" sub="Keyword search. Drafts and unapproved prices are never listed.">
   <div className="business-form">
    <div className="form-grid"><input aria-label="Search business memory" placeholder="Search approved sources…" value={query} onChange={e=>setQuery(e.target.value)}/><select aria-label="Source type" value={kind} onChange={e=>setKind(e.target.value as MemoryKind|'')}>{KINDS.map(([value,label])=><option key={value} value={value}>{label}</option>)}</select></div>
    {found.isError?<Empty text="Business memory could not be loaded. Try again in a moment."/>:found.isPending?<p className="muted">Loading sources…</p>:items.length===0?<Empty text={query?'No approved source matches this search.':'Nothing approved yet. Approved prices, catalogues and quotations will appear here.'}/>:items.map(s=><article className="business-list-row" key={s.kind+s.id}><div><strong>{s.title}</strong><small>{LABEL[s.kind]} · {s.detail} · Updated {date(s.updatedAt)} · Workspace only</small></div><button className="button" onClick={()=>navigate(...target(s))}><FileText size={14}/> Open source</button></article>)}
    {hidden.length>0&&<p className="muted">Your role cannot read {hidden.map(k=>LABEL[k].toLowerCase()).join(' or ')} here.</p>}
   </div>
  </Section></div>
}
