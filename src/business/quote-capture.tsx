'use client'
import {useEffect,useRef,useState} from 'react'
import {TextArea,TextField} from 'react-aria-components'
import {Button} from '@/components/base/buttons/button'
import {FileUpload} from '@/components/base/file-upload/file-upload'
import {inputElementClassName} from '@/components/base/input/input'
import {RiAttachment2,RiImageAddLine,RiMicLine,RiSendPlaneLine,RiStopCircleLine} from '@remixicon/react'
import {cx} from '@/utils/cx'

/** The parts of the browser's speech recognition that are used (it is not in the TypeScript DOM library). */
/** How often the words so far are asked for, and the longest one part of a recording runs. */
const PIECE_MS=2000,PART_MS=25_000
interface Dictation {lang:string;continuous:boolean;interimResults:boolean;start:()=>void;stop:()=>void
 onresult:((event:{results:ArrayLike<ArrayLike<{transcript:string}>>})=>void)|null;onerror:((event:{error:string})=>void)|null;onend:(()=>void)|null}
const speechRecognition=()=>{
 const w=window as unknown as {SpeechRecognition?:new()=>Dictation;webkitSpeechRecognition?:new()=>Dictation}
 return w.SpeechRecognition??w.webkitSpeechRecognition
}
const SPEECH_ERRORS:Record<string,string>={'not-allowed':'Microphone access is blocked. Allow it from the address bar and try again.','audio-capture':'No microphone was found.','no-speech':'Nothing was heard. Press the microphone and speak.',network:'The browser’s speech service could not be reached. Check the internet connection.'}

export function QuoteCapture({value,onChange,onSubmit,busy=false,initialAttachments=[],onAttachmentsChange,label='Quote instructions',submitLabel='Propose changes',compact=false,read,local=false}:{
 value:string
 onChange:(value:string)=>void
 onSubmit:(attachments:File[])=>void
 busy?:boolean
 initialAttachments?:File[]
 onAttachmentsChange?:(files:File[])=>void
 label?:string
 submitLabel?:string
 compact?:boolean
 /** Turns a file into text for the box. Without it (demo) files are only listed. */
 /** Files are read in the browser and nothing is sent to an AI. */
 local?:boolean
 read?:(file:File)=>Promise<{kind:'text'|'photo'|'voice';text:string;truncated:boolean}>
}){
 const [reading,setReading]=useState(''),[notice,setNotice]=useState('')
 /** A photo or recording read into the box. It has to be compared with the original before it is used. */
 const [unchecked,setUnchecked]=useState<{url:string}|null>(null),[confirmed,setConfirmed]=useState(false)
 const unclear=!!read&&value.includes('(check)')
 useEffect(()=>()=>{if(unchecked)URL.revokeObjectURL(unchecked.url)},[unchecked])
 const text=useRef(value)
 text.current=value
 const [files,setFiles]=useState(initialAttachments),[expanded,setExpanded]=useState<false|'files'|'images'>(false),[recording,setRecording]=useState(false),[error,setError]=useState('')
 const recorder=useRef<MediaRecorder|null>(null)
 const dictation=useRef<Dictation|null>(null)
 const mounted=useRef(true)
 const currentFiles=useRef(files)
 useEffect(()=>{
  mounted.current=true
  return ()=>{
   mounted.current=false
   dictation.current?.stop()
   if(recorder.current?.state==='recording')recorder.current.stop()
   recorder.current?.stream.getTracks().forEach(track=>track.stop())
  }
 },[])
 function replaceFiles(next:File[]){
  currentFiles.current=next
  setFiles(next)
  onAttachmentsChange?.(next)
 }
 async function add(file:File){
  if(!read){replaceFiles([...currentFiles.current,file]);return}
  setError('');setNotice('');setReading(file.name);setExpanded(false)
  try{
   const result=await read(file)
   if(!mounted.current)return
   if(!result.text.trim()){setError('Nothing could be read from '+file.name+'.');return}
   onChange([text.current.trim(),result.text.trim()].filter(Boolean).join('\n'))
   if(result.kind==='photo'){setUnchecked({url:URL.createObjectURL(file)});setConfirmed(false)}
   setNotice(result.kind==='voice'?'':(result.kind==='text'?'Text added from '+file.name+'.':'Read from the photo.')+(result.truncated?' The file is long, so only the first part was read.':''))
  }catch(e){if(mounted.current)setError(e instanceof Error?e.message:'This file could not be read.')}
  finally{if(mounted.current)setReading('')}
 }
 /** Without the server's reader (sample-data demo) speech is turned into text by the browser as it is spoken. */
 function dictate(){
  if(recording){dictation.current?.stop();return}
  const Recognition=speechRecognition()
  if(!Recognition){setError('This browser cannot turn speech into text. Use Edge or Chrome, or sign in to record.');return}
  const session=new Recognition(),before=text.current.trim()
  session.lang='en-IN';session.continuous=true;session.interimResults=true
  session.onresult=event=>{
   const said=Array.from(event.results).map(result=>result[0].transcript.trim()).join(' ').trim()
   onChange([before,said].filter(Boolean).join('\n'))
  }
  session.onerror=event=>setError(SPEECH_ERRORS[event.error]??'Speech could not be heard. Try again.')
  session.onend=()=>{if(mounted.current){setRecording(false);setNotice('')}}
  dictation.current=session
  setError('');setNotice('Listening… speak, then press stop.');setRecording(true)
  try{session.start()}catch{setRecording(false);setError('The microphone could not be started.')}
 }
   /**
  * Signed in, the recording so far goes to the server's speech model every few seconds, so the words appear while
  * the member talks. The model tells the language itself and writes English. The model takes at most 30 seconds at
  * once, so a longer recording is cut into parts and the words of each part are kept.
  */
 async function startRecording(){
  if(recording){recorder.current?.stop();return}
  if(!read||local||!navigator.mediaDevices?.getUserMedia||typeof MediaRecorder==='undefined'){dictate();return}
  let stream:MediaStream|undefined
  try{
   setError('')
   const mic=stream=await navigator.mediaDevices.getUserMedia({audio:true})
   if(!mounted.current){mic.getTracks().forEach(track=>track.stop());return}
   const before=text.current.trim(),parts:string[]=[],reads:Promise<void>[]=[]
   let failure=''
   const show=()=>onChange([before,parts.filter(Boolean).join(' ')].filter(Boolean).join('\n'))
   const record=(index:number)=>{
    const current=new MediaRecorder(mic),chunks:Blob[]=[]
    recorder.current=current
    let busy:Promise<void>|null=null,cut=false
    const hear=async()=>{
     const type=current.mimeType,extension=type.includes('mp4')?'m4a':type.includes('ogg')?'ogg':'webm'
     try{
      const said=(await read(new File(chunks,'Voice note.'+extension,{type}))).text.trim()
      // What a speech model writes for silence.
      if(!mounted.current||/^(thank you\.?|thanks for watching\.?|you|bye\.?|[.\s]*)$/i.test(said))return
      parts[index]=said;failure=''
      show()
     }catch(e){failure=e instanceof Error?e.message:'Speech could not be turned into text.'}
    }
    const timer=setTimeout(()=>{if(current.state==='recording'){cut=true;current.stop()}},PART_MS)
    current.ondataavailable=event=>{
     if(!event.data.size)return
     chunks.push(event.data)
     if(current.state==='recording'&&!busy)busy=hear().finally(()=>{busy=null})
    }
    current.onstop=async()=>{
     clearTimeout(timer)
     const last=async()=>{await busy;if(chunks.length)await hear()}
     if(cut&&mounted.current){reads.push(last());record(index+1);return}
     mic.getTracks().forEach(track=>track.stop())
     if(!mounted.current)return
     setRecording(false);setNotice('');setReading('the last words')
     await Promise.all([...reads,last()])
     if(!mounted.current)return
     setReading('')
     if(!parts.some(Boolean))setError(failure||'No words could be made out. Speak a little longer.')
    }
    current.start(PIECE_MS)
   }
   record(0)
   setRecording(true);setNotice('Listening… speak in any language, then press stop.')
  }catch{
   stream?.getTracks().forEach(track=>track.stop())
   setError('Microphone access is unavailable. You can attach a recording.')
  }
 }
 return <div className={cx("quotation-prompt quotation-quiet flex min-w-0 flex-col gap-2 rounded-3xl border border-border-button-default bg-background-primary-default p-3 focus-within:border-border-focus-ring",!compact&&"p-4")}>
  <TextField aria-label={label} value={value} onChange={onChange}>
   <TextArea rows={unchecked?12:compact?7:5} className={cx(inputElementClassName,'w-full resize-y px-1 py-2',compact?'min-h-28':'min-h-32')} placeholder={compact?'Ask for a change…':'Describe what you’re quoting or paste a customer request…'}/>
  </TextField>
  {unchecked&&<section className="qs-check" aria-label="Check what was read">
   {/* eslint-disable-next-line @next/next/no-img-element -- a local preview of the member's own file */}
   <a href={unchecked.url} target="_blank" rel="noreferrer" title="Open the photo full size"><img src={unchecked.url} alt="The photo that was read"/></a>
   <p className="text-body-2-regular text-text-secondary">AI misreads handwriting, most often digits: 70 as 40, 12 as 13, codes such as 14190. Correct the text above line by line.</p>
   {unclear&&<p role="note" className="text-body-2-medium text-text-error-primary">Lines marked “(check)” were unclear. Correct them and remove the mark.</p>}
   <label className="flex items-center gap-2 text-body-2-medium"><input type="checkbox" checked={confirmed} onChange={e=>setConfirmed(e.target.checked)}/> I checked every size, code and quantity</label>
  </section>}
  {files.length>0&&<ul aria-label="Attached references" className="flex flex-wrap gap-2">{files.map((file,index)=><li key={index} className="flex min-w-0 items-center gap-1 rounded-full bg-background-secondary-default ps-3"><span className="truncate text-caption-1-semibold">{file.name}</span><Button size="small" variant="ghost" onClick={()=>replaceFiles(files.filter((_,i)=>i!==index))} aria-label={'Remove '+file.name}>Remove</Button></li>)}</ul>}
  {expanded&&<FileUpload allowedExtensions={expanded==='images'?['png','jpg','jpeg','webp']:['png','jpg','jpeg','webp','pdf','docx',...(read?['xlsx']:[]),'txt','csv','mp3','wav','m4a','webm','ogg']} maxBytes={10*1024*1024} onUploadComplete={file=>void add(file)}/>}
  {expanded&&read&&!local&&<p className="text-body-2-regular text-text-secondary">Names and phone numbers are hidden from typed text and documents before the AI sees them. Photos and recordings are sent as they are.</p>}
  {(reading||notice)&&<p role="status" className="text-body-2-regular text-text-secondary">{reading?'Reading '+reading+'…':notice}</p>}
  {error&&<p role="alert" className="text-body-2-regular text-text-error-primary">{error}</p>}
  {unchecked&&!confirmed&&<p role="status" className="text-body-2-medium text-text-secondary">Tick the box above to continue.</p>}
  <div className="qs-actions flex flex-wrap items-center gap-2">
   <Button size="small" variant="ghost" iconOnly aria-label="Attach files" title="Attach files as references" leadingIcon={RiAttachment2} aria-expanded={expanded==='files'} onClick={()=>setExpanded(expanded==='files'?false:'files')}/>
   <Button size="small" variant="ghost" iconOnly aria-label="Attach images" title="Attach images as references" leadingIcon={RiImageAddLine} aria-expanded={expanded==='images'} onClick={()=>setExpanded(expanded==='images'?false:'images')}/>
   <Button size="small" variant="ghost" iconOnly aria-label={recording?'Stop recording':'Record voice'} title={recording?'Stop recording':'Record a voice reference'} leadingIcon={recording?RiStopCircleLine:RiMicLine} onClick={()=>void startRecording()}/>
   <Button size="small" className="ms-auto" trailingIcon={RiSendPlaneLine} disabled={!value.trim()||busy||recording||!!reading||unclear||(!!unchecked&&!confirmed)} onClick={()=>{setUnchecked(null);setNotice('');onSubmit(files)}}>{submitLabel}</Button>
  </div>
 </div>
}
