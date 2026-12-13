'use client'

import {Button} from '@/components/base/buttons/button'
import {NumberField} from '@/components/base/number-field/number-field'
import {Input} from '@/components/base/input/input'
import {Dropdown,DropdownItem,DropdownPopover,DropdownTrigger} from '@/components/base/dropdown/dropdown'
import {RiAddLine,RiMoreLine} from '@remixicon/react'
import {calculate} from './quote-pricing'
import {inr} from './quote-document'
import type {QuoteDraft,QuoteLine,QuotePackage} from './contracts'

const fields=[
 {key:'quantity',label:'quantity',numeric:true}, {key:'unit',label:'unit',numeric:false},
 {key:'rate',label:'rate',numeric:true}, {key:'discount',label:'discount',numeric:true},
 {key:'tax',label:'tax',numeric:true}
] as const

export function QuoteLineEditor({draft,pkg,update,add,remove,details,price,charge}:{draft:QuoteDraft;pkg:QuotePackage;update:(id:string,value:Partial<QuoteLine>)=>void;add:()=>void;remove:(id:string)=>void;details:(id:string)=>void;price:()=>void;charge:(value:string)=>void}){
 return <div className="flex min-w-0 flex-col gap-4">
  <div className="overflow-x-auto rounded-xl border border-separator-border" tabIndex={0} role="region" aria-label="Editable pricing table">
   <table className="quotation-line-table">
    <thead><tr><th scope="col">Description</th><th scope="col">Quantity</th><th scope="col">Unit</th><th scope="col">Rate (INR)</th><th scope="col">Discount %</th><th scope="col">Tax %</th><th scope="col">Amount</th><th scope="col"><span className="sr-only">Actions</span></th></tr></thead>
    <tbody>{pkg.lines.map((line,index)=><tr key={line.id}>
     <td><Input aria-label={`Item ${index+1} description`} size="small" fieldClassName="bg-background-primary-default ring-1 ring-border-button-default" value={line.description} onChange={description=>update(line.id,{description})}/></td>
     {fields.map(field=><td key={field.key}>{field.key==='unit'?<Input aria-label={`Item ${index+1} unit`} size="small" fieldClassName="bg-background-primary-default ring-1 ring-border-button-default" value={line.unit} onChange={unit=>update(line.id,{unit})}/>:<NumberField aria-label={`Item ${index+1} ${field.label}`} size="small" fieldClassName="bg-background-primary-default ring-1 ring-border-button-default" hideSteppers minValue={0} maxValue={field.key==='tax'||field.key==='discount'?100:undefined} formatOptions={{maximumFractionDigits:4,useGrouping:false}} value={line[field.key]??NaN} onChange={value=>{
      const number=Number.isFinite(value)?value:null
      if(field.key==='rate'||field.key==='tax')update(line.id,{[field.key]:number,priceSource:'Manual entry'})
      else update(line.id,{[field.key]:number??0})
     }}/>}</td>)}
     <td className="text-end text-body-2-medium">{line.optional?'Optional':inr(calculate({...draft,round:false},{...pkg,lines:[line]}).total)}</td>
     <td><Dropdown><DropdownTrigger aria-label={`Actions for item ${index+1}`} className="button"><RiMoreLine size={16} aria-hidden/></DropdownTrigger><DropdownPopover variant="compact" aria-label="Item actions">
      <DropdownItem onSelect={()=>details(line.id)}>Item details</DropdownItem>
      {pkg.lines.length>1&&<DropdownItem onSelect={()=>remove(line.id)}>Remove item</DropdownItem>}
     </DropdownPopover></Dropdown></td>
    </tr>)}</tbody>
   </table>
  </div>
  <div className="flex flex-wrap items-center gap-2">
   <Button variant="secondary" leadingIcon={RiAddLine} onClick={add}>Add item</Button>
   <Button variant="secondary" onClick={price}>Add from price book</Button>
   {draft.property&&<Dropdown><DropdownTrigger className="button">Add property charge</DropdownTrigger><DropdownPopover aria-label="Property charge categories">
    {['Parking charges','Amenities charges','Floor-rise charges','Maintenance charges','Other charges'].map(item=><DropdownItem key={item} onSelect={()=>charge(item)}>{item}</DropdownItem>)}
   </DropdownPopover></Dropdown>}
   <span className="ms-auto text-headline-medium" aria-live="polite">{inr(calculate(draft,pkg).total)}</span>
  </div>
 </div>
}
