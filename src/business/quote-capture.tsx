'use client'
import {useEffect,useRef,useState} from 'react'
import {TextArea,TextField} from 'react-aria-components'
import {Button} from '@/components/base/buttons/button'
import {FileUpload} from '@/components/base/file-upload/file-upload'
import {inputElementClassName} from '@/components/base/input/input'
import {RiAttachment2,RiImageAddLine,RiMicLine,RiSendPlaneLine,RiStopCircleLine} from '@remixicon/react'
import {cx} from '@/utils/cx'

export function QuoteCapture({value,onChange,onSubmit,busy=false,initialAttachments=[],onAttachmentsChange,label='Quote instructions',submitLabel='Propose changes',compact=false}:{
 value:string
 onChange:(value:string)=>void
 onSubmit:(attachments:File[])=>void
 busy?:boolean
 initialAttachments?:File[]
 onAttachmentsChange?:(files:File[])=>void
 label?:string
 submitLabel?:string
 compact?:boolean
}){
 const [files,setFiles]=useState(initialAttachments),[expanded,setExpanded]=useState<false|'files'|'images'>(false),[recording,setRecording]=useState(false),[error,setError]=useState('')
 const recorder=useRef<MediaRecorder|null>(null)
 const mounted=useRef(true)
 const currentFiles=useRef(files)
 useEffect(()=>{
  mounted.current=true
  return ()=>{
   mounted.current=false
   if(recorder.current?.state==='recording')recorder.current.stop()
   recorder.current?.stream.getTracks().forEach(track=>track.stop())
  }
 },[])
 function replaceFiles(next:File[]){
  currentFiles.current=next
  setFiles(next)
  onAttachmentsChange?.(next)
 }
 async function startRecording(){
  if(recording){recorder.current?.stop();return}
  if(!navigator.mediaDevices?.getUserMedia||typeof MediaRecorder==='undefined'){
   setError('Recording is unavailable here. Attach an audio file instead.');return
  }
  let stream:MediaStream|undefined
  try{
   setError('')
   stream=await navigator.mediaDevices.getUserMedia({audio:true})
   if(!mounted.current){stream.getTracks().forEach(track=>track.stop());return}
   const current=new MediaRecorder(stream)
   recorder.current=current
   const chunks:Blob[]=[]
   current.ondataavailable=event=>{if(event.data.size)chunks.push(event.data)}
   current.onstop=()=>{
    current.stream.getTracks().forEach(track=>track.stop())
    if(!mounted.current)return
    setRecording(false)
    if(chunks.length){
     const extension=current.mimeType.includes('mp4')?'m4a':current.mimeType.includes('ogg')?'ogg':'webm'
     const next=new File(chunks,['Voice note',extension].join('.'),{type:current.mimeType})
     replaceFiles([...currentFiles.current,next])
    }
   }
   current.start()
   setRecording(true)
  }catch{
   stream?.getTracks().forEach(track=>track.stop())
   setError('Microphone access is unavailable. You can attach a recording.')
  }
 }
 return <div className={cx("quotation-prompt quotation-quiet flex min-w-0 flex-col gap-2 rounded-3xl border border-border-button-default bg-background-primary-default p-3 focus-within:border-border-focus-ring",!compact&&"p-4")}>
  <TextField aria-label={label} value={value} onChange={onChange}>
   <TextArea rows={compact?2:4} className={cx(inputElementClassName,'w-full resize-y px-1 py-2',compact?'min-h-12':'min-h-24')} placeholder={compact?'Ask for a change…':'Describe what you’re quoting or paste a customer request…'}/>
  </TextField>
  {files.length>0&&<ul aria-label="Attached references" className="flex flex-wrap gap-2">{files.map((file,index)=><li key={index} className="flex min-w-0 items-center gap-1 rounded-full bg-background-secondary-default ps-3"><span className="truncate text-caption-1-semibold">{file.name}</span><Button size="small" variant="ghost" onClick={()=>replaceFiles(files.filter((_,i)=>i!==index))} aria-label={'Remove '+file.name}>Remove</Button></li>)}</ul>}
  {expanded&&<FileUpload allowedExtensions={expanded==='images'?['png','jpg','jpeg','webp']:['png','jpg','jpeg','webp','pdf','docx','txt','csv','mp3','wav','m4a','webm','ogg']} maxBytes={10*1024*1024} onUploadComplete={file=>replaceFiles([...currentFiles.current,file])}/>}
  {error&&<p role="alert" className="text-body-2-regular text-text-error-primary">{error}</p>}
  <div className="flex flex-wrap items-center gap-2">
   <Button size="small" variant="ghost" iconOnly aria-label="Attach files" title="Attach files as references" leadingIcon={RiAttachment2} aria-expanded={expanded==='files'} onClick={()=>setExpanded(expanded==='files'?false:'files')}/>
   <Button size="small" variant="ghost" iconOnly aria-label="Attach images" title="Attach images as references" leadingIcon={RiImageAddLine} aria-expanded={expanded==='images'} onClick={()=>setExpanded(expanded==='images'?false:'images')}/>
   <Button size="small" variant="ghost" iconOnly aria-label={recording?'Stop recording':'Record voice'} title={recording?'Stop recording':'Record a voice reference'} leadingIcon={recording?RiStopCircleLine:RiMicLine} onClick={()=>void startRecording()}/>
   <Button size="small" className="ms-auto" trailingIcon={RiSendPlaneLine} disabled={!value.trim()||busy} onClick={()=>onSubmit(files)}>{submitLabel}</Button>
  </div>
 </div>
}
