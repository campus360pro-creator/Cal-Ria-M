'use client'
import {useMutation,useQuery,useQueryClient} from '@tanstack/react-query'
import {useDeferredValue} from 'react'
import {useCRM} from '../crm'
import {api,keys,type Res} from './client'
import {useLive} from './session'

type Search = Res<'search'>
type Favourites = Res<'favouriteList'>
export type FavouriteType = Favourites['items'][number]['type']
const unitPath = (unitId:string) => `/v1/business-units/${unitId}`

/**
 * Downloads a file from the API with the session cookie. Fetched rather than linked, so a refusal (rate limit,
 * permission, outage) is shown as a message instead of replacing the app with the error's JSON.
 */
export async function downloadFromApi(path:string,query:Record<string,string|undefined>={}){
 const qs = new URLSearchParams(Object.entries(query).filter((e):e is [string,string]=>Boolean(e[1])))
 try{
  const res = await fetch(`/api${path}${qs.size?`?${qs}`:''}`,{credentials:'same-origin'})
  if(!res.ok){
   const body = await res.json().catch(()=>null) as {error?:{message:string}}|null
   throw new Error(body?.error?.message??`Request failed (${res.status}).`)
  }
  const a = document.createElement('a')
  a.href = URL.createObjectURL(await res.blob())
  a.download = /filename="?([^";]+)"?/.exec(res.headers.get('content-disposition')??'')?.[1]??'export.csv'
  document.body.append(a)
  a.click()
  a.remove()
  URL.revokeObjectURL(a.href)
 }catch(e){
  useCRM.getState().notify(`Export failed. ${e instanceof Error?e.message:''}`.trim())
 }
}

/** Command palette matches from the server (leads, people, companies, tasks) for the typed text. Null in demo mode. */
export function useLiveSearch(text:string,open:boolean){
 const live = useLive()
 const q = useDeferredValue(text.trim())
 const query = useQuery({
  queryKey:[...(live?keys.unit(live.session.org.id,live.unit.id):['demo']),'search',q],
  enabled:Boolean(live&&open&&q.length>=2),
  staleTime:10_000,
  queryFn:()=>api<Search>('GET',`${unitPath(live?.unit.id??'')}/search`,{query:{q}}),
 })
 return live?(query.data??null):null
}

/** The member's starred records of the selected unit, and a toggle. Null in demo mode. */
export function useLiveFavourites(){
 const live = useLive(), client = useQueryClient()
 const org = live?.session.org.id??'', unit = live?.unit.id??''
 const key = [...keys.unit(org,unit),'favourites']
 const q = useQuery({queryKey:key,enabled:Boolean(live),queryFn:()=>api<Favourites>('GET',`${unitPath(unit)}/favourites`)})
 const toggle = useMutation({
  mutationFn:(a:{type:FavouriteType;id:string;on:boolean})=>api(a.on?'PUT':'DELETE',`${unitPath(unit)}/favourites/${a.type}/${a.id}`),
  onSettled:()=>client.invalidateQueries({queryKey:key}),
 })
 if(!live) return null
 const items = q.data?.items??[]
 return {items,has:(type:FavouriteType,id:string)=>items.some(f=>f.type===type&&f.recordId===id),toggle:(type:FavouriteType,id:string,on:boolean)=>toggle.mutateAsync({type,id,on})}
}
