'use client'
import {useState} from 'react'
import type {Lead} from '../crm'
import {Dialog} from '../records'
import type {QuoteDraft} from './contracts'

const PHONE=/(?:\+?\d[\s-]?){10,13}/,EMAIL=/[^\s@,;<>]+@[^\s@,;<>]+\.[^\s@,;<>]+/
/** A ten-digit number is taken as Indian, as everywhere else in the app. */
const forWhatsApp=(phone:string)=>{const digits=phone.replace(/\D/g,'').replace(/^0+/,'');return digits.length===10?`91${digits}`:digits.length>=11&&digits.length<=15?digits:''}

/**
 * Opens WhatsApp or the mail app with the message typed, for the member to send. Nothing is sent from here and no paid
 * service is used; neither link can carry a file, so the PDF is attached by hand.
 */
export function SendQuote({draft,lead,number,total,business,approved,close,markSent}:{draft:QuoteDraft;lead?:Lead;number:string;total:string;business:string;approved:boolean;close:()=>void;markSent?:()=>void}){
 const [phone,setPhone]=useState(lead?.phone||draft.customerDetails?.match(PHONE)?.[0]?.trim()||''),[email,setEmail]=useState(lead?.email||draft.customerDetails?.match(EMAIL)?.[0]||'')
 const [message,setMessage]=useState(`Hello ${draft.customer||'there'},\n\nHere is quotation ${number}${draft.title?` for ${draft.title}`:''}, total ${total}. Please find the PDF attached.\n\nThank you,\n${business}`)
 const [opened,setOpened]=useState(false)
 const blocked=Boolean(lead?.noContact),to=forWhatsApp(phone),mail=EMAIL.test(email.trim())
 const open=(url:string)=>{window.open(url,'_blank','noopener,noreferrer');setOpened(true)}
 return <Dialog title="Send quotation" onClose={close}><div className="dialog-form">
  {blocked&&<p className="business-warning" role="note">This customer asked not to be contacted, so it cannot be sent from here.</p>}
  {!approved&&<p className="business-warning" role="note">This quotation is not approved yet. Approve it before you send it.</p>}
  <label>WhatsApp number<input type="tel" value={phone} placeholder="10-digit mobile number" onChange={e=>setPhone(e.target.value)}/></label>
  <label>Email<input type="email" value={email} placeholder="name@example.com" onChange={e=>setEmail(e.target.value)}/></label>
  <label>Message<textarea rows={7} maxLength={1500} value={message} onChange={e=>setMessage(e.target.value)}/></label>
  <p className="muted">Download the PDF first with the Download button, then attach it in WhatsApp or your mail. You press send there.</p>
  <div className="dialog-actions">
   <button type="button" className="button primary" disabled={blocked||!approved||!to} onClick={()=>open(`https://wa.me/${to}?text=${encodeURIComponent(message)}`)}>Open WhatsApp</button>
   <button type="button" className="button" disabled={blocked||!approved||!mail} onClick={()=>open(`mailto:${encodeURIComponent(email.trim()).replace('%40','@')}?subject=${encodeURIComponent(`Quotation ${number} from ${business}`)}&body=${encodeURIComponent(message)}`)}>Open email</button>
   {opened&&markSent&&<button type="button" className="button" onClick={markSent}>I sent it: mark as sent</button>}
  </div>
 </div></Dialog>
}
