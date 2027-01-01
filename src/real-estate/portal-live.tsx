'use client'
import {useEffect,useState} from 'react'
import {CalendarDays,MapPin} from 'lucide-react'
import {api,ApiError,type Res} from '../api/client'

type Visit = Res<'publicVisitGet'>
const time = (iso:string) => new Intl.DateTimeFormat('en-IN',{dateStyle:'full',timeStyle:'short'}).format(new Date(iso))
const message = (e:unknown) => e instanceof ApiError?e.message:'Something went wrong. Try again.'

/** The customer's page behind a visit link: no sign-in, the link's token is the permission. */
export function LiveVisitPortal({token}:{token:string}){
 const [visit,setVisit] = useState<Visit>(),[error,setError] = useState(''),[slot,setSlot] = useState(''),[busy,setBusy] = useState(false),[cancelling,setCancelling] = useState(false)
 const path = `/v1/public/visits/${encodeURIComponent(token)}`
 useEffect(()=>{void api<Visit>('GET',path).then(setVisit,e=>setError(message(e)))},[path])
 if(!visit) return <main className="customer-portal"><section className="panel portal-notice"><h1>{error?'Visit link unavailable':'Loading site visit…'}</h1>{error&&<p>{error} Ask your agent for a new link.</p>}</section></main>
 const confirmed = visit.slots.find(s=>s.status==='confirmed')
 const open = visit.slots.filter(s=>s.status==='offered'&&Date.parse(s.startsAt)>Date.now())
 const changeable = visit.status==='confirmed'&&confirmed!==undefined&&Date.parse(confirmed.startsAt)>Date.now()
 const send = (action:string,body:object) => {setBusy(true);setError('');void api<Visit>('POST',path+'/'+action,{body}).then(v=>{setVisit(v);setSlot('');setCancelling(false)},x=>setError(message(x))).finally(()=>setBusy(false))}
 return <main className="customer-portal">
  <header className="portal-brand"><span className="brand-mark"><CalendarDays size={18}/></span><div><strong>{visit.businessName}</strong><small>Site visit</small></div></header>
  <div className="portal-intro"><h1>{visit.projectName}</h1><p>{visit.propertyName}</p></div>
  <section className="panel portal-response">
   <strong>Meeting location</strong><span>{visit.location}</span>
   <a className="text-link" href={'https://www.google.com/maps/search/?api=1&query='+encodeURIComponent(visit.location)} rel="noreferrer" target="_blank"><MapPin size={15}/> Directions</a>
   {confirmed&&<p role="status">Your visit is confirmed for {time(confirmed.startsAt)}.</p>}
   {visit.status==='cancelled'&&<p role="status">This visit is cancelled. Contact your agent to arrange another.</p>}
   {changeable&&(open.length?<form className="business-form" onSubmit={e=>{e.preventDefault();send('reschedule',{slotId:slot})}}>
     <label>Move to another time<select value={slot} onChange={e=>setSlot(e.target.value)} required><option value="">Choose a time</option>{open.map(s=><option key={s.id} value={s.id}>{time(s.startsAt)}</option>)}</select></label>
     <button type="submit" className="button primary" disabled={busy}>Move visit</button>
    </form>:<p className="muted">No other times were offered. To change the time, contact your agent.</p>)}
   {visit.status==='link_ready'&&(open.length?<form className="business-form" onSubmit={e=>{e.preventDefault();setBusy(true);setError('');void api<Visit>('POST',path+'/confirm',{body:{slotId:slot}}).then(setVisit,x=>setError(message(x))).finally(()=>setBusy(false))}}>
     <label>Available visit times<select value={slot} onChange={e=>setSlot(e.target.value)} required><option value="">Choose a time</option>{open.map(s=><option key={s.id} value={s.id}>{time(s.startsAt)}</option>)}</select></label>
     <button type="submit" className="button primary" disabled={busy}>Confirm visit</button>
    </form>:<p className="muted">No offered times are left. Ask your agent for a new link.</p>)}
   {(changeable||visit.status==='link_ready')&&(cancelling?<form className="business-form" onSubmit={e=>{e.preventDefault();const reason=String(new FormData(e.currentTarget).get('reason')??'').trim();send('cancel',reason?{reason}:{})}}>
     <label>Reason (optional)<input name="reason" maxLength={300}/></label>
     <button type="submit" className="button primary" disabled={busy}>Yes, cancel the visit</button>
     <button type="button" className="button" onClick={()=>setCancelling(false)}>Keep the visit</button>
    </form>:<button type="button" className="button" onClick={()=>setCancelling(true)}>Cancel visit</button>)}
   {error&&<p className="business-warning" role="alert">{error}</p>}
  </section>
 </main>
}
