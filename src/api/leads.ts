'use client'
import {useQuery,useQueryClient} from '@tanstack/react-query'
import type {Lead,LeadInput} from '../crm'
import {api,keys,type Res} from './client'
import {useLive} from './session'

export type ApiLead = Res<'leadList'>['items'][number]
type Pipelines = Res<'pipelineList'>
type Sources = Res<'leadSourceList'>
type Timeline = Res<'leadTimeline'>

const unitPath = (unitId:string) => `/v1/business-units/${unitId}`
// shortcut: loads up to 500 leads and lets the existing table filter and sort them in the browser; move filters,
// sort and paging to the API (CRM-0207 remainder) before a unit holds more leads than that.
const MAX_LEADS = 500

async function allLeads(unitId:string):Promise<ApiLead[]>{
 const items:ApiLead[] = []
 let cursor:string|null = null
 do{
  const page:Res<'leadList'> = await api<Res<'leadList'>>('GET',`${unitPath(unitId)}/leads`,{query:{limit:100,cursor}})
  items.push(...page.items)
  cursor = page.nextCursor
 }while(cursor&&items.length<MAX_LEADS)
 return items
}

/** An API lead in the shape the existing lead screens render. Demo-only scores have no backend yet and stay neutral. */
function toLead(a:ApiLead, sourceName:Map<string,string>, ownerName:(id:string|null)=>string):Lead{
 return {
  id:a.id, name:a.contact.name, company:a.title??'', email:a.contact.email??'', phone:a.contact.phone??'',
  stage:a.stage.name, owner:ownerName(a.ownerUserId), source:(a.sourceId&&sourceName.get(a.sourceId))||'—',
  value:a.valuePaise/100, intent:0, risk:0, verified:false, created:a.createdAt, tags:a.tags,
  custom:a.nextAction?{'next-action':a.nextAction}:{}, activity:[],
 }
}

/** Leads, stages and sources of the selected business unit. Null in demo mode. */
export function useLiveLeads(){
 const live = useLive()
 const org = live?.session.org.id??'', unit = live?.unit.id??''
 const enabled = Boolean(live)
 const pipelines = useQuery({queryKey:keys.pipelines(org,unit),enabled,queryFn:()=>api<Pipelines>('GET',`${unitPath(unit)}/pipelines`)})
 const sources = useQuery({queryKey:keys.sources(org,unit),enabled,queryFn:()=>api<Sources>('GET',`${unitPath(unit)}/lead-sources`)})
 const leads = useQuery({queryKey:keys.leads(org,unit),enabled,queryFn:()=>allLeads(unit)})
 if(!live) return null
 const pipeline = pipelines.data?.items.find(p=>p.isDefault)??pipelines.data?.items[0]
 const stages = pipeline?.stages.toSorted((a,b)=>a.position-b.position)??[]
 const sourceName = new Map((sources.data?.items??[]).map(s=>[s.id,s.name]))
 const me = live.session.user
 const ownerName = (id:string|null) => !id?'Unassigned':id===me.id?me.name:'Team member'
 const raw = leads.data??[]
 return {
  live, raw,
  byId: new Map(raw.map(a=>[a.id,a])),
  leads: raw.map(a=>toLead(a,sourceName,ownerName)),
  stages: stages.map(s=>s.name),
  stageId: (name:string) => stages.find(s=>s.name===name)?.id,
  sourceId: (name:string) => sources.data?.items.find(s=>s.name===name&&s.active)?.id??null,
  sourceNames: (sources.data?.items??[]).filter(s=>s.active).map(s=>s.name),
  loading: pipelines.isPending||leads.isPending,
  error: pipelines.error??leads.error??sources.error,
 }
}
export type LiveLeads = NonNullable<ReturnType<typeof useLiveLeads>>

/** Lead writes for live mode. Each refreshes the unit's lead queries afterwards; errors are ApiError (show `display`). */
export function useLeadActions(){
 const client = useQueryClient()
 const live = useLive()
 const refresh = () => live && client.invalidateQueries({queryKey:keys.unit(live.session.org.id,live.unit.id)})
 const base = () => {if(!live)throw new Error('Not signed in');return unitPath(live.unit.id)}
 const run = async <T,>(fn:()=>Promise<T>) => {try{return await fn()}finally{await refresh()}}
 return {
  create:(l:LiveLeads,v:LeadInput,tags:string[]) => run(()=>api<Res<'leadCreate'>>('POST',`${base()}/leads`,{body:{
   contact:{name:v.name,...(v.email?{email:v.email}:{}),...(v.phone?{phone:v.phone}:{})},
   title:v.company||null, stageId:l.stageId(v.stage), sourceId:l.sourceId(v.source), valuePaise:Math.round(v.value*100), tags,
  }})),
  update:(a:ApiLead,l:LiveLeads,v:LeadInput,tags:string[]) => run(()=>api('PATCH',`${base()}/leads/${a.id}`,{ifMatch:a.rowVersion,body:{
   title:v.company||null, sourceId:l.sourceId(v.source), valuePaise:Math.round(v.value*100), tags,
  }})),
  remove:(ids:string[]) => run(()=>Promise.all(ids.map(id=>api('DELETE',`${base()}/leads/${id}`)))),
  move:(l:LiveLeads,ids:string[],stage:string,outcome:string,nextAction:string,suggested:boolean) => run(()=>Promise.all(ids.map(id=>
   api('POST',`${base()}/leads/${id}/stage`,{ifMatch:l.byId.get(id)?.rowVersion,body:{stageId:l.stageId(stage),outcome,nextAction,mode:suggested?'suggested':'manual'}})))),
  note:(id:string,body:string) => run(()=>api('POST',`${base()}/leads/${id}/notes`,{body:{body}})),
  completeNext:(a:ApiLead) => run(()=>api('POST',`${base()}/leads/${a.id}/next-action/complete`,{ifMatch:a.rowVersion})),
 }
}

/** A lead's timeline as the lead page's activity list. */
export function useLeadTimeline(leadId:string){
 const live = useLive()
 return useQuery({
  queryKey:[...(live?keys.unit(live.session.org.id,live.unit.id):['demo']),'leads',leadId,'timeline'],
  enabled:Boolean(live&&leadId),
  queryFn:async()=>(await api<Timeline>('GET',`${unitPath(live!.unit.id)}/leads/${leadId}/timeline`,{query:{limit:100}})).items
   .map(e=>({id:e.id,text:e.type==='note'?`Note: ${e.body??e.subject??''}`:[e.subject,e.body].filter(Boolean).join(' · '),date:e.occurredAt})),
 })
}
