'use client'
import {useState} from 'react'
import {useQuery} from '@tanstack/react-query'
import {RiBuilding2Line,RiMapPinAddLine} from '@remixicon/react'
import {Button} from '@/components/base/buttons/button'
import {Input} from '@/components/base/input/input'
import {allPages} from '../api/paging'
import {useLive} from '../api/session'
import type {Voice} from '../api/voice'
import type {PropertyProject,PropertyUnit} from '../api/real-estate'
import {blankKnowledge,type KnowledgeDraft} from './voice-knowledge'

const rupees=(paise:number)=>'Rs '+Math.round(paise/100).toLocaleString('en-IN')
const TYPES:Record<string,string>={apartment:'Apartments',villa:'Villas',residential_plot:'Residential plots',commercial:'Commercial',agricultural_land:'Agricultural land',farmhouse:'Farmhouses',open_venture:'Open venture'}
const title=(name:string)=>('Property: '+name).slice(0,160)

/** One project and what can be sold of it, as plain text the agent can speak from. Sold and reserved units are left out. */
export function projectText(p:PropertyProject,units:PropertyUnit[]){
 const free=units.filter(u=>u.status==='available'&&!u.archived)
 return [
  `PROJECT: ${p.name}, ${p.location}${p.city?', '+p.city:''}. Type: ${TYPES[p.propertyType]??p.propertyType}.`,
  p.builder&&`Builder: ${p.builder}.`,
  p.reraNumber&&`RERA number: ${p.reraNumber}.`,
  p.amenities.length>0&&`Facilities: ${p.amenities.join(', ')}.`,
  p.possessionDate&&`Possession: ${p.possessionDate}.`,
  p.bookingAmountPaise&&`Booking amount: ${rupees(p.bookingAmountPaise)}.`,
  free.length?`Available now (${free.length}):`:'Nothing is available in this project at the moment.',
  ...free.map(u=>'- '+[u.name,u.tower&&'tower '+u.tower,u.block&&'block '+u.block,u.bhk,`${u.area} ${u.areaUnit==='sq_yd'?'square yards':'square feet'}`,u.facing&&u.facing+' facing',rupees(u.basePricePaise)].filter(Boolean).join(', ')),
 ].filter(Boolean).join('\n')
}

const EMPTY={name:'',location:'',sizes:'',price:'',facilities:'',other:''}
/** Adds property sites and inventory to what the calling agent knows. Each one is a normal source, checked before saving. */
export function PropertyContext({voice,setDraft}:{voice:Voice;setDraft:(draft:KnowledgeDraft)=>void}){
 const live=useLive()
 const base=`/v1/business-units/${live?.unit.id??''}/real-estate`
 const [site,setSite]=useState<typeof EMPTY|null>(null),[picking,setPicking]=useState(false),[busy,setBusy]=useState(''),[error,setError]=useState('')
 // Only Real estate business units have projects; others get "not found", and the button stays hidden.
 const projects=useQuery({queryKey:['voice-context-projects',base],enabled:Boolean(live),retry:false,queryFn:()=>allPages<PropertyProject>(`${base}/projects`,{})})
 const draft=(name:string,text:string)=>{
  const source=voice.knowledge.find(k=>k.title===title(name))
  setDraft({...blankKnowledge(title(name)),text,source,hint:source?'This replaces what the agent knew about this property.':undefined})
 }
 const pick=async(p:PropertyProject)=>{
  setBusy(p.id);setError('')
  try{draft(p.name,projectText(p,await allPages<PropertyUnit>(`${base}/units`,{projectId:p.id},2000)))}
  catch(e){setError(e instanceof Error?e.message:'Could not read this project.')}
  finally{setBusy('')}
 }
 const write=()=>{
  if(!site)return
  draft(site.name,[`PROPERTY SITE: ${site.name}. Location: ${site.location}.`,site.sizes&&`Sizes: ${site.sizes}.`,site.price&&`Price: ${site.price}.`,site.facilities&&`Facilities: ${site.facilities}.`,site.other].filter(Boolean).join('\n'))
 }
 const field=(key:keyof typeof EMPTY,label:string)=><Input label={label} maxLength={500} value={site?.[key]??''} onChange={value=>setSite(s=>s&&{...s,[key]:value})}/>
 return <div className="flex flex-col gap-3">
  <div className="flex flex-wrap gap-2">
   <Button variant="secondary" leadingIcon={RiMapPinAddLine} onClick={()=>{setPicking(false);setSite(site?null:EMPTY)}}>Add a property site</Button>
   {projects.isSuccess&&<Button variant="secondary" leadingIcon={RiBuilding2Line} onClick={()=>{setSite(null);setPicking(!picking)}}>Add from your projects</Button>}
  </div>
  {error&&<p className="business-warning" role="alert">{error}</p>}
  {site&&<div className="business-form" aria-label="Property site">
   {field('name','Site name')}{field('location','Location')}{field('sizes','Sizes')}{field('price','Price')}{field('facilities','Facilities')}{field('other','Anything else')}
   <div><Button disabled={!site.name.trim()||!site.location.trim()} onClick={write}>Check the text</Button></div>
  </div>}
  {picking&&(projects.data?.length?<ul className="call-list">{projects.data.map(p=><li key={p.id}><div><strong>{p.name}</strong><small>{p.location}</small></div>
   <Button size="small" variant="secondary" disabled={Boolean(busy)} onClick={()=>void pick(p)}>{busy===p.id?'Reading…':voice.knowledge.some(k=>k.title===title(p.name))?'Update':'Add'}</Button></li>)}</ul>
   :<p className="muted">No projects yet. Add them under Deals, Inventory.</p>)}
  {picking&&<p className="muted">This copies the project as it is now. Press Update after prices or availability change.</p>}
 </div>
}
