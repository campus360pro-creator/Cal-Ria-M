'use client'
import {useQuery} from '@tanstack/react-query'
import {api,keys,type Res} from '../api/client'
import {useLead,useLiveLeads} from '../api/leads'
import {allPages} from '../api/paging'
import {useLive} from '../api/session'
import {createDraft} from '../business/model'
import {QuoteComposer} from '../business/quote-composer'
import {Empty,navigate} from '../business/ui'
import {uid} from '../crm'

type Unit = Res<'propertyUnitList'>['items'][number]
type Project = Res<'propertyProjectList'>['items'][number]

/** A new cost sheet for one buyer and one available unit of the signed-in business, priced from inventory. */
export function LiveCostSheet({leadId,unitId}:{leadId:string;unitId:string}){
 const live = useLive(), found = useLead(useLiveLeads(),leadId)
 const base = `/v1/business-units/${live?.unit.id}/real-estate`
 const inventory = useQuery({queryKey:[...keys.unit(live?.session.org.id??'',live?.unit.id??''),'real-estate','cost-sheet',unitId],enabled:Boolean(live),retry:false,queryFn:async()=>{
  const unit = (await allPages<Unit>(`${base}/units`,{},10000)).find(u=>u.id===unitId)
  const project = (await api<Res<'propertyProjectList'>>('GET',`${base}/projects`,{query:{limit:100}})).items.find((p:Project)=>p.id===unit?.projectId)
  return {unit:unit??null,project:project??null}
 }})
 if(found===undefined||inventory.isPending) return <p role="status" className="muted">Preparing the cost sheet…</p>
 const {unit,project} = inventory.data??{unit:null,project:null}
 if(!found||!unit||!project||unit.status!=='available') return <Empty text="Choose an available unit and a customer before creating a cost sheet." action={()=>navigate('estate','match~'+leadId)} label="Back to property matching"/>
 const price = unit.basePricePaise/100, measure = unit.areaUnit==='sq_yd'?'sq yd':'sq ft'
 const draft = createDraft(found.lead)
 draft.title = `${project.name} · ${unit.name} cost sheet`
 draft.requirements = [project.location,`${unit.area} ${measure}`,unit.bhk?`${unit.bhk} BHK`:'',unit.facing?`${unit.facing} facing`:''].filter(Boolean).join(' · ')
 draft.property = {unitId,projectName:project.name,unitName:unit.name,area:unit.area,measure:measure,configuration:unit.bhk?`${unit.bhk} BHK`:undefined}
 draft.packages[0].lines = [{id:uid(),description:'Base property price',specification:`${unit.area} ${measure}`,quantity:1,unit:'unit',rate:price,discount:0,tax:null,optional:false,priceSource:'Reviewed inventory base price'}]
 draft.milestones = 'Confirm booking amount and remaining payment milestones.'
 return <QuoteComposer initialLead={leadId} lead={found.lead} initialDraft={draft}/>
}
