'use client'
import {Fragment,useRef} from 'react'
import {usePages} from './quote-pages'
import Image from 'next/image'
import {RiAddLine,RiMoreLine} from '@remixicon/react'
import {Button} from '@/components/base/buttons/button'
import {Dropdown,DropdownItem,DropdownPopover,DropdownTrigger} from '@/components/base/dropdown/dropdown'
import {cx} from '@/utils/cx'
import {dmy,uid} from '../crm'
import {day} from '../operations-data'
import {blankLine} from './model'
import {PaperNumber,PaperText} from './paper-fields'
import {useStoredImage} from '../api/stored-files'
import {footerLines,headerLines,itemsTotal,printedTerms,WATERMARK_AT} from './quote-identity'
import {TotalLines} from './quote-totals'
import {BskDocument} from './bsk-offer-view'
import {DesignDocument} from './quote-layouts'
import {Word} from './quote-wording'
import {HiddenSections,isHidden,RemoveSection,SECTION_OF} from './quote-sections'
import {designOf} from './quote-themes'
import {amountInWords,calculate,lineAmounts} from './quote-pricing'
import {layoutProps,onAccent} from './quote-themes'
import type {QuoteDraft,QuoteLine,QuotePackage} from './contracts'

export const inr=(amount:number)=>new Intl.NumberFormat('en-IN',{style:'currency',currency:'INR',minimumFractionDigits:2}).format(amount)
const measure=new Intl.NumberFormat('en-IN',{maximumFractionDigits:3})
const PROPERTY_CHARGES=['Parking charges','Amenities charges','Floor-rise charges','Maintenance charges','Other charges']
/** Limits of the API (packages/contracts/src/quotes.ts). */
const MAX={rate:1e11,quantity:1e9,side:100_000,percent:100}

/** Edits typed on the document. `typing` groups fast keystrokes into one undo step. */
export type PaperEdit={change:(update:(draft:QuoteDraft)=>QuoteDraft,typing?:boolean)=>void;addFromPriceList:()=>void}

type PreviewProps={brand:string;number:string;draft:QuoteDraft;pkg:QuotePackage;edit?:PaperEdit}

/** The quotation as a page. The five template designs have their own layouts; the earlier looks share one. */
export function DocumentPreview({thumbnail,...props}:PreviewProps&{thumbnail?:boolean}){
 const design=designOf(props.draft.template.theme)
 const frame=useRef<HTMLDivElement>(null)
 usePages(frame)
 return <div ref={frame} className="quote-pages" data-spacing="compact">{design==='offer'?<BskDocument {...props} thumbnail={thumbnail}/>:design?<DesignDocument {...props} design={design} thumbnail={thumbnail}/>:<StandardDocument {...props}/>}</div>
}

function StandardDocument({brand,number,draft,pkg,edit}:PreviewProps){
 const t=draft.template,totals=calculate(draft,pkg)
 const logo=useStoredImage(t.logoFileId)??t.logoData,mark=useStoredImage(t.watermark?.fileId)??t.watermarkData,footer=footerLines(t)
 const set=(patch:Partial<QuoteDraft>)=>edit?.change(d=>({...d,...patch}),true)
 const setPackage=(update:(pkg:QuotePackage)=>QuotePackage,typing=false)=>edit?.change(d=>({...d,packages:d.packages.map(p=>p.id===pkg.id?update(p):p)}),typing)
 const setLines=(update:(lines:QuoteLine[])=>QuoteLine[],typing=false)=>setPackage(p=>({...p,lines:update(p.lines)}),typing)
 /** A titled block that is only printed when it has text, and can be filled in while editing. */
 const block=(title:string,value:string,save:(value:string)=>void,maxLength:number,placeholder:string)=>(value||edit&&!isHidden(draft,SECTION_OF[title]))&&<section className={cx('paper-document-section',!value&&'paper-empty')}>
  <h3>{title}{edit&&<RemoveSection title={title} change={edit.change}/>}</h3>{edit?<PaperText label={title} value={value} onChange={save} placeholder={placeholder} maxLength={maxLength} className="paper-copy"/>:<p className="paper-copy">{value}</p>}
 </section>
 return <article className={cx('quote-paper',t.typeface==='Serif'&&'paper-serif',draft.property&&'paper-property',edit&&'paper-editing')} data-paper={t.paper} data-theme={t.theme} data-font={t.font} data-sized={t.textScale?'':undefined} {...layoutProps(t.layout)} data-footer={footer.length?t.footerStyle:undefined} style={{'--document-accent':t.color,'--document-on-accent':onAccent(t.color),'--document-margin':t.margin+'px','--ts':t.textScale??1,'--table-width':(t.layout?.tableWidth??100)+'%'} as React.CSSProperties}>
  {t.watermark&&mark&&<Image unoptimized aria-hidden alt="" className="paper-watermark" src={mark} data-at={WATERMARK_AT[t.watermark.position]} width={600} height={600} style={{height:'auto',insetBlockStart:WATERMARK_AT[t.watermark.position]*100+'%',inlineSize:t.watermark.scale+'%',opacity:t.watermark.opacity/100}}/>}
  <header className={'paper-header '+(t.logoPosition==='Right'?'paper-reverse':'')}>
   <div className="paper-brand">{logo?<Image unoptimized width={91} height={33} className="paper-logo" style={{width:'auto'}} src={logo} alt={t.businessName?'':t.logoName||brand}/>:null}{t.businessName?<strong>{t.businessName}</strong>:!logo?<strong>{t.logoName||brand}</strong>:null}{headerLines(t).map(line=><small key={line}>{line}</small>)}</div>
   <div className="paper-kind"><strong><Word draft={draft} edit={edit} k="kind" standard={draft.property?'Property cost sheet':t.header} label="Document heading"/></strong><small><Word draft={draft} edit={edit} k="number" standard={number} label="Number"/></small></div>
  </header>
  <div className="paper-title"><h2>{edit?<PaperText label="Quotation title" value={draft.title} onChange={title=>set({title})} placeholder="Quotation title" maxLength={200}/>:draft.title}</h2>{draft.packages.length>1&&<span>{pkg.name}</span>}</div>
  <dl className="paper-meta">
   {(edit||draft.customer)&&<div><dt><Word draft={draft} edit={edit} k="preparedFor" standard="Prepared for" label="Customer label"/></dt><dd>{edit?<PaperText label="Customer name" value={draft.customer} onChange={customer=>set({customer})} placeholder="Customer name" maxLength={200}/>:draft.customer}</dd></div>}
   <div><dt><Word draft={draft} edit={edit} k="dateLabel" standard="Date" label="Quotation date label"/></dt><dd>{dmy(draft.date??day())}</dd></div>
   {(edit||draft.validUntil)&&<div><dt><Word draft={draft} edit={edit} k="validThrough" standard="Valid through" label="Date label"/></dt><dd>{edit?<><input type="date" className="paper-input paper-date" aria-label="Valid through" value={draft.validUntil} onChange={e=>set({validUntil:e.target.value})}/><span className="paper-print">{draft.validUntil&&dmy(draft.validUntil)}</span></>:dmy(draft.validUntil)}</dd></div>}
  </dl>
  {draft.property&&<section className="paper-property-summary">
   {draft.property.image&&<Image unoptimized src={draft.property.image} alt={draft.property.projectName} width={640} height={320}/>}
   <div>
    <p className="paper-kicker">Property selection</p>
    <h3>{draft.property.projectName}</h3>
    <dl className="paper-property-facts">
     <div><dt>Unit</dt><dd>{draft.property.unitName}</dd></div>
     {draft.property.configuration&&<div><dt>Configuration</dt><dd>{draft.property.configuration}</dd></div>}
     <div><dt>Inventory area</dt><dd>{draft.property.area.toLocaleString('en-IN')} {draft.property.measure}</dd></div>
    </dl>
   </div>
  </section>}
  {edit?<PaperText label="Customer requirements" value={draft.requirements} onChange={requirements=>set({requirements})} placeholder="Add an introduction or the customer’s requirement" maxLength={4000} className={cx('paper-copy',!draft.requirements&&'paper-empty')}/>:draft.requirements&&<p className="paper-copy">{draft.requirements}</p>}
  <h3 className="paper-section-heading"><Word draft={draft} edit={edit} k="itemsHeading" standard={draft.property?'Property price and charges':'Items and pricing'} label="Table heading"/></h3>
  <LineTable draft={draft} pkg={pkg} setLines={edit&&setLines}/>
  {edit&&<div className="paper-tools">
   <Button size="small" variant="secondary" leadingIcon={RiAddLine} onClick={()=>setLines(lines=>[...lines,{...blankLine(),section:lines.at(-1)?.section}])}>Add item</Button>
   <Button size="small" variant="secondary" onClick={edit.addFromPriceList}>Add from price list</Button>
   {draft.property&&<Dropdown><DropdownTrigger className="button">Add property charge</DropdownTrigger><DropdownPopover aria-label="Property charge categories">{PROPERTY_CHARGES.map(description=><DropdownItem key={description} onSelect={()=>setLines(lines=>[...lines,{...blankLine(),description}])}>{description}</DropdownItem>)}</DropdownPopover></Dropdown>}
  </div>}
  <dl className="paper-totals">
   <TotalLines draft={draft} pkg={pkg} edit={edit}/>
   <div className="paper-total"><dt>Final total</dt><dd>{inr(totals.total)}</dd></div>
   {totals.discount>0&&<div className="paper-saving"><dt>You save</dt><dd>{inr(totals.discount)} ({measure.format(Math.round(totals.discount/totals.subtotal*1000)/10)}%)</dd></div>}
   {draft.advance>0&&<><div><dt>Advance</dt><dd>{inr(draft.advance)}</dd></div><div><dt>Balance</dt><dd>{inr(totals.due)}</dd></div></>}
  </dl>
  <p className="paper-copy"><Word draft={draft} edit={edit} k="amountWords" standard={'Amount in words · '+amountInWords(totals.total)} label="Amount in words"/></p>
  {block('Payment schedule',draft.milestones,milestones=>set({milestones}),1000,'For example: 50% advance, 50% on delivery')}
  {block('Warranty',pkg.warranty,warranty=>setPackage(p=>({...p,warranty}),true),2000,'Add a warranty')}
  {block('Terms and conditions',printedTerms(draft),terms=>set({terms}),4000,'Add terms')}
  {([['Tax and conditions',t.taxConditions],['Exclusive terms',t.exclusiveTerms]] as const).map(([title,text])=>text&&<section key={title} className="paper-document-section"><h3>{title}</h3><p className="paper-copy">{text}</p></section>)}
  {block('Notes',draft.notes,notes=>set({notes}),4000,'Add a note')}
  {edit&&<HiddenSections draft={draft} change={edit.change}/>}
  {t.bankDetails&&<section className="paper-document-section"><h3>Bank details</h3><p className="paper-copy">{t.bankDetails}</p></section>}
  <footer><span>{t.footer}</span><span>{t.signature}</span></footer>
  {footer.length>0&&<div className="paper-page-footer" role="group" aria-label="Page footer">{footer.map(line=><span key={line}>{line}</span>)}</div>}
 </article>
}

function LineTable({draft,pkg,setLines}:{draft:QuoteDraft;pkg:QuotePackage;setLines?:(update:(lines:QuoteLine[])=>QuoteLine[],typing?:boolean)=>void}){
 const showTax=draft.template.showTax,showDiscount=!!setLines||pkg.lines.some(l=>l.discount>0)
 const columns=4+Number(showTax)+Number(showDiscount)+Number(!!setLines)
 const update=(id:string,patch:Partial<QuoteLine>,typing=true)=>setLines?.(lines=>lines.map(l=>l.id===id?{...l,...patch}:l),typing)
 const rename=(from:number,section:string)=>setLines?.(lines=>{
  // The heading belongs to every following line that shares it.
  let end=from
  while(end<lines.length&&lines[end].section===lines[from].section)end++
  return lines.map((l,i)=>i>=from&&i<end?{...l,section}:l)
 },true)
 const move=(index:number,by:number)=>setLines?.(lines=>{const next=[...lines];const [line]=next.splice(index,1);next.splice(index+by,0,line);return next})
 return <div className="table-wrap" role="region" aria-label="Quoted items" tabIndex={setLines?undefined:0}><table className="paper-lines">
  <thead><tr><th scope="col">Description</th><th scope="col">Qty</th><th scope="col">Rate</th>{showDiscount&&<th scope="col">Discount</th>}{showTax&&<th scope="col">GST</th>}<th scope="col">Amount</th>{setLines&&<th scope="col" className="paper-actions"><span className="sr-only">Item actions</span></th>}</tr></thead>
  <tbody>{pkg.lines.map((line,index)=>{
   const n=index+1,amounts=lineAmounts(line),sized=!!line.length&&!!line.width
   const heading=line.section!==undefined&&line.section!==pkg.lines[index-1]?.section
   return <Fragment key={line.id}>
    {heading&&<tr className="paper-group"><th colSpan={columns} scope="colgroup">{setLines?<PaperText label={`Heading above item ${n}`} value={line.section??''} onChange={value=>rename(index,value)} placeholder="Heading, such as a room" maxLength={120}/>:line.section}</th></tr>}
    <tr>
     <td>{setLines?<>
       <PaperText label={`Item ${n} description`} value={line.description} onChange={description=>update(line.id,{description})} placeholder="Describe the item" maxLength={500}/>
       <PaperText label={`Item ${n} specification`} value={line.specification} onChange={specification=>update(line.id,{specification})} placeholder="Add details" maxLength={2000} className={cx('paper-detail',!line.specification&&'paper-empty')}/>
       {line.hsn!==undefined&&<small>HSN <PaperText label={`Item ${n} HSN code`} value={line.hsn} onChange={hsn=>update(line.id,{hsn})} placeholder="code" maxLength={20}/></small>}
      </>:<>{line.description}{line.specification&&<small>{line.specification}</small>}{line.hsn&&<small>HSN {line.hsn}</small>}</>}
      {line.optional&&<small>Optional · not in the total</small>}</td>
     <td>{setLines?<span className="paper-pair"><PaperNumber label={`Item ${n} quantity`} value={line.quantity||null} max={MAX.quantity} onChange={value=>update(line.id,{quantity:value??0})}/><PaperText label={`Item ${n} unit`} value={line.unit} onChange={unit=>update(line.id,{unit})} placeholder="unit" maxLength={30}/></span>:<>{measure.format(line.quantity)}{sized?' ×':' '+line.unit}</>}
      {setLines&&line.length!==undefined&&line.length!==null||setLines&&line.width!==undefined&&line.width!==null?<small className="paper-pair"><PaperNumber label={`Item ${n} length`} value={line.length||null} max={MAX.side} placeholder="L" onChange={length=>update(line.id,{length:length??0})}/>×<PaperNumber label={`Item ${n} width`} value={line.width||null} max={MAX.side} placeholder="W" onChange={width=>update(line.id,{width:width??0})}/></small>:sized&&<small>{line.length} × {line.width}</small>}
      {sized&&<small>= {measure.format(line.quantity*line.length!*line.width!)} {line.unit}</small>}</td>
     <td>{setLines?<PaperNumber label={`Item ${n} rate`} value={line.rate} max={MAX.rate} placeholder="Rate" onChange={rate=>update(line.id,{rate,priceSource:'Manual entry',fixedPrice:undefined,listRate:line.priceItemId?line.rate??undefined:line.listRate,priceItemId:undefined,origin:undefined})}/>:line.rate===null?'':inr(line.rate)}</td>
     {showDiscount&&<td>{setLines?<span className="paper-pair"><PaperNumber label={`Item ${n} discount`} value={line.discount} max={MAX.percent} onChange={value=>update(line.id,{discount:value??0})}/>%</span>:line.discount?line.discount+'%':'—'}{amounts.discount>0&&<small>−{inr(amounts.discount)}</small>}</td>}
     {showTax&&<td>{setLines?<><PaperNumber label={`Item ${n} tax`} value={line.tax} max={MAX.percent} onChange={tax=>update(line.id,{tax})}/>%</>:line.tax===null?'':line.tax+'%'}</td>}
     <td>{line.rate===null?'—':inr(amounts.amount)}</td>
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
  <tfoot><tr><th scope="row" colSpan={columns-1-Number(!!setLines)}>Total</th><td>{inr(itemsTotal(pkg))}</td>{setLines&&<td/>}</tr></tfoot>
 </table></div>
}

export function PackageComparison({draft}:{draft:QuoteDraft}){
 if(draft.packages.length<2)return null
 return <div className="table-wrap package-comparison"><table><thead><tr><th>Package</th>{draft.packages.map(p=><th key={p.id}>{p.name}</th>)}</tr></thead><tbody>
 <tr><th>Included scope</th>{draft.packages.map(p=><td key={p.id}><ul>{p.lines.filter(l=>!l.optional).map(l=><li key={l.id}>{l.description||'Item'} · {l.quantity} {l.unit}{l.specification?' · '+l.specification:''}</li>)}</ul></td>)}</tr>
 <tr><th>Optional additions</th>{draft.packages.map(p=><td key={p.id}>{p.lines.filter(l=>l.optional).map(l=>l.description).join(', ')||'—'}</td>)}</tr>
 <tr><th>Warranty</th>{draft.packages.map(p=><td key={p.id}>{p.warranty||'—'}</td>)}</tr>
 <tr><th>Total</th>{draft.packages.map(p=><td key={p.id}><strong>{inr(calculate(draft,p).total)}</strong></td>)}</tr>
 </tbody></table></div>
}
