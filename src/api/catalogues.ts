'use client'
import {useQuery,useQueryClient} from '@tanstack/react-query'
import {api,keys,type Req,type Res} from './client'
import {allPages} from './paging'
import {useLive} from './session'
import {asBase64} from './stored-files'

export type Catalogue = Res<'catalogueList'>['items'][number]
export type CatalogueVersion = Catalogue['versions'][number]
export type CatalogueRow = Res<'catalogueItemList'>['items'][number]
export type CatalogueAction = Req<'catalogueAction'>['action']
/** While a background job reads a file, its status is asked for again this often. */
const POLL_MS = 3000
const isWaiting = (v:CatalogueVersion) => v.status==='queued'||v.status==='reading'

/** Supplier price lists of the signed-in business unit. Null in demo mode. */
export function useCatalogues(){
 const live = useLive(), client = useQueryClient()
 const unitId = live?.unit.id??'', base = `/v1/business-units/${unitId}`
 const unitKey = keys.unit(live?.session.org.id??'',unitId)
 const list = useQuery({
  queryKey:[...unitKey,'catalogues'],enabled:Boolean(live),queryFn:()=>allPages<Catalogue>(`${base}/catalogues`,{},500),
  refetchInterval:q=>q.state.data?.some(c=>c.versions.some(isWaiting))?POLL_MS:false,
 })
 if(!live) return null
 const run = async<T,>(work:Promise<T>) => {try{return await work}finally{await client.invalidateQueries({queryKey:unitKey})}}
 const version = (v:CatalogueVersion) => `${base}/catalogue-versions/${v.id}`
 return {
  catalogues:list.data??[],loading:list.isPending,error:list.error,
  upload:async(file:File,brand:string,name:string) => run(api<Res<'catalogueUpload'>>('POST',`${base}/catalogues`,{body:{fileName:file.name,data:await asBase64(file),brand,name}})),
  update:(v:CatalogueVersion,body:Req<'catalogueVersionUpdate'>) => run(api<Res<'catalogueVersionUpdate'>>('PUT',version(v),{ifMatch:v.rowVersion,body})),
  act:(v:CatalogueVersion,action:CatalogueAction) => run(api<Res<'catalogueAction'>>('POST',`${version(v)}/actions`,{ifMatch:v.rowVersion,body:{action}})),
  updateRow:(v:CatalogueVersion,row:CatalogueRow,body:Req<'catalogueItemUpdate'>) => run(api<Res<'catalogueItemUpdate'>>('PUT',`${version(v)}/items/${row.id}`,{ifMatch:row.rowVersion,body})),
 }
}
export type Catalogues = NonNullable<ReturnType<typeof useCatalogues>>

/** Rows of a version, a page at a time. */
export function useCatalogueRows(versionId:string,filter:{attention:boolean;q:string;cursor:string|null}){
 const live = useLive(), unitId = live?.unit.id??''
 return useQuery({
  queryKey:[...keys.unit(live?.session.org.id??'',unitId),'catalogues','rows',versionId,filter],enabled:Boolean(live),placeholderData:old=>old,
  queryFn:()=>api<Res<'catalogueItemList'>>('GET',`/v1/business-units/${unitId}/catalogue-versions/${versionId}/items`,{query:{limit:50,q:filter.q,attention:filter.attention?'true':undefined,cursor:filter.cursor}}),
 })
}

/** Opens the supplier's original file, at the printed page when it is a PDF. */
export function useOpenSource(){
 const live = useLive()
 return async(fileId:string,page:number) => {
  // Opened before the download so the browser does not take it for a pop-up.
  const tab = window.open('','_blank')
  try{
   const f = await api<Res<'fileGet'>>('GET',`/v1/business-units/${live?.unit.id}/files/${fileId}`)
   const url = URL.createObjectURL(new Blob([Uint8Array.from(atob(f.data),c=>c.charCodeAt(0))],{type:f.mediaType}))
   if(tab) tab.location.href = f.mediaType==='application/pdf'?`${url}#page=${page}`:url
   window.setTimeout(()=>URL.revokeObjectURL(url),60_000)
  }catch(e){tab?.close();throw e}
 }
}
