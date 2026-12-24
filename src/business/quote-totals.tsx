import type {QuoteDraft,QuotePackage} from './contracts'
import {discountPercent,gstRate,totalRows} from './quote-identity'
import {calculate} from './quote-pricing'
import {PaperNumber} from './paper-fields'
import type {PaperEdit} from './quote-document'
import {inr} from './quote-document'

type Props={draft:QuoteDraft;pkg:QuotePackage;edit?:PaperEdit}

/** One discount for the whole quotation: typing here replaces the customer-type and overall discounts. */
export const DiscountInput=({draft,pkg,edit}:Props)=><PaperNumber label="Overall discount percent" value={discountPercent(draft,pkg)} max={100} onChange={value=>edit?.change(d=>({...d,discount:value??0,categoryDiscount:undefined}),true)}/>

/** Typing here applies one GST rate to every item. Empty while the items have different rates. */
export const GstInput=({pkg,edit}:Props)=><PaperNumber label="GST percent for all items" value={gstRate(pkg)} max={100} placeholder="mixed" onChange={value=>edit?.change(d=>({...d,packages:d.packages.map(p=>p.id===pkg.id?{...p,lines:p.lines.map(l=>({...l,tax:value??0}))}:p)}),true)}/>

const signed=(amount:number)=>(amount<0?'−':'')+inr(Math.abs(amount))

/** The discount and GST lines between the table's total and the final total; editable in place. */
export function TotalLines(props:Props){
 const {draft,pkg,edit}=props,rows=totalRows(draft,pkg)
 const line=(r:{key:string;label:string;amount:number})=><div key={r.key}><dt>{r.label}</dt><dd>{signed(r.amount)}</dd></div>
 if(!edit)return <>{rows.map(line)}</>
 const t=calculate(draft,pkg)
 return <>
  {rows.filter(r=>r.key==='subtotal').map(line)}
  <div className={t.categoryDiscount+t.overallDiscount?undefined:'paper-empty'}><dt>Discount <DiscountInput {...props}/>%</dt><dd>{signed(-(t.categoryDiscount+t.overallDiscount))}</dd></div>
  <div className={t.tax?undefined:'paper-empty'}><dt>GST <GstInput {...props}/>%</dt><dd>{inr(t.tax)}</dd></div>
  {rows.filter(r=>r.key==='rounding').map(line)}
 </>
}
