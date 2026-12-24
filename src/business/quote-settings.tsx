'use client'
import {useState} from 'react'
import {PRICE_LIMIT} from '../api/quotations'
import {searchPrices} from './price-search'
import {INTAKE_TYPES,readIntake} from './quote-intake'
import {ArrowLeft,Download,Plus,Upload} from 'lucide-react'
import {downloadCsv,uid} from '../crm'
import {day} from '../operations-data'
import {Dialog} from '../records'
import {canApprove,isUsablePrice} from './model'
import {SupplierPrices} from './quote-catalogues'
import {useQuoteDesk} from './quote-desk'
import type {PriceItem} from './contracts'
import {inr} from './quote-document'
import {Empty,Feedback,Heading,navigate,useFeedback} from './ui'

const PAGE=100
const newPrice=():PriceItem=>({id:uid(),name:'',category:'Service',unit:'unit',cost:0,rate:0,tax:0,effective:day(),validUntil:'',status:'Pending',version:1,source:'Price book'})
function csvRows(text:string){
 const lines:string[][]=[]
 let line:string[]=[], cell='',quoted=false
 const cleaned=text.replace(/^\uFEFF/,'').replaceAll('\r\n','\n')
 for(let i=0;i<cleaned.length;i++){
  const c=cleaned[i]
  if(c==='"'){if(quoted&&cleaned[i+1]==='"'){cell+='"';i++}else quoted=!quoted}
  else if(c===','&&!quoted){line.push(cell);cell=''}
  else if(c==='\n'&&!quoted){lines.push([...line,cell]);line=[];cell=''}
  else cell+=c
 }
 if(quoted)throw Error('The CSV contains an unclosed quoted value.')
 if(cell||line.length)lines.push([...line,cell])
 return lines.filter(row=>row.some(Boolean))
}
const SubHeading=({title,description,actions}:{title:string;description:string;actions?:React.ReactNode})=><header className="page-heading business-heading"><div><h2>{title}</h2><p>{description}</p></div><div className="page-actions">{actions}</div></header>

/** `embedded`: inside Quotation setup, under its own page heading. */
export function PriceBooks({embedded}:{embedded?:boolean}={}){
 const {b,role,notify,live,customerTypes,savePrice,addPrices,approvePrices,deletePrice}=useQuoteDesk(), feedback=useFeedback()
 const [edit,setEdit]=useState<PriceItem>(),[search,setSearch]=useState(''),[status,setStatus]=useState(''),[importing,setImporting]=useState(false),[importData,setImportData]=useState<string[][]>([]),[mapping,setMapping]=useState<Record<string,string>>({})
 const readOnly=role==='Viewer',rows=searchPrices(status?b.prices.filter(p=>p.status===status):b.prices,search)
 const [page,setPage]=useState(0),pages=Math.max(1,Math.ceil(rows.length/PAGE)),at=Math.min(page,pages-1),[removing,setRemoving]=useState<PriceItem>()
 const update=<K extends keyof PriceItem>(key:K,value:PriceItem[K])=>setEdit(old=>old?{...old,[key]:value}:old)
 const save=(approve=false)=>feedback.run(async()=>{
  if(!edit)return
  if(!edit.name.trim()||!edit.unit.trim())throw Error('Name and unit are required.')
  const previous=b.prices.find(p=>p.id===edit.id)
  await savePrice(edit,!previous,approve)
  setEdit(undefined);notify(approve?'Price approved for use':'Price saved for review')
 })
 const csvHeaders=['name','category','unit','cost','rate','tax']
 const Title=embedded?SubHeading:Heading
 return <div className="business-page"><Title title="Price books" description="Review price provenance, validity and margins before quotation use." actions={<>{!embedded&&<button className="button" onClick={()=>navigate('quotes')}><ArrowLeft size={15}/> Quotations</button>}<button className="button" onClick={()=>downloadCsv('price-book.csv',[csvHeaders,...rows.map(r=>[r.name,r.category,r.unit,r.cost,r.rate,r.tax])])}><Download size={15}/> Export</button><button className="button" disabled={readOnly} onClick={()=>{feedback.setError('');setImporting(true)}}><Upload size={15}/> Import file</button><button className="button primary" disabled={readOnly} onClick={()=>{feedback.setError('');setEdit(newPrice())}}><Plus size={15}/> Add price item</button></>}/>
 <section className="panel business-table-panel"><div className="business-toolbar"><input aria-label="Search prices" placeholder="Search by product name or price…" value={search} onChange={e=>{setSearch(e.target.value);setPage(0)}}/><select aria-label="Price approval filter" value={status} onChange={e=>setStatus(e.target.value)}><option value="">All approval states</option><option>Pending</option><option>Approved</option></select>{canApprove(role)&&rows.some(p=>p.status==='Pending')&&<button className="button" disabled={feedback.busy} onClick={()=>void feedback.run(async()=>{const pending=rows.filter(p=>p.status==='Pending');await approvePrices(pending);notify(`${pending.length} prices approved for use`)})}>Approve all {rows.filter(p=>p.status==='Pending').length} pending</button>}</div><div className="table-wrap"><table><thead><tr><th>Item</th><th>Category</th><th>Unit</th><th>Cost</th><th>Selling price</th><th>Tax</th><th>Margin</th><th>Validity</th><th>Approval</th><th>Version</th><th><span className="sr-only">Actions</span></th></tr></thead><tbody>{rows.slice(at*PAGE,(at+1)*PAGE).map(row=><tr key={row.id}><td><button className="business-record" onClick={()=>{feedback.setError('');setEdit(row)}}><strong>{row.name}</strong><small>{row.source}</small></button></td><td>{row.category}</td><td>{row.unit}</td><td>{inr(row.cost)}</td><td>{inr(row.rate)}</td><td>{row.tax}%</td><td>{row.rate?Math.round((row.rate-row.cost)/row.rate*100)+'%':'—'}{row.rate<row.cost?' · Below cost':''}</td><td>{row.validUntil||'Open ended'}{row.validUntil&&row.validUntil<day()?' · Expired':''}</td><td><span className={`badge ${isUsablePrice(row)?'high':''}`}>{row.status}</span></td><td>v{row.version}</td><td className="whitespace-nowrap">{row.status==='Pending'&&canApprove(role)&&<button className="button me-2" aria-label={'Approve '+row.name} disabled={feedback.busy} onClick={()=>void feedback.run(async()=>{await approvePrices([row]);notify(row.name+' approved for use')})}>Approve</button>}{!readOnly&&<><button className="text-link" aria-label={'Edit '+row.name} onClick={()=>{feedback.setError('');setEdit(row)}}>Edit</button> <button className="text-link ms-3" aria-label={'Delete '+row.name} onClick={()=>{feedback.setError('');setRemoving(row)}}>Delete</button></>}</td></tr>)}</tbody></table></div><div className="business-toolbar"><span className="muted" role="status">{rows.length} of {b.prices.length} items{pages>1&&`, page ${at+1} of ${pages}`}{live&&b.prices.length>=PRICE_LIMIT&&` (the first ${PRICE_LIMIT} are listed)`}</span>{pages>1&&<><button className="button" disabled={!at} onClick={()=>setPage(at-1)}>Previous</button><button className="button" disabled={at>=pages-1} onClick={()=>setPage(at+1)}>Next</button></>}</div>{!rows.length&&<Empty text="No price items match these filters."/>}</section>
 <SupplierPrices search={search}/>
 {edit&&<Dialog title="Price item review" onClose={()=>setEdit(undefined)}><form className="dialog-form" onSubmit={e=>{e.preventDefault();void save()}}><div className="form-grid"><label>Item name<input value={edit.name} onChange={e=>update('name',e.target.value)} required/></label><label>Category<select value={edit.category} onChange={e=>update('category',e.target.value)}>{[...new Set(['Product','Service','Material','Labour',edit.category])].map(c=><option key={c}>{c}</option>)}</select></label><label>Unit<input value={edit.unit} onChange={e=>update('unit',e.target.value)} required/></label>{(['cost','rate','tax'] as const).map((key,i)=><label key={key}>{['Cost price','Selling price','Tax percentage'][i]}<input type="number" min="0" max={key==='tax'?100:undefined} step="0.01" value={edit[key]} onChange={e=>update(key,Number(e.target.value))} required/></label>)}<label>HSN or SAC code<input maxLength={20} value={edit.hsn??''} onChange={e=>update('hsn',e.target.value||undefined)}/></label>{(['length','width'] as const).map(key=><label key={key}>{key==='length'?'Sheet length, if priced by area':'Sheet width, if priced by area'}<input type="number" min="0" step="any" value={edit[key]??''} onChange={e=>update(key,e.target.value?Number(e.target.value):null)}/></label>)}<label>Effective date<input type="date" value={edit.effective} onChange={e=>update('effective',e.target.value)} required/></label><label>Valid until<input type="date" value={edit.validUntil} onChange={e=>update('validUntil',e.target.value)}/></label></div><fieldset><legend>Fixed price for a customer type</legend><p className="muted">Leave empty to use the standard price less that type’s discount.</p><div className="form-grid">{customerTypes.map(type=><label key={type.key}>{type.name}<input type="number" min="0" step="0.01" value={edit.tierRates?.[type.key]??''} onChange={e=>{const next={...edit.tierRates};if(e.target.value)next[type.key]=Number(e.target.value);else delete next[type.key];update('tierRates',next)}}/></label>)}</div></fieldset><p className="muted">Saving changes returns this price to review.{live?'':' Approval is simulated.'}</p><Feedback {...feedback}/><div className="dialog-actions"><button className="button" disabled={feedback.busy||readOnly}>Save for review</button><button type="button" className="button primary" disabled={feedback.busy||!canApprove(role)} onClick={()=>void save(true)}>Approve price</button></div></form></Dialog>}
 {removing&&<Dialog title="Delete this price?" onClose={()=>setRemoving(undefined)}><p>{removing.name} · {inr(removing.rate)} / {removing.unit} is taken off your price list. Quotations already saved keep their prices.</p><Feedback {...feedback}/><div className="page-actions"><button className="button" onClick={()=>setRemoving(undefined)}>Cancel</button><button className="button danger" disabled={feedback.busy} onClick={()=>void feedback.run(async()=>{await deletePrice(removing);setRemoving(undefined);notify('Price deleted')})}>Delete price</button></div></Dialog>}
 {importing&&<Dialog title="Import prices from a file" onClose={()=>setImporting(false)}><div className="dialog-form"><p className="muted">Map the columns and confirm each historical price before use. All imports remain pending.</p><label>Price list, past quotation or photo<input type="file" accept={INTAKE_TYPES.map(x=>'.'+x).join(',')} onChange={e=>{const file=e.target.files?.[0];if(!file)return;void feedback.run(async()=>{setImportData([]);let rows=/\.csv$/i.test(file.name)?csvRows(await file.text()):[]
 // A CSV with the expected headings is mapped by hand as before; anything else is read into those columns.
 if(!(rows.length>1&&['name','rate'].every(h=>rows[0].some(x=>x.trim().toLowerCase()===h)))){
  const read=await readIntake(file,live)
  if(!read.prices.length)throw Error('No item with a price was found in '+file.name+'.')
  rows=[csvHeaders,...read.prices.map(p=>[p.name,p.category,p.unit,String(p.cost),String(p.rate),String(p.tax)])]
 }setImportData(rows);setMapping(Object.fromEntries(csvHeaders.map(h=>[h,rows[0].findIndex(x=>x.trim().toLowerCase()===h).toString()])))})}}/></label>{importData.length>0&&<><div className="form-grid">{csvHeaders.map(h=><label key={h}>{h}<select value={mapping[h]??'-1'} onChange={e=>setMapping({...mapping,[h]:e.target.value})}><option value="-1">Unmapped</option>{importData[0].map((col,i)=><option key={i} value={i}>{col}</option>)}</select></label>)}</div>{importData.length>0&&<p className="muted">{importData.length-1} items found{importData.length>101?', first 100 shown':''}. Check them; a missing cost or tax is shown as 0 and a missing unit as “unit”.</p>}<div className="table-wrap" style={{maxBlockSize:320,overflow:'auto'}}><table><thead><tr>{importData[0].map((v,i)=><th key={i}>{v}</th>)}</tr></thead><tbody>{importData.slice(1,101).map((row,i)=><tr key={i}>{row.map((v,j)=><td key={j}>{v}</td>)}</tr>)}</tbody></table></div></>}<Feedback {...feedback}/><button className="button primary" disabled={feedback.busy||!importData.length} onClick={()=>void feedback.run(async()=>{
  const value=(row:string[],key:string)=>row[Number(mapping[key]??-1)]?.trim()??''
  const seen=new Set<string>()
  const items=importData.slice(1).flatMap(row=>{
   const name=value(row,'name'),unit=value(row,'unit')||'unit',numbers=['cost','rate','tax'].map(k=>value(row,k)||'0'),key=name.toLowerCase()+'|'+unit.toLowerCase()
   if(!name||numbers.some(n=>!Number.isFinite(Number(n))||Number(n)<0)||Number(numbers[2])>100)throw Error('Fix missing names or invalid numbers before importing.')
   if(seen.has(key))return []
   seen.add(key)
   return [{...newPrice(),name,unit,category:value(row,'category')||'Service',cost:Number(numbers[0]),rate:Number(numbers[1]),tax:Number(numbers[2]),source:'Imported file · pending review'}]
  })
  await addPrices(items,'Imported file')
  notify(`${items.length} prices imported for review`);setImporting(false);setImportData([])
 })}>Import pending prices</button></div></Dialog>}
 </div>
}
