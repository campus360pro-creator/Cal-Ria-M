'use client'
import {QueryClient,useQuery} from '@tanstack/react-query'
import type {QuoteTemplate} from '../business/contracts'
import {api,type Res} from './client'
import {useLive} from './session'

type Stored = Res<'fileGet'>
export const asBase64 = (blob:Blob) => new Promise<string>((resolve,reject)=>{
 const reader = new FileReader()
 reader.onload = () => resolve(String(reader.result).split(',')[1]??'')
 reader.onerror = () => reject(Error('This file could not be opened.'))
 reader.readAsDataURL(blob)
})

/** Its own cache: the customer's page has no signed-in provider around it, and stored files never change, so saves need not refresh them. */
const images = new QueryClient()
export const forgetStoredImages = () => images.clear()

const imageQuery = (org:string,unit:string,id:string) => ({
 queryKey:['stored-image',org,unit,id],staleTime:Infinity,gcTime:30*60_000,
 queryFn:async()=>{const f = await api<Stored>('GET',`/v1/business-units/${unit}/files/${id}`);return `data:${f.mediaType};base64,${f.data}`},
})

/** A logo or watermark as a data URL; undefined while it loads and in the demo. */
export function useStoredImage(id?:string|null){
 const live = useLive()
 return useQuery({...imageQuery(live?.session.org.id??'',live?.unit.id??'',id??''),enabled:Boolean(live&&id)},images).data
}

/** The template with its images in it, for a file that is about to be made. */
export function useWithImages(){
 const live = useLive()
 return async(t:QuoteTemplate):Promise<QuoteTemplate> => {
  if(!live) return t
  const read = (id?:string|null) => id?images.fetchQuery(imageQuery(live.session.org.id,live.unit.id,id)):undefined
  const [logo,watermark] = await Promise.all([read(t.logoFileId),read(t.watermark?.fileId)])
  return {...t,logoData:logo??t.logoData,watermarkData:watermark}
 }
}
