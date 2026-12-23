'use client'
import type {QuoteDraft,QuotePackage} from './contracts'
import {DesignDocument} from './quote-layouts'
import {DESIGNS,withTheme,type DesignKey} from './quote-themes'

/** The five template designs as previews of this very quotation. Picking one changes the look and nothing else. */
export function DesignPicker({draft,pkg=draft.packages[0],brand,number='Draft',onSelect}:{draft:QuoteDraft;pkg?:QuotePackage;brand:string;number?:string;onSelect:(key:DesignKey)=>void}){
 return <div className="tpl-picker" role="radiogroup" aria-label="Template">
  {DESIGNS.map(design=>{
   const selected=draft.template.theme===design.key
   return <div key={design.key} className="tpl-card">
    <div className="tpl-thumb" aria-hidden="true" inert><div><DesignDocument thumbnail design={design.key as DesignKey} brand={brand} number={number} draft={{...draft,template:withTheme(draft.template,design.key)}} pkg={pkg}/></div></div>
    <span className="text-body-medium text-text-primary">{design.name}</span>
    <span className="text-caption-1-semibold text-text-secondary">{selected?'Selected':' '}</span>
    <button type="button" role="radio" aria-checked={selected} aria-label={design.name} title={design.description} onClick={()=>onSelect(design.key as DesignKey)}/>
   </div>
  })}
 </div>
}
