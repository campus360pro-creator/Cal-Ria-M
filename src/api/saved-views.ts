'use client'
import {useQuery,useQueryClient} from '@tanstack/react-query'
import {api,keys,type Res} from './client'
import {useLive} from './session'

type Views = Res<'savedViewList'>
/** A saved list view: the filters are flat strings, as the lists keep them. */
export type LiveView = {id:string;name:string;filters:Record<string,string>}

/** The signed-in member's own saved lead views in the selected business unit. Null in demo mode (views then live in the local data). */
export function useLiveLeadViews(){
 const live = useLive(), client = useQueryClient()
 const org = live?.session.org.id??'', unit = live?.unit.id??''
 const key = [...keys.unit(org,unit),'saved-views','lead']
 const q = useQuery({queryKey:key,enabled:Boolean(live),queryFn:()=>api<Views>('GET',`/v1/business-units/${unit}/saved-views`,{query:{entity:'lead'}})})
 if(!live) return null
 const refresh = () => client.invalidateQueries({queryKey:key})
 return {
  views:(q.data?.items??[]).map((v):LiveView=>({id:v.id,name:v.name,filters:Object.fromEntries(Object.entries(v.filters).map(([k,x])=>[k,x==null?'':String(x)]))})),
  /** Saving under a name you already use replaces that view (delete, then create). */
  save:async(name:string,filters:Record<string,string>,existing?:string)=>{
   if(existing) await api('DELETE',`/v1/business-units/${unit}/saved-views/${existing}`)
   await api('POST',`/v1/business-units/${unit}/saved-views`,{body:{entity:'lead',name,filters}})
   await refresh()
  },
 }
}
