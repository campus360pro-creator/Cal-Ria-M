'use client'
import {useState} from 'react'
import {Button} from '@/components/base/buttons/button'
import type {LiveQuotes} from '../api/quotations'
import {INTAKE_TYPES,readIntake,type Intake} from './quote-intake'

/** Price lists, past quotations and photos the business already has. Their priced items go to the price list. */
export function QuoteReferences({live,files,onChange,use,onUse}:{live:LiveQuotes|null;files:Intake[];onChange:(update:(files:Intake[])=>Intake[])=>void;use:boolean;onUse:(use:boolean)=>void}){
 const [reading,setReading]=useState(''),[error,setError]=useState('')
 const count=files.reduce((n,f)=>n+f.prices.length,0)
 async function add(chosen:File[]){
  setError('')
  for(const file of chosen){
   setReading(file.name)
   try{const read=await readIntake(file,live);onChange(all=>[...all.filter(f=>f.name!==read.name),read])}
   catch(e){setError(file.name+': '+(e instanceof Error?e.message:'could not be read.'))}
  }
  setReading('')
 }
 return <div className="flex flex-col gap-2">
  <p className="text-body-medium text-text-primary">Add files (price lists, past quotations, scans or photos)</p>
  <input type="file" multiple aria-label="Add files" className="text-body-2-regular" accept={INTAKE_TYPES.map(x=>'.'+x).join(',')} onChange={e=>{void add([...e.target.files??[]]);e.target.value=''}}/>
  {reading&&<p role="status" className="text-body-2-regular text-text-secondary">Reading {reading}…</p>}
  {error&&<p role="alert" className="text-body-2-regular text-text-error-primary">{error}</p>}
  {files.map(f=><div key={f.name} className="flex flex-wrap items-center gap-2 text-body-2-regular">
   <span>{f.name} · {f.prices.length?`${f.prices.length} priced items found`:'no priced items found'}</span>
   <Button size="small" variant="ghost" aria-label={'Remove '+f.name} onClick={()=>onChange(all=>all.filter(x=>x.name!==f.name))}>Remove</Button>
  </div>)}
  {count>0&&<label className="flex items-center gap-2 text-body-2-medium"><input type="checkbox" checked={use} onChange={e=>onUse(e.target.checked)}/> Save these {count} prices to the price list and use them</label>}
 </div>
}
