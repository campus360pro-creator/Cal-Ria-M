'use client'
import {useQuery,useQueryClient} from '@tanstack/react-query'
import {api,ApiError,keys,type Req,type Res} from './client'
import {allPages} from './paging'
import {smallPhoto,PHOTO} from './quotations'
import {useLive} from './session'
import {asBase64} from './stored-files'

export type VoiceSetup = Res<'voiceSetup'>
export type VoiceProfile = VoiceSetup['profile']
export type VoiceLanguage = VoiceProfile['startLanguage']
export type VoiceKnowledge = Res<'voiceKnowledgeList'>['items'][number]
export type KnowledgeInput = Req<'voiceKnowledgeCreate'>
export type TestCall = Res<'voiceTestCallList'>['items'][number]
export type CallAddress = Res<'voiceTestCallConnect'>
export type TestCallResult = Req<'voiceTestCallFinish'>

const LEVELS = ['none','view','edit','manage']

/** iPhone photos. Most browsers cannot open them, so they are turned into JPG here, before they are sent. */
const HEIC=/\.(heic|heif)$/i
async function asJpeg(file:File){
 try{
  const {heicTo}=await import('heic-to')
  const jpeg=await heicTo({blob:file,type:'image/jpeg',quality:0.9})
  return new File([jpeg],file.name.replace(HEIC,'.jpg'),{type:'image/jpeg'})
 }catch{throw Error('This iPhone photo could not be opened. Save it as JPG and try again.')}
}

/** The unit's saved calls, newest first, for screens that only count them. Null in demo mode. */
export function useCallLog(){
 const live=useLive()
 const level=live?.session.permissions.voice??'none'
 const calls=useQuery({queryKey:[...keys.unit(live?.session.org.id??'',live?.unit.id??''),'voice','calls'],enabled:Boolean(live)&&LEVELS.indexOf(level)>=LEVELS.indexOf('view'),queryFn:()=>api<Res<'voiceTestCallList'>>('GET',`/v1/business-units/${live!.unit.id}/voice/test-calls`,{query:{limit:50}}),refetchOnMount:'always'})
 return live?calls.data?.items??[]:null
}

/** The calling agent of the signed-in business unit. Null in demo mode. */
export function useVoice(){
 const live = useLive(), client = useQueryClient()
 const unitId = live?.unit.id??'', base = `/v1/business-units/${unitId}`, voice = `${base}/voice`
 const key = [...keys.unit(live?.session.org.id??'',unitId),'voice']
 const can = (module:'voice'|'settings',level:string) => LEVELS.indexOf(live?.session.permissions[module]??'none')>=LEVELS.indexOf(level)
 const enabled = Boolean(live)&&can('voice','view')
 const setup = useQuery({queryKey:[...key,'setup'],enabled,queryFn:()=>api<VoiceSetup>('GET',`${voice}/setup`)})
 const knowledge = useQuery({queryKey:[...key,'knowledge'],enabled,queryFn:()=>allPages<VoiceKnowledge>(`${voice}/knowledge`,{},500)})
 const calls = useQuery({queryKey:[...key,'calls'],enabled,queryFn:()=>api<Res<'voiceTestCallList'>>('GET',`${voice}/test-calls`,{query:{limit:50}})})
 if(!live) return null
 const run = async<T,>(work:Promise<T>) => {try{return await work}finally{await client.invalidateQueries({queryKey:key})}}
 return {
  unitName:live.unit.name,userId:live.session.user.id,
  canView:can('voice','view'),canEdit:can('voice','edit'),canManage:can('voice','manage'),canSetUp:can('settings','manage'),
  setup:setup.data,knowledge:knowledge.data??[],calls:calls.data?.items??[],
  loading:setup.isPending||knowledge.isPending||calls.isPending,error:setup.error??knowledge.error??calls.error,
  saveProfile:(profile:VoiceProfile) => run(api('PUT',`${base}/settings/voice_profile`,{body:{value:profile}})),
  /** Text of a file or photo, for a person to check before it is saved. */
  read:async(picked:File) => {
   const file=HEIC.test(picked.name)?await asJpeg(picked):picked
   const photo = PHOTO.test(file.name)
   return api<Res<'voiceKnowledgeRead'>>('POST',`${voice}/knowledge/read`,{body:{fileName:photo?file.name.replace(PHOTO,'.jpg'):file.name,data:await asBase64(photo?await smallPhoto(file):file)}})
  },
  /** What the unit's own records say it sells, for a person to check before it is saved. */
  generateKnowledge:() => api<Res<'voiceKnowledgeGenerate'>>('POST',`${voice}/knowledge/generate`),
  addKnowledge:(body:KnowledgeInput) => run(api<VoiceKnowledge>('POST',`${voice}/knowledge`,{body})),
  updateKnowledge:(k:VoiceKnowledge,body:KnowledgeInput) => run(api<VoiceKnowledge>('PUT',`${voice}/knowledge/${k.id}`,{ifMatch:k.rowVersion,body})),
  removeKnowledge:(id:string) => run(api('DELETE',`${voice}/knowledge/${id}`)),
  startCall:(language:VoiceLanguage,leadId?:string) => api<Res<'voiceTestCallStart'>>('POST',`${voice}/test-calls`,{body:{language,leadId}}),
  /** Where this one call connects to; works once. */
  checkPhone:(callId:string,number:string) => api<Res<'voiceTestCallPhone'>>('POST',`${voice}/test-calls/${callId}/phone`,{body:{number}}),
  connectCall:(callId:string) => api<CallAddress>('POST',`${voice}/test-calls/${callId}/connect`),
  finishCall:(callId:string,body:TestCallResult) => run(api<TestCall>('POST',`${voice}/test-calls/${callId}/finish`,{body})),
  /** Both voices of a saved call; only ever sent for a caller who agreed to be recorded. */
  saveRecording:async(callId:string,audio:Blob) => {
   await api('PUT',`${voice}/test-calls/${callId}/recording`,{body:{consent:true,data:await asBase64(audio)}})
   await client.invalidateQueries({queryKey:[...key,'recording',callId]})
  },
  removeRecording:async(callId:string) => {
   await api('DELETE',`${voice}/test-calls/${callId}/recording`)
   client.setQueryData([...key,'recording',callId],null)
  },
  reviewCall:(callId:string) => run(api<TestCall>('POST',`${voice}/test-calls/${callId}/review`)),
 }
}
export type Voice = NonNullable<ReturnType<typeof useVoice>>

/** A saved call's audio as a data URL; null when none was saved. */
export function useRecording(callId:string){
 const live = useLive()
 const org = live?.session.org.id??'', unit = live?.unit.id??''
 return useQuery({
  queryKey:[...keys.unit(org,unit),'voice','recording',callId],enabled:Boolean(live),staleTime:Infinity,gcTime:5*60_000,
  queryFn:async() => {
   try{
    const r = await api<Res<'voiceTestCallRecording'>>('GET',`/v1/business-units/${unit}/voice/test-calls/${callId}/recording`)
    return `data:${r.mediaType};base64,${r.data}`
   }catch(e){
    if(e instanceof ApiError&&e.status===404) return null
    throw e
   }
  },
 })
}
