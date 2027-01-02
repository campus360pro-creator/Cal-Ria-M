'use client'
import {useRef,useState} from 'react'
import {RiImageAddLine,RiAddLine,RiSparkling2Line,RiUploadCloud2Line} from '@remixicon/react'
import {Chip} from '@/components/base/badges/chip'
import {Button} from '@/components/base/buttons/button'
import {Input} from '@/components/base/input/input'
import {Switch} from '@/components/base/switch/switch'
import type {KnowledgeInput,Voice,VoiceKnowledge} from '../api/voice'
import {Empty,Feedback,Section,useFeedback} from './ui'
import {PropertyContext} from './voice-context'

const FILES='.pdf,.docx,.xlsx,.csv,.txt,.md,.png,.jpg,.jpeg,.webp,.heic,.heif',MAX_BYTES=10*1024*1024,PHOTOS='.png,.jpg,.jpeg,.webp,.heic,.heif',MAX_PHOTOS=8
/** The title of the source written from the business's own records. */
const FROM_DATA='From your business data'
const number=(n:number)=>n.toLocaleString('en-IN')
/** A source being written: a new one, an existing one, or the text just read from a file. */
export type KnowledgeDraft=KnowledgeInput&{source?:VoiceKnowledge;hint?:string}
export const blankKnowledge=(title=''):KnowledgeDraft=>({title,text:'',fileName:null,inUse:true})

/** What the calling agent may tell callers. */
export function KnowledgeTab({voice,draft,setDraft,notify}:{voice:Voice;draft:KnowledgeDraft|null;setDraft:(draft:KnowledgeDraft|null)=>void;notify:(text:string)=>void}){
 const feedback=useFeedback(),picker=useRef<HTMLInputElement>(null),camera=useRef<HTMLInputElement>(null),[reading,setReading]=useState('')
 const used=voice.setup?.knowledgeChars??0,limit=voice.setup?.knowledgeLimit??1
 const read=(file:File)=>feedback.run(async()=>{
  if(file.size>MAX_BYTES)throw Error('Use a file of at most 10 MB.')
  setReading(file.name)
  try{
   const r=await voice.read(file)
   const hint=[r.fromImage&&'This was read from a picture. Compare every price and number with the original.',r.truncated&&`Only the first ${number(limit)} characters fit. Split the rest into another source.`].filter(Boolean).join(' ')
   setDraft({title:file.name.replace(/\.[^.]+$/,'').replace(/[_-]+/g,' ').slice(0,160),text:r.text,fileName:file.name.slice(0,200),inUse:true,hint})
  }finally{setReading('')}
 })
 /** Several photos of one thing, such as the pages of a brochure, become one source. */
 const readPhotos=(files:File[])=>feedback.run(async()=>{
  if(files.length>MAX_PHOTOS)throw Error(`Choose at most ${MAX_PHOTOS} photos at a time.`)
  if(files.some(file=>file.size>MAX_BYTES))throw Error('Use photos of at most 10 MB each.')
  const texts:string[]=[]
  try{
   for(const [i,file] of files.entries()){
    setReading(files.length>1?`photo ${i+1} of ${files.length}`:file.name)
    texts.push((await voice.read(file)).text)
   }
   const all=texts.join('\n\n'),first=files[0]!.name
   const hint=['This was read from a picture. Compare every price and number with the original.',all.length>limit&&`Only the first ${number(limit)} characters fit. Split the rest into another source.`].filter(Boolean).join(' ')
   setDraft({title:first.replace(/\.[^.]+$/,'').replace(/[_-]+/g,' ').slice(0,160),text:all.slice(0,limit),fileName:first.slice(0,200),inUse:true,hint})
  }finally{setReading('')}
 })
 /** Writing again replaces the earlier draft from the data, not adds a second one. */
 const generate=()=>feedback.run(async()=>{
  const r=await voice.generateKnowledge()
  const source=voice.knowledge.find(k=>k.title===FROM_DATA)
  setDraft({title:FROM_DATA,text:r.text,fileName:null,inUse:true,source,hint:['Written from your price list, products and properties. Check it, change what you like, then save.',source&&'Saving replaces what was generated before.',r.truncated&&`Only the first ${number(limit)} characters fit.`].filter(Boolean).join(' ')})
 })
 const save=()=>feedback.run(async()=>{
  if(!draft)return
  const body={title:draft.title,text:draft.text,fileName:draft.fileName,inUse:draft.inUse}
  if(draft.source)await voice.updateKnowledge(draft.source,body)
  else await voice.addKnowledge(body)
  setDraft(null)
  notify('Saved. The agent uses it from the next call.')
 })
 const toggle=(k:VoiceKnowledge,inUse:boolean)=>feedback.run(()=>voice.updateKnowledge(k,{title:k.title,text:k.text,fileName:k.fileName,inUse}))
 if(draft)return <Section title={draft.source?'Edit what the agent knows':'Add what the agent should know'} sub="Check the text. The agent answers from exactly what is written here."><div className="business-form">
  <Feedback {...feedback}/>
  {draft.hint&&<p className="business-warning" role="note">{draft.hint}</p>}
  <Input label="Title" maxLength={160} value={draft.title} onChange={title=>setDraft({...draft,title})}/>
  <label>What the agent should know<textarea rows={16} maxLength={limit} value={draft.text} placeholder="For example: Delivery is free within 10 km for orders above ₹5,000. Beyond that we charge ₹500." onChange={e=>setDraft({...draft,text:e.target.value})}/></label>
  <div className="flex gap-2"><Button disabled={feedback.busy||!draft.title.trim()||!draft.text.trim()} onClick={()=>void save()}>Save</Button><Button variant="secondary" disabled={feedback.busy} onClick={()=>setDraft(null)}>Cancel</Button></div>
 </div></Section>
 return <div className="flex flex-col gap-4">
  <Feedback error={feedback.error} busy={false}/>
  {voice.canEdit&&<Section title="Add context" sub="Property sites, your projects, PDF, Word, Excel, CSV, text files or photos, including iPhone HEIC. You check the text before the agent uses it."><div className="business-form">
   <input ref={picker} type="file" accept={FILES} className="sr-only" aria-label="Knowledge file" onChange={e=>{const file=e.target.files?.[0];e.target.value='';if(file)void read(file)}}/>
   <input ref={camera} type="file" multiple accept={PHOTOS} className="sr-only" aria-label="Knowledge photos" onChange={e=>{const files=Array.from(e.target.files??[]);e.target.value='';if(files.length)void readPhotos(files)}}/>
   <div className="flex flex-wrap gap-2"><Button leadingIcon={RiSparkling2Line} disabled={feedback.busy} onClick={()=>void generate()}>Generate</Button><Button variant="secondary" leadingIcon={RiUploadCloud2Line} disabled={feedback.busy} onClick={()=>picker.current?.click()}>Upload a file</Button><Button variant="secondary" leadingIcon={RiImageAddLine} disabled={feedback.busy} onClick={()=>camera.current?.click()}>Add photos</Button><Button variant="secondary" leadingIcon={RiAddLine} disabled={feedback.busy} onClick={()=>setDraft(blankKnowledge())}>Write it yourself</Button></div>
   {reading&&<p role="status">Reading {reading}…</p>}
   <PropertyContext voice={voice} setDraft={setDraft}/>
   <p className="muted">Leave out customers’ personal details. Photos and scanned pages are read by an AI service; the files themselves are not kept.</p>
  </div></Section>}
  <Section title="What the agent knows now" sub={`${number(used)} of ${number(limit)} characters in use. Only sources that are switched on are used.`}>
   {!voice.knowledge.length?<Empty text="Nothing yet. Start with prices, timings, delivery and the questions people ask most."/>:
   <ul className="call-list">{voice.knowledge.map(k=><li key={k.id}><div><strong>{k.title}</strong><small>{[k.fileName,`${number(k.text.length)} characters`].filter(Boolean).join(' · ')}</small></div>
    {voice.canEdit?<Switch isSelected={k.inUse} isDisabled={feedback.busy} aria-label={`Use ${k.title}`} onChange={on=>void toggle(k,on)}>{k.inUse?'In use':'Off'}</Switch>:<Chip color={k.inUse?'lime':'neutral'}>{k.inUse?'In use':'Off'}</Chip>}
    {voice.canEdit&&<><Button size="small" variant="secondary" aria-label={`Edit ${k.title}`} onClick={()=>setDraft({title:k.title,text:k.text,fileName:k.fileName,inUse:k.inUse,source:k})}>Edit</Button><Button size="small" variant="ghost" disabled={feedback.busy} aria-label={`Remove ${k.title}`} onClick={()=>{if(window.confirm(`Remove “${k.title}”? The agent stops using it.`))void feedback.run(()=>voice.removeKnowledge(k.id))}}>Remove</Button></>}
   </li>)}</ul>}
  </Section>
 </div>
}
