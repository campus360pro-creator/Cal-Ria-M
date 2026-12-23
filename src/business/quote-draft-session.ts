import {useEffect,useRef,useState} from 'react'
import type {QuoteDraft} from './contracts'

type Update = QuoteDraft | ((draft:QuoteDraft)=>QuoteDraft)

/** `fresh` starts from `initial` and keeps unsaved work aside, to be picked up only if asked for. */
export function useQuoteDraft(key:string,initial:()=>QuoteDraft,readOnly:boolean,fresh=false){
 const [unsaved,setUnsaved]=useState<QuoteDraft>()
 const [history,setHistory]=useState(()=>{
  const draft=initial()
  return {draft,past:[] as QuoteDraft[],future:[] as QuoteDraft[]}
 })
 const [ready,setReady]=useState(false)
 const [status,setStatus]=useState('Ready')
 const lastEdit=useRef(0)
 const saved=useRef(true)

 useEffect(()=>{
  if(readOnly){setReady(true);return}
  try{
   const stored=localStorage.getItem(key)
   if(stored){
    const recovered=JSON.parse(stored) as QuoteDraft
    if(recovered.packages?.length&&recovered.template){
     if(fresh)setUnsaved(recovered)
     else{
      setHistory({draft:recovered,past:[],future:[]})
      setStatus('Recovered from this browser')
     }
    }
   }
  }catch{setStatus('Local recovery unavailable')}
  finally{setReady(true)}
 },[key,readOnly,fresh])

 function update(change:Update,groupTyping=false){
  if(readOnly)return
  const time=Date.now()
  const merge=groupTyping&&time-lastEdit.current<750
  lastEdit.current=groupTyping?time:0
  saved.current=false
  setHistory(current=>({
   draft:typeof change==='function'?change(current.draft):change,
   past:merge?current.past:[...current.past.slice(-39),current.draft],
   future:[]
  }))
 }

 function step(direction:'undo'|'redo'){
  const target=direction==='undo'?history.past.at(-1):history.future[0]
  if(!target)return
  saved.current=false
  lastEdit.current=0
  setHistory(direction==='undo'
   ?{draft:target,past:history.past.slice(0,-1),future:[history.draft,...history.future]}
   :{draft:target,past:[...history.past,history.draft],future:history.future.slice(1)})
 }

 useEffect(()=>{
  if(readOnly||saved.current)return
  try{
   localStorage.setItem(key,JSON.stringify(history.draft))
   setStatus('Saved on this device')
  }catch{setStatus('Local autosave unavailable. Use Save draft before leaving.')}
 },[history.draft,key,readOnly])

 useEffect(()=>{
  if(readOnly)return
  const unload=(event:BeforeUnloadEvent)=>{
   if(!saved.current&&status.startsWith('Local autosave unavailable'))event.preventDefault()
  }
  window.addEventListener('beforeunload',unload)
  return ()=>window.removeEventListener('beforeunload',unload)
 },[readOnly,status])

 function clear(){
  saved.current=true
  try{localStorage.removeItem(key)}catch{}
  setStatus('Saved to quotations')
 }

 function resume(){
  if(!unsaved)return
  setHistory({draft:unsaved,past:[],future:[]})
  setStatus('Recovered from this browser')
  setUnsaved(undefined)
 }

 return {unsaved,resume,ready,draft:history.draft,update,step,canUndo:history.past.length>0,canRedo:history.future.length>0,status,clear}
}
