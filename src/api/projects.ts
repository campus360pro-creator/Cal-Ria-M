'use client'
import {useQuery,useQueryClient} from '@tanstack/react-query'
import {api,keys,type Res} from './client'
import {useUnitMembers} from './members'
import {allPages,useCursorPages,type Params} from './paging'
import {useLive} from './session'

export type Project = Res<'projectList'>['items'][number]
type Quote = Res<'quoteList'>['items'][number]

/** Label shown on screen and the value the API stores, in the order of the status filter. */
export const PROJECT_STATUSES = [['Planned','planned'],['In progress','in_progress'],['Complete','complete']] as const
export const statusLabel = (v:Project['status']) => PROJECT_STATUSES.find(s=>s[1]===v)?.[0]??v
export const statusValue = (label:string) => PROJECT_STATUSES.find(s=>s[0]===label)?.[1]

/** The form of the create, edit and handover dialogs: money in rupees, owner by name. */
export type ProjectForm = {name:string;amount:string;advance:string;deadline:string;status:string;owner:string;milestones:string;documents:string}
const paise = (v:string) => Math.round(Number(v||0)*100)
const orNull = (v:string) => v.trim()||null

/** Delivery projects of the selected unit, with server-side search, status filter and paging. Null in demo mode. */
export function useLiveProjects(params:Params, limit:number, openId:string){
 const live = useLive(), members = useUnitMembers(), client = useQueryClient()
 const org = live?.session.org.id??'', unit = live?.unit.id??''
 const base = `/v1/business-units/${unit}`, unitKey = keys.unit(org,unit)
 const pages = useCursorPages<Project>([...unitKey,'projects','page'],`${base}/projects`,params,limit,Boolean(live))
 const one = useQuery({queryKey:[...unitKey,'projects','one',openId],enabled:Boolean(live&&openId),retry:false,queryFn:()=>api<Project>('GET',`${base}/projects/${openId}`)})
 const accepted = useQuery({queryKey:[...unitKey,'quotes','accepted'],enabled:Boolean(live),queryFn:()=>allPages<Quote>(`${base}/quotes`,{state:'accepted'},200)})
 if(!live||!members) return null

 const refresh = () => client.invalidateQueries({queryKey:unitKey})
 const run = async <T,>(fn:()=>Promise<T>) => {try{return await fn()}finally{await refresh()}}
 const common = (f:ProjectForm) => ({deadline:f.deadline||null,advancePaise:paise(f.advance),milestones:orNull(f.milestones),documents:orNull(f.documents),ownerUserId:members.idOf(f.owner)})
 return {
  ...pages, members, project:one.data, acceptedQuotes:accepted.data??[],
  create:(f:ProjectForm) => run(()=>api<Project>('POST',`${base}/projects`,{body:{...common(f),name:f.name.trim(),amountPaise:paise(f.amount),status:statusValue(f.status)??'planned'}})),
  handover:(quoteId:string,f:ProjectForm) => run(()=>api<Project>('POST',`${base}/quotes/${quoteId}/handover`,{body:{...common(f),name:f.name.trim()||undefined,status:statusValue(f.status)??'planned'}})),
  /** Edits use the version read just now, so a change made elsewhere is a conflict, not a silent overwrite. */
  update:(id:string,f:Partial<ProjectForm>) => run(async()=>{
   const current = await api<Project>('GET',`${base}/projects/${id}`)
   const body:Record<string,unknown> = {}
   if(f.name!==undefined) body.name = f.name.trim()
   if(f.amount!==undefined) body.amountPaise = paise(f.amount)
   if(f.advance!==undefined) body.advancePaise = paise(f.advance)
   if(f.deadline!==undefined) body.deadline = f.deadline||null
   if(f.status!==undefined) body.status = statusValue(f.status)
   if(f.owner!==undefined) body.ownerUserId = members.idOf(f.owner)
   if(f.milestones!==undefined) body.milestones = orNull(f.milestones)
   if(f.documents!==undefined) body.documents = orNull(f.documents)
   return api<Project>('PATCH',`${base}/projects/${id}`,{ifMatch:current.rowVersion,body})
  }),
  remove:(id:string) => run(()=>api('DELETE',`${base}/projects/${id}`)),
 }
}
export type LiveProjects = NonNullable<ReturnType<typeof useLiveProjects>>
