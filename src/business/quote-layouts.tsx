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
import {HiddenSections,RemoveSection,SECTION_OF} from './quote-sections'
import {footerLines,headerLines,itemsTotal,totalRows,WATERMARK_AT,wordingBlocks} from './quote-identity'
import {amountInWords,calculate,lineAmounts} from './quote-pricing'
import type {DesignKey} from './quote-themes'

const measure=new Intl.NumberFormat('en-IN',{maximumFractionDigits:3})
const date=(value:string)=>value?dateLabel(value+'T12:00:00'):'—'

type Column='item'|'name'|'details'|'qty'|'rate'|'amount'
const COLUMNS:Record<DesignKey,[Column,string][]>={
 starlight:[['item','Description'],['qty','Quantity'],['rate','Price'],['amount','Total']],
 greenfield:[['item','Description'],['qty','Quantity'],['rate','Price'],['amount','Total']],
 teal:[['name','Service'],['details','Description'],['amount','Price']],
 redcorner:[['qty','Qty'],['item','Description'],['rate','Price'],['amount','Amount']],
 orange:[['name','Service'],['details','Description'],['amount','Price']],
}

/** `thumbnail` draws the same page for the picker without it counting as the quotation document (printing, tests). */
type Props={brand:string;number:string;draft:QuoteDraft;pkg:QuotePackage;edit?:PaperEdit;design:DesignKey;thumbnail?:boolean}

/** The five template designs. Each arranges the same editable pieces in its own structure; none calculates anything. */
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
 const logoImage=logo?<Image unoptimized width={160} height={56} className="tpl-logo" src={logo} alt={t.businessName?'':name}/>:null
 const customer=edit?<PaperText label="Customer name" value={draft.customer} onChange={value=>set({customer:value})} placeholder="Customer name" maxLength={200}/>:draft.customer||'—'
 const details=edit?<PaperText label="Customer details" value={draft.customerDetails??''} onChange={customerDetails=>set({customerDetails})} placeholder="Company, address, phone" maxLength={500} className={cx(!draft.customerDetails&&'paper-empty')}/>:draft.customerDetails
 const validUntil=edit?<><input type="date" className="paper-input paper-date" aria-label="Valid through" value={draft.validUntil} onChange={e=>set({validUntil:e.target.value})}/><span className="paper-print">{date(draft.validUntil)}</span></>:date(draft.validUntil)
 const title=edit?<PaperText label="Quotation title" value={draft.title} onChange={value=>set({title:value})} placeholder="Quotation title" maxLength={200}/>:draft.title||'Untitled quotation'
 const requirements=edit?<PaperText label="Customer requirements" value={draft.requirements} onChange={value=>set({requirements:value})} placeholder="Describe the project in a short phrase" maxLength={4000} className={cx('paper-copy',!draft.requirements&&'paper-empty')}/>:draft.requirements&&<p className="paper-copy">{draft.requirements}</p>
 const today=date(day())
 const option=draft.packages.length>1?' · '+pkg.name:''

 const totals=calculate(draft,pkg),rows=totalRows(draft,pkg)
 const totalList=<dl className="tpl-totals">
  {rows.filter(r=>!(edit&&r.key==='overall')).map(r=><div key={r.key}><dt>{r.label}</dt><dd>{inr(r.amount)}</dd></div>)}
  {edit&&<div className="paper-empty"><dt>Overall discount %</dt><dd><PaperNumber label="Overall discount percent" value={draft.discount} max={100} onChange={value=>set({discount:value??0})}/></dd></div>}
  <div className="tpl-grand paper-total"><dt>Final total</dt><dd>{inr(totals.total)}</dd></div>
  {draft.advance>0&&<><div><dt>Advance</dt><dd>{inr(draft.advance)}</dd></div><div><dt>Balance</dt><dd>{inr(totals.due)}</dd></div></>}
 </dl>

 const tools=edit&&<div className="paper-tools">
  <Button size="small" variant="secondary" leadingIcon={RiAddLine} onClick={()=>setPackage(p=>({...p,lines:[...p.lines,{...blankLine(),section:p.lines.at(-1)?.section}]}))}>Add item</Button>
  <Button size="small" variant="ghost" onClick={edit.addFromPriceList}>Add from price list</Button>
 </div>
 const table=<><Lines design={design} draft={draft} pkg={pkg} setLines={edit&&((update,typing)=>setPackage(p=>({...p,lines:update(p.lines)}),typing))} foot={inr(itemsTotal(pkg))}/>{tools}</>

 /** Wording: printed when it has text; the quotation's own blocks can be filled in while editing. */
 const editable:Record<string,[(value:string)=>void,number]>={
  'Payment schedule':[milestones=>set({milestones}),1000],'Warranty':[warranty=>setPackage(p=>({...p,warranty}),true),2000],
  'Terms and conditions':[terms=>set({terms}),4000],'Notes':[notes=>set({notes}),4000],
 }
 const printed=new Map(wordingBlocks(draft,pkg))
 const wording=['Payment schedule','Warranty','Terms and conditions','Tax and conditions','Exclusive terms','Notes'].map(label=>{
  const value=printed.get(label)??'',save=edit&&!(draft.hiddenSections?.includes(SECTION_OF[label])&&!value)&&editable[label]
  return (value||save)&&<section key={label} className={cx('tpl-block',!value&&'paper-empty')}><h3>{label}{edit&&save&&<RemoveSection title={label} change={edit.change}/>}</h3>{save?<PaperText label={label} value={value} onChange={save[0]} placeholder={'Add '+label.toLowerCase()} maxLength={save[1]} className="paper-copy"/>:<p className="paper-copy">{value}</p>}</section>
 })
 const restore=edit&&<HiddenSections draft={draft} change={edit.change}/>
 const bank=t.bankDetails&&<><h3>Send payment to</h3><p className="paper-copy">{t.bankDetails}</p></>
 const words=<p className="paper-copy tpl-words">Amount in words · {amountInWords(totals.total)}</p>

 const body:Record<DesignKey,()=>ReactNode>={
  starlight:()=><>
   <div className="paper-header tpl-top"><header className="tpl-head">
    {logoImage}
    <div className="tpl-name"><strong>{firstWord}</strong><span>{otherWords.join(' ')}</span></div>
    <svg className="tpl-spark" viewBox="0 0 100 100" aria-hidden="true"><path d="M50 0C53 35 65 47 100 50 65 53 53 65 50 100 47 65 35 53 0 50 35 47 47 35 50 0Z"/></svg>
   </header>
   <h2 className="tpl-kind">{t.header} #{number}{option}</h2>
   </div>
   <dl className="tpl-pills"><div><dt>Date:</dt><dd>{today}</dd></div><div><dt>Valid Until:</dt><dd>{validUntil}</dd></div>{draft.leadId&&<div><dt>Customer ID:</dt><dd>{draft.leadId.slice(-6).toUpperCase()}</dd></div>}</dl>
   <section className="tpl-ruled"><h3 className="tpl-serif">Customer Details</h3><p className="tpl-customer">{customer}</p><div className="paper-copy">{details}</div></section>
   <section><h3 className="tpl-serif">Project Description</h3><p className="tpl-title">{title}</p>{requirements}</section>
   {table}{totalList}{words}{wording}{bank}
   <p className="tpl-sign">{t.signature}</p>
  </>,
  greenfield:()=><>
   <div className="paper-header tpl-top"><header className="tpl-head"><div className="tpl-name">{logoImage}<strong>{name}</strong></div><address>{header.map(line=><span key={line}>{line}</span>)}</address></header>
   <h2 className="tpl-kind">{t.header}</h2>
   </div>
   <div className="tpl-columns tpl-ruled">
    <dl className="tpl-facts"><div><dt>Quotation No:</dt><dd>#{number}{option}</dd></div><div><dt>Date:</dt><dd>{today}</dd></div><div><dt>Valid Until:</dt><dd>{validUntil}</dd></div>{draft.leadId&&<div><dt>Customer ID:</dt><dd>{draft.leadId.slice(-6).toUpperCase()}</dd></div>}</dl>
    <div><p className="tpl-customer">{customer}</p><div className="paper-copy">{details}</div></div>
   </div>
   <div className="tpl-labelled"><h3>Project description</h3><div><p className="tpl-title">{title}</p>{requirements}</div></div>
   {table}{totalList}{words}
   <div className="tpl-rule"/>
   <div className="tpl-wording">{wording}{bank}</div>
   <div className="tpl-accept"><p>Please confirm your acceptance of this quote</p><div><span>Signature over printed name</span><span>Date signed</span></div><small>{t.signature}</small></div>
  </>,
  teal:()=><>
   <div className="paper-header tpl-top"><header className="tpl-head"><div className="tpl-name">{logoImage}<strong>{name}</strong></div><div className="tpl-badge">{t.header}</div></header>
   </div>
   <div className="tpl-number"><strong>Quotation No:</strong><span>{number}{option}</span><span>{today}</span><span>Valid until {validUntil}</span></div>
   <section className="tpl-for"><p>Prepared For:</p><p className="tpl-customer">{customer}</p><div className="paper-copy">{details}</div></section>
   <h3 className="tpl-band">Service details</h3>
   <p className="tpl-title">{title}</p>{requirements}
   {table}{totalList}{words}
   <div className="tpl-columns tpl-close">
    <div className="tpl-wording">{wording}{bank}</div>
    <div className="tpl-prepared"><p>Prepared By:</p><span className="tpl-line"/><strong>{t.signature}</strong><small>{name}</small></div>
   </div>
  </>,
  redcorner:()=><>
   <svg className="tpl-corner tpl-corner-top" viewBox="0 0 478 80" preserveAspectRatio="none" aria-hidden="true"><path fill="#f40000" d="M0 0H345L0 62Z M330 0H346L478 70V78Z"/><path fill="#333333" d="M346 0H478V70Z"/></svg>
   <svg className="tpl-corner tpl-corner-bottom" viewBox="0 0 478 80" preserveAspectRatio="none" aria-hidden="true"><path fill="#333333" d="M0 8V80H232Z"/><path fill="#f40000" d="M0 0V10L232 80H254Z M254 80L478 14V80Z"/></svg>
   <div className="paper-header tpl-top"><h2 className="tpl-kind">{t.header}</h2>
   </div>
   <div className="tpl-columns">
    <div><p className="tpl-label">Bill to :</p><p className="tpl-customer">{customer}</p><div className="paper-copy">{details}</div></div>
    <div className="tpl-due"><p className="tpl-label">Valid until :</p><p>{validUntil}</p><p className="tpl-numberline">{number}{option}</p><small>{today}</small></div>
   </div>
   <p className="tpl-title">{title}</p>{requirements}
   {table}
   {totalList}{bank&&<div>{bank}</div>}
   {words}{wording}
   <div className="tpl-columns tpl-close"><div className="tpl-name">{logoImage}<strong>{name}</strong></div><div className="tpl-thanks">Thank You<small>{t.signature}</small></div></div>
  </>,
  orange:()=><>
   <div className="paper-header tpl-top"><header className="tpl-head"><h2>{t.header}</h2><div className="tpl-name">{logoImage}<strong>{name}</strong></div></header>
   </div>
   <div className="tpl-columns tpl-party">
    <div><p className="tpl-label">Prepared for</p><p className="tpl-customer">{customer}</p><div className="paper-copy">{details}</div></div>
    <div className="tpl-number"><strong>{number}{option}</strong><strong>{today}</strong></div>
   </div>
   <section className="tpl-service"><h3>Service</h3><p className="tpl-title">{title}</p></section>
   {requirements}{table}{totalList}{words}
   <section className="tpl-valid"><h3>Valid until</h3><p>{validUntil}</p></section>
   <div className="tpl-wording">{wording}{bank}</div>
   <p className="tpl-thanks">Thank you for your business</p>
   <p className="tpl-sign">{t.signature}</p>
  </>,
 }

 return <article className={cx(thumbnail?'quote-thumb':'quote-paper','tpl',edit&&'paper-editing')} data-paper={t.paper} data-theme={design} data-font={t.font} data-footer={footer.length?t.footerStyle:undefined} style={{'--document-margin':t.margin+'px'} as React.CSSProperties}>
  {t.watermark&&mark&&<Image unoptimized aria-hidden alt="" className="paper-watermark" src={mark} width={600} height={600} style={{insetBlockStart:WATERMARK_AT[t.watermark.position]*100+'%',inlineSize:t.watermark.scale+'%',opacity:t.watermark.opacity/100}}/>}
  <div className="tpl-page" ref={page}>
  {body[design]()}
  {restore}
  {/* greenfield prints the address at the top; the others show the business details under the content. */}
  {design!=='greenfield'&&header.length>0&&<p className="tpl-contact">{header.join('  |  ')}</p>}
  {t.footer&&<p className="tpl-closing">{t.footer}</p>}
  </div>
  {footer.length>0&&<div className="paper-page-footer" role="group" aria-label="Page footer">{footer.map(line=><span key={line}>{line}</span>)}</div>}
 </article>
}

/** Applies the chosen text size, or else the largest at which the content fits one page. */
function useFit(page:React.RefObject<HTMLDivElement|null>,chosen?:number){
 useLayoutEffect(()=>{
  const el=page.current
  if(!el)return
  const size=(scale:number)=>el.style.setProperty('--ts',String(scale))
  if(chosen){size(chosen);return}
  // Measured as it will be printed: without the editing controls.
  el.classList.add('tpl-measuring')
  const height=parseFloat(getComputedStyle(el).minHeight)||0
  for(const scale of [1,0.95,0.9,0.85,0.8,0.75,0.7]){size(scale);if(!height||el.scrollHeight<=height+2)break}
  el.classList.remove('tpl-measuring')
 })
}

type SetLines=(update:(lines:QuoteLine[])=>QuoteLine[],typing?:boolean)=>void

/** The items, in the columns of the design. Discount and GST sit under the amount so that no design gains a column. */
function Lines({design,draft,pkg,setLines,foot}:{design:DesignKey;draft:QuoteDraft;pkg:QuotePackage;setLines?:SetLines;foot:string}){
 const columns=COLUMNS[design],span=columns.length+Number(!!setLines),showTax=draft.template.showTax
 const update=(id:string,patch:Partial<QuoteLine>,typing=true)=>setLines?.(lines=>lines.map(l=>l.id===id?{...l,...patch}:l),typing)
 const rename=(from:number,section:string)=>setLines?.(lines=>{
  let end=from
  while(end<lines.length&&lines[end].section===lines[from].section)end++
  return lines.map((l,i)=>i>=from&&i<end?{...l,section}:l)
 },true)
 const move=(index:number,by:number)=>setLines?.(lines=>{const next=[...lines];const [line]=next.splice(index,1);next.splice(index+by,0,line);return next})

 function cell(column:Column,line:QuoteLine,n:number):ReactNode{
  const sized=!!line.length&&!!line.width,amounts=lineAmounts(line)
  const description=setLines?<PaperText label={`Item ${n} description`} value={line.description} onChange={value=>update(line.id,{description:value})} placeholder="Describe the item or service" maxLength={500}/>:line.description||'—'
  const specification=setLines?<PaperText label={`Item ${n} specification`} value={line.specification} onChange={value=>update(line.id,{specification:value})} placeholder="Add details" maxLength={2000} className={cx('paper-detail',!line.specification&&'paper-empty')}/>:line.specification&&<small>{line.specification}</small>
  const extra=<>{setLines?line.hsn!==undefined&&<small>HSN <PaperText label={`Item ${n} HSN code`} value={line.hsn} onChange={hsn=>update(line.id,{hsn})} placeholder="code" maxLength={20}/></small>:line.hsn&&<small>HSN {line.hsn}</small>}{line.optional&&<small>Optional · not in the total</small>}</>
  const quantity=<>
   {setLines?<span className="paper-pair"><PaperNumber label={`Item ${n} quantity`} value={line.quantity||null} max={1e9} onChange={value=>update(line.id,{quantity:value??0})}/><PaperText label={`Item ${n} unit`} value={line.unit} onChange={unit=>update(line.id,{unit})} placeholder="unit" maxLength={30}/></span>:<span>{measure.format(line.quantity)}{sized?' ×':' '+line.unit}</span>}
   {setLines&&(line.length!=null||line.width!=null)?<small className="paper-pair"><PaperNumber label={`Item ${n} length`} value={line.length||null} max={100_000} placeholder="L" onChange={length=>update(line.id,{length:length??0})}/>×<PaperNumber label={`Item ${n} width`} value={line.width||null} max={100_000} placeholder="W" onChange={width=>update(line.id,{width:width??0})}/></small>:sized&&<small>{line.length} × {line.width}</small>}
   {sized&&<small>= {measure.format(line.quantity*line.length!*line.width!)} {line.unit}</small>}
  </>
  const rate=setLines?<PaperNumber label={`Item ${n} rate`} value={line.rate} max={1e11} placeholder="Rate" onChange={value=>update(line.id,{rate:value,priceSource:'Manual entry',fixedPrice:undefined,listRate:line.priceItemId?line.rate??undefined:line.listRate,priceItemId:undefined,origin:undefined})}/>:line.rate===null?'To confirm':inr(line.rate)
  if(column==='item')return <>{description}{specification}{extra}</>
  if(column==='name')return <>{description}{extra}</>
  if(column==='details')return <>{specification}<span className="tpl-working">{quantity}<span>× {rate}</span></span></>
  if(column==='qty')return quantity
  if(column==='rate')return rate
  return <>
   {line.rate===null?'—':inr(amounts.amount)}
   {setLines?<small className="paper-pair">Disc <PaperNumber label={`Item ${n} discount`} value={line.discount} max={100} onChange={value=>update(line.id,{discount:value??0})}/>%{showTax&&<> GST <PaperNumber label={`Item ${n} tax`} value={line.tax} max={100} onChange={tax=>update(line.id,{tax})}/>%</>}</small>
    :<>{line.discount>0&&<small>{line.discount}% off (−{inr(amounts.discount)})</small>}{showTax&&<small>{line.tax===null?'GST to confirm':'+ GST '+line.tax+'%'}</small>}</>}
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
  <tfoot><tr><th scope="row" colSpan={columns.length-1}>Total</th><td data-col="amount">{foot}</td>{setLines&&<td/>}</tr></tfoot>
 </table></div>
}
