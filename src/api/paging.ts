'use client'
import {keepPreviousData,useQuery} from '@tanstack/react-query'
import {useEffect,useState} from 'react'
import {api} from './client'

type Page<T> = {items:T[];nextCursor:string|null}
export type Params = Record<string,string|undefined>

/**
 * Server-side paging over a keyset (cursor) list: the API does search, filters and sort; the screen holds only the
 * current page. Changing any parameter starts again at page 1. Previous cursors are kept so "Previous" works.
 */
export function useCursorPages<T>(key:readonly unknown[], path:string, params:Params, limit:number, enabled:boolean){
 const signature = JSON.stringify([path,params,limit])
 const [state,setState] = useState({signature,cursors:[null] as (string|null)[]})
 useEffect(()=>setState({signature,cursors:[null]}),[signature])
 const cursors = state.signature===signature?state.cursors:[null]
 const cursor = cursors.at(-1)??null
 const q = useQuery({
  queryKey:[...key,params,limit,cursor],
  enabled,
  placeholderData:keepPreviousData,
  queryFn:()=>api<Page<T>>('GET',path,{query:{...params,limit,cursor}}),
 })
 const next = q.data?.nextCursor??null
 return {
  items:q.data?.items??[],
  page:cursors.length,
  hasPrev:cursors.length>1,
  hasNext:Boolean(next),
  next:()=>{if(next)setState({signature,cursors:[...cursors,next]})},
  prev:()=>setState({signature,cursors:cursors.slice(0,-1)}),
  loading:q.isPending,
  fetching:q.isFetching,
  error:q.error,
 }
}

/** Every page of a bounded list (e.g. one calendar month). `cap` guards against an unbounded range. */
export async function allPages<T>(path:string, params:Params, cap=1000):Promise<T[]>{
 const items:T[] = []
 let cursor:string|null = null
 do{
  const page:Page<T> = await api<Page<T>>('GET',path,{query:{...params,limit:100,cursor}})
  items.push(...page.items)
  cursor = page.nextCursor
 }while(cursor&&items.length<cap)
 return items
}
