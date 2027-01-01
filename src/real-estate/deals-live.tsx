'use client'
import {useState,type FormEvent,type ReactNode} from 'react'
import {useQuery} from '@tanstack/react-query'
import {ApiError} from '../api/client'
import {useBookingFile,useEstateReports,useLiveDeals,type Commission,type PaymentTransfer,type LiveDeals,type MoneyRules,type Reservation} from '../api/real-estate'
import {inr} from '../business/quote-document'
import {Empty,Feedback,Heading,navigate,Section,useFeedback} from '../business/ui'
import {Dialog} from '../records'
import {ReceiptsDialog} from './receipts-live'

const STATUS:Record<Reservation['status'],string> = {held:'Held',booked:'Booked',closed:'Sold',cancel_requested:'Cancellation requested',refund_due:'Refund due',cancelled:'Cancelled',expired:'Expired'}
const METHODS = [['bank_transfer','Bank transfer'],['upi','UPI'],['cheque','Cheque'],['cash','Cash'],['card','Card']] as const
const rupees = (paise:number) => inr(paise/100)
const paise = (v:string) => Math.round(Number(v)*100)
const date = (iso:string) => new Intl.DateTimeFormat('en-IN',{dateStyle:'medium'}).format(new Date(iso))
const today = () => new Date().toLocaleDateString('en-CA')
const value = (f:FormData, name:string) => String(f.get(name)??'').trim()
const message = (e:unknown) => e instanceof ApiError?e.display:e instanceof Error?e.message:'Something went wrong. Try again.'
/** Runs a write and turns a server refusal into the message the form shows. */
const tell = async <T,>(fn:()=>Promise<T>) => {try{return await fn()}catch(e){throw Error(message(e))}}

/** A dialog whose form closes it once the server has accepted the change. */
function Ask({title,label,send,onClose,children}:{title:string;label:string;send:(f:FormData)=>Promise<unknown>;onClose:()=>void;children:ReactNode}){
 const feedback = useFeedback()
 function submit(event:FormEvent<HTMLFormElement>){
  event.preventDefault()
  const f = new FormData(event.currentTarget)
  void feedback.run(async()=>{await tell(()=>send(f));onClose()})
 }
 return <Dialog title={title} onClose={onClose}><form className="dialog-form" onSubmit={submit}>{children}<Feedback error={feedback.error}/><button type="submit" className="button primary">{label}</button></form></Dialog>
}

type Rate = NonNullable<MoneyRules['commission']>['agent']
const rate = (r:Rate) => !r?'not set':r.kind==='percent'?`${r.value/100}% of price`:rupees(r.value)

const WEIGHTS = [['budget','Budget',35],['location','Location',25],['type','Property type',20],['bhk','BHK',4],['area','Area',4],['facing','Facing',4],['amenities','Amenities',4],['possession','Possession',4]] as const

const RULES:[string,(r:MoneyRules)=>string|null][] = [
 ['Minimum booking amount',r=>r.minBookingAmountPaise===null?null:rupees(r.minBookingAmountPaise)],
 ['Unit hold duration',r=>r.holdHours===null?null:`${r.holdHours} hours`],
 ['Paid hold after expiry',r=>r.paidHoldExpiry===null?null:r.paidHoldExpiry==='keep_reserved'?'Stays reserved and can still be confirmed':r.paidHoldExpiry==='request_cancellation'?'Sent for cancellation and refund approval':'Stays reserved; extend before confirming'],
 ['Cancellation and refund approval',r=>r.cancellationApproverRoles===null?null:r.cancellationApproverRoles.join(', ')],
 ['Cancellation deduction',r=>r.deductionKind===null?null:r.deductionKind==='percent'?`${(r.deductionValue??0)/100}% of the amount paid`:r.deductionKind==='flat'?rupees(r.deductionValue??0):r.deductionKind==='slabs'?(r.deductionSlabs??[]).map(s=>`from day ${s.fromDay}: ${s.kind==='percent'?`${s.value/100}%`:rupees(s.value)}`).join('; '):'Stated by the approver each time'],
 ['Visit reminder',r=>`${r.visitReminderHours??24} hours ahead${r.visitReminderHours===null?' (standard)':''}`],
 ['Hold expiry reminder',r=>`${r.holdReminderHours??24} hours ahead${r.holdReminderHours===null?' (standard)':''}`],
 ['Instalment reminder',r=>`${r.paymentReminderDays??3} days ahead${r.paymentReminderDays===null?' (standard)':''}`],
 ['Closing before full payment',r=>r.closeBeforeFullPayment===null?null:r.closeBeforeFullPayment?'Allowed':'Not allowed'],
 ['Least paid to close early',r=>r.closeBeforeFullPayment!==true?'Not applicable':r.closeMinPaidBps===null?'No minimum':`${r.closeMinPaidBps/100}% of the price`],
 ['Matching weights',r=>r.matchWeights?WEIGHTS.map(([k,l])=>`${l} ${r.matchWeights![k]}`).join(', '):'Standard'],
 ['Commission',r=>r.commission===null?null:`Agent ${rate(r.commission.agent)}, channel partner ${rate(r.commission.partner)}, earned when the ${r.commission.payableOn==='booked'?'booking is confirmed':'deal is closed'}`],
]

/** A blank amount means that payee’s rate is not decided. Percent and rupees are both stored times 100. */
const readRate = (f:FormData, who:'agent'|'partner'):Rate => value(f,who+'Value')?{kind:value(f,who+'Kind') as 'percent'|'flat',value:paise(value(f,who+'Value'))}:null

function RulesDialog({live,rules,onClose}:{live:LiveDeals;rules:MoneyRules;onClose:()=>void}){
 const [kind,setKind] = useState(rules.deductionKind??'')
 const [slabs,setSlabs] = useState(()=>rules.deductionSlabs?.map(s=>({fromDay:String(s.fromDay),kind:s.kind,value:String(s.value/100)}))??[{fromDay:'0',kind:'percent' as 'percent'|'flat',value:''}])
 const slab = (i:number,patch:Partial<typeof slabs[number]>) => setSlabs(slabs.map((x,j)=>j===i?{...x,...patch}:x))
 const whole = (f:FormData,name:string) => value(f,name)?Number(value(f,name)):null
 const num = (v:number|null,by:number) => v===null?'':v/by
 return <Ask title="Money rules" label="Save rules" onClose={onClose} send={f=>{
  const roles = f.getAll('approver') as NonNullable<MoneyRules['cancellationApproverRoles']>
  const deduction = (value(f,'deductionKind')||null) as MoneyRules['deductionKind']
  return live.saveRules({
   routingMethod:rules.routingMethod,
   minBookingAmountPaise:value(f,'minimum')?paise(value(f,'minimum')):null,
   holdHours:value(f,'hold')?Number(value(f,'hold')):null,
   paidHoldExpiry:(value(f,'expiry')||null) as MoneyRules['paidHoldExpiry'],
   cancellationApproverRoles:roles.length?roles:null,
   deductionKind:deduction,
   // Percent is stored in hundredths, a flat amount in paise: both are the typed number times 100.
   deductionValue:deduction==='percent'||deduction==='flat'?paise(value(f,'deductionValue')):null,
   deductionSlabs:deduction==='slabs'?slabs.map(s=>({fromDay:Number(s.fromDay),kind:s.kind,value:paise(s.value)})):null,
   visitReminderHours:whole(f,'visitHours'),
   holdReminderHours:whole(f,'holdHoursAhead'),
   paymentReminderDays:whole(f,'paymentDays'),
   visitReminderText:rules.visitReminderText,
   holdReminderText:rules.holdReminderText,
   paymentReminderText:rules.paymentReminderText,
   closeBeforeFullPayment:value(f,'close')?value(f,'close')==='yes':null,
   closeMinPaidBps:value(f,'closeMin')?paise(value(f,'closeMin')):null,
   // All blank keeps the standard weights.
   matchWeights:WEIGHTS.some(([k])=>value(f,'weight_'+k))?Object.fromEntries(WEIGHTS.map(([k,,standard])=>[k,value(f,'weight_'+k)?Number(value(f,'weight_'+k)):standard])) as NonNullable<MoneyRules['matchWeights']>:null,
   commission:value(f,'payableOn')?{payableOn:value(f,'payableOn') as 'booked'|'closed',agent:readRate(f,'agent'),partner:readRate(f,'partner')}:null,
   rowVersion:rules.rowVersion,
  })
 }}>
  <p className="muted">Leave a rule as “Not decided” until the business confirms it. Steps that need it stay blocked.</p>
  <label>Minimum booking amount INR<input name="minimum" type="number" min="1" placeholder="Not decided" defaultValue={num(rules.minBookingAmountPaise,100)}/></label>
  <label>Unit hold duration (hours)<input name="hold" type="number" min="1" step="1" placeholder="Not decided" defaultValue={rules.holdHours??''}/></label>
  <label>Paid hold after expiry<select name="expiry" defaultValue={rules.paidHoldExpiry??''}><option value="">Not decided</option><option value="keep_reserved">Stays reserved and can still be confirmed</option><option value="block_confirmation">Stays reserved; extend before confirming</option><option value="request_cancellation">Sent for cancellation and refund approval</option></select></label>
  <fieldset><legend>Who approves cancellations and refunds</legend>{(['owner','admin','manager'] as const).map(r=><label key={r}><input type="checkbox" name="approver" value={r} defaultChecked={rules.cancellationApproverRoles?.includes(r)}/> {r[0].toUpperCase()+r.slice(1)}</label>)}</fieldset>
  <label>Cancellation deduction<select name="deductionKind" value={kind} onChange={e=>setKind(e.target.value)}><option value="">Not decided</option><option value="percent">Percentage of the amount paid</option><option value="flat">Flat amount</option><option value="slabs">Slabs by days since the unit was held</option><option value="approver">Approver states it each time</option></select></label>
  {(kind==='percent'||kind==='flat')&&<label>{kind==='percent'?'Deduction %':'Deduction INR'}<input name="deductionValue" type="number" min="0" max={kind==='percent'?100:undefined} step="0.01" required defaultValue={num(rules.deductionKind===kind?rules.deductionValue:null,100)}/></label>}
  {kind==='slabs'&&<fieldset><legend>Deduction slabs</legend>
   <p className="muted">Days are counted from when the unit was held to when cancellation is requested. The first slab starts at day 0.</p>
   {slabs.map((s,i)=><div key={i} className="op-actions">
    <label>From day<input type="number" min="0" step="1" required value={s.fromDay} readOnly={i===0} onChange={e=>slab(i,{fromDay:e.target.value})}/></label>
    <label>Slab type<select value={s.kind} onChange={e=>slab(i,{kind:e.target.value as 'percent'|'flat'})}><option value="percent">% of amount paid</option><option value="flat">Flat INR</option></select></label>
    <label>Deducted<input type="number" min="0" max={s.kind==='percent'?100:undefined} step="0.01" required value={s.value} onChange={e=>slab(i,{value:e.target.value})}/></label>
    {i>0&&<button type="button" className="text-link" onClick={()=>setSlabs(slabs.filter((_,j)=>j!==i))}>Remove</button>}
   </div>)}
   {slabs.length<10&&<button type="button" className="button" onClick={()=>setSlabs([...slabs,{fromDay:'',kind:'percent',value:''}])}>Add slab</button>}
  </fieldset>}
  <fieldset><legend>Reminder timing (leave blank for the standard)</legend>
   <label>Site visit, hours ahead<input name="visitHours" type="number" min="1" max="720" step="1" placeholder="24" defaultValue={rules.visitReminderHours??''}/></label>
   <label>Hold expiry, hours ahead<input name="holdHoursAhead" type="number" min="1" max="720" step="1" placeholder="24" defaultValue={rules.holdReminderHours??''}/></label>
   <label>Instalment due, days ahead<input name="paymentDays" type="number" min="0" max="90" step="1" placeholder="3" defaultValue={rules.paymentReminderDays??''}/></label>
  </fieldset>
  <label>Close a deal before full payment<select name="close" defaultValue={rules.closeBeforeFullPayment===null?'':rules.closeBeforeFullPayment?'yes':'no'}><option value="">Not decided</option><option value="no">Not allowed</option><option value="yes">Allowed</option></select></label>
  <label>Least % paid to close early<input name="closeMin" type="number" min="0.01" max="100" step="0.01" placeholder="No minimum" defaultValue={num(rules.closeMinPaidBps,100)}/></label>
  <fieldset><legend>Property matching weights (leave blank for the standard)</legend>
   <p className="muted">Points each requirement is worth. 0 ignores it.</p>
   {WEIGHTS.map(([k,label,standard])=><label key={k}>{label}<input name={'weight_'+k} type="number" min="0" max="100" step="1" placeholder={String(standard)} defaultValue={rules.matchWeights?.[k]??''}/></label>)}
  </fieldset>
  <label>Commission is earned<select name="payableOn" defaultValue={rules.commission?.payableOn??''}><option value="">Not decided</option><option value="booked">When the booking is confirmed</option><option value="closed">When the deal is closed</option></select></label>
  {(['agent','partner'] as const).map(who=>{const now = rules.commission?.[who], name = who==='agent'?'Agent':'Channel partner'; return <fieldset key={who}><legend>{name} commission</legend>
   <label>{name} rate type<select name={who+'Kind'} defaultValue={now?.kind??'percent'}><option value="percent">Percentage of the price</option><option value="flat">Flat amount INR</option></select></label>
   <label>{name} rate<input name={who+'Value'} type="number" min="0.01" step="0.01" placeholder="Not decided" defaultValue={now?now.value/100:''}/></label>
  </fieldset>})}
 </Ask>
}

function CommissionDialog({live,r,onClose}:{live:LiveDeals;r:Reservation;onClose:()=>void}){
 const [kind,setKind] = useState<'agent'|'partner'>('agent')
 const members = live.agents.data?.items??[]
 return <Ask title="Record commission" label="Record commission" onClose={onClose} send={f=>live.addCommission(r.id,kind==='agent'?{payeeKind:kind,userId:value(f,'userId')}:{payeeKind:kind,partnerName:value(f,'partnerName')})}>
  <p>{r.projectName} · {r.propertyName}. The amount is worked out from the commission rule.</p>
  <label>Paid to<select value={kind} onChange={e=>setKind(e.target.value as 'agent'|'partner')}><option value="agent">Agent</option><option value="partner">Channel partner</option></select></label>
  {kind==='agent'?<label>Agent<select name="userId" required>{members.map(m=><option key={m.userId} value={m.userId}>{m.name}</option>)}</select></label>:<label>Channel partner name<input name="partnerName" required maxLength={200}/></label>}
 </Ask>
}

function TransferDialog({live,r,onClose}:{live:LiveDeals;r:Reservation;onClose:()=>void}){
 const found = useQuery({queryKey:['transfer-targets',r.id],gcTime:0,retry:false,queryFn:()=>live.reservationsOf(r.leadId)})
 const others = found.data?.filter(x=>x.id!==r.id&&(x.status==='held'||x.status==='booked'))
 return <Ask title="Move payment to another unit" label="Send for approval" onClose={onClose} send={f=>live.requestTransfer(r.id,{toReservationId:value(f,'to'),amountPaise:paise(value(f,'amount')),reason:value(f,'reason')})}>
  <p>{r.projectName} · {r.propertyName}: {rupees(r.paidPaise)} paid. Nothing moves until an Owner or Admin approves.</p>
  {found.error?<p role="alert">{message(found.error)}</p>:!others?<p className="muted">Loading units…</p>:!others.length?<p className="business-warning" role="note">This buyer has no other held or booked unit. Reserve the new unit first.</p>:<>
   <label>Move to<select name="to" required>{others.map(x=><option key={x.id} value={x.id}>{x.projectName} · {x.propertyName} ({rupees(x.pricePaise-x.paidPaise)} due)</option>)}</select></label>
   <label>Amount INR<input name="amount" type="number" min="0.01" step="0.01" max={r.paidPaise/100} defaultValue={r.paidPaise/100} required/></label>
   <label>Reason<textarea name="reason" required maxLength={500}/></label>
   <p className="muted">Moving the whole amount releases this unit, with no deduction.</p>
  </>}
 </Ask>
}

const TRANSFER = {pending:'Waiting for approval',approved:'Approved',rejected:'Refused'} as const

function Transfers({live,decides}:{live:LiveDeals;decides:boolean}){
 const [open,setOpen] = useState<PaymentTransfer>()
 const items = live.transfers.data?.items??[]
 return <>
  {(items.length>0||live.transfers.error)&&<Section title="Payment transfers" sub="Every request to move money between units, and what was decided.">
   {live.transfers.error?<Empty text={message(live.transfers.error)}/>:<div className="table-wrap"><table><thead><tr><th>Buyer</th><th>From</th><th>To</th><th>Amount</th><th>Reason</th><th>Status</th><th>Actions</th></tr></thead><tbody>{items.map(t=><tr key={t.id}>
    <td>{t.leadName}</td><td>{t.fromProperty}</td><td>{t.toProperty}</td><td>{rupees(t.amountPaise)}</td><td>{t.reason}</td>
    <td>{TRANSFER[t.status]}<small> · asked by {t.requestedBy??'a former member'} on {date(t.createdAt)}{t.decidedAt?`, decided by ${t.decidedBy??'a former member'}: ${t.decisionNote}`:''}</small></td>
    <td>{decides&&t.status==='pending'&&<button type="button" className="button primary" onClick={()=>setOpen(t)}>Review transfer</button>}</td></tr>)}</tbody></table></div>}
  </Section>}
  {open&&<Ask title="Review payment transfer" label="Save decision" onClose={()=>setOpen(undefined)} send={f=>live.decideTransfer(open.id,{approve:value(f,'approve')==='yes',note:value(f,'note')})}>
   <p>{rupees(open.amountPaise)} from {open.fromProperty} to {open.toProperty} for {open.leadName}. Reason: {open.reason}</p>
   <label>Decision<select name="approve"><option value="yes">Approve and move the money</option><option value="no">Refuse</option></select></label>
   <label>Note<textarea name="note" required maxLength={500}/></label>
  </Ask>}
 </>
}

function Schedule({live,r,onClose}:{live:LiveDeals;r:Reservation;onClose:()=>void}){
 const [rows,setRows] = useState(()=>r.schedule.length?r.schedule.map(s=>({title:s.title,dueOn:s.dueOn,amount:String(s.amountPaise/100),milestoneId:s.milestoneId??''})):[{title:'',dueOn:today(),amount:String(r.pricePaise/100),milestoneId:''}])
 const milestones = useBookingFile(r.id)?.file.data?.milestones??[]
 const set = (i:number,patch:Partial<typeof rows[number]>) => setRows(rows.map((x,j)=>j===i?{...x,...patch}:x))
 return <Ask title="Payment schedule" label="Save schedule" onClose={onClose} send={()=>live.schedule(r,rows.map(x=>({title:x.title,dueOn:x.dueOn,amountPaise:paise(x.amount),milestoneId:x.milestoneId||null})))}>
  <p className="muted">The instalments must add up to {rupees(r.pricePaise)}.</p>
  {rows.map((x,i)=><div key={i} className="op-actions">
   <label>Instalment<input value={x.title} required onChange={e=>set(i,{title:e.target.value})}/></label>
   <label>Due<input type="date" value={x.dueOn} required onChange={e=>set(i,{dueOn:e.target.value})}/></label>
   <label>Amount INR<input type="number" min="0.01" step="0.01" value={x.amount} required onChange={e=>set(i,{amount:e.target.value})}/></label>
   {milestones.length>0&&<label>Construction milestone<select value={x.milestoneId} onChange={e=>set(i,{milestoneId:e.target.value})}><option value="">None</option>{milestones.map(m=><option key={m.id} value={m.id}>{m.name}</option>)}</select></label>}
   {rows.length>1&&<button type="button" className="text-link" onClick={()=>setRows(rows.filter((_,j)=>j!==i))}>Remove</button>}
  </div>)}
  {rows.length<24&&<button type="button" className="button" onClick={()=>setRows([...rows,{title:'',dueOn:today(),amount:'',milestoneId:''}])}>Add instalment</button>}
 </Ask>
}

type Step = 'pay'|'schedule'|'cancellation'|'decide'|'refund'|'commission'|'transfer'|'receipts'

function Card({live,r,role,rules,open,openLead,run}:{live:LiveDeals;r:Reservation;role:string;rules:MoneyRules|undefined;open:(s:Step)=>void;openLead:(id:string)=>void;run:(fn:()=>Promise<unknown>)=>void}){
 const readOnly = /viewer/i.test(role), manages = /owner|admin|manager/i.test(role)
 const approves = Boolean(rules?.cancellationApproverRoles?.some(a=>a===role.toLowerCase()))
 const active = r.status==='held'||r.status==='booked'
 return <Section title={`${r.projectName} · ${r.propertyName}`} sub={`${r.leadName} · ${STATUS[r.status]}`}>
  <dl className="op-actions">
   <div><dt>Price</dt><dd>{rupees(r.pricePaise)}</dd></div>
   <div><dt>Paid</dt><dd>{rupees(r.paidPaise)}</dd></div>
   <div><dt>Balance</dt><dd>{rupees(r.pricePaise-r.paidPaise)}</dd></div>
   {r.overduePaise>0&&<div><dt>Overdue</dt><dd>{rupees(r.overduePaise)}</dd></div>}
   <div><dt>Booking amount</dt><dd>{r.requiredBookingAmountPaise===null?'Not decided':rupees(r.requiredBookingAmountPaise)}</dd></div>
   {r.status==='held'&&<div><dt>{r.holdExpired?'Hold expired':'Held until'}</dt><dd>{date(r.expiresAt)}</dd></div>}
  </dl>
  {r.cancelReason&&<p>Cancellation reason: {r.cancelReason}</p>}
  {r.decisionNote&&<p>Decision: {r.decisionNote}</p>}
  {r.refundPaise!==null&&<p>Deduction {rupees(r.deductionPaise??0)} · Refund {rupees(r.refundPaise)}{r.refundedOn?` · refunded ${date(r.refundedOn)} (${r.refundReference})`:''}</p>}
  {r.payments.length>0&&<ul>{r.payments.map(p=><li key={p.id}>{date(p.paidOn)} · {rupees(p.amountPaise)} · {METHODS.find(m=>m[0]===p.method)?.[1]??p.method}{p.reference?` · ${p.reference}`:''}</li>)}</ul>}
  {r.schedule.length>0&&<details><summary>Payment schedule ({r.schedule.length})</summary><ul>{r.schedule.map((s,i)=><li key={i}>{s.title} · due {date(s.dueOn)} · {rupees(s.amountPaise)}</li>)}</ul></details>}
  <div className="op-actions">
   <button type="button" className="button" onClick={()=>openLead(r.leadId)}>Open enquiry</button>
   <button type="button" className="button" onClick={()=>navigate('quotes',r.quoteId)}>Open cost sheet</button>
   {(r.status==='booked'||r.status==='closed')&&<button type="button" className="button" onClick={()=>navigate('estate','reservations~'+r.id)}>Booking file</button>}
   {/owner|admin/i.test(role)&&(r.status==='booked'||r.status==='closed')&&rules?.commission&&<button type="button" className="button" onClick={()=>open('commission')}>Record commission</button>}
   {r.paidPaise>0&&<button type="button" className="button" onClick={()=>open('receipts')}>Receipts</button>}
   {!readOnly&&active&&<><button type="button" className="button" onClick={()=>open('pay')}>Record payment</button><button type="button" className="button" onClick={()=>open('schedule')}>Payment schedule</button></>}
   {!readOnly&&r.status==='held'&&<button type="button" className="button primary" onClick={()=>run(()=>live.confirm(r))}>Confirm booking</button>}
   {manages&&r.status==='held'&&<button type="button" className="button" onClick={()=>run(()=>live.extend(r))}>Extend hold</button>}
   {manages&&r.status==='booked'&&<button type="button" className="button primary" onClick={()=>run(()=>live.close(r))}>Close deal</button>}
   {!readOnly&&r.status==='held'&&r.paidPaise===0&&<button type="button" className="button" onClick={()=>run(()=>live.cancel(r))}>Cancel hold</button>}
   {!readOnly&&active&&r.paidPaise>0&&<button type="button" className="button" onClick={()=>open('cancellation')}>Request cancellation</button>}
   {!readOnly&&active&&r.paidPaise>0&&<button type="button" className="button" onClick={()=>open('transfer')}>Move payment</button>}
   {approves&&r.status==='cancel_requested'&&<button type="button" className="button primary" onClick={()=>open('decide')}>Review cancellation</button>}
   {approves&&r.status==='refund_due'&&<button type="button" className="button primary" onClick={()=>open('refund')}>Record refund</button>}
  </div>
 </Section>
}

function MoneyRulesSection({live,owns}:{live:LiveDeals;owns:boolean}){
 const [edit,setEdit] = useState(false), rules = live.rules.data
 return <>
  <Section title="Money rules" sub="Your company’s own policy for this business unit." actions={owns&&rules?<button type="button" className="button" onClick={()=>setEdit(true)}>Edit rules</button>:undefined}>
   {live.rules.error?<Empty text={message(live.rules.error)}/>:!rules?<p className="muted">Loading rules…</p>:<ul>{RULES.map(([label,read])=><li key={label}>{label}: <strong>{read(rules)??'Not decided'}</strong></li>)}</ul>}
  </Section>
  {edit&&rules&&<RulesDialog live={live} rules={rules} onClose={()=>setEdit(false)}/>}
 </>
}

/** The same rules, where a company sets up the rest of its workspace. */
export function LiveMoneyRules({role}:{role:string}){
 const live = useLiveDeals('')
 return live?<MoneyRulesSection live={live} owns={/owner|admin/i.test(role)}/>:null
}

export function LiveBookingsPage({role,openLead}:{role:string;openLead:(id:string)=>void}){
 const [status,setStatus] = useState(''),[step,setStep] = useState<{id:string;step:Step}>()
 const live = useLiveDeals(status), feedback = useFeedback()
 if(!live) return null
 const rules = live.rules.data, owns = /owner|admin/i.test(role), list = live.reservations
 const r = list.items.find(x=>x.id===step?.id), close = () => setStep(undefined)
 const undecided = rules?RULES.filter(([,read])=>read(rules)===null).map(([label])=>label):[]
 return <div className="business-page">
  <Heading title="Bookings" description="Unit holds, booking payments, cancellations and refunds. Money is recorded here, not moved." actions={<><button type="button" className="button" onClick={()=>navigate('estate','reservations~reports')}>Reports</button><button type="button" className="button" onClick={()=>navigate('quotes','accepted')}>Accepted cost sheets</button></>}/>
  {undecided.length>0&&<p className="business-warning" role="note">Not decided yet: {undecided.join(', ')}. Steps that need these are blocked.</p>}
  <MoneyRulesSection live={live} owns={owns}/>
  <div className="business-toolbar panel"><select aria-label="Filter by status" value={status} onChange={e=>setStatus(e.target.value)}><option value="">All statuses</option>{Object.entries(STATUS).map(([v,l])=><option key={v} value={v}>{l}</option>)}</select></div>
  <Feedback error={feedback.error}/>
  {list.error?<Empty text={message(list.error)}/>:list.loading?<p className="muted">Loading bookings…</p>:!list.items.length
   ?<Empty text="No reservations. Accept a property cost sheet, then reserve the unit from it."/>
   :list.items.map(x=><Card key={x.id} live={live} r={x} role={role} rules={rules} openLead={openLead} open={s=>setStep({id:x.id,step:s})} run={fn=>void feedback.run(()=>tell(fn))}/>)}
  {(list.hasPrev||list.hasNext)&&<div className="op-pagination op-actions"><button type="button" className="button" disabled={!list.hasPrev} onClick={list.prev}>Previous</button><span className="muted">Page {list.page}</span><button type="button" className="button" disabled={!list.hasNext} onClick={list.next}>Next</button></div>}
  <Transfers live={live} decides={owns}/>
  {r&&step?.step==='receipts'&&<ReceiptsDialog live={live} r={r} onClose={close}/>}
  {r&&step?.step==='transfer'&&<TransferDialog live={live} r={r} onClose={close}/>}
  {r&&step?.step==='commission'&&<CommissionDialog live={live} r={r} onClose={close}/>}
  {r&&step?.step==='schedule'&&<Schedule live={live} r={r} onClose={close}/>}
  {r&&step?.step==='pay'&&<Ask title="Record payment received" label="Record payment" onClose={close} send={f=>live.pay(r,{amountPaise:paise(value(f,'amount')),paidOn:value(f,'paidOn'),method:value(f,'method') as 'upi',reference:value(f,'reference')||null,allowDuplicate:f.get('second')==='on'||undefined})}>
   <label>Amount INR<input name="amount" type="number" min="0.01" step="0.01" max={(r.pricePaise-r.paidPaise)/100} required/></label>
   <label>Received on<input name="paidOn" type="date" defaultValue={today()} max={today()} required/></label>
   <label>Method<select name="method">{METHODS.map(([v,l])=><option key={v} value={v}>{l}</option>)}</select></label>
   <label>Reference<input name="reference" maxLength={200}/></label>
   <label><input type="checkbox" name="second"/> This is a second payment of the same amount, date and method</label>
  </Ask>}
  {r&&step?.step==='cancellation'&&<Ask title="Request cancellation" label="Send for approval" onClose={close} send={f=>live.requestCancel(r,value(f,'reason'))}><label>Reason<textarea name="reason" required maxLength={2000}/></label></Ask>}
  {r&&step?.step==='decide'&&<Ask title="Review cancellation" label="Save decision" onClose={close} send={f=>{
    const approve = value(f,'approve')==='yes'
    return live.decide(r,{approve,note:value(f,'note'),...(approve&&value(f,'deduction')?{deductionPaise:paise(value(f,'deduction'))}:{})})
   }}>
   <p>Paid {rupees(r.paidPaise)}. Reason: {r.cancelReason}</p>
   {r.ruleDeductionPaise!==null&&<p>Your rule deducts {rupees(r.ruleDeductionPaise)} and refunds {rupees(r.paidPaise-r.ruleDeductionPaise)}.</p>}
   <label>Decision<select name="approve"><option value="yes">Approve cancellation</option><option value="no">Refuse and keep the reservation</option></select></label>
   {rules?.deductionKind==='approver'&&<label>Deduction INR<input name="deduction" type="number" min="0" step="0.01" max={r.paidPaise/100}/></label>}
   <label>Note<textarea name="note" required maxLength={2000}/></label>
  </Ask>}
  {r&&step?.step==='refund'&&<Ask title="Record refund" label="Record refund" onClose={close} send={f=>live.refund(r,{refundedOn:value(f,'refundedOn'),method:value(f,'method') as 'upi',reference:value(f,'reference')})}>
   <p>Refund due: {rupees(r.refundPaise??0)}. Recording it frees the unit.</p>
   <label>Refunded on<input name="refundedOn" type="date" defaultValue={today()} max={today()} required/></label>
   <label>Method<select name="method">{METHODS.map(([v,l])=><option key={v} value={v}>{l}</option>)}</select></label>
   <label>Reference<input name="reference" required maxLength={200}/></label>
  </Ask>}
 </div>
}

const DAYS = ['Sun','Mon','Tue','Wed','Thu','Fri','Sat']
const clock = (m:number|null) => m===null?'':`${String(Math.floor(m/60)).padStart(2,'0')}:${String(m%60).padStart(2,'0')}`
const minutes = (v:string) => Number(v.slice(0,2))*60+Number(v.slice(3,5))
const availability = (a:{workDays:number[]|null;dayStartMinute:number|null;dayEndMinute:number|null;maxVisitsPerDay:number|null}) => [a.workDays?.map(i=>DAYS[i]).join(' '),a.dayStartMinute===null?'':`${clock(a.dayStartMinute)}–${clock(a.dayEndMinute)}`,a.maxVisitsPerDay?`up to ${a.maxVisitsPerDay} a day`:''].filter(Boolean).join(', ')||'Any time'

export function LiveAgentsPage({role}:{role:string}){
 const [from,setFrom] = useState(''),[hours,setHours] = useState('')
 const live = useLiveDeals(), feedback = useFeedback()
 if(!live) return null
 const owns = /owner|admin/i.test(role), manages = /owner|admin|manager/i.test(role)
 const items = live.agents.data?.items??[], rules = live.rules.data
 const run = (fn:()=>Promise<unknown>) => void feedback.run(()=>tell(fn))
 const source = items.find(a=>a.userId===from), timed = items.find(a=>a.userId===hours)
 return <div className="business-page">
  <Heading title="Agents & team" description="Choose who takes new enquiries and hand leads over. Add people under Team settings."/>
  <Section title="New enquiry assignment" sub="Used when an enquiry is saved without an owner.">
   {!rules?<p className="muted">{live.rules.error?message(live.rules.error):'Loading…'}</p>:<label>Assignment rule<select key={rules.rowVersion} defaultValue={rules.routingMethod??''} disabled={!owns} onChange={e=>run(()=>live.saveRules({...rules,routingMethod:(e.target.value||null) as MoneyRules['routingMethod']}))}>
    <option value="">Off: stays with whoever saves it</option><option value="round_robin">Take turns</option><option value="fewest_open">Fewest open enquiries first</option>
   </select></label>}
   {rules?.routingMethod&&!items.some(a=>a.takesEnquiries)&&<p className="business-warning" role="note">Nobody is set to take enquiries, so nothing is assigned automatically.</p>}
  </Section>
  <Feedback error={feedback.error}/>
  <Section title="Team">
   {live.agents.error?<Empty text={message(live.agents.error)}/>:live.agents.isPending?<p className="muted">Loading team…</p>:<div className="table-wrap"><table><thead><tr><th>Member</th><th>Role</th><th>Takes new enquiries</th><th>Localities</th><th>Open enquiries</th><th>Upcoming visits</th><th>Visit availability</th><th>Actions</th></tr></thead><tbody>{items.map(a=>
    <tr key={a.userId}><td>{a.name}<small> · {a.email}</small></td><td>{a.roleKey}</td>
     <td><input type="checkbox" aria-label={`${a.name} takes new enquiries`} key={a.rowVersion} defaultChecked={a.takesEnquiries} disabled={!owns} onChange={e=>run(()=>live.saveAgent(a.userId,{takesEnquiries:e.target.checked,localities:a.localities,rowVersion:a.rowVersion}))}/></td>
     <td><input aria-label={`${a.name} localities`} key={a.rowVersion} defaultValue={a.localities.join(', ')} disabled={!owns} placeholder="Comma separated" onBlur={e=>{const localities=e.target.value.split(',').map(x=>x.trim()).filter(Boolean);if(localities.join()!==a.localities.join())run(()=>live.saveAgent(a.userId,{takesEnquiries:a.takesEnquiries,localities,rowVersion:a.rowVersion}))}}/></td>
     <td>{a.openLeads}</td><td>{a.upcomingVisits}</td>
     <td><small>{availability(a)}</small>{' '}{owns&&<button type="button" className="text-link" onClick={()=>setHours(a.userId)}>Set</button>}</td>
     <td>{manages&&a.openLeads>0&&items.length>1&&<button type="button" className="button" onClick={()=>setFrom(a.userId)}>Reassign</button>}</td></tr>)}</tbody></table></div>}
  </Section>
  <Payouts owns={owns}/>
  {timed&&<Ask title={`When ${timed.name} takes visits`} label="Save availability" onClose={()=>setHours('')} send={f=>{
    const days = f.getAll('day').map(Number), start = value(f,'start'), end = value(f,'end')
    return live.saveAgent(timed.userId,{takesEnquiries:timed.takesEnquiries,localities:timed.localities,rowVersion:timed.rowVersion,workDays:days.length?days:null,dayStartMinute:start?minutes(start):null,dayEndMinute:end?minutes(end):null,maxVisitsPerDay:value(f,'most')?Number(value(f,'most')):null})
   }}>
   <p className="muted">Leave everything empty for no limit.</p>
   <fieldset><legend>Days</legend>{DAYS.map((label,i)=><label key={label}><input type="checkbox" name="day" value={i} defaultChecked={timed.workDays?.includes(i)}/> {label}</label>)}</fieldset>
   <label>From<input name="start" type="time" defaultValue={clock(timed.dayStartMinute)}/></label>
   <label>Until<input name="end" type="time" defaultValue={clock(timed.dayEndMinute)}/></label>
   <label>Most visits in a day<input name="most" type="number" min="1" max="50" step="1" defaultValue={timed.maxVisitsPerDay??''}/></label>
  </Ask>}
  {source&&<Ask title={`Reassign ${source.name}'s open enquiries`} label="Reassign" onClose={()=>setFrom('')} send={f=>live.reassign(source.userId,value(f,'to'))}>
   <p>{source.openLeads} open enquiries move. Site visits keep their agent.</p>
   <label>Move to<select name="to" required>{items.filter(a=>a.userId!==source.userId).map(a=><option key={a.userId} value={a.userId}>{a.name}</option>)}</select></label>
  </Ask>}
 </div>
}

function Payouts({owns}:{owns:boolean}){
 const reports = useEstateReports({team:true})
 const [paying,setPaying] = useState<Commission>(), feedback = useFeedback()
 const rows = reports.commissions.data?.items??[]
 return <>
  <Section title="Commissions" sub="Record one from a confirmed booking, approve it, then record the payout. No money is moved.">
   <Feedback error={feedback.error}/>
   {reports.commissions.error?<Empty text={message(reports.commissions.error)}/>:reports.commissions.isPending?<p className="muted">Loading commissions…</p>:!rows.length?<p className="muted">No commissions recorded.</p>
    :<div className="table-wrap"><table><thead><tr><th>Payee</th><th>Property</th><th>Customer</th><th>Amount</th><th>Status</th><th>Actions</th></tr></thead><tbody>{rows.map(c=><tr key={c.id}>
     <td>{c.payeeName}<small> · {c.payeeKind==='agent'?'Agent':'Channel partner'}</small></td><td>{c.propertyName}</td><td>{c.leadName}</td><td>{rupees(c.amountPaise)}</td>
     <td>{c.status==='due'?'Waiting for approval':c.status==='approved'?`Approved by ${c.approvedBy??'a former member'}, not paid`:c.status==='paid'?`Paid ${c.paidOn} · ${c.reference}`:'Void: sale cancelled'}</td>
     <td>{owns&&c.status==='due'&&<button type="button" className="button" onClick={()=>void feedback.run(()=>tell(()=>reports.approve(c.id)))}>Approve</button>}{owns&&c.status==='approved'&&<button type="button" className="button" onClick={()=>setPaying(c)}>Record payout</button>}</td></tr>)}</tbody></table></div>}
  </Section>
  {paying&&<Ask title={`Payout to ${paying.payeeName}`} label="Record payout" onClose={()=>setPaying(undefined)} send={f=>reports.pay(paying.id,{paidOn:value(f,'paidOn'),reference:value(f,'reference')})}>
   <p>{rupees(paying.amountPaise)} for {paying.propertyName}.</p>
   <label>Paid on<input name="paidOn" type="date" defaultValue={today()} max={today()} required/></label>
   <label>Payment reference<input name="reference" required maxLength={200}/></label>
  </Ask>}
 </>
}

