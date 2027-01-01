'use client'
import {useQuery,useQueryClient} from '@tanstack/react-query'
import type {LocalRecord} from '../operations-data'
import {api,keys,type Res} from './client'
import {useUnitMembers} from './members'
import {allPages,useCursorPages,type Params} from './paging'
import {useLive} from './session'

type Contact = Res<'contactList'>['items'][number]
type Account = Res<'accountList'>['items'][number]
type Task = Res<'taskList'>['items'][number]
type CatalogItem = Res<'catalogItemList'>['items'][number]
type Booking = Res<'bookingList'>['items'][number]
type Payment = Res<'paymentList'>['items'][number]
type Row = Contact|Account|Task|CatalogItem|Booking|Payment

/** The operational screens backed by the API, and the API resource behind each. */
const CONSENT={unknown:'Not asked',given:'Agreed',refused:'Refused'} as const
export const LIVE_COLLECTIONS = {contacts:'contacts',companies:'accounts',tasks:'tasks',catalog:'catalog-items',bookings:'bookings',payments:'payments'} as const
type Collection = keyof typeof LIVE_COLLECTIONS
const isLive = (c:string):c is Collection => c in LIVE_COLLECTIONS
// shortcut: the company picker and company names on People cover the first 200 companies by name; upgrade by
// returning the company name with each contact (contacts API) or a searchable picker, before a unit has more.
const COMPANY_CHOICES = 200

/** UI label ↔ API value for the choice fields the screens already show. */
const pairs = <T extends string>(entries:[string,T][]) => ({label:(v:T|null|undefined)=>entries.find(e=>e[1]===v)?.[0]??'', value:(l?:string)=>entries.find(e=>e[0]===l)?.[1]})
const taskType = pairs<Task['type']>([['Task','task'],['Follow-up','follow_up'],['Appointment','appointment'],['Callback','callback'],['Site visit','site_visit']])
const taskStatus = pairs<Task['status']>([['Open','open'],['Done','done'],['Cancelled','cancelled']])
const priority = pairs<Task['priority']>([['Low','low'],['Normal','normal'],['High','high']])
const reminder = pairs<Task['reminder']>([['None','none'],['On due date','on_due_date'],['30 minutes before','minutes_30_before'],['1 day before','day_before']])
const recurrence = pairs<Task['recurrence']>([['Once','once'],['Daily','daily'],['Weekly','weekly'],['Monthly','monthly']])
const accountStatus = pairs<Account['status']>([['Active','active'],['Prospect','prospect'],['Archived','archived']])
const catalogCategory = pairs<CatalogItem['category']>([['Product','product'],['Service','service'],['Package','package']])
const availability = pairs<CatalogItem['availability']>([['Available','available'],['Limited','limited'],['Unavailable','unavailable']])
const bookingStatus = pairs<Booking['status']>([['Pending','pending'],['Confirmed','confirmed'],['Cancelled','cancelled']])
const paymentMethod = pairs<Payment['method']>([['Bank transfer','bank_transfer'],['UPI','upi'],['Card','card'],['Cash','cash']])
const paymentStatus = pairs<Payment['status']>([['Paid','paid'],['Pending','pending']])
/** The screens show rupees; the API holds whole paise. */
const toPaise = (v?:string|number) => Math.round(Number(v||0)*100)
const rupees = (paise:number) => String(paise/100)
const readSchedule = (v?:string):{title:string;date:string;amount:number}[] => { try { const p:unknown = JSON.parse(v||'[]'); return Array.isArray(p)?p:[] } catch { return [] } }
/** Status filter: the screen's label to the API value, and the query parameter that carries it. */
const statusFilter:Record<Collection,{param:string;value:(label?:string)=>string|undefined}> = {
 contacts:{param:'status',value:()=>undefined}, companies:{param:'status',value:accountStatus.value}, tasks:{param:'status',value:taskStatus.value},
 catalog:{param:'availability',value:availability.value}, bookings:{param:'status',value:bookingStatus.value}, payments:{param:'status',value:paymentStatus.value},
}
const scopes:Record<string,string> = {'All tasks':'all','My tasks':'my','Team tasks':'team','Due today':'all'}
/** Columns each API can sort by (screen key → API field). Other columns are not sortable in live mode. */
export const LIVE_SORTS:Record<Collection,Record<string,string>> = {contacts:{title:'name'},companies:{title:'name'},tasks:{date:'dueDate'},catalog:{title:'name',amount:'pricePaise'},bookings:{title:'name'},payments:{date:'paidOn',amount:'amountPaise'}}
/** Status filter choices in live mode (the demo derives them from the rows it holds). */
export const LIVE_STATUSES:Record<Collection,string[]> = {contacts:[],companies:['Active','Prospect','Archived'],tasks:['Open','Done','Cancelled'],catalog:['Available','Limited','Unavailable'],bookings:['Pending','Confirmed','Cancelled'],payments:['Paid','Pending']}
const text = (v?:string|null) => v??''
const orNull = (v?:string) => v?.trim()?v.trim():null

/** What the operational screen asks for; turned into API query parameters by `listParams`. */
export type ListState = {query:string;status:string;scope:string;sort:{field:string;ascending:boolean}}

export type LiveOps = NonNullable<ReturnType<typeof useLiveOps>>

/** Mappers, choices and writes for People, Companies and Tasks of the selected unit. Null in demo mode. */
export function useLiveOps(){
 const live = useLive(), members = useUnitMembers(), client = useQueryClient()
 const org = live?.session.org.id??'', unit = live?.unit.id??''
 const base = `/v1/business-units/${unit}`
 const unitKey = keys.unit(org,unit)
 const companies = useQuery({queryKey:[...unitKey,'accounts','choices'],enabled:Boolean(live),queryFn:()=>allPages<Account>(`${base}/accounts`,{sort:'name:asc'},COMPANY_CHOICES)})
 if(!live||!members) return null

 const me = live.session.user
 const accountName = new Map((companies.data??[]).map(a=>[a.id,a.name]))
 const accountId = (name?:string) => (companies.data??[]).find(a=>a.name===name)?.id??null
 /** Keeps the current owner when the form still shows them (also a 'Former member'); otherwise the chosen member. */
 const ownerId = (name:string|undefined,prev?:string|null) => prev!==undefined&&name===members.nameOf(prev)?prev:members.idOf(name)
 const toRow = {
  contacts:(c:Contact):LocalRecord=>({id:c.id,title:c.name,email:text(c.email),phone:text(c.phone),dnd:c.doNotDisturb?'Yes':'No',consent:CONSENT[c.consent],company:c.accountId?text(accountName.get(c.accountId)):'',owner:members.nameOf(c.ownerUserId),relation:text(c.relation),notes:text(c.notes)}),
  companies:(a:Account):LocalRecord=>({id:a.id,title:a.name,sector:text(a.sector),city:text(a.city),owner:members.nameOf(a.ownerUserId),status:accountStatus.label(a.status),website:text(a.website),notes:text(a.notes)}),
  catalog:(i:CatalogItem):LocalRecord=>({id:i.id,title:i.name,category:catalogCategory.label(i.category),amount:rupees(i.pricePaise),status:availability.label(i.availability),attributes:text(i.attributes)}),
  bookings:(b:Booking):LocalRecord=>({id:b.id,title:b.name,customer:text(b.leadId),status:bookingStatus.label(b.status),date:text(b.balanceDueOn),amount:rupees(b.totalPaise),balance:rupees(b.balancePaise),notes:text(b.notes),schedule:JSON.stringify(b.schedule.map(i=>({title:i.title,date:i.dueOn,amount:i.amountPaise/100})))}),
  payments:(p:Payment):LocalRecord=>({id:p.id,title:p.name,booking:p.bookingId,date:p.paidOn,amount:rupees(p.amountPaise),method:paymentMethod.label(p.method),status:paymentStatus.label(p.status),reference:text(p.reference)}),
  tasks:(t:Task):LocalRecord=>({id:t.id,title:t.title,kind:taskType.label(t.type),date:t.dueDate,owner:members.nameOf(t.ownerUserId),priority:priority.label(t.priority),status:taskStatus.label(t.status),reminder:reminder.label(t.reminder),recurrence:recurrence.label(t.recurrence),notes:text(t.notes),customer:text(t.leadId)}),
 }
 const bodies = {
  contacts:(r:LocalRecord,prev?:Contact) => ({name:r.title,email:orNull(r.email),phone:orNull(r.phone),doNotDisturb:r.dnd==='Yes',consent:r.consent==='Agreed'?'given' as const:r.consent==='Refused'?'refused' as const:'unknown' as const,accountId:accountId(r.company),ownerUserId:ownerId(r.owner,prev?.ownerUserId),relation:orNull(r.relation),notes:orNull(r.notes),tags:prev?.tags??[]}),
  companies:(r:LocalRecord,prev?:Account) => ({name:r.title,sector:orNull(r.sector),city:orNull(r.city),website:orNull(r.website),status:accountStatus.value(r.status)??'active',ownerUserId:ownerId(r.owner,prev?.ownerUserId),notes:orNull(r.notes)}),
  catalog:(r:LocalRecord) => ({name:r.title,category:catalogCategory.value(r.category)??'service',pricePaise:toPaise(r.amount),availability:availability.value(r.status)??'available',attributes:orNull(r.attributes)}),
  bookings:(r:LocalRecord) => ({name:r.title,leadId:r.customer||null,status:bookingStatus.value(r.status)??'pending',balanceDueOn:r.date||null,totalPaise:toPaise(r.amount),notes:orNull(r.notes),schedule:readSchedule(r.schedule).map(i=>({title:i.title,dueOn:i.date,amountPaise:toPaise(i.amount)}))}),
  payments:(r:LocalRecord,prev?:Payment) => ({name:r.title,...(prev?{}:{bookingId:r.booking}),paidOn:r.date,amountPaise:toPaise(r.amount),method:paymentMethod.value(r.method)??'bank_transfer',status:paymentStatus.value(r.status)??'paid',reference:orNull(r.reference)}),
  // Tasks always have an owner: an unknown choice keeps the current one (or the caller for a new task).
  tasks:(r:LocalRecord,prev?:Task) => ({title:r.title,dueDate:r.date,type:taskType.value(r.kind)??'task',priority:priority.value(r.priority)??'normal',reminder:reminder.value(r.reminder)??'on_due_date',recurrence:recurrence.value(r.recurrence)??'once',notes:orNull(r.notes),leadId:r.customer||null,ownerUserId:ownerId(r.owner,prev?.ownerUserId)??prev?.ownerUserId??me.id}),
 }
 const refresh = () => client.invalidateQueries({queryKey:unitKey})
 const run = async (fn:()=>Promise<unknown>) => {try{await fn()}finally{await refresh()}}
 const path = (c:Collection) => `${base}/${LIVE_COLLECTIONS[c]}`
 /** The current server row: writes use its rowVersion (If-Match), whichever page the row was shown on. */
 const fetchOne = <T,>(c:Collection,id:string) => api<T>('GET',`${path(c)}/${id}`)

 return {
  unitKey, path, toRow,
  owners:[...members.names,'Unassigned'],
  companyNames:(companies.data??[]).map(a=>a.name),
  /** Server query parameters for a list screen's search, status filter, task scope and sort. */
  listParams:(c:Collection,s:ListState):Params=>{
   const field = LIVE_SORTS[c][s.sort.field]
   return {
    q:s.query.trim()||undefined,
    [statusFilter[c].param]:s.status?statusFilter[c].value(s.status):undefined,
    scope:c==='tasks'?scopes[s.scope]:undefined,
    // The agenda: open tasks due today in the unit's time zone.
    due:c==='tasks'&&s.scope==='Due today'?'today':undefined,
    sort:field?`${field}:${s.sort.ascending?'asc':'desc'}`:undefined,
   }
  },
  /** The API download for a screen's Export button, with the filters on screen; null for screens without a server export (companies). */
  exportRequest:(c:Collection,s:ListState,overdue?:string):{path:string;query:Record<string,string|undefined>}|null=>{
   if(c!=='contacts'&&c!=='tasks') return null
   const p = (c==='contacts'?{q:s.query.trim()||undefined}:{status:s.status?taskStatus.value(s.status):undefined,scope:scopes[s.scope],overdue})
   return {path:`${base}/${c}/export`,query:Object.fromEntries(Object.entries(p).map(([k,v])=>[k,v===undefined?undefined:String(v)]))}
  },
  /** Create (`isNew`) or update. A task saved as Done is completed through the complete endpoint (it handles recurrence). */
  save:(c:Collection,row:LocalRecord,isNew:boolean) => run(async()=>{
   const prev = isNew?undefined:await fetchOne<Row>(c,row.id)
   if(c==='tasks'&&(prev as Task|undefined)?.status==='done'&&row.status!=='Done') throw new Error('A completed task cannot be reopened.')
   const body = (bodies[c] as (r:LocalRecord,p?:Row)=>object)(row,prev)
   const saved = prev
    ? await api<{id:string;rowVersion:number}>('PATCH',`${path(c)}/${row.id}`,{ifMatch:prev.rowVersion,body:c==='tasks'&&row.status==='Cancelled'?{...body,status:'cancelled'}:body})
    : await api<{id:string;rowVersion:number}>('POST',path(c),{body})
   if(c==='tasks'&&row.status==='Done'&&(prev as Task|undefined)?.status!=='done') await api('POST',`${path('tasks')}/${saved.id}/complete`,{ifMatch:saved.rowVersion})
  }),
  remove:(c:Collection,row:LocalRecord) => run(()=>api('DELETE',`${path(c)}/${row.id}`)),
  complete:(row:LocalRecord) => run(async()=>{
   const t = await fetchOne<Task>('tasks',row.id)
   await api('POST',`${path('tasks')}/${row.id}/complete`,{ifMatch:t.rowVersion})
  }),
  move:(row:LocalRecord,date:string) => run(async()=>{
   const t = await fetchOne<Task>('tasks',row.id)
   await api('PATCH',`${path('tasks')}/${row.id}`,{ifMatch:t.rowVersion,body:{...bodies.tasks(row,t),dueDate:date}})
  }),
 }
}

/** One page of People, Companies or Tasks with server-side search, filters, sort and paging. */
export function useLiveRows(ops:LiveOps|null, collection:string, params:Params, limit:number){
 const c = isLive(collection)?collection:'contacts'
 const pages = useCursorPages<Row>([...(ops?.unitKey??['demo']),LIVE_COLLECTIONS[c],'page'],ops?ops.path(c):'',params,limit,Boolean(ops&&isLive(collection)))
 const map = ops?.toRow[c] as ((r:Row)=>LocalRecord)|undefined
 return {...pages,rows:map?pages.items.map(map):[]}
}

/** Every task due in a date range (the visible calendar grid). */
export function useLiveTaskRange(ops:LiveOps|null, range:{from:string;to:string}|null){
 const q = useQuery({
  queryKey:[...(ops?.unitKey??['demo']),'tasks','range',range],
  enabled:Boolean(ops&&range),
  queryFn:()=>allPages<Task>(ops?.path('tasks')??'',{from:range?.from,to:range?.to,sort:'dueDate:asc'}),
 })
 return ops?(q.data??[]).map(ops.toRow.tasks):[]
}

/** One row by id: opened from a link (notification, URL) when it is not on the current page. */
export function useLiveRow(ops:LiveOps|null, collection:string, id:string){
 const live = Boolean(ops&&isLive(collection)&&id)
 const q = useQuery({
  queryKey:[...(ops?.unitKey??['demo']),collection,'one',id],
  enabled:live,
  retry:false,
  queryFn:()=>api<Row>('GET',`${ops&&isLive(collection)?ops.path(collection):''}/${id}`),
 })
 const map = ops&&isLive(collection)?ops.toRow[collection] as (r:Row)=>LocalRecord:undefined
 return q.data&&map?map(q.data):undefined
}

/** Open, overdue and due-today tasks per owner (the Tasks workload strip). Empty in demo mode. */
export function useTaskWorkload(ops:LiveOps|null){
 const q = useQuery({
  queryKey:[...(ops?.unitKey??['demo']),'tasks','workload'],
  enabled:Boolean(ops),
  queryFn:()=>api<Res<'taskWorkload'>>('GET',`${ops?.path('tasks')??''}/workload`),
 })
 return ops?(q.data?.items??[]).map(i=>({...i,name:i.name??'Unassigned'})):[]
}

/** The bookings a payment can be recorded against (first 200 by name), as picker rows. Empty unless `enabled`. */
export function useBookingChoices(ops:LiveOps|null, enabled:boolean):LocalRecord[]{
 const q = useQuery({
  queryKey:[...(ops?.unitKey??['demo']),'bookings','choices'],
  enabled:Boolean(ops&&enabled),
  queryFn:()=>allPages<Booking>(ops?.path('bookings')??'',{sort:'name:asc'},200),
 })
 return ops?(q.data??[]).map(ops.toRow.bookings):[]
}
