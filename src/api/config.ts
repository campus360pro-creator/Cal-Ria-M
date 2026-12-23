'use client'
import {useMutation,useQuery,useQueryClient,type QueryClient} from '@tanstack/react-query'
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
type Live = NonNullable<ReturnType<typeof useLive>>
type SettingKey = 'navigation'|'dashboard'|'data_model'|'communication_templates'
/** Saves one typed setting of the selected unit (the key is replaced as a whole). */
export const saveUnitSetting = (unitId:string,key:SettingKey,value:Record<string,unknown>) => api<Setting>('PUT',`${unitPath(unitId)}/settings/${key}`,{body:{value}})

/** The parts of the Settings screens that belong to the server (everything else stays a local draft). */
export type SyncPart = 'navigation'|'dashboard'|'data_model'|'templates'|'unit'
type SavedValue = {aliases?:Record<string,string>;modules?:string[];widgets?:string[];fields?:unknown[];fieldOrder?:string[];hiddenFields?:string[];templates?:unknown[]}
type Local = {fields:{id:string;label:string;type:string;required:boolean;options?:string[]}[];modules:string[];extra:{settings?:Record<string,unknown>}}

/**
 * Writes the named parts from the latest local state to the server, so they follow the business unit and not this browser.
 * Rejects with the server's error; the caller tells the user.
 */
export async function pushUnitSettings(live:Live, parts:SyncPart[], client:QueryClient){
 const s = useCRM.getState(), data = s.db[s.workspaceId] as unknown as Local
 const cfg = (data.extra.settings??{}) as {navAliases?:Record<string,string>;widgets?:string[];fieldOrder?:string[];hiddenFields?:string[];templates?:{id:string;name:string;channel:string;body:string}[];brandName?:string;timezone?:string;locale?:string}
 for(const part of parts){
  if(part==='navigation') await saveUnitSetting(live.unit.id,'navigation',{aliases:cfg.navAliases??{},modules:data.modules})
  if(part==='dashboard') await saveUnitSetting(live.unit.id,'dashboard',{widgets:cfg.widgets??[]})
  if(part==='data_model') await saveUnitSetting(live.unit.id,'data_model',{
   fields:data.fields.map(f=>({id:f.id,label:f.label,type:f.type,required:f.required,...(f.type==='select'&&f.options?{options:f.options}:{})})),
   fieldOrder:cfg.fieldOrder??[],hiddenFields:cfg.hiddenFields??[],
  })
  if(part==='templates') await saveUnitSetting(live.unit.id,'communication_templates',{templates:(cfg.templates??[]).map(t=>({id:t.id,name:t.name,channel:t.channel,body:t.body}))})
  if(part==='unit'){
   await api('PATCH',unitPath(live.unit.id),{ifMatch:live.unit.rowVersion,body:{displayName:(cfg.brandName||'').trim()||null,timezone:cfg.timezone,locale:cfg.locale}})
   await client.invalidateQueries({queryKey:keys.units(live.session.org.id)})
  }
 }
}

/**
 * Settings that live on the server for a signed-in workspace (menu names and switches, dashboard widgets, custom fields,
 * message templates, the unit's display name and regional format) are loaded into the local workspace the screens already
 * read, so every screen follows them. Mounted once, in the shell.
 */
export function useUnitSettingsSync(){
 const live = useLive()
 const org = live?.session.org.id??'', unit = live?.unit.id??''
 const useSetting = (key:SettingKey) => useQuery({queryKey:[...keys.unit(org,unit),'settings',key],enabled:Boolean(live),queryFn:()=>api<Setting>('GET',`${unitPath(unit)}/settings/${key}`)})
 const nav = useSetting('navigation'), dash = useSetting('dashboard'), model = useSetting('data_model'), templates = useSetting('communication_templates')
 const saved = (q:{data?:Setting}) => q.data&&!q.data.isDefault ? q.data.value as SavedValue : undefined
 const navigation = saved(nav), widgets = saved(dash)?.widgets, dataModel = saved(model), tpl = saved(templates)?.templates
 const unitInfo = live?.unit
 // One string stands for "what the server holds"; the effect runs when it changes.
 const fromServer = JSON.stringify({
  settings:{
   ...(navigation?.aliases?{navAliases:navigation.aliases}:{}),
   ...(widgets?{widgets}:{}),
   ...(dataModel?{fieldOrder:dataModel.fieldOrder,hiddenFields:dataModel.hiddenFields}:{}),
   ...(tpl?{templates:tpl}:{}),
   ...(unitInfo?{brandName:unitInfo.displayName??'',timezone:unitInfo.timezone,locale:unitInfo.locale}:{}),
  },
  ...(navigation?.modules?{modules:navigation.modules}:{}),
  ...(dataModel?{fields:dataModel.fields}:{}),
 })
 const workspaceId = useCRM(s=>s.workspaceId)
 useEffect(()=>{
  const changes = JSON.parse(fromServer) as {settings:Record<string,unknown>;modules?:string[];fields?:unknown[]}
  // Nothing from the server (demo, or a unit that never saved): do not touch the store. Every setState rewrites the
  // persisted copy, and doing that before it has been restored from storage would replace saved records with the seed.
  if(!Object.keys(changes.settings).length&&!changes.modules&&!changes.fields) return
  const apply = () => useCRM.setState(s=>{
   const current = s.db[s.workspaceId]
   // Only the unit's own local workspace: never write one unit's settings into another's.
   if(!current||s.workspaceId!=='live:'+unit) return s
   const previous = (current.extra.settings??{}) as Record<string,unknown>
   const next = {...current,...(changes.modules?{modules:changes.modules}:{}),...(changes.fields?{fields:changes.fields as typeof current.fields}:{}),extra:{...current.extra,settings:{...previous,...changes.settings}}}
   return JSON.stringify(next)===JSON.stringify(current)?s:{db:{...s.db,[s.workspaceId]:next}}
  })
  if(useCRM.persist.hasHydrated()){apply();return}
  return useCRM.persist.onFinishHydration(apply)
 },[fromServer,unit,workspaceId])
}
