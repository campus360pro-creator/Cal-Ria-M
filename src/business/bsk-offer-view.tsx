'use client'
import {Fragment} from 'react'
import Image from 'next/image'
import {RiAddLine,RiDeleteBinLine} from '@remixicon/react'
import {useStoredImage} from '../api/stored-files'
import {headerLines} from './quote-identity'
import {Word} from './quote-wording'
import {DiscountInput,GstInput} from './quote-totals'
import {WATERMARK_AT} from './quote-identity'
import {Button} from '@/components/base/buttons/button'
import {cx} from '@/utils/cx'
import type {QuoteDraft,QuoteLine,QuotePackage} from './contracts'
import {blankLine} from './model'
import {PaperNumber,PaperText} from './paper-fields'
import type {PaperEdit} from './quote-document'
import {amountAt,BSK,materialRows,offerDate,offerFigures,plain,sizeText,STRIPES,supplyRate,termLines,withMaterial,words,type MaterialRow} from './bsk-offer'

/** The Blend theme on screen; bsk-offer-pdf.ts draws the same page for the download. */
export function BskDocument({brand,number:quoteNumber,draft,pkg,edit,thumbnail}:{brand:string;number:string;draft:QuoteDraft;pkg:QuotePackage;edit?:PaperEdit;thumbnail?:boolean}){
 const f=offerFigures(draft,pkg),materials=materialRows(pkg),t=draft.template
 const logo=useStoredImage(t.logoFileId)??t.logoData,business=t.businessName||brand
 const stamp=draft.template.watermark,mark=useStoredImage(stamp?.fileId)??draft.template.watermarkData
 const word=(k:keyof typeof BSK,label:string)=><Word draft={draft} edit={edit} k={k} standard={BSK[k]} label={label}/>
 const set=(patch:Partial<QuoteDraft>)=>edit?.change(d=>({...d,...patch}),true)
 const setLines=(update:(lines:QuoteLine[])=>QuoteLine[],typing=true)=>edit?.change(d=>({...d,packages:d.packages.map(p=>p.id===pkg.id?{...p,lines:update(p.lines)}:p)}),typing)
 const update=(id:string,patch:Partial<QuoteLine>)=>setLines(lines=>lines.map(l=>l.id===id?{...l,...patch}:l))
 const columns=f.split?9:6
 const amounts=(l:QuoteLine)=>{
  const supply=supplyRate(l),erection=l.erectionRate??0
  const number=(label:string,value:number,save:(value:number)=>void)=><td className="bsk-num">{edit?<PaperNumber label={label} max={1e11} value={value} onChange={v=>save(v??0)}/>:plain.format(value)}</td>
  return <>
   {number('Supply rate of '+l.description,supply,v=>update(l.id,{rate:v+erection}))}<td className="bsk-num">{plain.format(amountAt(l,supply))}</td>
   {f.split&&<>{number('Erection rate of '+l.description,erection,v=>update(l.id,{erectionRate:v||undefined,rate:supply+v}))}<td className="bsk-num">{plain.format(amountAt(l,erection))}</td><td className="bsk-num">{plain.format(amountAt(l,l.rate))}</td></>}
  </>
 }
 const total=(label:string,value:number,strong=false)=><tr key={label} className={cx('bsk-total',strong&&'bsk-strong')}><td colSpan={columns-1}>{label}</td><td className="bsk-num">{plain.format(value)}</td></tr>
 const material=(row:MaterialRow,cells:string[]|null,typing=true)=>setLines(lines=>lines.map(l=>l.id===row.lineId?{...l,materials:withMaterial(l.materials??'',row,cells)}:l),typing)
 /** One cell of the materials list, typed on the page. `j` is its place in the stored row. */
 const part=(row:MaterialRow,j:number,label:string)=>edit?<PaperText label={label} value={row.cells[j]??''} onChange={value=>material(row,Array.from({length:Math.max(row.cells.length,j+1)},(_,k)=>k===j?value:row.cells[k]??''))} placeholder={label} maxLength={500}/>:row.cells[j]??''
 const drop=(row:MaterialRow)=>edit&&<button type="button" className="paper-remove" aria-label={'Remove materials row '+row.cells[0]} onClick={()=>material(row,null,false)}><RiDeleteBinLine size={12} aria-hidden/></button>
 const subject=edit?<PaperText label="Quotation title" value={draft.title} onChange={title=>set({title})} placeholder="Quotation for …" maxLength={200}/>:draft.title
 return <article className={cx(thumbnail?'quote-thumb':'quote-paper','bsk',edit&&'paper-editing')} data-paper={draft.template.paper} data-theme="offer">
  {stamp&&mark&&<Image unoptimized aria-hidden alt="" className="paper-watermark" src={mark} data-at={WATERMARK_AT[stamp.position]} width={600} height={600} style={{height:'auto',insetBlockStart:WATERMARK_AT[stamp.position]*100+'%',inlineSize:stamp.scale+'%',opacity:stamp.opacity/100}}/>}
  <header className="bsk-head">
   <div className="bsk-stripes">{STRIPES.map(c=><i key={c} style={{background:c}}/>)}</div>
   <div className="bsk-brand">
    {logo?<Image unoptimized width={160} height={80} className="bsk-logo" src={logo} alt={business}/>:<span/>}
    <div><strong>{business}</strong>{headerLines(t).map(line=><p key={line}>{line}</p>)}</div>
   </div>
  </header>
  <div className="bsk-body">
   <h2 className="bsk-kind">{word('heading','Heading')}</h2>
   <p className="bsk-meta"><strong><Word draft={draft} edit={edit} k="date" standard={'Date: '+offerDate(draft.date)} label="Date"/></strong></p>
   {quoteNumber!=='Draft'&&<p className="bsk-meta"><strong>Quotation no: {quoteNumber}</strong></p>}
   {(edit||draft.customer||draft.customerDetails)&&<div className="bsk-to">{(draft.customer||draft.customerDetails)&&<div>{word('to','To')}</div>}
    {edit?<PaperText label="Customer name" value={draft.customer} onChange={customer=>set({customer})} placeholder="Customer name" maxLength={200}/>:draft.customer&&<p>{draft.customer}</p>}
    {edit?<PaperText label="Customer details" value={draft.customerDetails??''} onChange={customerDetails=>set({customerDetails})} placeholder="Site, address, GSTIN" maxLength={500}/>:draft.customerDetails&&<p className="bsk-pre">{draft.customerDetails}</p>}
   </div>}
   {(edit||draft.title)&&<div className="bsk-subject">{word('subjectLabel','Subject label')} {subject}</div>}
   <div>{word('salutation','Greeting')}</div><div className="bsk-pre bsk-intro">{word('intro','Introduction')}</div>
   <table className={cx('bsk-table bsk-items',f.split&&'bsk-split')}>
    <colgroup>{(f.split?[6,23,7,8,11,12,10,11,12]:[7,44,9,10,16,14]).map((w,i)=><col key={i} style={{width:w+'%'}}/>)}</colgroup>
    <thead>
     <tr><th rowSpan={f.split?2:1}>Sr.<br/>No.</th><th rowSpan={f.split?2:1}>Description</th><th rowSpan={f.split?2:1}>Units</th><th rowSpan={f.split?2:1}>Qty.</th>
      {f.split?<><th colSpan={2} className="bsk-centre">Supply</th><th colSpan={2} className="bsk-centre">Erection</th><th rowSpan={2}>Total</th></>:<><th>Rate</th><th>Amount</th></>}</tr>
     {f.split&&<tr><th>Rate</th><th>Amount</th><th>Rate</th><th>Amount</th></tr>}
    </thead>
    <tbody>
     {f.rows.map(({line:l,no,heading})=><Fragment key={l.id}>
      {heading&&<tr className="bsk-section"><td colSpan={columns}>{edit?<PaperText label={'Section heading '+heading} value={heading} placeholder="Heading (empty removes it)" maxLength={120} onChange={value=>edit.change(d=>({...d,packages:d.packages.map(p=>p.id===pkg.id?{...p,lines:p.lines.map(x=>x.section===heading?{...x,section:value}:x)}:p)}))}/>:heading}</td></tr>}
      <tr>
       <td>{no}{edit&&<button type="button" className="paper-remove" aria-label={'Remove '+l.description} onClick={()=>setLines(lines=>lines.filter(x=>x.id!==l.id),false)}><RiDeleteBinLine size={12} aria-hidden/></button>}</td>
       <td>{edit?<><PaperText label="Item description" value={l.description} onChange={description=>update(l.id,{description})} placeholder="Item" maxLength={500} className="bsk-bold"/><PaperText label="Long description" value={l.specification} onChange={specification=>update(l.id,{specification})} placeholder="Add a description" maxLength={2000}/></>:<><strong>{l.description}</strong><p className="bsk-pre">{l.specification}</p></>}</td>
       <td>{edit?<PaperText label="Unit" value={l.unit} onChange={unit=>update(l.id,{unit})} placeholder="Nos" maxLength={30}/>:l.unit}</td>
       <td>{edit?<PaperNumber max={1e9} label={'Quantity of '+l.description} value={l.quantity} onChange={quantity=>update(l.id,{quantity:quantity??0})}/>:plain.format(l.quantity)}{sizeText(l)&&<small> {sizeText(l)}</small>}</td>
       {amounts(l)}
      </tr>
     </Fragment>)}
     {f.split&&<tr className="bsk-total bsk-strong"><td colSpan={4}/><td>Supply Total</td><td className="bsk-num">{plain.format(f.supply)}</td><td>Erection Total</td><td className="bsk-num">{plain.format(f.erection)}</td><td className="bsk-num">{plain.format(f.supply+f.erection)}</td></tr>}
     {edit&&<tr className="bsk-total paper-empty"><td colSpan={columns-1}>Discount %</td><td className="bsk-num"><DiscountInput draft={draft} pkg={pkg} edit={edit}/></td></tr>}
     {edit&&<tr className="bsk-total paper-empty"><td colSpan={columns-1}>GST % (all items)</td><td className="bsk-num"><GstInput draft={draft} pkg={pkg} edit={edit}/></td></tr>}
     {f.split&&!f.net?total('Total',f.total,true):<>{total('Total',f.supply+f.erection,true)}{f.after.map(([label,value])=>total(label,value,!label.startsWith('GST')))}{f.net&&total('Net Total',f.total,true)}</>}
     <tr className="bsk-words"><td colSpan={2}><strong>In Words:</strong></td><td colSpan={columns-2}>{words(f.total)}</td></tr>
    </tbody>
   </table>
   {edit&&<div className="paper-tools"><Button size="small" variant="secondary" leadingIcon={RiAddLine} onClick={()=>setLines(lines=>[...lines,{...blankLine(),section:lines.at(-1)?.section,tax:lines.at(-1)?.tax??0}],false)}>Add item</Button><Button size="small" variant="secondary" onClick={edit.addFromPriceList}>Add from price list</Button></div>}
   {(edit||draft.terms)&&<div className="bsk-terms"><div>{draft.terms||edit?word('termsTitle','Terms heading'):null}</div>
    {edit?<PaperText label="Terms and conditions" value={draft.terms} onChange={terms=>set({terms})} placeholder="One condition on each line" maxLength={4000}/>
     :<ul>{termLines(draft.terms).map((line,i)=><li key={i}>{line.split(/((?:Panels|Cables) Part:)/).map((piece,j)=>j%2?<em key={j}>{piece}</em>:piece)}</li>)}</ul>}
   </div>}
   {materials.rows.length>0&&<>
    <h3 className="bsk-materials-title">{word('materialsTitle','Materials heading')}</h3>
    <table className={cx('bsk-table bsk-materials',materials.model&&'bsk-model')}>
     <colgroup>{(materials.model?[8,37,22,18,15]:[8,62,15,15]).map((w,i)=><col key={i} style={{width:w+'%'}}/>)}</colgroup>
     <thead><tr><th>S.no</th><th>Item</th>{materials.model&&<th>Model</th>}<th>Make</th><th>Qty (Nos.)</th></tr></thead>
     <tbody>{materials.rows.map((r,i)=>{
      const cells=materials.model?4:3
      if(r.kind==='group')return <tr key={i} className="bsk-group"><td colSpan={cells+1}>{drop(r)}<strong>{part(r,0,'Group')}</strong><div>{(edit||r.cells[1])&&part(r,1,'Note')}</div></td></tr>
      if(r.kind==='sub')return <tr key={i} className="bsk-sub">{r.cells[1]===''&&r.cells[2]?<><td>{drop(r)}</td><td>{part(r,0,'Name')}</td><td colSpan={cells-2}/><td>{part(r,2,'Quantity')}</td></>:<td colSpan={cells+1}>{drop(r)}<strong>{part(r,0,'Name')}</strong></td>}</tr>
      const n=materials.rows.slice(0,i).reverse().findIndex(x=>x.kind!=='row'),index=r.cells[0].startsWith('* ')?'*':(n<0?i:n)+1
      // A row without a model stores make and quantity one place earlier.
      const short=materials.model&&r.cells.length<4
      const column=(j:number,label:string)=><td key={label} className={cx(label==='Model'&&'bsk-peach')}>{j<0?'':part(r,j,label)}</td>
      return <tr key={i}><td>{index}{drop(r)}</td><td>{edit?part(r,0,'Item'):r.cells[0].replace(/^\* /,'')}</td>{materials.model&&column(short?-1:1,'Model')}{column(materials.model&&!short?2:1,'Make')}{column(materials.model&&!short?3:2,'Quantity')}</tr>
     })}</tbody>
    </table>
   </>}
   <div className="bsk-closing">{word('closing','Closing note')}</div>
   <div className="bsk-for">{word('signoff','Sign-off')}<div><Word draft={draft} edit={edit} k="company" standard={business} label="Company name"/></div></div>
   <div className="bsk-thanks">{word('thanks','Thank you line')}</div>
  </div>
 </article>
}
