'use client'
import {useState} from 'react'
import {ApiError} from '../api/client'
import {useEstateReports,useLiveDeals,type MoneyRules,type LiveDeals} from '../api/real-estate'
import {Dialog} from '../records'
import {Empty,Feedback,Heading,navigate,Section,useFeedback} from '../business/ui'

const message = (e:unknown) => e instanceof ApiError?e.display:'Something went wrong. Try again.'

const WORDING = [
 ['visitReminderText','Site visit reminder','{customer} {property} {when} {location}','Site visit {when}: {property}, {location}'],
 ['holdReminderText','Booking hold reminder','{customer} {property} {when}','Hold expires {when}: booking name'],
 ['paymentReminderText','Instalment reminder','{customer} {property} {status} {date} {amount} {instalment}','{status} {date}: {amount} ({instalment}) for booking name'],
] as const

/** Owners and Admins write the reminders their team receives. A blank box keeps the standard wording. */
function WordingDialog({live,rules,onClose}:{live:LiveDeals;rules:MoneyRules;onClose:()=>void}){
 const feedback = useFeedback()
 return <Dialog title="Reminder wording" onClose={onClose}><form className="dialog-form" onSubmit={e=>{
   e.preventDefault()
   const f = new FormData(e.currentTarget)
   const text = (name:string) => String(f.get(name)??'').trim()||null
   void feedback.run(async()=>{
    try{await live.saveRules({...rules,visitReminderText:text('visitReminderText'),holdReminderText:text('holdReminderText'),paymentReminderText:text('paymentReminderText')})}
    catch(err){throw Error(err instanceof ApiError&&Array.isArray(err.details)?(err.details as {message:string}[]).map(d=>d.message).join(' '):message(err))}
    onClose()
   })
  }}>
  {WORDING.map(([name,label,allowed,standard])=><label key={name}>{label}<textarea name={name} maxLength={300} placeholder={standard} defaultValue={rules[name]??''}/><small className="muted">You can use {allowed}</small></label>)}
  <Feedback error={feedback.error}/>
  <button type="submit" className="button primary">Save wording</button>
 </form></Dialog>
}

/** The automation that really runs for property sales, with what it has done. */
export function LiveRulesPage({role}:{role:string}){
 const manages = /owner|admin|manager/i.test(role)
 const reports = useEstateReports({team:true,manages}), feedback = useFeedback()
 const [sent,setSent] = useState('')
 const deals = useLiveDeals(''), rules = deals?.rules.data
 const [wording,setWording] = useState(false)
 const owns = /owner|admin/i.test(role)
 const visit = rules?.visitReminderHours??24, hold = rules?.holdReminderHours??24, due = rules?.paymentReminderDays??3
 const history = reports.reminders.data?.items??[]
 const remind = () => void feedback.run(async()=>{try{const r=await reports.remind();setSent(`${r.sent} sent, ${r.holdsReleased} expired holds released.`)}catch(e){throw Error(message(e))}})
 return <div className="business-page">
  <Heading title="Property rules" description="Reminders that run on their own, and the rules that decide what a booking may do." actions={<button type="button" className="button" onClick={()=>navigate('automation')}>All workflows</button>}/>
  <Section title="What runs automatically" sub="The background worker checks every 10 minutes. Members are told in the app; customers are not messaged.">
   <ul>
    <li>Confirmed site visits in the next {visit} hours: the visit’s agent is reminded.</li>
    <li>Unit holds ending within {hold} hours, or past their time: the enquiry owner is reminded.</li>
    <li>Unpaid holds past their time are released and the unit becomes available. Paid holds are never released this way.</li>
    <li>Instalments due within {due} days or overdue: the enquiry owner is reminded.</li>
   </ul>
  </Section>
  <Section title="Reminder wording" sub="Your company’s own messages for this business unit." actions={owns&&rules&&<button type="button" className="button" onClick={()=>setWording(true)}>Edit wording</button>}>
   <ul>{WORDING.map(([name,label])=><li key={name}>{label}: {rules?.[name]??'standard wording'}</li>)}</ul>
  </Section>
  {wording&&deals&&rules&&<WordingDialog live={deals} rules={rules} onClose={()=>setWording(false)}/>}
  <Section title="Booking and money rules" sub="Hold duration, booking amount, cancellation, commission and reminder timing." actions={<button type="button" className="button" onClick={()=>navigate('estate','reservations')}>Open money rules</button>}>
   <p className="muted">Assignment of new enquiries is set under Agents &amp; team.</p>
  </Section>
  {manages?<Section title="Reminder history" actions={<button type="button" className="button" disabled={feedback.busy} onClick={remind}>Send due reminders now</button>}>
   <Feedback error={feedback.error}/>
   {sent&&<p role="status">{sent}</p>}
   {reports.reminders.error?<Empty text={message(reports.reminders.error)}/>:reports.reminders.isPending?<p className="muted">Loading history…</p>:!history.length?<p className="muted">Nothing sent yet.</p>
    :<ul>{history.map(x=><li key={x.id}>{new Date(x.createdAt).toLocaleString('en-IN',{dateStyle:'medium',timeStyle:'short'})} · {x.recipient??'No owner'} · {x.message}</li>)}</ul>}
  </Section>:<p className="muted">The reminder history is shown to Owners, Admins and Managers.</p>}
 </div>
}

const CONNECTIONS:[string,boolean,string][] = [
 ['Customer visit links',true,'A customer opens the link on any device and picks a visit time.'],
 ['Inventory CSV import and export',true,'Add units in bulk, or download them, from Inventory.'],
 ['Property portals',false,'Enquiries from portals are not imported. This needs an account and API key from each portal.'],
 ['WhatsApp or SMS to customers',false,'Nothing is sent to customers. This needs a messaging provider.'],
 ['Online payments',false,'Payments are recorded by your team. No money is collected or moved here.'],
 ['E-signature and registration office',false,'Upload signed documents to the booking file.'],
]

export function LiveIntegrationsPage(){
 return <div className="business-page">
  <Heading title="Property integrations" description="What this workspace is connected to today."/>
  <div className="table-wrap"><table><thead><tr><th>Connection</th><th>Status</th><th>Details</th></tr></thead><tbody>{CONNECTIONS.map(([name,on,detail])=><tr key={name}><td>{name}</td><td>{on?'Working':'Not connected'}</td><td>{detail}</td></tr>)}</tbody></table></div>
 </div>
}
