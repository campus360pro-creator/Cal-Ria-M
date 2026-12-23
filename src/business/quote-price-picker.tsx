'use client'
import {useEffect,useState} from 'react'
import {useQuery} from '@tanstack/react-query'
import {Input} from '@/components/base/input/input'
import type {LiveQuotes,UsablePrice} from '../api/quotations'
import {Dialog} from '../records'
import {inr} from './quote-document'

/** Finds an approved price in the price list and every supplier catalogue. */
export function PricePicker({live,choose,close}:{live:LiveQuotes;choose:(item:UsablePrice)=>void;close:()=>void}){
 const [text,setText]=useState(''),[q,setQ]=useState('')
 useEffect(()=>{const id=window.setTimeout(()=>setQ(text.trim()),250);return ()=>window.clearTimeout(id)},[text])
 const {data,isPending,error}=useQuery({queryKey:[...live.key,'find-prices',q],queryFn:()=>live.findPrices(q),placeholderData:old=>old})
 return <Dialog title="Add from price list" onClose={close}><div className="dialog-form">
  <Input label="Search" placeholder="Brand, product, code or size, such as 18 mm BWP 8x4" value={text} onChange={setText} autoFocus/>
  {error?<p role="alert" className="form-error">{error.message}</p>:isPending?<p role="status" className="muted">Searching…</p>:!data.length?<p className="muted">No approved price fits. Try fewer words, or approve a price list first.</p>:
  <ul className="qs-prices" aria-label="Approved prices">{data.map(p=><li key={p.id}><button type="button" className="qs-choice" onClick={()=>choose(p)}><span><strong>{p.title}</strong><small>{inr(p.ratePaise/100)} / {p.unit} · {p.origin?`${p.origin.brand} ${p.origin.catalogue}, page ${p.origin.page}`:p.source}</small></span></button></li>)}</ul>}
 </div></Dialog>
}
