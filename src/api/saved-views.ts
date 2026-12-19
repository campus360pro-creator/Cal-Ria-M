'use client'
import {useQuery,useQueryClient} from '@tanstack/react-query'
import {api,keys,type Res} from './client'
import {useLive} from './session'

type Views = Res<'savedViewList'>
type Entity = 'lead'|'quote'
/** A saved list view: the filters are flat strings, as the lists keep them. */
export type LiveView = {id:string;name:string;filters:Record<string,string>}

/**
 * The signed-in member's own saved views of a list (leads or quotations) in the selected business unit, with
 * save, rename and delete. Null in demo mode (views then live in the local data). The views are private to the member.
 */
export function useLiveViews(entity:Entity){
 const live = useLive(), client = useQueryClient()
 const org = live?.session.org.id??'', unit = live?.unit.id??''
 const base = `/v1/business-units/${unit}/saved-views`
 const key = [...keys.unit(org,unit),'saved-views',entity]
 const q = useQuery({queryKey:key,enabled:Boolean(live),queryFn:()=>api<Views>('GET',base,{query:{entity}})})
 if(!live) return null
 const refresh = () => client.invalidateQueries({queryKey:key})
 const views = (q.data?.items??[]).map((v):LiveView=>({id:v.id,name:v.name,filters:Object.fromEntries(Object.entries(v.filters).map(([k,x])=>[k,x==null?'':String(x)]))}))
 return {
  views,
  /** Saving under a name you already use replaces that view (delete, then create). */
  save:async(name:string,filters:Record<string,string>)=>{
   const same = views.find(v=>v.name.toLowerCase()===name.toLowerCase())
   if(same) await api('DELETE',`${base}/${same.id}`)
   await api('POST',base,{body:{entity,name,filters}})
   await refresh()
  },
  rename:async(id:string,name:string)=>{await api('PATCH',`${base}/${id}`,{body:{name}});await refresh()},
  remove:async(id:string)=>{await api('DELETE',`${base}/${id}`);await refresh()},
 }
}
export type LiveViews = NonNullable<ReturnType<typeof useLiveViews>>
