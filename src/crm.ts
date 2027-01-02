import {create} from 'zustand'
import {contactErrors,EMAIL_ERROR,isValidEmail,isValidPhone,PHONE_ERROR} from './validation/contact'
import {persist} from 'zustand/middleware'
import {isRuled} from './domain-rules'
import {z} from 'zod'

export type Field = {id:string; label:string; type:'text'|'number'|'date'|'select'; required:boolean; options?:string[]}
export type Lead = {id:string;name:string;company:string;email:string;phone:string;stage:string;owner:string;source:string;value:number;intent:number;risk:number;verified:boolean;created:string;tags:string[];custom:Record<string,string>;activity:{id:string;text:string;date:string}[];noContact?:boolean;reached?:string[];approval?:{by:string;date:string}}
export type Workspace = {id:string;org:string;name:string;industry:string}
export type WorkspaceData = {leads:Lead[]; extra:Record<string,unknown>; stages:string[]; fields:Field[]; modules:string[]}
export type Template = {name:string;lead:string;deal:string;catalog:string;booking:string;appointment:string;stages:string[];fields:Field[];modules:string[];metrics:[string,string];workflow:string}
export const uid = () => globalThis.crypto?.randomUUID?.() ?? (Date.now().toString(36) + Math.random().toString(36).slice(2))
export const money = (value:number) => new Intl.NumberFormat('en-IN',{style:'currency',currency:'INR',maximumFractionDigits:0}).format(value)
/** Dates on quotations: always dd/mm/yyyy. */
export const dmy = (day:string) => day.slice(0,10).split('-').reverse().join('/')
export const dateLabel = (value:string) => new Intl.DateTimeFormat('en-IN',{day:'numeric',month:'short',year:'numeric'}).format(new Date(value))
const moduleIds = ['dashboard','leads','deals','contacts','companies','tasks','calendar','catalog','quotes','bookings','payments','inbox','marketing','analytics','intelligence','research','agents','voice','automation','knowledge']
function template(name:string,lead:string,deal:string,catalog:string,booking:string,appointment:string,stages:string[],fieldNames:string[],metrics:[string,string],modules:string[]=moduleIds):Template {
  return {name,lead,deal,catalog,booking,appointment,stages,metrics,modules,workflow:`New ${lead.toLowerCase()} → Validate contact → Assign owner`,fields:fieldNames.map((label,i)=>({id:label.toLowerCase().replaceAll(' ','-'),label,type:i===1?'date':'text',required:false}))}
}
export const templates:Record<string,Template> = {
  general:template('Sales & services','Lead','Deal','Catalogue','Bookings','Meetings',['New lead','Contacted','Qualified','Proposal','Won'],['Business requirement','Decision date'],['Total leads','Pipeline value']),
  real:template('Real estate','Enquiry','Property deal','Properties','Bookings','Site visits',['New Lead','Contacted','Qualified','Interested','Properties Shared','Site Visit Scheduled','Site Visit Completed','Negotiation','Booking','Deal Closed','Lost','On Hold'],['Preferred locality','Site visit date','Unit preference'],['Property enquiries','Inventory pipeline']),
  education:template('Admissions','Student enquiry','Admission','Courses','Admissions','Counselling',['New enquiry','Counselling','Application','Fee pending','Admitted'],['Course preference','Intake date'],['Student enquiries','Admission pipeline']),
  auto:template('Automobile','Vehicle enquiry','Sales order','Vehicles','Reservations','Test drives',['New enquiry','Test drive','Quote sent','Finance','Delivered'],['Preferred vehicle','Test drive date'],['Vehicle enquiries','Order pipeline']),
  interiors:template('Interiors','Client enquiry','Design project','Services','Project bookings','Consultations',['New enquiry','Consultation','Measurement','Proposal','Signed'],['Property type','Measurement date','Design brief'],['Client enquiries','Project pipeline']),
  services:template('IT & professional services','Prospect','Engagement','Service catalogue','Contracts','Discovery meetings',['New prospect','Discovery','Scoping','Proposal','Contracted'],['Service requirement','Discovery date'],['Prospects','Engagement pipeline']),
  health:template('Hospital','Patient enquiry','Treatment plan','Departments','Appointments','Appointments',['New enquiry','Called back','Appointment booked','Visited','Follow-up due','Treatment started'],['Department','Preferred appointment date','Symptoms or reason'],['Patient enquiries','Treatment pipeline'],moduleIds.filter(id=>id!=='marketing')),
  loans:template('Loans','Loan enquiry','Loan application','Loan products','Disbursals','Document pickups',['New enquiry','Eligibility check','Documents pending','Sent to lender','Sanctioned','Disbursed'],['Loan type','Document pickup date','Monthly income'],['Loan enquiries','Loan amount in process']),
  retail:template('Retail','Customer enquiry','Order','Products','Reservations','Consultations',['New enquiry','Contacted','Quoted','Payment pending','Fulfilled'],['Product interest','Delivery date'],['Customer enquiries','Order pipeline']),
  travel:template('Travel','Trip enquiry','Itinerary','Packages','Reservations','Trip planning',['New enquiry','Planning','Itinerary sent','Deposit due','Confirmed'],['Destination','Departure date'],['Trip enquiries','Itinerary pipeline']),
  recruitment:template('Recruitment','Candidate','Placement','Open roles','Placements','Interviews',['New candidate','Screening','Interview','Offer','Placed'],['Target role','Interview date'],['Candidates','Placement pipeline'],moduleIds.filter(id=>id!=='catalog')),
  finance:template('Finance administration','Service enquiry','Service request','Services','Service bookings','Consultations',['New enquiry','Contacted','Documents requested','Review scheduled','Completed'],['Service requested','Preferred contact date'],['Service enquiries','Service pipeline']),
  security:template('Security installation','Installation enquiry','Installation opportunity','Equipment','Installations','Site surveys',['New enquiry','Site survey','Scoped','Quoted','Scheduled'],['Installation location','Survey date'],['Installation enquiries','Installation pipeline']),
  events:template('Events','Event enquiry','Event opportunity','Event services','Event projects','Venue visits',['New enquiry','Briefing','Venue selected','Quoted','Confirmed'],['Event type','Event date'],['Event enquiries','Event pipeline']),
  creative:template('Creative services','Creative enquiry','Production opportunity','Creative services','Productions','Briefings',['New enquiry','Briefing','Scoped','Quoted','Confirmed'],['Deliverable','Delivery date'],['Creative enquiries','Production pipeline']),
  custom:template('Custom business','Record','Opportunity','Offerings','Orders','Appointments',['Incoming','In progress','Review','Approved','Complete'],['Requirement','Target date'],['Incoming records','Opportunity pipeline']),
}
export const owners=['Aarav Mehta','Priya Sharma','Neha Reddy','Vihaan Patel']
export const sources=['Website','Referral','Google Ads','WhatsApp','Meta Ads','Walk-in']
const people=['Ananya Rao','Rahul Desai','Kavya Menon','Rohan Iyer','Meera Shah','Arjun Nair','Diya Kapoor','Siddharth Jain','Sneha Kulkarni','Aditya Banerjee','Ishita Verma','Karan Malhotra','Aditi Sinha','Vikram Das','Nisha Pillai','Dev Joshi','Sana Khan','Kabir Roy','Ayesha Mirza','Harsh Gupta','Rekha Shetty','Yash Prasad','Nandini Bhat','Manav Sen']
const intakeDays=[0,0.5,1,1.6,2.5,3,3.4,4,4.5,5,6,7,8,9,10,11,13,17,17.5,18,19,21,23,26]
const companies=['Aster & Co.','Bluepeak Systems','Meridian Labs','Solstice Advisory','Evergreen Ventures','Terraworks','Cedarline Studio','Nexora Technologies']
// One demo per business type. `org` is only the sample business name printed on quotations.
const workspaces:Workspace[]=[
 {id:'habitat',name:'Real estate',org:'Habitat Collective',industry:'real'},
 {id:'studio',name:'Interiors',org:'Nest & Grain Interiors',industry:'interiors'},
 {id:'academy',name:'Admissions',org:'Meridian Academy',industry:'education'},
 {id:'clinic',name:'Hospital',org:'Sunrise Multispeciality Hospital',industry:'health'},
 {id:'hq',name:'Sales & services',org:'Caliberont Technologies',industry:'general'},
 {id:'lending',name:'Loans',org:'Trustline Loan Services',industry:'loans'},
]
export const businessTypes:Record<string,string>={real:'Projects, site visits and bookings',interiors:'Consultations, designs and site work',education:'Enquiries, counselling and admissions',health:'Patient calls and appointments',general:'Leads, proposals and deals',loans:'Applications, documents and disbursals'}
export const isSeedWorkspace=(id:string)=>workspaces.some(w=>w.id===id)
const sampleRequirements:Record<string,string[]> = {
 general:['Vendor consolidation','Quarterly support','New branch rollout'],
 real:['Kokapet','Nallagandla','Gachibowli'],
 education:['Business analytics diploma','Foundation programme','Executive certificate'],
 auto:['Hybrid crossover','City touring edition','Compact hatchback'],
 interiors:['2 BHK apartment','Independent villa','Commercial office'],
 services:['Infrastructure migration','Product discovery','Managed support'],
 health:['Cardiology','Orthopaedics','General medicine'],
 loans:['Home loan','Personal loan','Business loan'],
 retail:['Commercial supply kit','Everyday supply bundle','Installation service'],
 travel:['Coorg','Munnar','Goa'],
 recruitment:['Account manager','Product designer','Operations analyst'],
 custom:['Initial assessment','Standard offering','Ongoing support']
}
function initial(workspace:Workspace,seed=true):WorkspaceData {
  const t=templates[workspace.industry], requirements=sampleRequirements[workspace.industry]??sampleRequirements.custom
  const stamp=Date.now()
  const leads:Lead[]=seed?people.map((name,i)=>{
    const created=new Date(stamp-intakeDays[i]*86400000).toISOString()
    const source=sources[i%6], segment=i%requirements.length
    const custom:Record<string,string>={}
    for(const [index,field] of t.fields.entries()){
      const detail=workspace.industry==='real'?['2 BHK','3 BHK','3 BHK with study'][segment]:'Discuss during consultation'
      custom[field.id]=field.type==='date'?new Date(stamp+(i%12+1)*86400000).toISOString().slice(0,10):index===0?requirements[segment]:detail
    }
    const realEstateStages=[0,1,2,3,4,5,6,7,8,9,10,11,0,2,4,6,8,9,1,3,5,7,9,10]
    return {id:`${workspace.id}-${i}`,name,company:workspace.industry==='general'?companies[i%companies.length]:workspace.org,email:name.toLowerCase().replace(' ','.')+'@example.com',phone:`+91 90000 ${10000+i}`,stage:workspace.industry==='real'?t.stages[realEstateStages[i%realEstateStages.length]]:t.stages[[0,2,1,3,2,4,1,0][i%8]],owner:owners[i%4],source,value:(65000+(i*37000)%430000)*(workspace.industry==='real'?18:workspace.industry==='loans'?6:workspace.industry==='health'?0.4:1),intent:45+(i*13)%55,risk:(i*17)%76,verified:i%4!==0,created,tags:[['Inbound','Priority','Partner'][i%3]],custom,activity:[{id:`seed-${i}`,text:`Received via ${source}`,date:created}]}
  }):[]
  return {leads,stages:[...t.stages],fields:t.fields,modules:[...t.modules],extra:{}}
}
type State = {workspaceId:string;workspaces:Workspace[];db:Record<string,WorkspaceData>;role:string;theme:'light'|'dark';notifications:{id:string;message:string;read:boolean}[];patch:(fn:(d:WorkspaceData)=>WorkspaceData)=>void;notify:(message:string)=>void;readNotifications:()=>void;switchWorkspace:(id:string)=>void;changeIndustry:(id:string)=>void;addWorkspace:(name:string,org:string,industry:string)=>void;openLiveWorkspace:(unitId:string,name:string,org:string,industry:string)=>void;setRole:(role:string)=>void;toggleTheme:()=>void;resetWorkspace:()=>void}
export const useCRM=create<State>()(persist((set)=>({
 workspaceId:'hq',workspaces,db:Object.fromEntries(workspaces.map(w=>[w.id,initial(w)])),role:'Owner',theme:'light',notifications:[{id:'intro',message:'Your sales workspace is ready to explore.',read:false}],
 patch:fn=>set(s=>({db:{...s.db,[s.workspaceId]:fn(s.db[s.workspaceId])}})),
 notify:message=>set(s=>({notifications:[{id:uid(),message,read:false},...s.notifications].slice(0,40)})),
 readNotifications:()=>set(s=>({notifications:s.notifications.map(n=>({...n,read:true}))})),
 switchWorkspace:id=>set(s=>s.db[id]?{workspaceId:id}:s),
 changeIndustry:id=>set(s=>{
   const t=templates[id]
   if(!t)return s
   const d=s.db[s.workspaceId]
   return {workspaces:s.workspaces.map(w=>w.id===s.workspaceId?{...w,industry:id}:w),db:{...s.db,[s.workspaceId]:{...d,stages:[...t.stages],modules:[...t.modules],fields:[...t.fields,...d.fields.filter(f=>!t.fields.some(tf=>tf.id===f.id)&&!Object.values(templates).some(template=>template.fields.some(tf=>tf.id===f.id)))],leads:d.leads.map(l=>{
     let at=Math.min(Math.max(d.stages.indexOf(l.stage),0),t.stages.length-1)
     // Changing the business type must not close a record that was still open.
     if(isRuled(id)&&at===t.stages.length-1&&l.stage!==d.stages.at(-1))at-=1
     return {...l,stage:t.stages[at]}
    })}}}
 }),
 addWorkspace:(name,org,industry)=>set(s=>{
   const w={id:uid(),name,org,industry:templates[industry]?industry:'general'}
   return {workspaces:[...s.workspaces,w],workspaceId:w.id,db:{...s.db,[w.id]:initial(w,false)}}
 }),
// A signed-in business unit's own local store: starts empty (no sample records) and is never shared with another
 // unit or organisation using this browser. Screens not yet connected to the API read and write here.
 openLiveWorkspace:(unitId,name,org,industry)=>set(s=>{
   const id='live:'+unitId,w={id,name,org,industry:templates[industry]?industry:'general'}
   return {workspaceId:id,workspaces:[...s.workspaces.filter(x=>x.id!==id),w],db:s.db[id]?s.db:{...s.db,[id]:initial(w,false)}}
 }),
 resetWorkspace:()=>set(s=>{
  const w=s.workspaces.find(w=>w.id===s.workspaceId)
  if(!w||!['Owner','Admin','Super Admin'].includes(s.role))return s
  return {db:{...s.db,[w.id]:initial(w,workspaces.some(item=>item.id===w.id))}}
 }),
 setRole:role=>set({role}),toggleTheme:()=>set(s=>({theme:s.theme==='light'?'dark':'light'}))
}),{name:'cal-ria-workspaces-v1',skipHydration:true,version:3,migrate:(persisted,version)=>{
 const state=persisted as State
 if(!state?.db||!state.workspaces)return state
 // v2: workspaces became business types; rename the seeded ones and add the new types.
 const seeded=Object.fromEntries(workspaces.map(w=>[w.id,w]))
 state.workspaces=[...workspaces.map(w=>({...w,industry:state.workspaces.find(x=>x.id===w.id)?.industry??w.industry})),...state.workspaces.filter(w=>!seeded[w.id])]
 for(const w of workspaces)if(!state.db[w.id]||(version<3&&w.id==='lending'))state.db={...state.db,[w.id]:initial(w)}
 const legacy=['New enquiry','Contacted','Site visit','Negotiation','Booked']
 const names:Record<string,string>={'New enquiry':'New Lead','Site visit':'Site Visit Scheduled','Booked':'Booking'}
 const db={...state.db}
 for(const w of state.workspaces.filter(w=>w.industry==='real')){
  const data=db[w.id]
  if(!data||data.stages.join('|')!==legacy.join('|'))continue
  db[w.id]={...data,stages:[...templates.real.stages],leads:data.leads.map(l=>({...l,stage:names[l.stage]??l.stage}))}
 }
 return {...state,db}
}}))

export const leadInput = z.object({name:z.string().trim().min(1,'Enter a name.'),company:z.string(),email:z.string().refine(v=>!v||isValidEmail(v),EMAIL_ERROR),phone:z.string().refine(v=>!v.trim()||isValidPhone(v),PHONE_ERROR),stage:z.string(),owner:z.string(),source:z.string(),value:z.number().finite().nonnegative()})
export type LeadInput = z.infer<typeof leadInput>
export interface TenantScope { organisationId:string; workspaceId:string }
export interface CRMService { list(scope:TenantScope):Promise<Lead[]>; save(scope:TenantScope,lead:Lead):Promise<Lead>; remove(scope:TenantScope,ids:string[]):Promise<void> }
export interface PermissionContext extends TenantScope {role:string;can:(action:string,resource:string)=>boolean}
export interface IntegrationConfig {id:string;provider:string;status:'simulated'|'disconnected'}
export interface AIActionPreview {id:string;kind:string;workspaceId:string;summary:string;requiresApproval:true}
function scoped(scope:TenantScope) {
 const state=useCRM.getState()
 if(!state.workspaces.some(w=>w.id===scope.workspaceId&&w.org===scope.organisationId))throw new Error('Workspace unavailable')
 return state.db[scope.workspaceId]
}
function updateLeads(scope:TenantScope,change:(leads:Lead[])=>Lead[]) {
 scoped(scope)
 useCRM.setState(s=>({db:{...s.db,[scope.workspaceId]:{...s.db[scope.workspaceId],leads:change(s.db[scope.workspaceId].leads)}}}))
}
export const mockCRM:CRMService={
 async list(scope){return structuredClone(scoped(scope).leads)},
 async save(scope,lead){
  const stored=scoped(scope).leads.find(l=>l.id===lead.id)
  const wrong=contactErrors({email:lead.email===stored?.email?'':lead.email,phone:lead.phone===stored?.phone?'':lead.phone})
  if(wrong.email||wrong.phone)throw new Error(wrong.email??wrong.phone)
  updateLeads(scope,ls=>ls.some(l=>l.id===lead.id)?ls.map(l=>l.id===lead.id?lead:l):[lead,...ls]);return lead
 },
 async remove(scope,ids){updateLeads(scope,ls=>ls.filter(l=>!ids.includes(l.id)))}
}
export function downloadCsv(filename:string,rows:(string|number)[][]) {
 const cell=(v:string|number)=>`"${String(typeof v==='string'&&/^[\s]*[=+@-]/.test(v)?"'"+v:v).replaceAll('"','""')}"`
 const url=URL.createObjectURL(new Blob([rows.map(row=>row.map(cell).join(',')).join('\r\n')],{type:'text/csv;charset=utf-8'}))
 const link=document.createElement('a');link.href=url;link.download=filename;link.click();setTimeout(()=>URL.revokeObjectURL(url),1000)
}

export const plural = (word:string) => /[^aeiou]y$/i.test(word) ? word.slice(0,-1)+'ies' : word+'s'
export function visibleFields(data:WorkspaceData) {
 const config=data.extra.settings as {hiddenFields?:string[];fieldOrder?:string[]}|undefined
 const order=config?.fieldOrder??[]
 return data.fields.filter(f=>f.required||!config?.hiddenFields?.includes(f.id)).sort((a,b)=>{
   const rank=(id:string)=>order.includes(id)?order.indexOf(id):order.length
   return rank(a.id)-rank(b.id)
 })
}
