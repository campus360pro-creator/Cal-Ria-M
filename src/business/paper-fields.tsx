'use client'
import {useState} from 'react'
import {cx} from '@/utils/cx'

/** Text typed straight onto the quotation. It grows with its content and prints as plain text. */
export function PaperText({label,value,onChange,placeholder,maxLength,className}:{label:string;value:string;onChange:(value:string)=>void;placeholder?:string;maxLength:number;className?:string}){
 return <span className={cx('paper-grow',className)} data-value={value||placeholder}>
  <textarea className="paper-input" rows={1} aria-label={label} placeholder={placeholder} maxLength={maxLength} value={value} onChange={e=>onChange(e.target.value)}/>
 </span>
}

/** A number typed straight onto the quotation. Keeps what is being typed ("2.") until focus leaves; null means empty. */
export function PaperNumber({label,value,onChange,max,placeholder='—'}:{label:string;value:number|null;onChange:(value:number|null)=>void;max:number;placeholder?:string}){
 const [typed,setTyped]=useState<string|null>(null)
 const text=typed??(value===null?'':String(value))
 return <input className="paper-input paper-number" type="text" inputMode="decimal" aria-label={label} placeholder={placeholder} value={text} style={{inlineSize:`calc(${Math.max(3,(text||placeholder).length+1)}ch + 6px)`}}
  onFocus={e=>e.target.select()} onBlur={()=>setTyped(null)}
  onChange={e=>{
   const next=e.target.value.replace(/[^\d.]/g,'')
   const number=next===''||next==='.'?null:Number(next)
   if(number!==null&&!(number<=max))return
   setTyped(next)
   onChange(number)
  }}/>
}
