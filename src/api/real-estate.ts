'use client'
import {useQuery,useQueryClient} from '@tanstack/react-query'
import {api,ApiError,keys,type Req,type Res} from './client'
import {allPages,useCursorPages,type Params} from './paging'
import {useLive} from './session'
import {downloadFromApi} from './shell'

export type PropertyProject = Res<'propertyProjectList'>['items'][number]
export type PropertyUnit = Res<'propertyUnitList'>['items'][number]
export type UnitHistory = Res<'propertyUnitHistory'>['items'][number]
export type ProjectBody = Req<'propertyProjectCreate'>
export type UnitBody = Omit<Req<'propertyUnitCreate'>,'projectId'>

/** Property projects and units of the selected unit, from the server. Null in demo mode. */
export function useLiveInventory(projectId:string, params:Params){
 const live = useLive(), client = useQueryClient()
 const org = live?.session.org.id??'', unit = live?.unit.id??''
 const base = `/v1/business-units/${unit}/real-estate`, key = [...keys.unit(org,unit),'real-estate']
 const projects = useCursorPages<PropertyProject>([...key,'projects'],`${base}/projects`,projectId?{}:params,12,Boolean(live&&!projectId))
 const units = useCursorPages<PropertyUnit>([...key,'units'],`${base}/units`,{...params,projectId},20,Boolean(live&&projectId))
 // The list has no single-project route, so the open project is found by walking the (bounded) list.
 const open = useQuery({queryKey:[...key,'project',projectId],enabled:Boolean(live&&projectId),queryFn:async()=>{
  const all = [...await allPages<PropertyProject>(`${base}/projects`,{}),...await allPages<PropertyProject>(`${base}/projects`,{status:'archived'})]
  return all.find(p=>p.id===projectId)??null
 }})
 if(!live) return null
 /** Refetch after every write, also a failed one, so a stale version is replaced. */
 const run = async <T,>(fn:()=>Promise<T>) => {try{return await fn()}finally{await client.invalidateQueries({queryKey:key})}}
 return {
  projects, units, project:open.data, projectLoading:open.isPending, projectError:open.error,
  saveProject:(body:ProjectBody, current?:PropertyProject) => run(()=>current
   ?api<PropertyProject>('PATCH',`${base}/projects/${current.id}`,{ifMatch:current.rowVersion,body})
   :api<PropertyProject>('POST',`${base}/projects`,{body})),
  setArchived:(p:PropertyProject, archived:boolean) => run(()=>api<PropertyProject>('PATCH',`${base}/projects/${p.id}`,{ifMatch:p.rowVersion,body:{status:archived?'archived':'active'}})),
  saveUnit:(body:Partial<UnitBody>, current?:PropertyUnit) => run(()=>current
   ?api<PropertyUnit>('PATCH',`${base}/units/${current.id}`,{ifMatch:current.rowVersion,body})
   :api<PropertyUnit>('POST',`${base}/units`,{body:{...body,projectId}})),
  archiveUnit:(u:PropertyUnit) => run(()=>u.archived?api('POST',`${base}/units/${u.id}/restore`):api('DELETE',`${base}/units/${u.id}`)),
  importUnits:(rows:UnitBody[]) => run(()=>api<{imported:number}>('POST',`${base}/projects/${projectId}/units/import`,{body:{units:rows}})),
  history:(id:string) => api<{items:UnitHistory[]}>('GET',`${base}/units/${id}/history`),
  allUnits:() => allPages<PropertyUnit>(`${base}/units`,{...params,projectId},10000),
  exportUnits:() => downloadFromApi(`${base}/units/export`),
 }
}
export type LiveInventoryApi = NonNullable<ReturnType<typeof useLiveInventory>>

export type Requirements = NonNullable<Res<'buyerRequirementsGet'>['requirements']>
export type RequirementsBody = Req<'buyerRequirementsSave'>
export type PropertyMatch = Res<'propertyMatches'>['items'][number]
export type SiteVisit = Res<'siteVisitList'>['items'][number]
export type VisitBody = Req<'siteVisitCreate'>
type Lead = Res<'leadList'>['items'][number]

/** Buyers (the unit's leads), their requirements and matches, and site visits. Null in demo mode. */
export function useLiveSales(leadId:string, search=''){
 const live = useLive(), client = useQueryClient()
 const org = live?.session.org.id??'', unit = live?.unit.id??''
 const root = `/v1/business-units/${unit}`, base = `${root}/real-estate`, key = [...keys.unit(org,unit),'real-estate']
 const enabled = Boolean(live), forLead = enabled&&Boolean(leadId)
 const leads = useQuery({queryKey:[...key,'buyers',search],enabled,queryFn:()=>api<{items:Lead[]}>('GET',`${root}/leads`,{query:{q:search||undefined,limit:50}})})
 const lead = useQuery({queryKey:[...key,'buyer',leadId],enabled:forLead,retry:false,queryFn:()=>api<Lead>('GET',`${root}/leads/${leadId}`)})
 const requirements = useQuery({queryKey:[...key,'requirements',leadId],enabled:forLead,retry:false,queryFn:()=>api<Res<'buyerRequirementsGet'>>('GET',`${base}/leads/${leadId}/requirements`)})
 const matches = useQuery({queryKey:[...key,'matches',leadId],enabled:forLead,retry:false,queryFn:()=>api<Res<'propertyMatches'>>('GET',`${base}/leads/${leadId}/matches`)})
 const visits = useCursorPages<SiteVisit>([...key,'visits'],`${base}/visits`,{leadId:leadId||undefined},20,enabled)
 if(!live) return null
 const run = async <T,>(fn:()=>Promise<T>) => {try{return await fn()}finally{await client.invalidateQueries({queryKey:keys.unit(org,unit)})}}
 return {
  leads, lead, requirements, matches, visits,
  createEnquiry:(body:Record<string,unknown>) => run(()=>api<Lead>('POST',`${root}/leads`,{body})),
  saveRequirements:(body:RequirementsBody) => run(()=>api('PUT',`${base}/leads/${leadId}/requirements`,{body})),
  shortlist:(propertyUnitId:string, add:boolean) => run(()=>api(add?'PUT':'DELETE',`${base}/leads/${leadId}/shortlist/${propertyUnitId}`)),
  createVisit:(body:VisitBody) => run(()=>api<Res<'siteVisitCreate'>>('POST',`${base}/visits`,{body})),
  offerTimes:(visitId:string, slots:VisitBody['slots']) => run(()=>api<Res<'siteVisitOffer'>>('POST',`${base}/visits/${visitId}/offer`,{body:{slots}})),
  confirmVisit:(visitId:string, slotId:string) => run(()=>api<SiteVisit>('POST',`${base}/visits/${visitId}/confirm`,{body:{slotId}})),
  closeVisit:(visitId:string, outcome:'completed'|'no_show'|'cancelled', feedback:string, followUpOn?:string) => run(()=>api<SiteVisit>('POST',`${base}/visits/${visitId}/close`,{body:{outcome,feedback:feedback||null,followUpOn:followUpOn||undefined}})),
 }
}
export type LiveSales = NonNullable<ReturnType<typeof useLiveSales>>

export type Agent = Res<'agentList'>['items'][number]
export type Reservation = Res<'reservationList'>['items'][number]
export type MoneyRules = Res<'realEstateRulesGet'>
export type ScheduleBody = Req<'reservationSchedule'>['schedule']
export type PaymentBody = Req<'reservationPay'>
export type RefundBody = Req<'reservationRefund'>
export type DecisionBody = Req<'reservationDecideCancel'>

/** Holds the unit of an accepted cost sheet, from the quotation screen. */
export function useReserve(){
 const live = useLive(), client = useQueryClient()
 return async(quoteId:string)=>{
  if(!live) throw Error('Sign in to reserve a unit.')
  try{await api('POST',`/v1/business-units/${live.unit.id}/real-estate/reservations`,{body:{quoteId}})}
  catch(e){throw Error(e instanceof ApiError?e.display:'The unit could not be reserved. Try again.')}
  finally{await client.invalidateQueries({queryKey:keys.unit(live.session.org.id,live.unit.id)})}
 }
}

/** Reservations and bookings, agents and the money rules of the signed-in Real estate unit. Null in demo mode. */
export function useLiveDeals(status=''){
 const live = useLive(), client = useQueryClient()
 const org = live?.session.org.id??'', unit = live?.unit.id??''
 const base = `/v1/business-units/${unit}/real-estate`, key = [...keys.unit(org,unit),'real-estate']
 const enabled = Boolean(live)
 const rules = useQuery({queryKey:[...key,'rules'],enabled,retry:false,queryFn:()=>api<MoneyRules>('GET',`${base}/rules`)})
 const agents = useQuery({queryKey:[...key,'agents'],enabled,retry:false,queryFn:()=>api<Res<'agentList'>>('GET',`${base}/agents`)})
 const reservations = useCursorPages<Reservation>([...key,'reservations'],`${base}/reservations`,{status:status||undefined},20,enabled)
 const transfers = useQuery({queryKey:[...key,'transfers'],enabled,retry:false,queryFn:()=>api<Res<'transferList'>>('GET',`${base}/payment-transfers`)})
 if(!live) return null
 const run = async <T,>(fn:()=>Promise<T>) => {try{return await fn()}finally{await client.invalidateQueries({queryKey:keys.unit(org,unit)})}}
 const act = (r:Reservation, path:string, body?:unknown, method:'POST'|'PUT'='POST') => run(()=>api<Reservation>(method,`${base}/reservations/${r.id}/${path}`,{ifMatch:r.rowVersion,body}))
 return {
  rules, agents, reservations,
  saveRules:(body:Req<'realEstateRulesSave'>) => run(()=>api<MoneyRules>('PUT',`${base}/rules`,{body})),
  saveAgent:(userId:string, body:Req<'agentSave'>) => run(()=>api('PUT',`${base}/agents/${userId}`,{body})),
  reassign:(userId:string, toUserId:string) => run(()=>api<Res<'agentReassign'>>('POST',`${base}/agents/${userId}/reassign`,{body:{toUserId}})),
  transfers,
  requestTransfer:(reservationId:string, body:Req<'transferRequest'>) => run(()=>api<PaymentTransfer>('POST',`${base}/reservations/${reservationId}/transfers`,{body})),
  decideTransfer:(transferId:string, body:Req<'transferDecide'>) => run(()=>api<PaymentTransfer>('POST',`${base}/payment-transfers/${transferId}/decision`,{body})),
  reservationsOf:(leadId:string) => allPages<Reservation>(`${base}/reservations`,{leadId},1000),
  paymentsOf:(reservationId:string) => api<Res<'receiptPaymentList'>>('GET',`${base}/reservations/${reservationId}/payments`),
  receipt:(reservationId:string, paymentId:string) => api<Receipt>('GET',`${base}/reservations/${reservationId}/payments/${paymentId}/receipt`),
  addCommission:(reservationId:string, body:Req<'commissionAdd'>) => run(()=>api<Commission>('POST',`${base}/reservations/${reservationId}/commissions`,{body})),
  reserve:(quoteId:string) => run(()=>api<Reservation>('POST',`${base}/reservations`,{body:{quoteId}})),
  pay:(r:Reservation, body:PaymentBody) => act(r,'payments',body),
  schedule:(r:Reservation, schedule:ScheduleBody) => act(r,'schedule',{schedule},'PUT'),
  confirm:(r:Reservation) => act(r,'confirm'),
  close:(r:Reservation) => act(r,'close'),
  extend:(r:Reservation) => act(r,'extend'),
  cancel:(r:Reservation) => act(r,'cancel'),
  requestCancel:(r:Reservation, reason:string) => act(r,'cancellation',{reason}),
  decide:(r:Reservation, body:DecisionBody) => act(r,'cancellation/decision',body),
  refund:(r:Reservation, body:RefundBody) => act(r,'refund',body),
 }
}
export type PaymentTransfer = Res<'transferList'>['items'][number]
export type Receipt = Res<'receiptGet'>
export type LiveDeals = NonNullable<ReturnType<typeof useLiveDeals>>

export type BookingFile = Res<'bookingFileGet'>
export type Milestone = Res<'milestoneList'>['items'][number]

/** The booking file of one reservation; every change sends the version read and returns the file. */
export function useBookingFile(reservationId:string){
 const live = useLive(), client = useQueryClient()
 const org = live?.session.org.id??'', unit = live?.unit.id??''
 const base = `/v1/business-units/${unit}/real-estate/reservations/${reservationId}`
 const key = [...keys.unit(org,unit),'real-estate','file',reservationId]
 const file = useQuery({queryKey:key,enabled:Boolean(live),retry:false,queryFn:()=>api<BookingFile>('GET',`${base}/file`)})
 const reservation = useQuery({queryKey:[...key,'reservation'],enabled:Boolean(live),retry:false,queryFn:async()=>(await allPages<Reservation>(`/v1/business-units/${unit}/real-estate/reservations`,{},1000)).find(r=>r.id===reservationId)??null})
 if(!live) return null
 const send = async(method:'POST'|'PUT'|'PATCH', tail:string, body?:unknown) => {
  try{return await api<BookingFile>(method,`${base}/file/${tail}`,{ifMatch:file.data!.rowVersion,body})}
  finally{await client.invalidateQueries({queryKey:keys.unit(org,unit)})}
 }
 return {
  file, reservation, send,
  download:(documentId:string) => api<Res<'bookingDocumentContent'>>('GET',`${base}/file/documents/${documentId}`),
 }
}
export type BookingFileApi = NonNullable<ReturnType<typeof useBookingFile>>

/** Construction milestones of a project. */
export function useMilestones(projectId:string){
 const live = useLive(), client = useQueryClient()
 const org = live?.session.org.id??'', unit = live?.unit.id??''
 const base = `/v1/business-units/${unit}/real-estate`
 const list = useQuery({queryKey:[...keys.unit(org,unit),'real-estate','milestones',projectId],enabled:Boolean(live)&&Boolean(projectId),retry:false,queryFn:()=>api<Res<'milestoneList'>>('GET',`${base}/projects/${projectId}/milestones`)})
 const run = async <T,>(fn:()=>Promise<T>) => {try{return await fn()}finally{await client.invalidateQueries({queryKey:keys.unit(org,unit)})}}
 return {
  list,
  add:(name:string, plannedOn:string) => run(()=>api<Milestone>('POST',`${base}/projects/${projectId}/milestones`,{body:{name,plannedOn:plannedOn||null}})),
  update:(id:string, body:Req<'milestoneUpdate'>) => run(()=>api<Milestone>('PATCH',`${base}/milestones/${id}`,{body})),
  complete:(id:string, completedOn:string) => run(()=>api<Milestone>('POST',`${base}/milestones/${id}/complete`,{body:{completedOn}})),
 }
}

export type Commission = Res<'commissionList'>['items'][number]
export type EstateOverview = Res<'realEstateOverview'>

/** Home figures, commissions and the reminder history, all read from the server. */
export function useEstateReports(want:{overview?:boolean;team?:boolean;manages?:boolean}){
 const live = useLive(), client = useQueryClient()
 const org = live?.session.org.id??'', unit = live?.unit.id??''
 const base = `/v1/business-units/${unit}/real-estate`
 const key = [...keys.unit(org,unit),'real-estate']
 const overview = useQuery({queryKey:[...key,'overview'],enabled:Boolean(live)&&Boolean(want.overview),retry:false,queryFn:()=>api<EstateOverview>('GET',`${base}/overview`)})
 const commissions = useQuery({queryKey:[...key,'commissions'],enabled:Boolean(live)&&Boolean(want.team),retry:false,queryFn:()=>api<Res<'commissionList'>>('GET',`${base}/commissions`)})
 const reminders = useQuery({queryKey:[...key,'reminders'],enabled:Boolean(live)&&Boolean(want.team&&want.manages),retry:false,queryFn:()=>api<Res<'reminderList'>>('GET',`${base}/reminders`)})
 const run = async <T,>(fn:()=>Promise<T>) => {try{return await fn()}finally{await client.invalidateQueries({queryKey:keys.unit(org,unit)})}}
 return {
  overview, commissions, reminders,
  approve:(id:string) => run(()=>api<Commission>('POST',`${base}/commissions/${id}/approve`)),
  pay:(id:string, body:Req<'commissionPay'>) => run(()=>api<Commission>('POST',`${base}/commissions/${id}/pay`,{body})),
  remind:() => run(()=>api<Res<'reminderRun'>>('POST',`${base}/reminders/run`)),
 }
}

export type EstateReport = Res<'realEstateReport'>
/** Activity for a date range, and records whose status disagrees with their reservations (managers only). */
export function usePropertyReport(range:{from:string;to:string;projectId:string}, manages:boolean){
 const live = useLive()
 const org = live?.session.org.id??'', unit = live?.unit.id??''
 const base = `/v1/business-units/${unit}/real-estate`, key = [...keys.unit(org,unit),'real-estate']
 const report = useQuery({queryKey:[...key,'report',range],enabled:Boolean(live)&&range.from<=range.to,retry:false,queryFn:()=>api<EstateReport>('GET',`${base}/reports`,{query:{...range,projectId:range.projectId||undefined}})})
 const checks = useQuery({queryKey:[...key,'data-checks'],enabled:Boolean(live)&&manages,retry:false,queryFn:()=>api<Res<'realEstateDataChecks'>>('GET',`${base}/data-checks`)})
 const projects = useQuery({queryKey:[...key,'report-projects'],enabled:Boolean(live),retry:false,queryFn:()=>allPages<PropertyProject>(`${base}/projects`,{})})
 return live?{report,checks,projects}:null
}
