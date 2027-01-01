'use client'
import {useState} from 'react'
import {createPortal} from 'react-dom'
import {useQuery} from '@tanstack/react-query'
import {ApiError} from '../api/client'
import type {LiveDeals,Receipt,Reservation} from '../api/real-estate'
import {inr} from '../business/quote-document'
import {Dialog} from '../records'
import './estate.css'

const message = (e:unknown) => e instanceof ApiError?e.display:'Something went wrong. Try again.'
const rupees = (paise:number) => inr(paise/100)
const date = (iso:string) => new Date(iso).toLocaleDateString('en-IN',{dateStyle:'medium'})
const METHOD:Record<string,string> = {bank_transfer:'Bank transfer',upi:'UPI',card:'Card',cash:'Cash'}

/** The printed page: only what the server holds about this payment. */
function ReceiptSheet({data}:{data:Receipt}){
 const {company,customer,payment} = data
 return <article className="estate-receipt">
  <header><h2>{company.name}</h2>{company.organisation!==company.name&&<p>{company.organisation}</p>}{[company.address,company.phone,company.email,company.taxId&&`Tax ID ${company.taxId}`].filter(Boolean).map(x=><p key={x}>{x}</p>)}</header>
  <h3>Payment receipt {data.number}</h3>
  <dl>
   <dt>Received from</dt><dd>{[customer.name,customer.phone,customer.email].filter(Boolean).join(' · ')}</dd>
   <dt>Project</dt><dd>{[data.projectName,data.projectLocation].filter(Boolean).join(', ')}</dd>
   <dt>Unit</dt><dd>{data.propertyName}</dd>
   <dt>Payment date</dt><dd>{date(payment.paidOn)}</dd>
   <dt>Method</dt><dd>{METHOD[payment.method]??payment.method}</dd>
   <dt>Transaction reference</dt><dd>{payment.reference||'None recorded'}</dd>
   <dt>Amount received</dt><dd><strong>{rupees(payment.amountPaise)}</strong></dd>
  </dl>
  <table><thead><tr><th>Payment breakdown</th><th>Amount</th></tr></thead><tbody>
   <tr><td>Unit price</td><td>{rupees(data.pricePaise)}</td></tr>
   {data.earlier.map(x=><tr key={x.id}><td>Paid earlier, {date(x.paidOn)}{x.reference?` (${x.reference})`:''}</td><td>{rupees(x.amountPaise)}</td></tr>)}
   <tr><td>This payment ({payment.name})</td><td>{rupees(payment.amountPaise)}</td></tr>
   <tr><td>Paid to date</td><td>{rupees(data.paidToDatePaise)}</td></tr>
   <tr><td>Balance</td><td>{rupees(data.balancePaise)}</td></tr>
  </tbody></table>
 </article>
}

export function ReceiptsDialog({live,r,onClose}:{live:LiveDeals;r:Reservation;onClose:()=>void}){
 const [chosen,setChosen] = useState('')
 const list = useQuery({queryKey:['receipt-payments',r.id],gcTime:0,retry:false,queryFn:()=>live.paymentsOf(r.id)})
 const receipt = useQuery({queryKey:['receipt',r.id,chosen],enabled:Boolean(chosen),gcTime:0,retry:false,queryFn:()=>live.receipt(r.id,chosen)})
 return <Dialog title="Payment receipts" onClose={onClose}><div className="dialog-form">
  {list.error?<p role="alert">{message(list.error)}</p>:!list.data?<p className="muted">Loading payments…</p>:<ul className="estate-receipt-list">{list.data.items.map(x=><li key={x.id}>
   <span>{date(x.paidOn)} · {rupees(x.amountPaise)} · {x.name}</span>
   <button type="button" className="button" aria-pressed={chosen===x.id} onClick={()=>setChosen(x.id)}>View receipt</button></li>)}</ul>}
  {receipt.error&&<p role="alert">{message(receipt.error)}</p>}
  {receipt.data&&<><ReceiptSheet data={receipt.data}/>
   <button type="button" className="button primary" onClick={()=>window.print()}>Print receipt</button>
   {createPortal(<div className="estate-receipt-print"><ReceiptSheet data={receipt.data}/></div>,document.body)}</>}
 </div></Dialog>
}
