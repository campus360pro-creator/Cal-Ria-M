'use client'
import {useEffect,useState} from 'react'
import {useQuery} from '@tanstack/react-query'
import {api,keys,type Res} from './client'
import {useLive} from './session'

export type Analytics = Res<'analytics'>
export type MemorySource = Res<'memory'>['items'][number]
export type MemoryKind = MemorySource['kind']

/** The newest timeline entries across the unit's leads (dashboard). Null in demo mode. */
export function useRecentActivity(limit=8){
 const live = useLive()
 const org = live?.session.org.id??'', unit = live?.unit.id??''
 const q = useQuery({queryKey:[...keys.unit(org,unit),'activity','recent',limit],enabled:Boolean(live),queryFn:()=>api<Res<'recentActivity'>>('GET',`/v1/business-units/${unit}/activity`,{query:{limit}})})
 return live?(q.data?.items??[]):null
}

/** Pipeline, source, team, task and quotation figures for the last `days` days. Idle unless `enabled`. */
export function useLiveAnalytics(enabled:boolean,days:number){
 const live = useLive()
 const org = live?.session.org.id??'', unit = live?.unit.id??''
 return useQuery({queryKey:[...keys.unit(org,unit),'analytics',days],enabled:Boolean(live&&enabled),queryFn:()=>api<Analytics>('GET',`/v1/business-units/${unit}/analytics`,{query:{days}})})
}

const SEARCH_DELAY_MS = 250

/** Approved sources matching a search; waits for a pause in typing so each keystroke is not a request. */
export function useMemorySearch(text:string,kind:MemoryKind|''){
 const live = useLive()
 const org = live?.session.org.id??'', unit = live?.unit.id??''
 const [q,setQ] = useState(text)
 useEffect(()=>{const t=setTimeout(()=>setQ(text),SEARCH_DELAY_MS);return()=>clearTimeout(t)},[text])
 return useQuery({queryKey:[...keys.unit(org,unit),'memory',q.trim(),kind],enabled:Boolean(live),placeholderData:p=>p,queryFn:()=>api<Res<'memory'>>('GET',`/v1/business-units/${unit}/memory`,{query:{q:q.trim()||undefined,kind:kind||undefined,limit:20}})})
}
