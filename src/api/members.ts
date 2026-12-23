'use client'
import {useQuery} from '@tanstack/react-query'
import {api,keys,type Res} from './client'
import {useLive} from './session'

export type UnitMember = Res<'unitMembers'>['items'][number]
export const UNASSIGNED = 'Unassigned'

/** Members who can see the selected unit: owner names, owner filters and owner pickers. Null in demo mode. */
export function useUnitMembers(){
 const live = useLive()
 const org = live?.session.org.id??'', unit = live?.unit.id??''
 const q = useQuery({queryKey:[...keys.unit(org,unit),'members'],enabled:Boolean(live),staleTime:5*60_000,queryFn:()=>api<Res<'unitMembers'>>('GET',`/v1/business-units/${unit}/members`)})
 if(!live) return null
 // The signed-in user first: new records default to them in every owner picker.
 const sorted = (q.data?.items??[]).toSorted((a,b)=>Number(b.userId===live.session.user.id)-Number(a.userId===live.session.user.id))
 // Screens store owners as names, so two people with one name are told apart by email.
 const items = sorted.map(m=>sorted.some(o=>o!==m&&o.name===m.name)?{...m,name:`${m.name} (${m.email})`}:m)
 const byId = new Map(items.map(m=>[m.userId,m]))
 return {
  items,
  names:items.map(m=>m.name),
  /** A removed or restricted member still shows as someone, never as a wrong name. */
  nameOf:(id?:string|null)=>!id?UNASSIGNED:byId.get(id)?.name??'Former member',
  // shortcut: matches by display name because the existing screens store owners as names.
  // Upgrade: carry user ids through the forms (CRM-0273 members screen).
  idOf:(name?:string)=>!name||name===UNASSIGNED?null:items.find(m=>m.name===name)?.userId??null,
 }
}
export type Members = NonNullable<ReturnType<typeof useUnitMembers>>
