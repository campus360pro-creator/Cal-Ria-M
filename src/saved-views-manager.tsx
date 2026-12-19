'use client'
import {useState} from 'react'
import {ApiError} from './api/client'

const errorText=(e:unknown)=>e instanceof ApiError?e.display:'Something went wrong. Try again.'

/** Rename and delete saved views. `onRename` and `onDelete` may throw (shown in the dialog). */
export function SavedViewsManager({views,onRename,onDelete}:{views:{id:string;name:string}[];onRename:(id:string,name:string)=>Promise<unknown>|void;onDelete:(id:string)=>Promise<unknown>|void}){
 const [editing,setEditing]=useState(''),[name,setName]=useState(''),[error,setError]=useState(''),[busy,setBusy]=useState(false)
 const run=async(fn:()=>Promise<unknown>|void)=>{setBusy(true);setError('');try{await fn();setEditing('')}catch(e){setError(errorText(e))}finally{setBusy(false)}}
 if(!views.length)return <div className="dialog-form"><p className="muted">You have no saved views yet. Set filters, then choose Save view.</p></div>
 return <div className="dialog-form">
  <ul className="customer-related" aria-label="Saved views">{views.map(v=><li key={v.id}>{editing===v.id
   ?<form onSubmit={e=>{e.preventDefault();const next=name.trim();if(next&&next!==v.name)void run(()=>onRename(v.id,next));else setEditing('')}} style={{display:'flex',gap:8,alignItems:'center'}}>
     <input aria-label={`New name for ${v.name}`} value={name} onChange={e=>setName(e.target.value)} maxLength={80} autoFocus required/>
     <button className="button primary" disabled={busy}>Save</button><button type="button" className="button" onClick={()=>setEditing('')}>Cancel</button></form>
   :<span style={{display:'flex',gap:8,alignItems:'center',justifyContent:'space-between'}}><strong>{v.name}</strong>
     <span><button type="button" className="button" aria-label={`Rename ${v.name}`} onClick={()=>{setEditing(v.id);setName(v.name);setError('')}}>Rename</button>{' '}
     <button type="button" className="button" aria-label={`Delete ${v.name}`} disabled={busy} onClick={()=>void run(()=>onDelete(v.id))}>Delete</button></span></span>}</li>)}</ul>
  {error&&<p role="alert" className="form-error">{error}</p>}
 </div>
}
