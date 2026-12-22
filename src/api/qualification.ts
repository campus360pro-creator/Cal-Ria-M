'use client'
import {useQuery,useQueryClient} from '@tanstack/react-query'
import {api,keys,type Req,type Res} from './client'
import {useCursorPages} from './paging'
import {useLive} from './session'

export type QuestionSet = Res<'questionSetGet'>
export type LiveQuestion = QuestionSet['questions'][number]
export type QueueRow = Res<'qualificationQueue'>['items'][number]
export type QueueTab = 'all'|'unqualified'|'high_priority'|QualificationStatus
export type QualificationStatus = Req<'qualificationSave'>['status']

export const STATUS_LABELS:Record<QualificationStatus,string> = {qualified:'Qualified',follow_up_required:'Follow-up required',disqualified:'Disqualified',manual_review:'Manual review'}

/** Keys and paths of the signed-in unit's qualification data. Only used by screens rendered in live mode. */
function useUnit(){
 const live = useLive(), client = useQueryClient()
 const unitId = live?.unit.id??''
 const unitKey = keys.unit(live?.session.org.id??'',unitId)
 return {live,base:`/v1/business-units/${unitId}`,unitKey,refresh:()=>client.invalidateQueries({queryKey:unitKey})}
}

export function useQueue(tab:QueueTab,search:string){
 const {live,base,unitKey} = useUnit()
 return useCursorPages<QueueRow>([...unitKey,'qualification','queue'],`${base}/qualifications/queue`,{tab,q:search.trim()||undefined},25,Boolean(live))
}

/** A lead's questions and saved answers, and the save. */
export function useQualification(leadId:string){
 const {live,base,unitKey,refresh} = useUnit()
 const query = useQuery({queryKey:[...unitKey,'qualification','lead',leadId],enabled:Boolean(live&&leadId),queryFn:()=>api<Res<'qualificationGet'>>('GET',`${base}/leads/${leadId}/qualification`)})
 const save = async(body:Req<'qualificationSave'>) => {
  await api<Res<'qualificationSave'>>('PUT',`${base}/leads/${leadId}/qualification`,{body})
  await refresh()
 }
 return {...query,save}
}

/** The unit's question set and its save (needs settings manage). `segmentKey` previews another sub-industry's defaults. */
export function useQuestionSet(segmentKey:string,enabled:boolean){
 const {base,unitKey,refresh} = useUnit()
 const query = useQuery({queryKey:[...unitKey,'qualification','question-set',segmentKey],enabled,queryFn:()=>api<QuestionSet>('GET',`${base}/qualification/question-set`,{query:{segmentKey}})})
 const save = async(body:Req<'questionSetSave'>) => {
  await api<QuestionSet>('PUT',`${base}/qualification/question-set`,{body})
  await refresh()
 }
 return {...query,save}
}
