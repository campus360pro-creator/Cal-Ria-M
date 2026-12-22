'use client'
import {useMutation,useQuery,useQueryClient} from '@tanstack/react-query'
import {useEffect} from 'react'
import {useCRM} from '../crm'
import {api,keys,type Req,type Res} from './client'
import {useLive} from './session'

export type LivePipelineData = Res<'pipelineList'>['items'][number]
const unitPath = (unitId:string) => `/v1/business-units/${unitId}`

/** The unit's default lead pipeline and its stage edits (add, rename or recategorise, reorder, remove). Null in demo mode. */
export function useLivePipeline(){
 const live = useLive(), client = useQueryClient()
 const org = live?.session.org.id??'', unit = live?.unit.id??''
 const q = useQuery({queryKey:keys.pipelines(org,unit),enabled:Boolean(live),queryFn:()=>api<Res<'pipelineList'>>('GET',`${unitPath(unit)}/pipelines`)})
 const pipeline = q.data?.items.find(p=>p.isDefault)??q.data?.items[0]
 // A stage change also changes lead stages, counts and the board: refresh everything of the unit.
 const done = () => client.invalidateQueries({queryKey:keys.unit(org,unit)})
 const base = `${unitPath(unit)}/pipelines/${pipeline?.id}`
 const run = useMutation({
  mutationFn:(a:{method:'POST'|'PATCH'|'PUT'|'DELETE';path:string;body?:unknown;query?:Record<string,string>})=>api<Res<'stageCreate'>>(a.method,`${base}${a.path}`,{body:a.body,query:a.query}),
  onSettled:done,
 })
 if(!live) return null
 return {
  pipeline, loading:q.isPending, error:q.error, busy:run.isPending,
  add:(body:Req<'stageCreate'>)=>run.mutateAsync({method:'POST',path:'/stages',body}),
  update:(stageId:string,body:Req<'stageUpdate'>)=>run.mutateAsync({method:'PATCH',path:`/stages/${stageId}`,body}),
  reorder:(stageIds:string[])=>run.mutateAsync({method:'PUT',path:'/stages-order',body:{stageIds}}),
  remove:(stageId:string,moveTo?:string)=>run.mutateAsync({method:'DELETE',path:`/stages/${stageId}`,query:moveTo?{moveTo}:undefined}),
 }
}

type Setting = Res<'settingGet'>
/** Saves one typed setting of the selected unit (the key is replaced as a whole). */
export const saveUnitSetting = (unitId:string,key:'navigation'|'dashboard',value:Record<string,unknown>) => api<Setting>('PUT',`${unitPath(unitId)}/settings/${key}`,{body:{value}})

/**
 * Navigation names and dashboard widgets live on the server for a signed-in workspace: they are loaded into the local
 * settings the screens already read, so every screen follows them. Mounted once, in the shell.
 */
export function useUnitSettingsSync(){
 const live = useLive()
 const org = live?.session.org.id??'', unit = live?.unit.id??''
 const useSetting = (key:'navigation'|'dashboard') => useQuery({queryKey:[...keys.unit(org,unit),'settings',key],enabled:Boolean(live),queryFn:()=>api<Setting>('GET',`${unitPath(unit)}/settings/${key}`)})
 const nav = useSetting('navigation'), dash = useSetting('dashboard')
 const aliases = (nav.data?.value as {aliases?:Record<string,string>}|undefined)?.aliases
 const widgets = (dash.data?.value as {widgets?:string[]}|undefined)?.widgets
 // One string stands for "what the server holds"; the effect runs when it changes.
 const fromServer = JSON.stringify({...(nav.data&&!nav.data.isDefault&&aliases?{navAliases:aliases}:{}),...(dash.data&&!dash.data.isDefault&&widgets?{widgets}:{})})
 const workspaceId = useCRM(s=>s.workspaceId)
 useEffect(()=>{
  const changes = JSON.parse(fromServer) as Record<string,unknown>
  if(!Object.keys(changes).length) return
  useCRM.setState(s=>{
   const current = s.db[s.workspaceId]
   // Only the unit's own local workspace: never write one unit's settings into another's.
   if(!current||s.workspaceId!=='live:'+unit) return s
   const previous = (current.extra.settings??{}) as Record<string,unknown>
   const settings = {...previous,...changes}
   return JSON.stringify(settings)===JSON.stringify(previous)?s:{db:{...s.db,[s.workspaceId]:{...current,extra:{...current.extra,settings}}}}
  })
 },[fromServer,unit,workspaceId])
}
