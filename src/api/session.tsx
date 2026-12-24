'use client'
import {QueryClient,QueryClientProvider,useMutation,useQuery,useQueryClient} from '@tanstack/react-query'
import {createContext,useContext,useEffect,useState,type ReactNode} from 'react'
import {api,ApiError,keys,type Res} from './client'
import {forgetStoredImages} from './stored-files'

export type Session = Res<'me'>
export type Unit = Res<'businessUnitList'>['items'][number]

let browserClient:QueryClient|undefined
const createClient = () => new QueryClient({defaultOptions:{queries:{retry:(n,e)=>n<2&&!(e instanceof ApiError&&e.status>0&&e.status<500),refetchOnWindowFocus:false,staleTime:30_000}}})

/** The one QueryClientProvider for the app (CRM-0196). */
export function AppQueryProvider({children}:{children:ReactNode}){
 const client = typeof window==='undefined'?createClient():browserClient??=createClient()
 return <QueryClientProvider client={client}>{children}</QueryClientProvider>
}

/** Set while this browser has a session, so an outage is not mistaken for "signed out". */
const SIGNED_IN='cal-ria-signed-in'
/** The signed-in session, or null when nobody is signed in (or the API is unreachable for a browser that never signed in: the demo). */
export function useSession(){
 return useQuery({queryKey:keys.me,queryFn:async()=>{
  try{const session=await api<Session>('GET','/v1/me');localStorage.setItem(SIGNED_IN,'1');return session}
  catch(e){
   if(!(e instanceof ApiError))throw e
   if(e.status===401){localStorage.removeItem(SIGNED_IN);return null}
   // Never show a signed-in user the demo's sample records because the server is down.
   if((e.status===0||e.status>=500)&&!localStorage.getItem(SIGNED_IN))return null
   throw e
  }
 },staleTime:60_000})
}

/** Sign-in opens the user's first workspace, which may have no business unit yet: move to one that does. */
export async function openWorkspaceWithUnit(session:Session){
 const hasUnit=async()=>(await api<Res<'businessUnitList'>>('GET','/v1/business-units',{query:{status:'active',limit:1}})).items.length>0
 if(!session.org||await hasUnit())return
 for(const org of session.orgs.filter(o=>o.slug!==session.org?.slug)){
  await api('POST','/v1/auth/switch-org',{body:{org:org.slug}})
  if(await hasUnit())return
 }
}

/** Reloads afterwards, so nothing cached from the previous workspace stays on screen. */
export async function switchWorkspace(org:string){
 await api('POST','/v1/auth/switch-org',{body:{org}})
 window.location.reload()
}

/** Signed in, but the workspace has nothing to show: never fall back to the demo's sample records. */
function NoUnit({session}:{session:Session}){
 const signOut=useSignOut()
 const others=session.orgs.filter(o=>o.slug!==session.org?.slug)
 return <main className="business-warning" role="alert"><p>{session.org?.name} has no business unit yet, so there is nothing to show.</p>
  {others.map(o=><button type="button" className="button" key={o.id} onClick={()=>void switchWorkspace(o.slug)}>Open {o.name}</button>)}{' '}
  <button type="button" className="button" disabled={signOut.isPending} onClick={()=>signOut.mutate()}>Sign out</button></main>
}

const unreachable=(e:unknown)=>e instanceof ApiError&&e.status===429?'Too many requests from your account. Wait a minute, then try again.':'Your workspace can’t be reached right now.'
const UNIT_PREF='cal-ria-live-unit'
type Live = {session:Session&{org:NonNullable<Session['org']>};units:Unit[];unit:Unit;setUnit:(id:string)=>void}
const LiveContext = createContext<Live|null>(null)
/** Live mode: a signed-in session with a workspace and a business unit. Null = the local demo (screens not yet connected). */
export const useLive = () => useContext(LiveContext)

export function LiveProvider({children}:{children:ReactNode}){
 const me = useSession()
 const session = me.data
 const org = session?.org?.id
 const units = useQuery({queryKey:keys.units(org??''),enabled:Boolean(org),queryFn:()=>api<Res<'businessUnitList'>>('GET','/v1/business-units',{query:{status:'active',limit:100}})})
 const [unitId,setUnitId] = useState('')
 useEffect(()=>{setUnitId(localStorage.getItem(`${UNIT_PREF}:${org}`)??'')},[org])
 const items = units.data?.items??[]
 const unit = items.find(u=>u.id===unitId)??items[0]
 const value = session?.org&&unit ? {session:session as Live['session'],units:items,unit,setUnit:(id:string)=>{localStorage.setItem(`${UNIT_PREF}:${org}`,id);setUnitId(id)}} : null
 if(me.isError&&session===undefined) return <main className="business-warning" role="alert"><p>{unreachable(me.error)}</p><button type="button" disabled={me.isFetching} onClick={()=>me.refetch()}>Try again</button></main>
 if(org&&units.isPending) return <p role="status" className="muted">Loading your workspace…</p>
 if(session&&org&&units.data&&!items.length) return <NoUnit session={session}/>
 if(org&&units.isError&&!units.data) return <main className="business-warning" role="alert"><p>{unreachable(units.error)}</p><button type="button" disabled={units.isFetching} onClick={()=>units.refetch()}>Try again</button></main>
 return <LiveContext.Provider value={value}>{children}</LiveContext.Provider>
}

/** Signs out on the server and drops every cached response, so the next user sees nothing of this one. */
export function useSignOut(){
 const client = useQueryClient()
 return useMutation({mutationFn:()=>api('POST','/v1/auth/logout'),onSettled:()=>{
  // Tell mounted observers there is no session (clear() alone leaves them showing the old user), then drop the rest.
  localStorage.removeItem(SIGNED_IN)
  // Unsaved quotation drafts kept for recovery hold customer details.
  for(const key of Object.keys(localStorage))if(key.startsWith('quotation-recovery:'))localStorage.removeItem(key)
  forgetStoredImages()
  client.setQueryData(keys.me,null)
  client.removeQueries({predicate:q=>q.queryKey[0]!==keys.me[0]})
 }})
}
