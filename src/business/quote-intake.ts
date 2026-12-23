import type {LiveQuotes} from '../api/quotations'
import {linesOfText,pdfLines,pdfPagePhotos,pricesIn,type FoundPrice} from './price-pdf'

export const INTAKE_TYPES=['pdf','csv','txt','xlsx','docx','png','jpg','jpeg','webp']
export const INTAKE_BYTES=10*1024*1024
export interface Intake {name:string;text:string;prices:FoundPrice[];
 /** How the items were picked out, said to the member. */
 by:'table'|'assistant'}

/**
 * Any file as text and priced items. Tables and lists are read directly. Signed in, the server reads photos, scans, Word
 * and Excel, and the assistant picks out items a plain reading cannot; only prices written in the file are kept.
 */
export async function readIntake(file:File,live:LiveQuotes|null):Promise<Intake>{
 if(file.size>INTAKE_BYTES)throw Error('Use a file of at most 10 MB.')
 const type=file.name.split('.').pop()?.toLowerCase()??''
 if(!INTAKE_TYPES.includes(type))throw Error('Use a PDF, Excel, Word, CSV, text file or a photo.')
 const signIn=()=>Error('Photos, scans, Word and Excel need the AI reader. Sign in from the profile menu, or use a text PDF, CSV or text file.')
 let text='',lines
 if(type==='pdf'){
  lines=await pdfLines(file)
  text=lines.map(line=>line.map(c=>c.text).join('  ')).join('\n')
  if(!text.trim()){
   if(!live)throw signIn()
   const pages=[]
   for(const photo of await pdfPagePhotos(file))pages.push((await live.read(photo)).text)
   text=pages.join('\n');lines=undefined
  }
 }else if(type==='csv'||type==='txt')text=await file.text()
 else{
  if(!live)throw signIn()
  text=(await live.read(file)).text
 }
 if(!text.trim())throw Error('Nothing could be read from '+file.name+'.')
 const prices=pricesIn(lines??linesOfText(text))
 if(prices.length||!live?.setup?.assistantReady)return {name:file.name,text,prices,by:'table'}
 return {name:file.name,text,prices:await fromAssistant(file.name,text,live),by:'assistant'}
}

/** The assistant reads long text in parts; the server keeps only rates that are written in it. */
async function fromAssistant(name:string,text:string,live:LiveQuotes):Promise<FoundPrice[]>{
 const parts=text.match(/[\s\S]{1,12000}(?=\n|$)|[\s\S]{1,12000}/g)??[]
 const found=new Map<string,FoundPrice>()
 for(const part of parts.filter(p=>p.trim()).slice(0,6)){
  const {prices}=await live.learn([{name:name.slice(0,200),text:part}])
  for(const p of prices)found.set((p.name+'|'+p.unit).toLowerCase(),{name:p.name,category:p.category,unit:p.unit,cost:0,rate:p.ratePaise/100,tax:p.taxPercent})
 }
 return [...found.values()]
}
