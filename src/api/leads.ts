'use client'
import {useQuery,useQueryClient} from '@tanstack/react-query'
import type {Lead,LeadInput} from '../crm'
import {api,keys,type Res} from './client'
import {UNASSIGNED,useUnitMembers} from './members'
import {useCursorPages,type Params} from './paging'
import {useLive} from './session'

export type ApiLead = Res<'leadList'>['items'][number]
type Pipelines = Res<'pipelineList'>
type Sources = Res<'leadSourceList'>
type Timeline = Res<'leadTimeline'>

const unitPath = (unitId:string) => `/v1/business-units/${unitId}`
/** Leads shown in pickers (related record, task links): the most recent page. Lists page on the server instead. */
const RECENT = 100
/** Table columns the API can sort by; the others are not sortable in live mode. */
export const LEAD_SORTS:Record<string,string> = {created:'createdAt',value:'value'}

/** An API lead in the shape the existing lead screens render. Demo-only scores have no backend yet and stay neutral. */
function toLead(a:ApiLead, sourceName:Map<string,string>, ownerName:(id:string|null)=>string):Lead{
 return {
  id:a.id, name:a.contact.name, company:a.title??'', email:a.contact.email??'', phone:a.contact.phone??'', noContact:a.contact.doNotDisturb||a.contact.consent==='refused',
  stage:a.stage.name, owner:ownerName(a.ownerUserId), source:(a.sourceId&&sourceName.get(a.sourceId))||'—',
  value:a.valuePaise/100, intent:0, risk:0, verified:false, created:a.createdAt, tags:a.tags,
  custom:a.nextAction?{'next-action':a.nextAction}:{}, activity:[],
 }
}

/** Stages, sources, members and recent leads of the selected business unit. Null in demo mode. */
export function useLiveLeads(){
 const live = useLive(), members = useUnitMembers()
 const org = live?.session.org.id??'', unit = live?.unit.id??''
 const enabled = Boolean(live)
 const pipelines = useQuery({queryKey:keys.pipelines(org,unit),enabled,queryFn:()=>api<Pipelines>('GET',`${unitPath(unit)}/pipelines`)})
 const sources = useQuery({queryKey:keys.sources(org,unit),enabled,queryFn:()=>api<Sources>('GET',`${unitPath(unit)}/lead-sources`)})
 const recent = useQuery({queryKey:[...keys.unit(org,unit),'leads','recent'],enabled,queryFn:()=>api<Res<'leadList'>>('GET',`${unitPath(unit)}/leads`,{query:{limit:RECENT}})})
 if(!live||!members) return null
 const pipeline = pipelines.data?.items.find(p=>p.isDefault)??pipelines.data?.items[0]
 const stages = pipeline?.stages.toSorted((a,b)=>a.position-b.position)??[]
 const sourceName = new Map((sources.data?.items??[]).map(s=>[s.id,s.name]))
 const map = (a:ApiLead) => toLead(a,sourceName,members.nameOf)
 const raw = recent.data?.items??[]
 return {
  live, members, toLead:map,
  byId: new Map(raw.map(a=>[a.id,a])),
  leads: raw.map(map),
  stages: stages.map(s=>s.name),
  stageId: (name:string) => stages.find(s=>s.name===name)?.id,
  sourceId: (name:string) => sources.data?.items.find(s=>s.name===name&&s.active)?.id??null,
  sourceNames: (sources.data?.items??[]).filter(s=>s.active).map(s=>s.name),
  ownerNames: [...members.names,UNASSIGNED],
  loading: pipelines.isPending||recent.isPending,
  error: pipelines.error??recent.error??sources.error,
 }
}
export type LiveLeads = NonNullable<ReturnType<typeof useLiveLeads>>
/** Leads the stage dialog and bulk actions work on, with the row versions their writes need. */
export type LeadPool = {leads:Lead[];byId:Map<string,ApiLead>}

type ListFilters = {query:string;stage:string;owner:string;source:string}

/** One page of the leads table, board or list: search, filters, sort and paging run on the server. */
export function useLeadPage(l:LiveLeads|null, f:ListFilters, sort:{id:string;desc:boolean}|undefined, limit:number){
 const live = useLive()
 const org = live?.session.org.id??'', unit = live?.unit.id??''
 const filters:Params = l?{
  q:f.query.trim()||undefined,
  sourceId:(f.source&&l.sourceId(f.source))||undefined,
  owner:(f.owner&&l.members.idOf(f.owner))||undefined,
 }:{}
 const field = sort&&LEAD_SORTS[sort.id]
 const params:Params = {...filters,stageId:(l&&f.stage&&l.stageId(f.stage))||undefined,sort:field?`${field}:${sort.desc?'desc':'asc'}`:undefined}
 const pages = useCursorPages<ApiLead>([...keys.unit(org,unit),'leads','page'],`${unitPath(unit)}/leads`,params,limit,Boolean(l))
 const counts = useQuery({queryKey:[...keys.leadCounts(org,unit),filters],enabled:Boolean(l),queryFn:()=>api<Res<'leadCounts'>>('GET',`${unitPath(unit)}/leads/counts`,{query:filters})})
 if(!l) return null
 const byStage = new Map((counts.data?.items??[]).map(c=>[c.stageId,c]))
 return {
  ...pages,
  leads: pages.items.map(l.toLead),
  byId: new Map(pages.items.map(a=>[a.id,a])),
  /** Count per stage name with the current search and filters (not the stage filter): the stage strip. */
  countOf: (stage:string) => byStage.get(l.stageId(stage)??'')?.count??0,
  total: (counts.data?.items??[]).reduce((n,c)=>n+c.count,0),
  /** Records that match the search and every filter, including the stage: the list footer. */
  matching: f.stage ? (byStage.get(l.stageId(f.stage)??'')?.count??0) : (counts.data?.items??[]).reduce((n,c)=>n+c.count,0),
 }
}

/** One lead by id (lead page, links from tasks and notifications), wherever it sits in the list. */
export function useLead(l:LiveLeads|null, id:string){
 const live = useLive()
 const q = useQuery({
  queryKey:[...(live?keys.unit(live.session.org.id,live.unit.id):['demo']),'leads','one',id],
  enabled:Boolean(l&&id),
  // include=tasks: the lead's open tasks arrive with it (lead page follow-ups), in the same transaction.
  queryFn:()=>api<Res<'leadGet'>>('GET',`${unitPath(live?.unit.id??'')}/leads/${id}`,{query:{include:'tasks'}}),
 })
 // undefined while loading; null when there is no such lead (or demo mode).
 if(l&&id&&q.isPending)return undefined
 return l&&q.data?{lead:l.toLead(q.data),raw:q.data,pool:{leads:[l.toLead(q.data)],byId:new Map([[q.data.id,q.data]])}}:null
}

/** Lead writes for live mode. Each refreshes the unit's queries afterwards; errors are ApiError (show `display`). */
export function useLeadActions(){
 const client = useQueryClient()
 const live = useLive()
 const refresh = () => live && client.invalidateQueries({queryKey:keys.unit(live.session.org.id,live.unit.id)})
 const base = () => {if(!live)throw new Error('Not signed in');return unitPath(live.unit.id)}
 const run = async <T,>(fn:()=>Promise<T>) => {try{return await fn()}finally{await refresh()}}
 return {
  create:(l:LiveLeads,v:LeadInput,tags:string[],allowDuplicate=false) => run(()=>api<Res<'leadCreate'>>('POST',`${base()}/leads`,{body:{
   contact:{name:v.name,...(v.email?{email:v.email}:{}),...(v.phone?{phone:v.phone}:{})},
   title:v.company||null, stageId:l.stageId(v.stage), sourceId:l.sourceId(v.source), valuePaise:Math.round(v.value*100), tags,
   ownerUserId:l.members.idOf(v.owner), ...(allowDuplicate?{allowDuplicate}:{}),
  }})),
  update:(a:ApiLead,l:LiveLeads,v:LeadInput,tags:string[]) => run(()=>api('PATCH',`${base()}/leads/${a.id}`,{ifMatch:a.rowVersion,body:{
   title:v.company||null, sourceId:l.sourceId(v.source), valuePaise:Math.round(v.value*100), tags,
   // An owner shown as 'Former member' stays as is unless the editor picked someone else.
   ownerUserId:v.owner===l.members.nameOf(a.ownerUserId)?a.ownerUserId:l.members.idOf(v.owner),
  }})),
  // One request each: the API changes every selected lead or none, writes the timeline and audit rows, and tells the new owner.
  assign:(_pool:LeadPool,ids:string[],ownerUserId:string|null) => run(()=>api<Res<'leadBulkAssign'>>('POST',`${base()}/leads/assign`,{body:{leadIds:ids,ownerUserId}})),
  remove:(ids:string[]) => run(()=>api<Res<'leadBulkDelete'>>('POST',`${base()}/leads/delete`,{body:{leadIds:ids}})),
  /** People of this unit with the same phone or email, for the new-lead form's duplicate warning. */
  duplicates:async(v:LeadInput) => (v.phone||v.email)?(await api<Res<'leadDuplicateCheck'>>('POST',`${base()}/leads/duplicate-check`,{body:{...(v.phone?{phone:v.phone}:{}),...(v.email?{email:v.email}:{})}})).items:[],
  move:(l:LiveLeads,pool:LeadPool,ids:string[],stage:string,outcome:string,nextAction:string,suggested:boolean,approved=false) => run(()=>Promise.all(ids.map(id=>
   api('POST',`${base()}/leads/${id}/stage`,{ifMatch:pool.byId.get(id)?.rowVersion,body:{stageId:l.stageId(stage),outcome,nextAction,mode:suggested?'suggested':'manual',...(approved?{approved}:{})}})))),
  /** Schedules a follow-up task for the lead (due date, owner defaults to the signed-in member). */
  followUp:(leadId:string,title:string,dueDate:string) => run(()=>api<Res<'taskCreate'>>('POST',`${base()}/tasks`,{body:{title,dueDate,type:'follow_up',leadId}})),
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
  queryFn:async()=>(await api<Timeline>('GET',`${unitPath(live?.unit.id??'')}/leads/${leadId}/timeline`,{query:{limit:100}})).items
   .map(e=>({id:e.id,text:e.type==='note'?`Note: ${e.body??e.subject??''}`:[e.subject,e.body].filter(Boolean).join(' · '),date:e.occurredAt})),
 })
}

/** A lead's open tasks (from `include=tasks`) in the shape the lead page lists them. */
export function leadTasks(raw:Res<'leadGet'>|undefined,ownerName:(id:string|null)=>string){
 const kinds:Record<string,string> = {task:'Task',follow_up:'Follow-up',appointment:'Appointment',callback:'Callback',site_visit:'Site visit'}
 return (raw?.tasks??[]).map(t=>({id:t.id,title:t.title,date:t.dueDate,owner:ownerName(t.ownerUserId),status:'Open',kind:kinds[t.type]??'Task'}))
}

/** The API download for the leads Export button: the selected leads, or the filters on screen. */
export function leadExportRequest(l:LiveLeads,f:ListFilters,selected:string[],unitId:string){
 const filters = {q:f.query.trim()||undefined,sourceId:(f.source&&l.sourceId(f.source))||undefined,owner:(f.owner&&l.members.idOf(f.owner))||undefined,stageId:(f.stage&&l.stageId(f.stage))||undefined}
 return {path:`${unitPath(unitId)}/leads/export`,query:selected.length?{ids:selected.slice(0,200).join(',')}:filters}
}
