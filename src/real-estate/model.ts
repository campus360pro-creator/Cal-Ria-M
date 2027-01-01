import {owners,uid,useCRM,type Lead,type TenantScope,type WorkspaceData} from '../crm'
import {day,record,type OpsData} from '../operations-data'
import {business,calculate,createDraft,current,read,taskSeed} from '../business/model'
import type {QuoteDraft} from '../business/contracts'
import {contactErrors} from '../validation/contact'

export const stages=['New Lead','Contacted','Qualified','Interested','Properties Shared','Site Visit Scheduled','Site Visit Completed','Negotiation','Booking','Deal Closed','Lost','On Hold']
export const propertyTypes=['Apartment','Villa','Residential plot','Commercial','Agricultural land','Farmhouse','Open venture']
export const sources=['Meta Lead Ads','Google Ads','Website forms','Property portals','WhatsApp','Google Sheets','CSV import','Manual entry','Custom webhook']
export const providers=['Meta Ads','Google Ads','Website forms','Property portals','WhatsApp Business','Google Sheets','Google Calendar','Google Maps','Telephony','n8n','Custom webhooks']
export const triggers=['New lead acknowledgement','Incomplete qualification','Property recommendations','No response after 48 hours','Site visit confirmation','Site visit reminder','Missed site visit','Post-visit follow-up','Negotiation follow-up','Booking reminders','Payment reminders']
export type UnitStatus='Available'|'Reserved'|'Blocked'|'Booked'|'Sold'
export interface Project {bookingAmount?:number;archived?:boolean;id:string;name:string;type:string;location:string;builder:string;rera:string;amenities:string;possession:string;coordinates:string;brochure:string;layout:string;image:string;video:string;documents:string}
export interface Unit {archived?:boolean;id:string;projectId:string;name:string;tower:string;block:string;floor:number;bhk:string;area:number;measure:'sq ft'|'sq yd';dimensions:string;facing:string;price:number;status:UnitStatus;floorPlan:string;history:{date:string;text:string}[]}
export interface Capture {leadId:string;source:string;campaign:string;adSet:string;ad:string;utm:string;projectId:string;consent:boolean;optOut:boolean;responded:boolean;messages?:{id:string;date:string;direction:'Incoming'|'Outgoing';text:string}[];assignment:{date:string;owner:string;reason:string}[]}
export interface Requirements {transaction:string;type:string;locations:string;min:number;max:number;bhk:string;area:number;facing:string;amenities:string;possession:string;timeline:string;finance:string;visit:string;intent:number;evidence:string}
export interface Visit {id:string;leadId:string;unitId:string;agent:string;token:string;slots:string[];slot:string;location:string;status:'Link ready'|'Confirmed'|'Completed'|'Cancelled'|'No-show';feedback:string;created:string}
export interface Cancellation {status:'Requested'|'Approved'|'Rejected'|'Refunded';reason:string;requestedAt:string;requestedBy:string;decidedAt?:string;decidedBy?:string;deduction:number;refund:number;reference?:string;refundedAt?:string}
export interface Reservation {cancellation?:Cancellation;id:string;quoteId:string;unitId:string;leadId:string;expiry:string;created?:string;closedAt?:string;status:'Reserved'|'Booked'|'Cancelled'|'Closed';paid:number;total:number;events:{date:string;amount:number}[]}
export interface Agent {archived?:boolean;id:string;name:string;language:string;locations:string;projectId:string;hours:string;capacity:number;available:boolean;commission:number;partner:string}
export interface Rule {id:string;name:string;enabled:boolean;template:string;language:string;hours:string;max:number;delay:number;consent:boolean;handover:string}
export interface Execution {id:string;leadId:string;ruleId:string;date:string;status:'Simulated delivery'|'Skipped';detail:string;seconds:number}
export interface Connector {name:string;direction:string;mapping:string;history:{date:string;result:string}[]}
export interface CallDisposition {id:string;leadId:string;date:string;duration:number;outcome:string;notes:string;transcript:string;followUp:string}
export interface Estate {projects:Project[];units:Unit[];captures:Record<string,Capture>;requirements:Record<string,Requirements>;shortlists:Record<string,string[]>;visits:Visit[];reservations:Reservation[];agents:Agent[];assignment:string;rules:Rule[];executions:Execution[];connectors:Connector[];calls:CallDisposition[];weights:{budget:number;location:number;type:number;requirements:number}}
export const blankRequirements:Requirements={transaction:'Buy',type:'Apartment',locations:'',min:0,max:0,bhk:'',area:0,facing:'',amenities:'',possession:'',timeline:'',finance:'',visit:'',intent:50,evidence:''}
const now=()=>new Date().toISOString()
const statuses:UnitStatus[]=['Available','Available','Reserved','Available','Blocked','Available','Sold','Available','Booked','Available','Available','Available']
export function blankProject():Project{return {id:uid(),name:'',type:'Apartment',location:'',builder:'',rera:'',amenities:'',possession:'',coordinates:'',brochure:'',layout:'',image:'',video:'',documents:''}}
export function blankUnit(projectId:string):Unit{return {id:uid(),projectId,name:'',tower:'',block:'',floor:0,bhk:'',area:0,measure:'sq ft',dimensions:'',facing:'North',price:0,status:'Available',floorPlan:'',history:[]}}
const projectSamples:Project[]=[
 {id:'cedar',name:'Cedar Heights',type:'Apartment',location:'Kokapet, Hyderabad',builder:'Sahya Habitat',rera:'DEMO-TG-RE-0842',amenities:'Pool, clubhouse, EV charging',possession:'2028-06-01',coordinates:'17.3986,78.3342',brochure:'',layout:'',image:'/real-estate/apartments.jpg',video:'',documents:'Illustrative specification'},
 {id:'vana',name:'Vana Meadows',type:'Open venture',location:'Shankarpally, Hyderabad',builder:'Vana Landworks',rera:'DEMO-TG-RE-5127',amenities:'Park, gated access, avenue trees',possession:'2027-06-01',coordinates:'17.4531,78.1309',brochure:'',layout:'',image:'/real-estate/venture.jpg',video:'',documents:'Illustrative venture layout'},
 {id:'aranya',name:'Aranya Courtyard',type:'Villa',location:'Tellapur, Hyderabad',builder:'Sahya Habitat',rera:'DEMO-TG-RE-0964',amenities:'Garden, clubhouse, visitor parking',possession:'2027-10-01',coordinates:'17.4619,78.2948',brochure:'',layout:'',image:'/real-estate/villa.jpg',video:'',documents:'Illustrative specification'}
]
function seed():Estate{
 const units=projectSamples.flatMap(p=>Array.from({length:p.id==='aranya'?4:12},(_,i):Unit=>{
  const plot=p.id==='vana',floor=plot?0:Math.floor(i/3)+1
  return {id:p.id+'-'+i,projectId:p.id,name:plot?'Plot '+(21+i):p.id==='aranya'?'Villa '+(1+i):String(floor*100+i%3+1),tower:plot?'':'A',block:plot?'North parcel':'East',floor,bhk:plot?'':i%3===0?'2':'3',area:plot?180+(i%3)*45:1320+(i%3)*210,measure:plot?'sq yd':'sq ft',dimensions:plot?'30 × 54 ft':'',facing:['North','East','West'][i%3],price:(plot?5400000:p.id==='aranya'?22000000:9800000)+i*(plot?110000:270000),status:statuses[i%statuses.length],floorPlan:'',history:[]}
 }))
 // A sample booking amount, so the sample projects can be booked. Real projects set their own.
 return {projects:projectSamples.map(p=>({...p,bookingAmount:100000})),units,captures:{},requirements:{},shortlists:{},visits:[],reservations:[],agents:owners.map((name,i)=>({id:'agent-'+i,name,language:['Telugu','Hindi','English','Telugu'][i],locations:['Kokapet','Tellapur','Shankarpally','Hyderabad'][i],projectId:projectSamples[i%3].id,hours:'09:00–18:00',capacity:20,available:true,commission:1.5,partner:i===3?'Deccan Property Network':'In-house'})),assignment:'Round-robin',rules:triggers.map((name,i)=>({id:'rule-'+i,name,enabled:[0,2,4,5,7].includes(i),template:i===0?'Thank you for your interest. May we confirm your preferred location and budget range?':i===5?'A quick reminder for your confirmed site visit. Reply if you need another time.':name+' · please contact our property desk.',language:'English',hours:'09:00–18:00',max:2,delay:i===0?40:i===3?172800:600,consent:true,handover:'Assign to the agent when the customer requests help'})),executions:[],connectors:providers.map(name=>({name,direction:'Inbound',mapping:'name → name\nphone → phone\nproject → projectId',history:[]})),calls:[],weights:{budget:35,location:25,type:20,requirements:20}}
}
function demoSeed(d:WorkspaceData):Estate{
 const e=seed(),leads=d.leads
 const dates=(offset:number)=>new Date(Date.now()+offset*86400000).toISOString()
 const stageOf=(lead:Lead)=>d.stages.indexOf(lead.stage)
 const leadAt=(stage:string,index:number)=>leads.filter(l=>l.stage===stage)[index]
 for(const lead of leads){
  const locality=lead.custom['preferred-locality']||['Kokapet','Tellapur','Shankarpally'][leads.indexOf(lead)%3]
  const source=lead.source==='Meta Ads'?'Meta Lead Ads':lead.source==='Website'?'Website forms':lead.source==='Google Ads'?'Google Ads':lead.source==='WhatsApp'?'WhatsApp':lead.source==='Referral'?'Property portals':'Manual entry'
  e.captures[lead.id]={leadId:lead.id,source,campaign:source==='Meta Lead Ads'?'Hyderabad homes · Q4':source==='Google Ads'?'Kokapet search · Q4':'',adSet:source==='Meta Lead Ads'?'Families · West Hyderabad':'',ad:source==='Meta Lead Ads'?'Cedar Heights walkthrough':'',utm:`source=${source.toLowerCase().replaceAll(' ','_')}&medium=paid`,projectId:['cedar','vana','aranya'][leads.indexOf(lead)%3],consent:leads.indexOf(lead)%5!==4,optOut:false,responded:stageOf(lead)>=2,messages:stageOf(lead)>=2?[{id:`msg-${lead.id}`,date:lead.created,direction:'Outgoing',text:'Thank you for your interest. Which location and budget range should we focus on?'}]:[],assignment:[{date:lead.created,owner:lead.owner,reason:leads.indexOf(lead)%3===0?'Round-robin':'Project-based'}]}
  if(stageOf(lead)>=2)e.requirements[lead.id]={transaction:'Buy',type:lead.custom['unit-preference']?.toLowerCase().includes('plot')?'Open venture':'Apartment',locations:locality,min:7500000,max:16500000,bhk:lead.custom['unit-preference']?.includes('3')?'3':'2',area:1250,facing:'',amenities:'',possession:'2029-12-31',timeline:stageOf(lead)>5?'Within 3 months':'Within 6 months',finance:'Home loan',visit:'Weekends',intent:lead.intent,evidence:lead.activity[0]?.text??'Customer shared this requirement during simulated qualification.'}
 }
 const scheduled=leadAt('Site Visit Scheduled',0),completed=leadAt('Site Visit Completed',0),negotiating=leadAt('Negotiation',0)
 const available=e.units.filter(u=>u.status==='Available')
 if(scheduled&&available[0])e.visits.push({id:'demo-visit-today',leadId:scheduled.id,unitId:available[0].id,agent:scheduled.owner,token:'demo-visit-today',slots:[dates(0).slice(0,16),dates(1).slice(0,16)],slot:dates(0).slice(0,16),location:e.projects.find(p=>p.id===available[0].projectId)?.location??'Hyderabad',status:'Confirmed',feedback:'',created:dates(-1)})
 if(completed&&available[3])e.visits.push({id:'demo-visit-complete',leadId:completed.id,unitId:available[3].id,agent:completed.owner,token:'demo-visit-complete',slots:[dates(-1).slice(0,16)],slot:dates(-1).slice(0,16),location:e.projects.find(p=>p.id===available[3].projectId)?.location??'Hyderabad',status:'Completed',feedback:'Interested in the east-facing layout. Requested a cost sheet.',created:dates(-2)})
 if(negotiating&&available[2])e.visits.push({id:'demo-visit-followup',leadId:negotiating.id,unitId:available[2].id,agent:negotiating.owner,token:'demo-visit-followup',slots:[dates(2).slice(0,16)],slot:dates(2).slice(0,16),location:e.projects.find(p=>p.id===available[2].projectId)?.location??'Hyderabad',status:'Confirmed',feedback:'',created:dates(-3)})
 const acceptedLead=leads[4],reservedUnit=e.units.find(u=>u.id==='cedar-1')
 if(acceptedLead&&reservedUnit){
  const quoteId='demo-quote-'+acceptedLead.id
  e.reservations=[{id:'demo-reservation-accepted',quoteId,unitId:reservedUnit.id,leadId:acceptedLead.id,expiry:day(7),created:dates(-1),status:'Reserved',paid:0,total:reservedUnit.price,events:[]}]
  e.units=put(e.units,unitHistory(reservedUnit,'Reserved','Reserved from Q-D004 · accepted demo cost sheet'))
 }
 e.executions=leads.slice(0,5).map((lead,i)=>({id:`demo-rule-${i}`,leadId:lead.id,ruleId:i===4?'rule-3':'rule-0',date:lead.created,status:i===4?'Skipped':'Simulated delivery',detail:i===4?'Outside business hours · queued for the next window':'Acknowledgement sent in '+(35+i*7)+' seconds',seconds:35+i*7}))
 e.calls=leads.filter(l=>stageOf(l)>=3).slice(0,3).map((lead,i)=>({id:`demo-call-${i}`,leadId:lead.id,date:lead.created,duration:142+i*37,outcome:['Qualified · visit requested','Callback scheduled','Interested · shared brochure'][i],notes:'Customer asked about possession and payment milestones.',transcript:'Agent: Which location works best for you? Customer: Kokapet, preferably near the ORR. Agent: I will share two available options.',followUp:dates(i+1).slice(0,10)}))
 return e
}
export function estate(d:WorkspaceData):Estate{return (d.extra.realEstate as Estate|undefined)??demoSeed(d)}
export function transact<T>(scope:TenantScope,action:(e:Estate,d:WorkspaceData)=>{e:Estate;value:T;data?:WorkspaceData},publicAction=false):T{
 const {data,workspace,state}=read(scope)
 if(workspace.industry!=='real')throw Error('Switch to a real estate workspace.')
 if(!publicAction&&state.role==='Viewer')throw Error('Your demo role has read-only access.')
 const next=action(estate(data),data),d=next.data??data
 useCRM.setState({db:{...state.db,[workspace.id]:{...d,extra:{...d.extra,realEstate:next.e}}}})
 return next.value
}
export const put=<T extends {id:string}>(rows:T[],item:T)=>rows.some(x=>x.id===item.id)?rows.map(x=>x.id===item.id?item:x):[item,...rows]
export function leadEvent(d:WorkspaceData,leadId:string,text:string,changes:Partial<Lead>={}):WorkspaceData{
 return {...d,leads:d.leads.map(l=>l.id===leadId?{...l,...changes,activity:[{id:uid(),date:now(),text},...l.activity]}:l)}
}
const normalizedPhone=(phone:string)=>{
 const digits=phone.replace(/\D/g,'')
 return digits.length===10?digits:digits.length===12&&digits.startsWith('91')?digits.slice(2):''
}
export function duplicate(d:WorkspaceData,phone:string,email:string){
 const digits=normalizedPhone(phone),address=email.trim().toLowerCase()
 return d.leads.find(l=>(digits.length===10&&normalizedPhone(l.phone)===digits)||(!!address&&l.email.toLowerCase()===address))
}
export interface IncomingLead {name:string;phone:string;email:string;source:string;campaign:string;adSet:string;ad:string;utm:string;projectId:string;consent:boolean;language:string;location:string;custom?:Record<string,string>}
export interface SiteVisitService {offer(scope:TenantScope,input:Omit<Visit,'id'|'token'|'created'|'slot'|'status'|'feedback'>):Visit;respond(token:string,slot:string):Visit}
export interface PropertyReservationService {hold(scope:TenantScope,quoteId:string,expiry:string):Reservation;transition(scope:TenantScope,id:string,action:ReservationAction,amount?:number):Reservation}
export interface PropertyMatchingService{recommend(scope:TenantScope,leadId:string):Promise<Match[]>}
export interface RealEstateWebhook {connectionId:string;externalEventId:string;receivedAt:string;lead:IncomingLead}
export interface IncomingLeadService {ingest(scope:TenantScope,input:IncomingLead):Promise<{leadId:string;duplicate:boolean}>}
function assign(e:Estate,d:WorkspaceData,input:{projectId:string;location:string;language:string}){
 const workloads=(name:string)=>d.leads.filter(l=>l.owner===name&&!['Deal Closed','Lost'].includes(l.stage)).length
 let pool=e.agents.filter(a=>!a.archived&&a.available&&workloads(a.name)<a.capacity)
 if(e.assignment==='Manual')return 'Unassigned'
 if(e.assignment==='Project-based')pool=pool.filter(a=>a.projectId===input.projectId)
 if(e.assignment==='Location-based')pool=pool.filter(a=>a.locations.toLowerCase().includes(input.location.trim().toLowerCase()))
 if(e.assignment==='Language-based')pool=pool.filter(a=>a.language===input.language)
 if(e.assignment==='Workload-based')pool=[...pool].sort((a,b)=>workloads(a.name)-workloads(b.name))
 if(!pool.length)return 'Unassigned'
 return pool[e.assignment==='Round-robin'?Object.keys(e.captures).length%pool.length:0].name
}
export function runRule(e:Estate,leadId:string,ruleId:string,options:{respectHours?:boolean;detail?:string}={}):Estate {
 const rule=e.rules.find(r=>r.id===ruleId),lead=e.captures[leadId]
 if(!rule||!rule.enabled)return e
 const sent=e.executions.filter(x=>x.leadId===leadId&&x.ruleId===ruleId&&x.status==='Simulated delivery').length
 const local=new Intl.DateTimeFormat('en-GB',{hour:'2-digit',minute:'2-digit',hourCycle:'h23',timeZone:'Asia/Kolkata'}).format(new Date())
 const [start,end]=rule.hours.split(/[–-]/).map(x=>x.trim())
 const outside=options.respectHours&&!!start&&!!end&&(local<start||local>end)
 const reason=lead?.optOut?'Customer opted out':rule.consent&&!lead?.consent?'Consent is missing':lead?.responded&&['No response after 48 hours','Incomplete qualification'].includes(rule.name)?'Customer has responded':sent>=rule.max?'Attempt limit reached':outside?'Outside configured business hours':''
 const date=now(),text=options.detail||rule.template
 const captures=lead&&!reason?{...e.captures,[leadId]:{...lead,messages:[...(lead.messages??[]),{id:uid(),date,direction:'Outgoing' as const,text}]}}:e.captures
 return {...e,captures,executions:[{id:uid(),leadId,ruleId,date,status:reason?'Skipped':'Simulated delivery',detail:reason||text,seconds:reason?0:rule.delay},...e.executions]}
}
export const intake:IncomingLeadService={async ingest(scope,input){
 return transact<{leadId:string;duplicate:boolean}>(scope,(e,d)=>{
  const wrong=contactErrors(input)
  if(wrong.phone||wrong.email)throw Error(wrong.phone??wrong.email)
  const existing=duplicate(d,input.phone,input.email)
  if(existing)return {e,value:{leadId:existing.id,duplicate:true}}
  if(!input.name.trim()||normalizedPhone(input.phone).length!==10)throw Error('Enter a name and a valid 10-digit phone.')
  const id=uid(),owner=assign(e,d,input),started=now()
  const stage=d.stages[0],custom:Record<string,string>={...input.custom,'preferred-locality':input.location}
  if(d.fields.some(field=>field.required&&!custom[field.id]?.trim()))throw Error('Complete the required workspace fields.')
  const lead:Lead={id,name:input.name.trim(),phone:input.phone,email:input.email,company:'',owner,source:input.source,stage,value:0,intent:50,risk:0,verified:false,created:started,tags:[],custom,activity:[{id:uid(),date:started,text:'Lead received from '+input.source},{id:uid(),date:started,text:'Assignment · '+owner+' · '+e.assignment}]}
  const capture:Capture={leadId:id,source:input.source,campaign:input.campaign,adSet:input.adSet,ad:input.ad,utm:input.utm,projectId:input.projectId,consent:input.consent,optOut:false,responded:false,assignment:[{date:started,owner,reason:e.assignment}]}
  const next=runRule({...e,captures:{...e.captures,[id]:capture}},id,'rule-0',{respectHours:true})
  const result=next.executions[0]
  if(result?.leadId===id)lead.activity.unshift({id:uid(),date:started,text:'WhatsApp · '+(result.status==='Skipped'?result.detail:'Simulated delivery in '+result.seconds+' seconds')})
  return {e:next,data:{...d,leads:[lead,...d.leads]},value:{leadId:id,duplicate:false}}
 })
}}
export interface Match {unit:Unit;project:Project;score:number;reasons:string[];differences:string[]}
export const inventoryStatus=(e:Estate,u:Unit):UnitStatus=>{
 const holds=u.status==='Reserved'?e.reservations.filter(r=>r.unitId===u.id&&(r.status==='Reserved'||r.status==='Booked')):[]
 return holds.length&&holds.every(isLapsed)?'Available':u.status
}
export function recommend(e:Estate,requirements:Requirements):Match[]{
 const {weights}=e
 return e.units.filter(u=>!u.archived&&inventoryStatus(e,u)==='Available').flatMap(unit=>{
  const project=e.projects.find(p=>p.id===unit.projectId);if(!project||project.archived)return []
  const location=requirements.locations.split(',').map(x=>x.trim().toLowerCase()).filter(Boolean)
  const checks=[
   {label:'Budget range',weight:weights.budget,ok:(requirements.min>0||requirements.max>0)?unit.price>=requirements.min&&(!requirements.max||unit.price<=requirements.max):undefined},
   {label:'Preferred location',weight:weights.location,ok:location.length?location.some(x=>project.location.toLowerCase().includes(x)):undefined},
   {label:'Property type',weight:weights.type,ok:requirements.type?project.type===requirements.type:undefined},
   {label:'BHK',weight:weights.requirements/5,ok:requirements.bhk?unit.bhk===requirements.bhk:undefined},
   {label:'Floor area',weight:weights.requirements/5,ok:requirements.area?unit.area>=requirements.area:undefined},
   {label:'Facing',weight:weights.requirements/5,ok:requirements.facing?unit.facing.toLowerCase()===requirements.facing.toLowerCase():undefined},
   {label:'Amenities',weight:weights.requirements/5,ok:requirements.amenities.trim()?requirements.amenities.split(',').filter(x=>x.trim()).every(x=>project.amenities.toLowerCase().includes(x.trim().toLowerCase())):undefined},
   {label:'Possession',weight:weights.requirements/5,ok:requirements.possession?!!project.possession&&project.possession<=requirements.possession:undefined}
  ].filter(rule=>rule.ok!==undefined&&rule.weight>0)
  const max=checks.reduce((n,c)=>n+c.weight,0)
  return [{unit,project,score:max?Math.round(checks.filter(c=>c.ok).reduce((n,c)=>n+c.weight,0)/max*100):0,reasons:checks.filter(c=>c.ok).map(c=>c.label),differences:[...checks.filter(c=>!c.ok).map(c=>c.label),...(requirements.transaction==='Rent'?['Inventory prices reflect purchase offers']:[])]}]
 }).sort((a,b)=>b.score-a.score||a.unit.price-b.unit.price)
}
export const matching:PropertyMatchingService={async recommend(scope,id){const {data}=read(scope),e=estate(data);return recommend(e,e.requirements[id]??blankRequirements)}}
export function unitHistory(unit:Unit,status:UnitStatus,text:string):Unit{
 return {...unit,status,history:[{date:now(),text},...unit.history]}
}
export function storeVisit(scope:TenantScope,input:Omit<Visit,'id'|'token'|'created'|'slot'|'status'|'feedback'>){
 return transact(scope,(e,d)=>{
  const unit=e.units.find(u=>u.id===input.unitId),agent=e.agents.find(a=>a.name===input.agent)
  if(!unit||unit.archived||!agent?.available||agent.archived||!d.leads.some(l=>l.id===input.leadId)||!input.slots.some(s=>slotAvailable(e,input.agent,s)))throw Error('Select a customer, available agent and at least one future slot.')
  const visit:Visit={...input,id:uid(),token:uid(),created:now(),slot:'',status:'Link ready',feedback:''}
  return {e:{...e,visits:[visit,...e.visits]},value:visit,data:leadEvent(d,input.leadId,'Created site visit booking link')}
 })
}
/** Each visit holds the agent for this long, as the planned database design does. */
export const visitMinutes=60
export function slotAvailable(e:Estate,agent:string,slot:string,except?:string){
 const person=e.agents.find(a=>a.name===agent),[start,end]=person?.hours.split(/[–-]/).map(x=>x.trim())??[]
 const time=slot.slice(11,16)
 return !!person?.available&&Date.parse(slot)>Date.now()&&(!start||!end||time>=start&&time<end)&&!e.visits.some(v=>v.id!==except&&v.agent===agent&&v.status==='Confirmed'&&Math.abs(Date.parse(v.slot)-Date.parse(slot))<visitMinutes*60000)
}
export function findVisit(token:string){
 const state=useCRM.getState()
 for(const workspace of state.workspaces.filter(w=>w.industry==='real')){
  const data=state.db[workspace.id],e=estate(data),visit=e.visits.find(v=>v.token===token)
  if(visit)return {workspace,e,visit}
 }
}
export function visitResponse(token:string,slot:string){
 const result=findVisit(token)
 if(!result)throw Error('Visit link unavailable.')
 const {workspace,visit}=result
 return transact({workspaceId:workspace.id,organisationId:workspace.org},(e,d)=>{
  const current=e.visits.find(v=>v.id===visit.id)!
  if(['Completed','Cancelled','No-show'].includes(current.status))throw Error('This visit can no longer be changed.')
  if(slot&&(!current.slots.includes(slot)||!slotAvailable(e,current.agent,slot,current.id)))throw Error('This time is no longer available.')
  const next:Visit={...current,slot:slot||current.slot,status:slot?'Confirmed':'Cancelled'}
  const ops=(d.extra.ops??{}) as OpsData,tasks=taskSeed(d,workspace).filter(task=>task.id!=='estate-visit-'+next.id)
  if(slot)tasks.unshift(record('estate-visit-'+next.id,'Site visit · '+(d.leads.find(l=>l.id===next.leadId)?.name??'Customer'),{owner:next.agent,date:slot.slice(0,10),customer:next.leadId,status:'Open',kind:'Appointment',priority:'High',reminder:'1 day before',recurrence:'Once'}))
  const data={...d,extra:{...d.extra,ops:{...ops,tasks}}}
  const updated={...e,visits:put(e.visits,next)}
  return {e:slot?runRule(updated,next.leadId,'rule-4'):updated,value:next,data:leadEvent(data,next.leadId,'Site visit '+next.status.toLowerCase(),slot?stageIf(d,'Site Visit Scheduled'):{})}
 },true)
}
export function stageIf(d:WorkspaceData,stage:string):Partial<Lead>{return d.stages.includes(stage)?{stage}:{}}
export function costDraft(e:Estate,d:WorkspaceData,leadId:string,unitId:string):QuoteDraft{
 const unit=e.units.find(x=>x.id===unitId),project=e.projects.find(x=>x.id===unit?.projectId),lead=d.leads.find(l=>l.id===leadId)
 if(!unit||unit.archived||!project||project.archived||!lead||inventoryStatus(e,unit)!=='Available')throw Error('Choose an available unit and a customer before creating a cost sheet.')
 const draft=createDraft(lead)
 draft.title=`${project.name} · ${unit.name} cost sheet`
 draft.requirements=`${project.location} · ${unit.area} ${unit.measure} · ${unit.bhk?unit.bhk+' BHK · ':''}${unit.facing} facing`
 draft.property={unitId,projectName:project.name,unitName:unit.name,area:unit.area,measure:unit.measure,configuration:unit.bhk?unit.bhk+' BHK':undefined,image:project.image||undefined}
 draft.packages[0].lines=[{id:uid(),description:'Base property price',specification:`${unit.area} ${unit.measure} · ₹${(unit.price/unit.area).toFixed(2)} per ${unit.measure}`,quantity:1,unit:'unit',rate:unit.price,discount:0,tax:null,optional:false,priceSource:'Reviewed inventory base price'}]
 draft.milestones='Confirm booking amount and remaining payment milestones.'
 return draft
}
export function reserve(scope:TenantScope,quoteId:string,expiry:string){
 const {workspace}=read(scope)
 return transact(scope,(e,d)=>{
  const q=business(d,workspace).quotes.find(q=>q.id===quoteId)
  if(!q||q.state!=='Accepted')throw Error('An accepted cost sheet is required.')
  const v=current(q),unit=e.units.find(u=>u.id===v.draft.property?.unitId)
  if(!unit||unit.archived||inventoryStatus(e,unit)!=='Available'||e.reservations.some(r=>r.quoteId===quoteId&&r.status!=='Cancelled'&&!isLapsed(r)))throw Error('The unit is no longer available or this cost sheet was already booked.')
  if(!expiry||expiry<day())throw Error('Provide a current or future expiry date.')
  const pkg=v.draft.packages.find(p=>p.id===q.responsePackage)??v.draft.packages[0]
  const r:Reservation={id:uid(),quoteId,unitId:unit.id,leadId:v.draft.leadId,expiry,created:now(),status:'Reserved',paid:0,total:calculate(v.draft,pkg).total,events:[]}
  const reservations=e.reservations.map(x=>x.unitId===unit.id&&isLapsed(x)?{...x,status:'Cancelled' as const}:x)
  return {e:{...e,reservations:[r,...reservations],units:put(e.units,unitHistory(unit,'Reserved','Reserved from '+q.number))},data:leadEvent(d,r.leadId,'Reserved '+unit.name,['Booking','Deal Closed'].includes(d.leads.find(l=>l.id===r.leadId)?.stage??'')?{}:stageIf(d,'Negotiation')),value:r}
 })
}
/** Who may approve refunds, extend holds, archive records and change commission or routing. */
export const approvers=['Owner','Admin','Super Admin']
export const canManage=(role:string)=>approvers.includes(role)
function manager(what:string){if(!canManage(useCRM.getState().role))throw Error('Only an Owner or Admin can '+what+'.')}
const rupees=(n:number)=>'₹'+n.toLocaleString('en-IN')
export const bookingAmountFor=(e:Estate,r:Reservation)=>e.projects.find(p=>p.id===e.units.find(u=>u.id===r.unitId)?.projectId)?.bookingAmount??0
export const isExpired=(r:Reservation)=>r.status==='Reserved'&&r.expiry<day()
/** An expired hold frees its unit only when no money was taken. A paid hold stays until it is extended or refunded. */
export const isLapsed=(r:Reservation)=>isExpired(r)&&r.paid===0
export type ReservationAction='book'|'cancel'|'close'|'pay'
/** Why an action is not allowed yet, or '' when it is. The screen and the change itself use the same answer. */
export function blockedReason(e:Estate,r:Reservation,action:ReservationAction):string{
 if(!['Reserved','Booked'].includes(r.status))return 'This reservation is closed.'
 if(r.cancellation&&['Requested','Approved'].includes(r.cancellation.status))return 'A cancellation is in progress.'
 if(isExpired(r)&&action!=='cancel')return r.paid?'The hold has expired. An Owner or Admin must extend it, or cancel and refund.':'The hold has expired.'
 if(action==='book'){
  if(r.status!=='Reserved')return 'This booking is already confirmed.'
  const amount=Math.min(bookingAmountFor(e,r),r.total)
  if(!amount)return 'Set a booking amount for this project in Inventory first.'
  if(r.paid<amount)return 'Record the booking amount of '+rupees(amount)+' first.'
 }
 if(action==='close'){
  if(r.status!=='Booked')return 'Confirm the booking first.'
  if(r.paid<r.total)return 'Record the full payment first. Outstanding: '+rupees(Math.round((r.total-r.paid)*100)/100)+'.'
 }
 if(action==='cancel'&&r.paid>0)return 'Money was received. Request a cancellation so the refund can be approved.'
 return ''
}
function change(scope:TenantScope,id:string,next:(r:Reservation,u:Unit,e:Estate,d:WorkspaceData)=>{r:Reservation;text:string;unit?:UnitStatus;lead?:Partial<Lead>}){
 return transact(scope,(e,d)=>{
  const r=e.reservations.find(x=>x.id===id),u=e.units.find(x=>x.id===r?.unitId)
  if(!r||!u)throw Error('This reservation is unavailable.')
  const result=next(r,u,e,d)
  return {e:{...e,reservations:put(e.reservations,result.r),units:result.unit?put(e.units,unitHistory(u,result.unit,result.text+' · '+id)):e.units},data:leadEvent(d,r.leadId,result.text+' · '+u.name,result.lead),value:result.r}
 })
}
const released=(d:WorkspaceData,leadId:string)=>d.leads.find(l=>l.id===leadId)?.stage==='Booking'?stageIf(d,'Negotiation'):{}
export function updateReservation(scope:TenantScope,id:string,action:ReservationAction,amount=0){
 return change(scope,id,(r,u,e,d)=>{
  const blocked=blockedReason(e,r,action)
  if(blocked)throw Error(blocked)
  if(action==='pay'){
   if(!Number.isFinite(amount)||amount<=0||Math.round((r.paid+amount)*100)>Math.round(r.total*100))throw Error('Payment must be positive and no greater than outstanding.')
   return {r:{...r,paid:Math.round((r.paid+amount)*100)/100,events:[...r.events,{date:now(),amount}]},text:'Recorded simulated booking payment of '+rupees(amount)}
  }
  if(action==='book')return {r:{...r,status:'Booked'},text:'Booking confirmed',unit:'Booked',lead:stageIf(d,'Booking')}
  if(action==='close')return {r:{...r,status:'Closed',closedAt:now()},text:'Deal closed',unit:'Sold',lead:{...stageIf(d,'Deal Closed'),value:r.total}}
  return {r:{...r,status:'Cancelled'},text:'Reservation cancelled',unit:'Available',lead:released(d,r.leadId)}
 })
}
export function extendHold(scope:TenantScope,id:string,expiry:string){
 manager('extend a hold')
 return change(scope,id,r=>{
  if(r.status!=='Reserved')throw Error('Only a hold can be extended.')
  if(!expiry||expiry<day()||expiry<=r.expiry)throw Error('Choose a later date than the current expiry.')
  return {r:{...r,expiry},text:'Hold extended to '+expiry}
 })
}
export function requestCancellation(scope:TenantScope,id:string,reason:string){
 return change(scope,id,r=>{
  if(!['Reserved','Booked'].includes(r.status)||r.paid<=0)throw Error('There is no paid reservation to cancel.')
  if(r.cancellation&&['Requested','Approved'].includes(r.cancellation.status))throw Error('A cancellation is already in progress.')
  if(!reason.trim())throw Error('Give the reason for the cancellation.')
  return {r:{...r,cancellation:{status:'Requested',reason:reason.trim(),requestedAt:now(),requestedBy:useCRM.getState().role,deduction:0,refund:0}},text:'Cancellation requested'}
 })
}
/** The approver states the deduction; no percentage is assumed. With nothing to refund, the unit is released at once. */
export function decideCancellation(scope:TenantScope,id:string,approve:boolean,deduction=0){
 manager('decide a cancellation')
 return change(scope,id,(r,_u,_e,d)=>{
  const c=r.cancellation
  if(c?.status!=='Requested')throw Error('There is no cancellation waiting for a decision.')
  const decided={decidedBy:useCRM.getState().role,decidedAt:now()}
  if(!approve)return {r:{...r,cancellation:{...c,...decided,status:'Rejected'}},text:'Cancellation rejected'}
  if(!Number.isFinite(deduction)||deduction<0||deduction>r.paid)throw Error('The deduction must be between zero and the amount paid.')
  const refund=Math.round((r.paid-deduction)*100)/100,cancellation={...c,...decided,status:'Approved' as const,deduction,refund}
  if(refund)return {r:{...r,cancellation},text:'Cancellation approved · refund due '+rupees(refund)}
  return {r:{...r,status:'Cancelled',cancellation:{...cancellation,status:'Refunded' as const}},text:'Cancellation approved · nothing to refund',unit:'Available',lead:released(d,r.leadId)}
 })
}
export function recordRefund(scope:TenantScope,id:string,reference:string){
 manager('record a refund')
 return change(scope,id,(r,_u,_e,d)=>{
  const c=r.cancellation
  if(c?.status!=='Approved')throw Error('There is no approved refund to record.')
  if(!reference.trim())throw Error('Enter the refund reference.')
  return {r:{...r,status:'Cancelled',cancellation:{...c,status:'Refunded',reference:reference.trim(),refundedAt:now()}},text:'Refund of '+rupees(c.refund)+' recorded · cancelled',unit:'Available',lead:released(d,r.leadId)}
 })
}
/** By hand a unit can only be opened or blocked. Reserved, Booked and Sold come from a reservation. */
export function manualStatusError(current:UnitStatus|undefined,next:UnitStatus){
 const byHand=(s:UnitStatus)=>s==='Available'||s==='Blocked'
 return current===next||byHand(next)&&(current===undefined||byHand(current))?'':'Reserved, Booked and Sold are set by Bookings. Here a unit can only be Available or Blocked.'
}
export function reofferVisit(scope:TenantScope,id:string,slots:string[]){
 const {workspace}=read(scope)
 return transact(scope,(e,d)=>{
  const current=e.visits.find(v=>v.id===id)
  if(!current||!['Link ready','Confirmed'].includes(current.status))throw Error('This visit can no longer be changed.')
  const wanted=[...new Set(slots.filter(Boolean))]
  if(!wanted.some(s=>slotAvailable(e,current.agent,s,id)))throw Error('Offer at least one free time in the agent’s working hours.')
  const visit:Visit={...current,slots:wanted,slot:'',status:'Link ready'}
  const ops=(d.extra.ops??{}) as OpsData,tasks=taskSeed(d,workspace).filter(task=>task.id!=='estate-visit-'+id)
  return {e:{...e,visits:put(e.visits,visit)},value:visit,data:leadEvent({...d,extra:{...d.extra,ops:{...ops,tasks}}},visit.leadId,'Offered new site visit times')}
 })
}

export const siteVisitService:SiteVisitService={offer:storeVisit,respond:visitResponse}
export const reservationService:PropertyReservationService={hold:reserve,transition:updateReservation}
