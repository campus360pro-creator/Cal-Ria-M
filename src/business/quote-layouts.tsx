'use client'
import {day} from '../operations-data'
import {Fragment,useLayoutEffect,useRef,type ReactNode} from 'react'
import Image from 'next/image'
import {RiAddLine,RiMoreLine} from '@remixicon/react'
import {Button} from '@/components/base/buttons/button'
import {Dropdown,DropdownItem,DropdownPopover,DropdownTrigger} from '@/components/base/dropdown/dropdown'
import {cx} from '@/utils/cx'
import {useStoredImage} from '../api/stored-files'
import {dateLabel,uid} from '../crm'
import type {QuoteDraft,QuoteLine,QuotePackage} from './contracts'
import {blankLine} from './model'
import {PaperNumber,PaperText} from './paper-fields'
import {inr,type PaperEdit} from './quote-document'
import {Word,wordOf} from './quote-wording'
import {HiddenSections,isHidden,RemoveSection,SECTION_OF} from './quote-sections'
import {footerLines,headerLines,itemsTotal,WATERMARK_AT,wordingBlocks} from './quote-identity'
import {TotalLines} from './quote-totals'
import {amountInWords,calculate,lineAmounts} from './quote-pricing'
import {layoutProps,type DesignKey} from './quote-themes'

const measure=new Intl.NumberFormat('en-IN',{maximumFractionDigits:3})
const date=(value:string)=>value?dateLabel(value+'T12:00:00'):'—'

type PageDesign=Exclude<DesignKey,'offer'>
type Column='index'|'item'|'name'|'spec'|'details'|'qty'|'gst'|'rate'|'amount'
const COLUMNS:Record<PageDesign,[Column,string][]>={
 simple:[['qty','Qty'],['name','Name'],['spec','Description'],['gst','GST'],['rate','Price'],['amount','Amount']],
 prestige:[['index','#'],['item','Item description'],['rate','Unit price'],['qty','Qty'],['amount','Total']],
}

/** The simple theme reads like a price list: quantity and amount appear only when something is not a single piece. */
export const simpleColumns=(columns:[Column,string][],draft:QuoteDraft,pkg:QuotePackage,editing:boolean)=>{
 const counted=editing||pkg.lines.some(l=>l.quantity!==1||!!l.length)
 return columns.filter(([key])=>key==='gst'?draft.template.showTax:key==='spec'?pkg.lines.some(l=>!!l.specification):counted&&!draft.wording?.list||key!=='qty'&&key!=='amount')
}

/** `thumbnail` draws the same page for the picker without it counting as the quotation document (printing, tests). */
type Props={brand:string;number:string;draft:QuoteDraft;pkg:QuotePackage;edit?:PaperEdit;design:PageDesign;thumbnail?:boolean}

/** The themes with their own layouts. Each arranges the same editable pieces in its own structure; none calculates anything. */
export function DesignDocument({brand,number,draft,pkg,edit,design,thumbnail}:Props){
 const t=draft.template
 const page=useRef<HTMLDivElement>(null)
 useFit(page,t.textScale)
 const logo=useStoredImage(t.logoFileId)??t.logoData,mark=useStoredImage(t.watermark?.fileId)??t.watermarkData
 const set=(patch:Partial<QuoteDraft>)=>edit?.change(d=>({...d,...patch}),true)
 const setPackage=(update:(pkg:QuotePackage)=>QuotePackage,typing=false)=>edit?.change(d=>({...d,packages:d.packages.map(p=>p.id===pkg.id?update(p):p)}),typing)
 const name=t.businessName||t.logoName||brand
 const [firstWord,...otherWords]=name.split(' ')
 const header=headerLines(t),footer=footerLines(t)
 const logoImage=logo?<Image unoptimized width={1601} height={561} className="tpl-logo" style={{width:'auto',height:'auto'}} src={logo} alt={t.businessName?'':name}/>:null
 const customer=edit?<PaperText label="Customer name" value={draft.customer} onChange={value=>set({customer:value})} placeholder="Customer name" maxLength={200}/>:draft.customer
 const details=edit?<PaperText label="Customer details" value={draft.customerDetails??''} onChange={customerDetails=>set({customerDetails})} placeholder="Company, address, phone" maxLength={500} className={cx(!draft.customerDetails&&'paper-empty')}/>:draft.customerDetails
 const validUntil=edit?<><input type="date" className="paper-input paper-date" aria-label="Valid through" value={draft.validUntil} onChange={e=>set({validUntil:e.target.value})}/><span className="paper-print">{date(draft.validUntil)}</span></>:date(draft.validUntil)
 const title=edit?<PaperText label="Quotation title" value={draft.title} onChange={value=>set({title:value})} placeholder="Quotation title" maxLength={200}/>:draft.title
 const requirements=edit?<PaperText label="Customer requirements" value={draft.requirements} onChange={value=>set({requirements:value})} placeholder="Describe the project in a short phrase" maxLength={4000} className={cx('paper-copy',!draft.requirements&&'paper-empty')}/>:draft.requirements&&<p className="paper-copy">{draft.requirements}</p>
 const today=date(day())
 const option=draft.packages.length>1?' · '+pkg.name:''
 const word=(k:string,standard:string)=>edit||wordOf(draft,k,standard)

 const totals=calculate(draft,pkg)
 const totalList=<dl className="tpl-totals">
  <TotalLines draft={draft} pkg={pkg} edit={edit}/>
  <div className="tpl-grand paper-total"><dt>Final total</dt><dd>{inr(totals.total)}</dd></div>
  {totals.discount>0&&<div className="tpl-saving"><dt>You save</dt><dd>{inr(totals.discount)} ({Math.round(totals.discount/totals.subtotal*1000)/10}%)</dd></div>}
  {draft.advance>0&&<><div><dt>Advance</dt><dd>{inr(draft.advance)}</dd></div><div><dt>Balance</dt><dd>{inr(totals.due)}</dd></div></>}
 </dl>

 const tools=edit&&<div className="paper-tools">
  <Button size="small" variant="secondary" leadingIcon={RiAddLine} onClick={()=>setPackage(p=>({...p,lines:[...p.lines,{...blankLine(),section:p.lines.at(-1)?.section}]}))}>Add item</Button>
  <Button size="small" variant="secondary" onClick={edit.addFromPriceList}>Add from price list</Button>
 </div>
 const table=<><Lines design={design} draft={draft} pkg={pkg} editing={!!edit} setLines={edit&&((update,typing)=>setPackage(p=>({...p,lines:update(p.lines)}),typing))} foot={design==='prestige'?undefined:inr(itemsTotal(pkg))}/>{tools}</>

 /** Wording: printed when it has text; the quotation's own blocks can be filled in while editing. */
 const editable:Record<string,[(value:string)=>void,number]>={
  'Payment schedule':[milestones=>set({milestones}),1000],'Warranty':[warranty=>setPackage(p=>({...p,warranty}),true),2000],
  'Terms and conditions':[terms=>set({terms}),4000],'Notes':[notes=>set({notes}),4000],
 }
 const printed=new Map(wordingBlocks(draft,pkg))
 const wording=['Payment schedule','Warranty','Terms and conditions','Tax and conditions','Exclusive terms','Notes'].map(label=>{
  const value=printed.get(label)??'',save=edit&&!(SECTION_OF[label]&&isHidden(draft,SECTION_OF[label])&&!value)&&editable[label]
  return (value||save)&&<section key={label} className={cx('tpl-block',!value&&'paper-empty')}><h3>{label}{edit&&save&&<RemoveSection title={label} change={edit.change}/>}</h3>{save?<PaperText label={label} value={value} onChange={save[0]} placeholder={'Add '+label.toLowerCase()} maxLength={save[1]} className="paper-copy"/>:<p className="paper-copy">{value}</p>}</section>
 })
 const restore=edit&&<HiddenSections draft={draft} change={edit.change}/>
 const bank=t.bankDetails&&<><h3>Send payment to</h3><p className="paper-copy">{t.bankDetails}</p></>
 const words=<p className="paper-copy tpl-words"><Word draft={draft} edit={edit} k="amountWords" standard={'Amount in words · '+amountInWords(totals.total)} label="Amount in words"/></p>

 const grandTotals=<dl className="tpl-totals">
  <div><dt>Subtotal</dt><dd>{inr(itemsTotal(pkg))}</dd></div>
  {totalList.props.children}
 </dl>

 const body:Record<PageDesign,()=>ReactNode>={
  simple:()=><>
   <div className="paper-header tpl-top"><header className="tpl-head">{logoImage}<div className="tpl-name"><strong>{name}</strong><span><Word draft={draft} edit={edit} k="date" standard={'(Dt '+today+')'} label="Date"/></span></div></header>{(t.businessContact||t.phone)&&<p className="tpl-contact">{t.businessContact&&<span>{t.businessContact}</span>}{t.phone&&<span>{t.phone}</span>}</p>}</div>
   {table}{!draft.wording?.list&&totalList}{wording}{restore}
  </>,
  prestige:()=><>
   <div className="paper-header tpl-top"><header className="tpl-head">
    <div className="tpl-brand">{logoImage&&<span className="tpl-logobox">{logoImage}</span>}<div><strong>{name}</strong><ul>{[['✆',t.phone],['✉',t.email],['⌂',t.businessContact],['№',t.taxId&&'GSTIN '+t.taxId]].map(([icon,value])=>value&&<li key={icon}><i aria-hidden="true">{icon}</i>{value}</li>)}</ul></div></div>
    <div className="tpl-meta"><h2><Word draft={draft} edit={edit} k="kind" standard={t.header} label="Document heading"/></h2><dl>{word('number',number+option)&&<div><dt>Quotation No.</dt><dd><Word draft={draft} edit={edit} k="number" standard={number+option} label="Number"/></dd></div>}{word('date',today)&&<div><dt>Date</dt><dd><Word draft={draft} edit={edit} k="date" standard={today} label="Date"/></dd></div>}{(edit||draft.validUntil)&&<div><dt>Valid until</dt><dd>{validUntil}</dd></div>}</dl></div>
   </header></div>
   <section className="tpl-billto tpl-cust"><h3><Word draft={draft} edit={edit} k="billTo" standard="◆ Bill to" label="Customer label"/></h3><span className="tpl-avatar" aria-hidden="true"/><div><p className="tpl-customer">{customer}</p><div className="paper-copy">{details}</div></div></section>
   {(edit||draft.title)&&<p className="tpl-title">{title}</p>}{requirements}
   {table}{grandTotals}{words}
   <div className="tpl-cards">
    {t.bankDetails&&<section className="tpl-card tpl-pay"><h3>Payment information</h3><p className="paper-copy">{t.bankDetails}</p></section>}
    <section className="tpl-card tpl-terms">{wording}</section>
   </div>
   {restore}
   <div className="tpl-thankyou"><div><em><Word draft={draft} edit={edit} k="thanks" standard="Thank you" label="Thank you line"/></em><span><Word draft={draft} edit={edit} k="thanksSub" standard="for your business" label="Second line"/></span></div><p>{[t.phone,t.email].filter(Boolean).map(value=><span key={value}>{value}</span>)}</p></div>
  </>,
 }

 return <article className={cx(thumbnail?'quote-thumb':'quote-paper','tpl',edit&&'paper-editing')} data-paper={t.paper} data-theme={design} data-font={t.font} {...layoutProps(t.layout)} style={{'--document-margin':t.margin+'px','--table-width':(t.layout?.tableWidth??100)+'%'} as React.CSSProperties}>
  {t.watermark&&mark&&<Image unoptimized aria-hidden alt="" className="paper-watermark" src={mark} data-at={WATERMARK_AT[t.watermark.position]} width={600} height={600} style={{height:'auto',insetBlockStart:WATERMARK_AT[t.watermark.position]*100+'%',inlineSize:t.watermark.scale+'%',opacity:t.watermark.opacity/100}}/>}
  <div className="tpl-page" ref={page}>
  {body[design]()}
  </div>
 </article>
}

/** Applies the chosen text size, or else the largest at which the content fits one page. */
function useFit(page:React.RefObject<HTMLDivElement|null>,chosen?:number){
 const fitted=useRef(false)
 useLayoutEffect(()=>{
  const el=page.current
  if(!el)return
  const size=(scale:number)=>el.style.setProperty('--ts',String(scale))
  if(chosen){size(chosen);return}
  const fit=()=>{
   // Measured as it will be printed: without the editing controls.
   el.classList.add('tpl-measuring')
   const height=parseFloat(getComputedStyle(el).minHeight)||0
   for(const scale of [1,0.95,0.9,0.85,0.8,0.75,0.7]){size(scale);if(!height||el.scrollHeight<=height+2)break}
   el.classList.remove('tpl-measuring')
   fitted.current=true
  }
  if(!fitted.current){fit();return}
  // Measuring redraws the page several times, so while somebody is typing it waits for a pause.
  const wait=window.setTimeout(fit,500)
  return ()=>window.clearTimeout(wait)
 })
}

type SetLines=(update:(lines:QuoteLine[])=>QuoteLine[],typing?:boolean)=>void

/** The items, in the columns of the design. Discount and GST sit under the amount so that no design gains a column. */
function Lines({design,draft,pkg,setLines,editing,foot}:{design:PageDesign;draft:QuoteDraft;pkg:QuotePackage;setLines?:SetLines;editing:boolean;foot?:string}){
 const columns=design==='simple'?simpleColumns(COLUMNS.simple,draft,pkg,editing):COLUMNS[design],span=columns.length+Number(!!setLines),showTax=draft.template.showTax
 const update=(id:string,patch:Partial<QuoteLine>,typing=true)=>setLines?.(lines=>lines.map(l=>l.id===id?{...l,...patch}:l),typing)
 const rename=(from:number,section:string)=>setLines?.(lines=>{
  let end=from
  while(end<lines.length&&lines[end].section===lines[from].section)end++
  return lines.map((l,i)=>i>=from&&i<end?{...l,section}:l)
 },true)
 const move=(index:number,by:number)=>setLines?.(lines=>{const next=[...lines];const [line]=next.splice(index,1);next.splice(index+by,0,line);return next})

 function cell(column:Column,line:QuoteLine,n:number):ReactNode{
  const sized=!!line.length&&!!line.width,amounts=lineAmounts(line)
  const description=setLines?<PaperText label={`Item ${n} description`} value={line.description} onChange={value=>update(line.id,{description:value})} placeholder="Describe the item or service" maxLength={500}/>:line.description
  const specification=setLines?<PaperText label={`Item ${n} specification`} value={line.specification} onChange={value=>update(line.id,{specification:value})} placeholder="Add details" maxLength={2000} className={cx('paper-detail',!line.specification&&'paper-empty')}/>:line.specification&&<small>{line.specification}</small>
  const extra=<>{setLines?line.hsn!==undefined&&<small>HSN <PaperText label={`Item ${n} HSN code`} value={line.hsn} onChange={hsn=>update(line.id,{hsn})} placeholder="code" maxLength={20}/></small>:line.hsn&&<small>HSN {line.hsn}</small>}{line.optional&&<small>Optional · not in the total</small>}</>
  const quantity=<>
   {setLines?<span className="paper-pair"><PaperNumber label={`Item ${n} quantity`} value={line.quantity||null} max={1e9} onChange={value=>update(line.id,{quantity:value??0})}/><PaperText label={`Item ${n} unit`} value={line.unit} onChange={unit=>update(line.id,{unit})} placeholder="unit" maxLength={30}/></span>:<span>{measure.format(line.quantity)}{sized?' ×':' '+line.unit}</span>}
   {setLines&&(line.length!=null||line.width!=null)?<small className="paper-pair"><PaperNumber label={`Item ${n} length`} value={line.length||null} max={100_000} placeholder="L" onChange={length=>update(line.id,{length:length??0})}/>×<PaperNumber label={`Item ${n} width`} value={line.width||null} max={100_000} placeholder="W" onChange={width=>update(line.id,{width:width??0})}/></small>:sized&&<small>{line.length} × {line.width}</small>}
   {sized&&design!=='simple'&&<small>= {measure.format(line.quantity*line.length!*line.width!)} {line.unit}</small>}
  </>
  const rate=setLines?<PaperNumber label={`Item ${n} rate`} value={line.rate} max={1e11} placeholder="Rate" onChange={value=>update(line.id,{rate:value,priceSource:'Manual entry',fixedPrice:undefined,listRate:line.priceItemId?line.rate??undefined:line.listRate,priceItemId:undefined,origin:undefined})}/>:line.rate===null?'':inr(line.rate)
  const gst=setLines?<span className="paper-pair"><PaperNumber label={`Item ${n} tax`} value={line.tax} max={100} onChange={tax=>update(line.id,{tax})}/>%</span>:line.tax===null?'':line.tax+'%'
  if(column==='index')return n
  if(column==='spec')return specification
  if(column==='gst')return gst
  if(column==='item')return <>{description}{specification}{extra}</>
  if(column==='name')return <>{description}{extra}</>
  if(column==='details')return <>{specification}<span className="tpl-working">{quantity}<span>× {rate}</span></span></>
  if(column==='qty')return quantity
  const off=setLines?<small className="paper-pair">Disc <PaperNumber label={`Item ${n} discount`} value={line.discount} max={100} onChange={value=>update(line.id,{discount:value??0})}/>%</small>:line.discount>0&&<small>{line.discount}% off (−{inr(amounts.discount)})</small>
  if(column==='rate')return design==='simple'&&!columns.some(([key])=>key==='amount')?<>{rate}{off}</>:rate
  if(design==='simple')return <>{line.rate===null?'—':inr(amounts.amount)}{off}</>
  return <>
   {line.rate===null?'—':inr(amounts.amount)}
   {setLines?<small className="paper-pair">Disc <PaperNumber label={`Item ${n} discount`} value={line.discount} max={100} onChange={value=>update(line.id,{discount:value??0})}/>%{showTax&&<> GST <PaperNumber label={`Item ${n} tax`} value={line.tax} max={100} onChange={tax=>update(line.id,{tax})}/>%</>}</small>
    :<>{line.discount>0&&<small>{line.discount}% off (−{inr(amounts.discount)})</small>}{showTax&&design!=='prestige'&&<small>{line.tax===null?'GST to confirm':'+ GST '+line.tax+'%'}</small>}</>}
  </>
 }

 return <div className="table-wrap" role="region" aria-label="Quoted items" tabIndex={setLines?undefined:0}><table className="paper-lines">
  <thead><tr>{columns.map(([key,label])=><th key={key} scope="col" data-col={key}>{label}</th>)}{setLines&&<th scope="col" className="paper-actions"><span className="sr-only">Item actions</span></th>}</tr></thead>
  <tbody>{pkg.lines.map((line,index)=>{
   const n=index+1,heading=line.section!==undefined&&line.section!==pkg.lines[index-1]?.section
   return <Fragment key={line.id}>
    {heading&&<tr className="paper-group"><th colSpan={span} scope="colgroup">{setLines?<PaperText label={`Heading above item ${n}`} value={line.section??''} onChange={value=>rename(index,value)} placeholder="Heading, such as a room" maxLength={120}/>:line.section}</th></tr>}
    <tr>{columns.map(([key])=><td key={key} data-col={key}>{cell(key,line,n)}</td>)}
     {setLines&&<td className="paper-actions"><Dropdown><DropdownTrigger aria-label={`Actions for item ${n}`} className="paper-menu"><RiMoreLine size={16} aria-hidden/></DropdownTrigger><DropdownPopover variant="compact" aria-label="Item actions">
      <DropdownItem onSelect={()=>setLines(lines=>lines.toSpliced(index+1,0,{...line,id:uid()}))}>Duplicate item</DropdownItem>
      {index>0&&<DropdownItem onSelect={()=>move(index,-1)}>Move up</DropdownItem>}
      {index<pkg.lines.length-1&&<DropdownItem onSelect={()=>move(index,1)}>Move down</DropdownItem>}
      {!heading&&<DropdownItem onSelect={()=>rename(index,'New section')}>Add a heading above</DropdownItem>}
      {line.length==null&&line.width==null?<DropdownItem onSelect={()=>update(line.id,{length:0,width:0},false)}>Price by length × width</DropdownItem>:<DropdownItem onSelect={()=>update(line.id,{length:null,width:null},false)}>Remove length × width</DropdownItem>}
      {line.hsn===undefined&&<DropdownItem onSelect={()=>update(line.id,{hsn:''},false)}>Add HSN code</DropdownItem>}
      <DropdownItem onSelect={()=>update(line.id,{optional:!line.optional},false)}>{line.optional?'Include in the total':'Make optional'}</DropdownItem>
      {pkg.lines.length>1&&<DropdownItem onSelect={()=>setLines(lines=>lines.filter(l=>l.id!==line.id))}>Remove item</DropdownItem>}
     </DropdownPopover></Dropdown></td>}
    </tr>
   </Fragment>
  })}</tbody>
  {foot&&<tfoot><tr><th scope="row" colSpan={columns.length-1}>Total</th><td data-col={columns[columns.length-1][0]}>{foot}</td>{setLines&&<td/>}</tr></tfoot>}
 </table></div>
}
