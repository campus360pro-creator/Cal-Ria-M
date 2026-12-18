'use client'
import {QueryClient,QueryClientProvider,useMutation,useQuery,useQueryClient} from '@tanstack/react-query'
import {createContext,useContext,useEffect,useState,type ReactNode} from 'react'
import {api,ApiError,keys,type Res} from './client'

export type Session = Res<'me'>
export type Unit = Res<'businessUnitList'>['items'][number]

let browserClient:QueryClient|undefined
const createClient = () => new QueryClient({defaultOptions:{queries:{retry:(n,e)=>n<2&&!(e instanceof ApiError&&e.status>0&&e.status<500),refetchOnWindowFocus:false,staleTime:30_000}}})

/** The one QueryClientProvider for the app (CRM-0196). */
export function AppQueryProvider({children}:{children:ReactNode}){
 const client = typeof window==='undefined'?createClient():browserClient??=createClient()
 return <QueryClientProvider client={client}>{children}</QueryClientProvider>
}

/** The signed-in session, or null when nobody is signed in (or the API is unreachable: the app then runs as the demo). */
export function useSession(){
 return useQuery({queryKey:keys.me,queryFn:async()=>{
  try{return await api<Session>('GET','/v1/me')}
  catch(e){if(e instanceof ApiError&&(e.status===401||e.status===0||e.status>=500))return null;throw e}
 },staleTime:60_000})
}

const UNIT_PREF='cal-ria-live-unit'
type Live = {session:Session&{org:NonNullable<Session['org']>};units:Unit[];unit:Unit;setUnit:(id:string)=>void}
const LiveContext = createContext<Live|null>(null)
/** Live mode: a signed-in session with a workspace and a business unit. Null = the local demo (screens not yet connected). */
export const useLive = () => useContext(LiveContext)

export function LiveProvider({children}:{children:ReactNode}){
 const session = useSession().data
 const org = session?.org?.id
 const units = useQuery({queryKey:keys.units(org??''),enabled:Boolean(org),queryFn:()=>api<Res<'businessUnitList'>>('GET','/v1/business-units',{query:{status:'active',limit:100}})})
 const [unitId,setUnitId] = useState('')
 useEffect(()=>{setUnitId(localStorage.getItem(`${UNIT_PREF}:${org}`)??'')},[org])
 const items = units.data?.items??[]
 const unit = items.find(u=>u.id===unitId)??items[0]
 const value = session?.org&&unit ? {session:session as Live['session'],units:items,unit,setUnit:(id:string)=>{localStorage.setItem(`${UNIT_PREF}:${org}`,id);setUnitId(id)}} : null
 return <LiveContext.Provider value={value}>{children}</LiveContext.Provider>
}

/** Signs out on the server and drops every cached response, so the next user sees nothing of this one. */
export function useSignOut(){
 const client = useQueryClient()
 return useMutation({mutationFn:()=>api('POST','/v1/auth/logout'),onSettled:()=>{
  // Tell mounted observers there is no session (clear() alone leaves them showing the old user), then drop the rest.
  client.setQueryData(keys.me,null)
  client.removeQueries({predicate:q=>q.queryKey[0]!==keys.me[0]})
 }})
}
