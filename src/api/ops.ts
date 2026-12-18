'use client'
import {useQuery,useQueryClient} from '@tanstack/react-query'
import type {LocalRecord} from '../operations-data'
import {api,keys,type Res} from './client'
import {useLive} from './session'

type Contact = Res<'contactList'>['items'][number]
type Account = Res<'accountList'>['items'][number]
type Task = Res<'taskList'>['items'][number]

// shortcut: loads up to 500 rows per list and lets the existing table search, filter and sort them in the browser;
// move q/sort/cursor to the API (CRM-0217/0232 remainder) before a unit holds more than that.
const MAX_ROWS = 500
async function all<T>(path:string):Promise<T[]>{
 const items:T[] = []
 let cursor:string|null = null
 do{
  const page:{items:T[];nextCursor:string|null} = await api('GET',path,{query:{limit:100,cursor}})
  items.push(...page.items)
  cursor = page.nextCursor
 }while(cursor&&items.length<MAX_ROWS)
 return items
}

/** UI label ↔ API value for the task and company choice fields the screens already show. */
const pairs = <T extends string>(entries:[string,T][]) => ({label:(v:T|null|undefined)=>entries.find(e=>e[1]===v)?.[0]??'', value:(l?:string)=>entries.find(e=>e[0]===l)?.[1]})
const taskType = pairs<Task['type']>([['Task','task'],['Follow-up','follow_up'],['Appointment','appointment'],['Callback','callback'],['Site visit','site_visit']])
const taskStatus = pairs<Task['status']>([['Open','open'],['Done','done'],['Cancelled','cancelled']])
const priority = pairs<Task['priority']>([['Low','low'],['Normal','normal'],['High','high']])
const reminder = pairs<Task['reminder']>([['None','none'],['On due date','on_due_date'],['30 minutes before','minutes_30_before'],['1 day before','day_before']])
const recurrence = pairs<Task['recurrence']>([['Once','once'],['Daily','daily'],['Weekly','weekly'],['Monthly','monthly']])
const accountStatus = pairs<Account['status']>([['Active','active'],['Prospect','prospect'],['Archived','archived']])
const text = (v?:string|null) => v??''
const orNull = (v?:string) => v?.trim()?v.trim():null

export type LiveOps = NonNullable<ReturnType<typeof useLiveOps>>

/** People, companies and tasks of the selected business unit, in the row shape of the operational screens. Null in demo mode. */
export function useLiveOps(){
 const live = useLive(), client = useQueryClient()
 const org = live?.session.org.id??'', unit = live?.unit.id??''
 const base = `/v1/business-units/${unit}`
 const enabled = Boolean(live)
 const contacts = useQuery({queryKey:[...keys.unit(org,unit),'contacts'],enabled,queryFn:()=>all<Contact>(`${base}/contacts`)})
 const accounts = useQuery({queryKey:[...keys.unit(org,unit),'accounts'],enabled,queryFn:()=>all<Account>(`${base}/accounts`)})
 const tasks = useQuery({queryKey:[...keys.unit(org,unit),'tasks'],enabled,queryFn:()=>all<Task>(`${base}/tasks`)})
 if(!live) return null

 const me = live.session.user
 const ownerName = (id?:string|null) => !id?'Unassigned':id===me.id?me.name:'Team member'
 // 'Team member' (someone else) keeps the current owner: only the caller and 'Unassigned' can be chosen here.
 const ownerId = (name?:string,prev?:string|null) => name===me.name?me.id:name==='Team member'?prev??null:null
 const accountName = new Map((accounts.data??[]).map(a=>[a.id,a.name]))
 const byId = {
  contacts:new Map((contacts.data??[]).map(c=>[c.id,c])),
  companies:new Map((accounts.data??[]).map(a=>[a.id,a])),
  tasks:new Map((tasks.data??[]).map(t=>[t.id,t])),
 }
 const data = {
  contacts:(contacts.data??[]).map((c):LocalRecord=>({id:c.id,title:c.name,email:text(c.email),phone:text(c.phone),company:c.accountId?text(accountName.get(c.accountId)):'',owner:ownerName(c.ownerUserId),relation:text(c.relation),notes:text(c.notes)})),
  companies:(accounts.data??[]).map((a):LocalRecord=>({id:a.id,title:a.name,sector:text(a.sector),city:text(a.city),owner:ownerName(a.ownerUserId),status:accountStatus.label(a.status),website:text(a.website),notes:text(a.notes)})),
  tasks:(tasks.data??[]).map((t):LocalRecord=>({id:t.id,title:t.title,kind:taskType.label(t.type),date:t.dueDate,owner:ownerName(t.ownerUserId),priority:priority.label(t.priority),status:taskStatus.label(t.status),reminder:reminder.label(t.reminder),recurrence:recurrence.label(t.recurrence),notes:text(t.notes),customer:text(t.leadId)})),
 }
 const refresh = () => client.invalidateQueries({queryKey:keys.unit(org,unit)})
 const run = async (fn:()=>Promise<unknown>) => {try{await fn()}finally{await refresh()}}
 const accountId = (name?:string) => (accounts.data??[]).find(a=>a.name===name)?.id??null

 const bodies = {
  contacts:(r:LocalRecord,prev?:Contact) => ({name:r.title,email:orNull(r.email),phone:orNull(r.phone),accountId:accountId(r.company),ownerUserId:ownerId(r.owner,prev?.ownerUserId),relation:orNull(r.relation),notes:orNull(r.notes),tags:prev?.tags??[]}),
  companies:(r:LocalRecord,prev?:Account) => ({name:r.title,sector:orNull(r.sector),city:orNull(r.city),website:orNull(r.website),status:accountStatus.value(r.status)??'active',ownerUserId:ownerId(r.owner,prev?.ownerUserId),notes:orNull(r.notes)}),
  tasks:(r:LocalRecord,prev?:Task) => ({title:r.title,dueDate:r.date,type:taskType.value(r.kind)??'task',priority:priority.value(r.priority)??'normal',reminder:reminder.value(r.reminder)??'on_due_date',recurrence:recurrence.value(r.recurrence)??'once',notes:orNull(r.notes),leadId:r.customer||null,ownerUserId:prev?.ownerUserId??me.id}),
 }
 const path = (collection:string) => collection==='companies'?'accounts':collection

 return {
  data,
  owners:[me.name,'Unassigned'],
  loading:contacts.isPending||accounts.isPending||tasks.isPending,
  /** Create or update. A task saved as Done is completed through the complete endpoint (recurrence is handled there). */
  save:(collection:string,row:LocalRecord) => run(async()=>{
   const map = byId[collection as keyof typeof byId] as Map<string,{rowVersion:number;status?:string}>
   const prev = map.get(row.id)
   if(collection==='tasks'&&prev?.status==='done'&&row.status!=='Done') throw new Error('A completed task cannot be reopened.')
   const body = collection==='contacts'?bodies.contacts(row,prev as Contact|undefined):collection==='companies'?bodies.companies(row,prev as Account|undefined):bodies.tasks(row,prev as Task|undefined)
   const saved = prev
    ? await api<{id:string;rowVersion:number}>('PATCH',`${base}/${path(collection)}/${row.id}`,{ifMatch:prev.rowVersion,body:collection==='tasks'&&row.status==='Cancelled'?{...body,status:'cancelled'}:body})
    : await api<{id:string;rowVersion:number}>('POST',`${base}/${path(collection)}`,{body})
   if(collection==='tasks'&&row.status==='Done'&&prev?.status!=='done') await api('POST',`${base}/tasks/${saved.id}/complete`,{ifMatch:saved.rowVersion})
  }),
  remove:(collection:string,row:LocalRecord) => run(()=>api('DELETE',`${base}/${path(collection)}/${row.id}`)),
  complete:(row:LocalRecord) => run(()=>api('POST',`${base}/tasks/${row.id}/complete`,{ifMatch:byId.tasks.get(row.id)?.rowVersion})),
  move:(row:LocalRecord,date:string) => run(()=>api('PATCH',`${base}/tasks/${row.id}`,{ifMatch:byId.tasks.get(row.id)?.rowVersion,body:{...bodies.tasks(row,byId.tasks.get(row.id)),dueDate:date}})),
 }
}
