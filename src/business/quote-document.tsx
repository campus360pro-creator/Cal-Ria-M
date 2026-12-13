'use client'
import {amountInWords} from './quote-pricing'
import {Button} from '@/components/base/buttons/button'
import {RiPencilLine} from '@remixicon/react'
import {cx} from '@/utils/cx'
import Image from 'next/image'
import {dateLabel} from '../crm'
import {calculate} from './model'
import type {QuoteDraft,QuotePackage} from './contracts'

export const inr=(amount:number)=>new Intl.NumberFormat('en-IN',{style:'currency',currency:'INR',minimumFractionDigits:2}).format(amount)
type DocumentSection='title'|'customer'|'validity'|'lines'|'payment'|'terms'|'options'

export function DocumentPreview({brand,number,draft,pkg,onEdit}:{brand:string;number:string;draft:QuoteDraft;pkg:QuotePackage;onEdit?:(field:DocumentSection)=>void}){
 const t=draft.template, totals=calculate(draft,pkg)
 const edit=(field:DocumentSection,label:string,value:string)=>onEdit?<Button variant="ghost" size="small" className="paper-edit h-auto min-h-0 justify-start rounded-md px-1 text-start [&>span]:whitespace-normal" aria-label={label} title={label} trailingIcon={RiPencilLine} onClick={()=>onEdit(field)}>{value}</Button>:value
 return <article className={cx('quote-paper',t.typeface==='Serif'&&'paper-serif',draft.property&&'paper-property')} data-paper={t.paper} style={{'--document-accent':t.color,'--document-margin':t.margin+'px'} as React.CSSProperties}>
  <header className={'paper-header '+(t.logoPosition==='Right'?'paper-reverse':'')}><div className="paper-brand">{t.logoData?<Image unoptimized width={90} height={32} className="paper-logo" src={t.logoData} alt={t.businessName?"":t.logoName||brand}/>:null}{t.businessName?<strong>{t.businessName}</strong>:!t.logoData?<strong>{t.logoName||brand}</strong>:null}{t.businessContact&&<small>{t.businessContact}</small>}</div><div><strong>{draft.property?'Property cost sheet':t.header}</strong><small>{number}</small></div></header>
  <div className="paper-title"><h2>{edit('title','Edit quotation title',draft.title||'Untitled quotation')}</h2><span>{pkg.name}</span></div>
  <dl className="paper-meta"><div><dt>Prepared for</dt><dd>{edit('customer','Edit customer details',draft.customer||'Add customer')}</dd></div><div><dt>Valid through</dt><dd>{edit('validity','Edit quotation validity',draft.validUntil?dateLabel(draft.validUntil+'T12:00:00'):'Set validity')}</dd></div></dl>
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
  {draft.requirements&&<p className="paper-copy">{draft.requirements}</p>}
  <div className="paper-section-heading"><h3>{draft.property?'Property price and charges':'Items and pricing'}</h3>{onEdit&&edit('lines','Edit line items','Edit items')}</div>
  <div className="table-wrap"><table><thead><tr><th scope="col">Description</th><th scope="col">Qty</th><th scope="col">Rate</th>{t.showTax&&<th scope="col">Tax</th>}</tr></thead><tbody>{pkg.lines.map(line=><tr key={line.id}><td>{line.description||'Add an item'}{line.optional&&<small>Optional · excluded</small>}{line.specification&&<small>{line.specification}</small>}</td><td>{line.quantity} {line.unit}</td><td>{line.rate===null?'Pending':inr(line.rate)}</td>{t.showTax&&<td>{line.tax===null?'Pending':line.tax+'%'}</td>}</tr>)}</tbody></table></div>
  <dl className="paper-totals"><div><dt>Subtotal</dt><dd>{inr(totals.subtotal)}</dd></div>{totals.discount!==0&&<div><dt>Discount</dt><dd>{inr(totals.discount)}</dd></div>}{totals.taxes.filter(x=>x.amount!==0).map(x=><div key={x.rate}><dt>Tax at {x.rate}%</dt><dd>{inr(x.amount)}</dd></div>)}{totals.rounding!==0&&<div><dt>Rounding</dt><dd>{inr(totals.rounding)}</dd></div>}<div className="paper-total"><dt>Grand total</dt><dd>{inr(totals.total)}</dd></div>{draft.advance>0&&<><div><dt>Advance</dt><dd>{inr(draft.advance)}</dd></div><div><dt>Balance</dt><dd>{inr(totals.due)}</dd></div></>}</dl>
  <p className="paper-copy">Amount in words · {amountInWords(totals.total)}</p>
  {(draft.milestones||onEdit)&&<section className="paper-document-section"><div className="paper-section-heading"><h3>Payment schedule</h3>{onEdit&&edit('payment','Edit payment schedule',draft.milestones?'Edit':'Add schedule')}</div>{draft.milestones&&<p className="paper-copy">{draft.milestones}</p>}</section>}
  {pkg.warranty&&<section className="paper-document-section"><h3>Warranty</h3><p className="paper-copy">{pkg.warranty}</p></section>}
  {(draft.terms||onEdit)&&<section className="paper-document-section"><div className="paper-section-heading"><h3>Terms and conditions</h3>{onEdit&&edit('terms','Edit terms',draft.terms?'Edit':'Add terms')}</div>{draft.terms&&<p className="paper-copy">{draft.terms}</p>}</section>}
  {draft.notes&&<section className="paper-document-section"><h3>Notes</h3><p className="paper-copy">{draft.notes}</p></section>}
  {onEdit&&<div className="paper-utility">{edit('options','Quotation settings','Quotation settings')}</div>}
  <footer><span>{t.footer}</span><span>{t.signature}</span></footer>
 </article>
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
