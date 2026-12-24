'use client'
import {useRef,useState} from 'react'
import {RiExternalLinkLine,RiUploadCloud2Line} from '@remixicon/react'
import {Chip,type ChipColor} from '@/components/base/badges/chip'
import {Button} from '@/components/base/buttons/button'
import {Input} from '@/components/base/input/input'
import {NumberField} from '@/components/base/number-field/number-field'
import {Select,SelectItem} from '@/components/base/select/select'
import {Switch} from '@/components/base/switch/switch'
import {useCatalogueRows,useCatalogues,useOpenSource,type Catalogue,type CatalogueAction,type CatalogueRow,type CatalogueVersion,type Catalogues} from '../api/catalogues'
import {dateLabel} from '../crm'
import {Dialog} from '../records'
import {canApprove} from './model'
import {useQuoteDesk} from './quote-desk'
import {inr} from './quote-document'
import {Empty,Feedback,Section,useFeedback} from './ui'

const STATUS:Record<CatalogueVersion['status'],{label:string;color:ChipColor}>={queued:{label:'Waiting to be read',color:'yellow'},reading:{label:'Reading',color:'cyan'},review:{label:'Needs your review',color:'orange'},approved:{label:'In use',color:'lime'},superseded:{label:'Replaced',color:'neutral'},rejected:{label:'Rejected',color:'rose'},failed:{label:'Could not be read',color:'rose'}}
const ISSUES:Record<CatalogueRow['issues'][number],string>={missing_rate:'No price',missing_unit:'No unit',conflict:'Two different prices',repeated:'Printed twice',machine_read:'Check against the page'}
const FILES='.pdf,.xlsx,.docx,.csv,.txt,.png,.jpg,.jpeg,.webp',MAX_BYTES=10*1024*1024
/** "Greenply Price List Dec-2026.pdf" starts as "Greenply". */
const brandOf=(name:string)=>name.replace(/\.[^.]+$/,'').replace(/[_-]+/g,' ').replace(/\b(price|rate|list|catalogue|catalog|pricelist|new|final|w\.?e\.?f\.?|jan\w*|feb\w*|mar\w*|apr\w*|may|june?|july?|aug\w*|sep\w*|oct\w*|nov\w*|dec\w*|\d+)\b/gi,' ').replace(/\s+/g,' ').trim()
const day=(iso:string)=>dateLabel(iso.slice(0,10)+'T12:00:00')
type Pending={file:File;brand:string;name:string;state:string}

/** Supplier price lists: upload, check, approve. */
export function QuoteCatalogues(){
 const desk=useCatalogues(),feedback=useFeedback(),{role,notify}=useQuoteDesk()
 const [pending,setPending]=useState<Pending[]>([]),[open,setOpen]=useState('')
 const picker=useRef<HTMLInputElement>(null)
 if(!desk)return <Empty text="Supplier catalogues need a signed-in workspace."/>
 const found=desk.catalogues.flatMap(c=>c.versions.map(v=>({c,v}))).find(({v})=>v.id===open)
 const choose=(files:File[])=>setPending(old=>[...old,...files.map(file=>({file,brand:brandOf(file.name),name:'Price list',state:file.size>MAX_BYTES?'This file is larger than 10 MB.':''}))])
 const change=(i:number,patch:Partial<Pending>)=>setPending(old=>old.map((x,j)=>j===i?{...x,...patch}:x))
 const upload=()=>feedback.run(async()=>{
  const left:Pending[]=[]
  // One after the other: each file is reported on its own, and a bad one does not stop the rest.
  for(const [i,p] of pending.entries()){
   change(i,{state:'Uploading…'})
   try{await desk.upload(p.file,p.brand.trim(),p.name.trim()||'Price list')}catch(e){left.push({...p,state:e instanceof Error?e.message:'Could not be uploaded.'})}
  }
  setPending(left)
  if(left.length<pending.length)notify(`${pending.length-left.length} price lists uploaded. Check them, then approve.`)
 })
 if(found)return <Review key={found.v.id} desk={desk} catalogue={found.c} version={found.v} close={()=>setOpen('')}/>
 return <div className="flex flex-col gap-4">
  <Feedback {...feedback}/>
  <Section title="Add supplier price lists" sub="PDF, Excel, Word, CSV or photos, one file per brand list. Uploading a brand and list you already have adds a new version."><div className="business-form">
   <input ref={picker} type="file" multiple accept={FILES} className="sr-only" aria-label="Price list files" onChange={e=>{choose(Array.from(e.target.files??[]));e.target.value=''}}/>
   <div><Button variant="secondary" leadingIcon={RiUploadCloud2Line} disabled={role==='Viewer'||feedback.busy} onClick={()=>picker.current?.click()}>Choose files</Button></div>
   {pending.map((p,i)=><div key={i} className="flex flex-wrap items-end gap-2"><Input label={`Brand for ${p.file.name}`} value={p.brand} maxLength={120} onChange={brand=>change(i,{brand})}/><Input label={`List name for ${p.file.name}`} value={p.name} maxLength={120} onChange={name=>change(i,{name})}/><Button size="small" variant="ghost" disabled={feedback.busy} onClick={()=>setPending(old=>old.filter((_,j)=>j!==i))}>Remove</Button>{p.state&&<span role="status" className="text-body-2-regular text-text-secondary">{p.state}</span>}</div>)}
   {pending.length>0&&<div><Button disabled={feedback.busy||pending.some(p=>!p.brand.trim()||p.file.size>MAX_BYTES)} onClick={()=>void upload()}>Upload {pending.length===1?'1 list':`${pending.length} lists`}</Button></div>}
   <p className="muted">Prices are used in quotations only after you approve them. Scanned pages and photos are read by AI in the background and need a closer look.</p>
  </div></Section>
  <Section title="Price lists">
   {desk.loading?<p role="status" className="muted">Loading price lists…</p>:desk.error?<Empty text={desk.error.message}/>:!desk.catalogues.length?<Empty text="No supplier price lists yet."/>:
   <div className="table-wrap qs-list-table"><table><thead><tr><th>Brand and list</th><th>Version</th><th>Items</th><th>Valid</th><th>Status</th><th><span className="sr-only">Open</span></th></tr></thead><tbody>
    {desk.catalogues.flatMap(c=>c.versions.map((v,i)=><tr key={v.id}><td>{i===0&&<><strong>{c.brand}</strong><small>{c.name}</small></>}</td><td>{v.number}<small>{v.fileName}</small></td><td>{v.itemCount}{v.status==='review'&&v.blockedCount>0&&<small>{v.blockedCount} need a decision</small>}</td><td>{day(v.effectiveFrom)}{v.validUntil&&<small>until {day(v.validUntil)}</small>}</td><td><Chip color={STATUS[v.status].color}>{STATUS[v.status].label}</Chip>{v.problem&&<small>{v.problem}</small>}</td><td><Button size="small" variant="secondary" aria-label={`Open ${c.brand} ${c.name} version ${v.number}`} onClick={()=>setOpen(v.id)}>{v.status==='review'?'Review':'Open'}</Button></td></tr>))}
   </tbody></table></div>}
  </Section>
 </div>
}

/** The products of the uploaded supplier lists, shown with the price book. */
export function SupplierPrices({search}:{search:string}){
 const desk=useCatalogues()
 if(!desk)return null
 // Of each list: the version in use, and a newer one that still waits for approval.
 const shown=desk.catalogues.flatMap(c=>{
  const use=c.versions.find(v=>v.status==='approved'),next=c.versions.find(v=>v.status==='review'&&v.number>(use?.number??0))
  return [use,next].flatMap(v=>v?[{c,v}]:[])
 })
 return <>{shown.map(({c,v})=><SupplierList key={v.id} desk={desk} catalogue={c} version={v} search={search.trim()}/>)}</>
}

function SupplierList({desk,catalogue,version:v,search}:{desk:Catalogues;catalogue:Catalogue;version:CatalogueVersion;search:string}){
 const {role,notify}=useQuoteDesk(),feedback=useFeedback()
 const [at,setAt]=useState<{q:string;cursors:(string|null)[]}>({q:search,cursors:[null]}),[edit,setEdit]=useState<CatalogueRow>()
 const cursors=at.q===search?at.cursors:[null]
 const rows=useCatalogueRows(v.id,{attention:false,q:search,cursor:cursors.at(-1)??null})
 // An approved list is locked in the database, so that saved quotations can still explain their prices.
 const change=v.status==='review'&&role!=='Viewer'
 const shown=rows.data?.items.filter(r=>r.included)??[]
 return <Section title={`${catalogue.brand} · ${catalogue.name}`} sub={v.status==='review'?'Not approved yet. Approve it under Add supplier price lists to use these prices in quotations.':`${v.itemCount} items from your approved list. To change them, upload the corrected file as a new version.`}>
  <Feedback {...feedback}/>
  {rows.error?<Empty text={rows.error.message}/>:!shown.length?<p className="muted">{rows.isPending?'Loading…':'No items match.'}</p>:
  <div className="table-wrap qs-list-table"><table><thead><tr><th>Item</th><th>Code</th><th>Size</th><th>Unit</th><th>Selling price</th><th>GST</th>{change&&<th><span className="sr-only">Actions</span></th>}</tr></thead><tbody>
   {shown.map(r=><tr key={r.id}><td><strong>{r.name}</strong>{r.description&&<small>{r.description}</small>}</td><td>{r.code??'—'}</td><td>{[r.thicknessMm===null?'':r.thicknessMm+' mm',r.size??''].filter(Boolean).join(' · ')||'—'}</td><td>{r.unit||'—'}</td><td>{r.ratePaise===null?'—':inr(r.ratePaise/100)}</td><td>{r.taxPercent===null?'—':r.taxPercent+'%'}</td>{change&&<td className="whitespace-nowrap"><button type="button" className="text-link" aria-label={'Edit '+r.name} onClick={()=>setEdit(r)}>Edit</button> <button type="button" className="text-link ms-3" aria-label={'Delete '+r.name} disabled={feedback.busy} onClick={()=>{if(confirm(`Delete ${r.name} from this price list?`))void feedback.run(async()=>{await desk.updateRow(v,r,{...fields(r),included:false});notify('Price deleted')})}}>Delete</button></td>}</tr>)}
  </tbody></table></div>}
  {(cursors.length>1||rows.data?.nextCursor)&&<div className="flex gap-2"><Button size="small" variant="ghost" disabled={cursors.length<2} onClick={()=>setAt({q:search,cursors:cursors.slice(0,-1)})}>Previous</Button><Button size="small" variant="ghost" disabled={!rows.data?.nextCursor} onClick={()=>setAt({q:search,cursors:[...cursors,rows.data?.nextCursor??null]})}>Next</Button></div>}
  {edit&&<RowDialog row={edit} busy={feedback.busy} error={feedback.error} close={()=>setEdit(undefined)} save={body=>void feedback.run(async()=>{await desk.updateRow(v,edit,body);setEdit(undefined)})}/>}
 </Section>
}

function Review({desk,catalogue,version:v,close}:{desk:Catalogues;catalogue:Catalogue;version:CatalogueVersion;close:()=>void}){
 const {role,notify,customerTypes}=useQuoteDesk(),feedback=useFeedback(),openSource=useOpenSource()
 const [use,setUse]=useState(v.use),[from,setFrom]=useState(v.effectiveFrom),[until,setUntil]=useState(v.validUntil??''),[unit,setUnit]=useState(''),[tax,setTax]=useState<number>(NaN)
 const [attention,setAttention]=useState(false),[q,setQ]=useState(''),[cursors,setCursors]=useState<(string|null)[]>([null]),[edit,setEdit]=useState<CatalogueRow>()
 const rows=useCatalogueRows(v.id,{attention,q,cursor:cursors.at(-1)??null})
 const editable=v.status==='review'&&role!=='Viewer',approver=canApprove(role)
 const reset=()=>setCursors([null])
 const saveColumns=()=>feedback.run(async()=>{await desk.update(v,{use,effectiveFrom:from,validUntil:until||null,unit:unit.trim()||null,taxPercent:Number.isFinite(tax)?tax:null});notify('Prices updated from the chosen columns')})
 const changed=JSON.stringify([use,from,until])!==JSON.stringify([v.use,v.effectiveFrom,v.validUntil??''])||!!unit.trim()||Number.isFinite(tax)
 const act=(action:CatalogueAction,done:string)=>feedback.run(async()=>{await desk.act(v,action);notify(done)})
 const column=(label:string,value:string|null|undefined,set:(value:string|null)=>void)=><Select label={label} isDisabled={!editable} value={value??'none'} onChange={key=>set(key==='none'||key===null?null:String(key))}><SelectItem id="none">Not used</SelectItem>{v.columns.map(c=><SelectItem key={c} id={c}>{c}</SelectItem>)}</Select>
 const shownColumns=v.columns.filter(c=>c!==use.rate)
 return <div className="flex flex-col gap-4">
  <div className="flex flex-wrap items-center gap-2"><Button size="small" variant="ghost" onClick={close}>All price lists</Button><h2 className="text-headline-medium text-text-primary">{catalogue.brand} · {catalogue.name} · version {v.number}</h2><Chip color={STATUS[v.status].color}>{STATUS[v.status].label}</Chip><Button size="small" variant="secondary" leadingIcon={RiExternalLinkLine} onClick={()=>void feedback.run(()=>openSource(v.fileId,1))}>Open original</Button></div>
  <Feedback {...feedback}/>
  {v.problem&&<p className="business-warning" role="note">{v.problem}</p>}
  {(v.status==='queued'||v.status==='reading')&&<p role="status" className="muted">This file is being read in the background. You can leave this page.</p>}
  {approver&&(v.status==='failed'||v.status==='queued'||v.status==='reading')&&<div className="flex gap-2"><Button size="small" variant="secondary" disabled={feedback.busy} onClick={()=>void act('retry','Reading the file again')}>Read it again</Button><Button size="small" variant="ghost" disabled={feedback.busy} onClick={()=>void act('reject','Price list rejected')}>Reject</Button></div>}
  {v.columns.length>0&&<Section title="Which price is which" sub={v.columns.length>1?'This list prints several prices. Choose the one you sell at.':undefined}><div className="business-form">
   {v.notes.length>0&&<ul className="list-disc ps-5 text-body-2-regular text-text-secondary">{v.notes.map(n=><li key={n}>{n}</li>)}</ul>}
   <div className="form-grid">{column('Selling rate',use.rate,rate=>setUse(u=>({...u,rate})))}{column('Your cost (not printed)',use.cost,cost=>setUse(u=>({...u,cost})))}</div>
   <div className="form-grid">{customerTypes.map(t=><div key={t.key}>{column(`Fixed price for ${t.name}`,use.tiers[t.key],c=>setUse(u=>{const tiers={...u.tiers};if(c)tiers[t.key]=c;else delete tiers[t.key];return {...u,tiers}}))}</div>)}</div>
   <div className="form-grid"><Input type="date" label="Prices valid from" isDisabled={!editable} value={from} onChange={setFrom}/><Input type="date" label="Valid until (optional)" isDisabled={!editable} value={until} onChange={setUntil}/></div>
   {editable&&<div className="form-grid"><Input label="Unit for rows without one" placeholder="sheet, sq ft, nos" value={unit} maxLength={30} onChange={setUnit}/><NumberField label="GST % for rows without one" minValue={0} maxValue={100} value={tax} onChange={setTax}/></div>}
   {editable&&<div><Button variant="secondary" disabled={feedback.busy||!changed||!from} onClick={()=>void saveColumns()}>Apply to all rows</Button></div>}
  </div></Section>}
  <Section title={`Items (${v.itemCount})`} sub={v.blockedCount?`${v.blockedCount} need a decision before you can approve.`:undefined} actions={<div className="flex flex-wrap items-end gap-2"><Input aria-label="Search items" placeholder="Search items" size="small" value={q} onChange={value=>{setQ(value);reset()}}/><Switch isSelected={attention} onChange={value=>{setAttention(value);reset()}}>Only rows to check</Switch></div>}>
   {rows.error?<Empty text={rows.error.message}/>:<div className="table-wrap qs-list-table" role="region" aria-label="Items in this price list" tabIndex={0}><table><thead><tr><th>Use</th><th>Item</th><th>Code</th><th>Grade</th><th>Thickness</th><th>Size</th><th>Unit</th><th>Selling rate</th>{shownColumns.map(c=><th key={c}>{c}</th>)}<th>GST</th><th>Printed on</th><th><span className="sr-only">Actions</span></th></tr></thead><tbody>
    {rows.data?.items.map(r=><tr key={r.id} data-left-out={!r.included||undefined}><td><input type="checkbox" aria-label={'Use '+r.name} disabled={!editable||feedback.busy} checked={r.included} onChange={e=>{const included=e.target.checked;void feedback.run(()=>desk.updateRow(v,r,{...fields(r),included}))}}/></td><td><strong>{r.name}</strong>{r.description&&<small>{r.description}</small>}{r.issues.map(i=><small key={i}><Chip variant="caption" color={i==='repeated'||i==='machine_read'?'yellow':'rose'}>{ISSUES[i]}</Chip></small>)}</td><td>{r.code??'—'}</td><td>{r.grade??'—'}</td><td>{r.thicknessMm===null?'—':r.thicknessMm+' mm'}</td><td>{r.size??'—'}</td><td>{r.unit||'—'}</td><td>{r.ratePaise===null?'—':inr(r.ratePaise/100)}</td>{shownColumns.map(c=><td key={c}>{r.rates[c]===undefined?'—':inr(r.rates[c]/100)}</td>)}<td>{r.taxPercent===null?'—':r.taxPercent+'%'}</td><td><button type="button" className="text-link" title={r.sourceText} onClick={()=>void feedback.run(()=>openSource(v.fileId,r.page))}>Page {r.page}, row {r.row}</button></td><td>{editable&&<Button size="small" variant="secondary" aria-label={'Edit '+r.name} onClick={()=>setEdit(r)}>Edit</Button>}</td></tr>)}
   </tbody></table></div>}
   {rows.data&&!rows.data.items.length&&<p className="muted">No rows here.</p>}
   <div className="flex gap-2"><Button size="small" variant="ghost" disabled={cursors.length<2} onClick={()=>setCursors(c=>c.slice(0,-1))}>Previous</Button><Button size="small" variant="ghost" disabled={!rows.data?.nextCursor} onClick={()=>setCursors(c=>[...c,rows.data?.nextCursor??null])}>Next</Button></div>
  </Section>
  {v.status==='review'&&(approver?<div className="flex flex-wrap gap-2">
   <Button disabled={feedback.busy||v.blockedCount>0||!v.itemCount||changed} onClick={()=>void act('approve','Prices approved. New quotations use them now.')}>Approve {v.itemCount} prices</Button>
   {v.blockedCount>0&&<Button variant="secondary" disabled={feedback.busy} onClick={()=>void act('leave_out_blocked','Rows without a clear price are left out')}>Leave out {v.blockedCount} unclear rows</Button>}
   <Button variant="ghost" disabled={feedback.busy} onClick={()=>void act('reject','Price list rejected')}>Reject</Button>
   {changed&&<span className="text-body-2-regular text-text-secondary">Apply your column changes first.</span>}
  </div>:<p className="muted">An owner or administrator approves these prices.</p>)}
  {edit&&<RowDialog row={edit} busy={feedback.busy} error={feedback.error} close={()=>setEdit(undefined)} save={body=>void feedback.run(async()=>{await desk.updateRow(v,edit,body);setEdit(undefined)})}/>}
 </div>
}

type RowBody=Parameters<Catalogues['updateRow']>[2]
const fields=({name,code,grade,thicknessMm,size,unit,packSize,hsn,taxPercent,ratePaise,included}:CatalogueRow):RowBody=>({name,code,grade,thicknessMm,size,unit,packSize,hsn,taxPercent,ratePaise,included})

function RowDialog({row,busy,error,close,save}:{row:CatalogueRow;busy:boolean;error:string;close:()=>void;save:(body:RowBody)=>void}){
 const [b,setB]=useState(()=>fields(row))
 const set=(patch:Partial<RowBody>)=>setB(old=>({...old,...patch}))
 const words=(label:string,key:'code'|'grade'|'size'|'packSize'|'hsn')=><Input label={label} value={b[key]??''} onChange={value=>set({[key]:value.trim()?value:null})}/>
 const amount=(value:number)=>Number.isFinite(value)?value:null
 return <Dialog title="Edit this row" onClose={close}><form className="dialog-form" onSubmit={e=>{e.preventDefault();save(b)}}>
  <p className="muted">Printed: {row.sourceText}</p>
  <Input label="Item" value={b.name} maxLength={300} isRequired onChange={name=>set({name})}/>
  <div className="form-grid">{words('Code','code')}{words('Grade','grade')}<NumberField label="Thickness (mm)" minValue={0.01} value={b.thicknessMm??NaN} onChange={value=>set({thicknessMm:amount(value)})}/>{words('Size','size')}<Input label="Unit" value={b.unit} maxLength={30} onChange={unit=>set({unit})}/>{words('Pack','packSize')}{words('HSN','hsn')}<NumberField label="GST %" minValue={0} maxValue={100} value={b.taxPercent??NaN} onChange={value=>set({taxPercent:amount(value)})}/><NumberField label="Selling rate (INR)" minValue={0} value={b.ratePaise===null?NaN:b.ratePaise/100} onChange={value=>set({ratePaise:Number.isFinite(value)?Math.round(value*100):null})}/></div>
  {error&&<p role="alert" className="form-error">{error}</p>}
  <div className="dialog-actions"><Button variant="secondary" type="button" onClick={close}>Cancel</Button><Button type="submit" disabled={busy||!b.name.trim()}>Save row</Button></div>
 </form></Dialog>
}
