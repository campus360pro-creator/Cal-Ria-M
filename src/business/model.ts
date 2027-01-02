import {isSeedWorkspace,owners,uid,useCRM,type Lead,type TenantScope,type Workspace,type WorkspaceData} from '../crm'
import {day,record,samplePeople,seedOperations,type OpsData} from '../operations-data'
import {qualifiedLeads} from '../report-figures'
import type {AssistantService,BillingService,BusinessMemoryService,Campaign,CustomerDeliveryService,DemoCall,OperationsService,OwnerExchange,PriceBookService,PriceItem,Project,Qualification,QualificationService,QuotationAI,Quote,QuoteDraft,QuoteLine,QuoteState,QuoteTemplate,QuotationService,TelecallingService,TemplateExtractionService} from './contracts'
import {calculate} from './quote-pricing'
export {calculate} from './quote-pricing'
import type {Brand} from './quote-templates'
import type {RulesProfile} from './quote-themes'
import {getPack,getQuestions,type Question} from './industry'

const now=()=>new Date().toISOString()
export const actor='Aarav Mehta'
export const blankLine=():QuoteLine=>({id:uid(),description:'',specification:'',quantity:1,unit:'unit',rate:null,discount:0,tax:null,optional:false,priceSource:'Manual entry'})
export const baseTemplate:QuoteTemplate={id:'standard',name:'Business proposal',version:1,status:'Active',header:'Quotation',footer:'Thank you for considering our proposal.',terms:'Work begins after written confirmation of scope and payment milestones.',color:'#3751e6',logoName:'',logoPosition:'Left',signature:'Authorised representative',paper:'A4',margin:16,typeface:'Sans',showTax:true}
export function createDraft(lead:Lead|undefined, template:QuoteTemplate=baseTemplate):QuoteDraft {
 return {leadId:lead?.id??'',customer:lead?.name??'',title:'',requirements:'',validUntil:day(30),followUp:day(3),terms:template.terms,notes:'',discount:0,taxInclusive:false,round:false,advance:0,milestones:'',template:{...template},packages:[{id:uid(),name:'Standard',lines:[blankLine()],warranty:''}]}
}
/** The heading is just "Quotation": the customer is named once, under it. Earlier drafts carried the name in it too. */
export const plainTitle=(d:{title:string;customer:string})=>{const m=d.title.match(/^(?:quotation|proposal) for (.+)$/i);return m&&[d.customer.trim().toLowerCase(),'customer'].includes(m[1].trim().toLowerCase())?'Quotation':d.title}
export const plainDraft=<T extends {title:string;customer:string}>(d:T):T=>plainTitle(d)===d.title?d:{...d,title:plainTitle(d)}
export function draftIssues(draft:QuoteDraft) {
 const issues:string[]=[]
 if(!draft.title.trim())issues.push('Quotation title')
 if(!draft.customer.trim())issues.push('Customer name')
 if(!draft.validUntil||draft.validUntil<day())issues.push('Current validity date')
 if(!Number.isFinite(draft.discount)||draft.discount<0||draft.discount>100)issues.push('Overall discount between 0 and 100')
 if(!Number.isFinite(draft.advance)||draft.advance<0)issues.push('Non-negative advance')
 for(const pkg of draft.packages){
   if(!pkg.name.trim())issues.push('Package name')
   if(!pkg.lines.some(l=>!l.optional))issues.push(`${pkg.name}: at least one included line`)
   pkg.lines.forEach((l,i)=>{
     // Says which item and what it lacks, in the words on the screen.
   const lacks=[!l.description.trim()&&'description',!l.unit.trim()&&'unit',!(Number.isFinite(l.quantity)&&l.quantity>0)&&'quantity',!(l.rate!==null&&Number.isFinite(l.rate)&&l.rate>=0)&&'rate',!(l.tax!==null&&Number.isFinite(l.tax)&&l.tax>=0&&l.tax<=100)&&'GST % (type it beside GST near the total; 0 if none)',!(Number.isFinite(l.discount)&&l.discount>=0&&l.discount<=100)&&'discount'].filter(Boolean)
   if(lacks.length)issues.push(`${draft.packages.length>1?pkg.name+', ':''}item ${i+1}${l.description.trim()?' ('+l.description.trim()+')':''} needs ${lacks.join(', ')}`)
   })
   if(draft.advance>calculate(draft,pkg).total)issues.push(`${pkg.name}: advance exceeds total`)
 }
 return issues
}
type QuoteDefaults={templateId:string;brand:Brand}
type ApprovalRules={ownerAbove:number;explainBelowCost:boolean}
type BusinessData={quoteRules?:RulesProfile;approvalRules?:ApprovalRules;quoteDefaults?:QuoteDefaults;quotes:Quote[];prices:PriceItem[];templates:QuoteTemplate[];qualifications:Qualification[];calls:DemoCall[];campaigns:Campaign[];projects:Project[];questions?:Question[];subIndustry?:string}
export const current=(quote:Quote)=>quote.versions[quote.versions.length-1]
export const isExpired=(quote:Quote)=>current(quote).draft.validUntil<day()&&['Approved','Sent'].includes(quote.state)
export const scopeOf=(w:Workspace):TenantScope=>({organisationId:w.org,workspaceId:w.id})
export const statusOf=(quote:Quote)=>isExpired(quote)?'Expired':quote.state
function demoHistory(data:WorkspaceData,workspace:Workspace) {
 if(!isSeedWorkspace(workspace.id))return {quotes:[],qualifications:[],calls:[]}
 const questions=getPack(workspace.industry).questions
 // Calls, qualifications and quotations belong to the sample leads only, never to records added later.
 const sampled=samplePeople(data.leads,workspace.industry).filter((lead):lead is Lead=>!!lead)
 const qualifications:Qualification[]=sampled.slice(0,6).map((lead,i)=>({
   leadId:lead.id,status:i<4?'Qualified':i===4?'Follow-up required':'Manual review',
   answers:Object.fromEntries(questions.map((question,j)=>[question.id,Object.values(lead.custom)[j]||['Reviewed scope with customer','Confirm during the next appointment','Discuss before approval'][j%3]])),
   evidence:'Fictional intake and follow-up notes.',next:i<4?'Prepare quotation or schedule an appointment':'Confirm remaining information',updated:lead.created
 }))
 const calls:DemoCall[]=sampled.slice(0,5).map((lead,i)=>({
   id:'call-demo-'+lead.id,leadId:lead.id,customer:lead.name,language:i%2?'English':'Telugu',
   outcome:i===2?'Missed':i===3?'Callback requested':'Connected',duration:i===2?0:48+i*15,date:lead.created,
   transcript:i===2?[]:[{offset:0,text:'Agent: Can we confirm your preferred contact time?'},{offset:15,text:'Customer: Please share the scope before we schedule.'}],
   summary:i===2?'Demo contact did not answer.':'Demo contact asked for written scope before confirming.',requirements:'Written scope and availability',objections:'Pricing and delivery require written confirmation',callback:i===3?day(1):undefined
 }))
 const opsSeed=seedOperations(data.leads,owners,workspace.industry)
 const sample=opsSeed.catalog,fixtureTax=Number(opsSeed.quotes[0].tax)
 const states:QuoteState[]=['Pending approval','Approved','Sent','Accepted','Accepted']
 const quoteLeads=sampled.slice(1,workspace.industry==='real'?6:5)
 const quotes:Quote[]=quoteLeads.map((lead,i)=>{
   const id='demo-quote-'+lead.id, state=states[i],item=sample[i%sample.length]
   const draft=createDraft(lead)
   const demoUnitIndex=[0,1,3,1,5][i]
   const demoUnit=demoUnitIndex===undefined?undefined:{unitId:`cedar-${demoUnitIndex}`,unitName:demoUnitIndex<3?String(101+demoUnitIndex):String(100+Math.floor(demoUnitIndex/3)*100+demoUnitIndex%3+1),area:1320+(demoUnitIndex%3)*210,price:9800000+demoUnitIndex*270000}
   const property=workspace.industry==='real'&&demoUnit?{...demoUnit,projectName:'Cedar Heights',measure:'sq ft' as const}:undefined
   draft.title=property?`Cedar Heights · ${property.unitName} cost sheet · ${lead.name}`:item.title+' · '+lead.name
   draft.requirements=property?'Kokapet, Hyderabad · 1,320 sq ft · 2 BHK · illustrative demo rate. Confirm charges and tax with the owner.':'Illustrative demo scope. Confirm delivery dates with the assigned owner.'
   draft.property=property
   draft.packages=[{id:id+'-standard',name:'Standard',warranty:'As stated in the verified contract',lines:[{...blankLine(),id:id+'-line',description:property?'Base property price':item.title,specification:property?`Cedar Heights · Unit ${property.unitName} · ${property.area} sq ft`:item.attributes,quantity:1,rate:property?property.price:Number(item.amount),tax:property?0:fixtureTax,priceSource:property?'Reviewed inventory base price · illustrative, tax requires owner review':'Reviewed demonstration fixture · v1'}]}]
   const created=lead.created, delivered=state==='Sent'||state==='Accepted'
   const events=[{date:created,actor,message:'Demo draft submitted',version:1}]
   if(state!=='Pending approval')events.push({date:created,actor,message:'Demo owner approval recorded',version:1})
   if(delivered)events.push({date:created,actor,message:'Simulated delivery',version:1})
   if(state==='Accepted')events.push({date:created,actor:lead.name,message:'Customer: Accepted',version:1})
   return {id,number:'Q-D00'+(i+1),industry:workspace.industry,created,actor,state,versions:[{number:1,created,actor,reason:'Reviewed demonstration fixture',draft}],events,...(delivered?{deliveredVersion:1,portalToken:id+'-portal'}:{}),...(state==='Accepted'?{responsePackage:draft.packages[0].id,portalViewedAt:created}:{})}
 })
 return {quotes,qualifications,calls}
}
export function business(data:WorkspaceData,workspace:Workspace):BusinessData {
 const saved=(data.extra.business??{}) as Partial<BusinessData>
 const ops=(data.extra.ops??{}) as OpsData
 const seed=demoHistory(data,workspace)
 const original=ops.quotes??(data.leads.length&&isSeedWorkspace(workspace.id)?seedOperations(data.leads,owners,workspace.industry).quotes:[])
 const imported:Quote[]=original.filter(row=>!saved.quotes?.some(q=>q.id===row.id)).map((row,i)=>{
   const lead=data.leads.find(l=>l.id===row.customer),draft=createDraft(lead)
   draft.packages[0].id=row.id+'-package'
   draft.title=row.title;draft.validUntil=row.date||day(30);draft.discount=Number(row.discount||0)
   draft.packages[0].lines=[]
   try {
    const rows=JSON.parse(row.lines||'[]') as {title:string;rate:number;quantity:number}[]
    draft.packages[0].lines=rows.map((line,index)=>({...blankLine(),id:row.id+'-line-'+index,description:line.title,rate:line.rate,quantity:line.quantity,tax:row.tax===''?null:Number(row.tax||0),priceSource:'Migrated quotation'}))
   }catch{}
   const date=row.created||day()
   return {id:row.id,number:'Q-L'+(i+1).toString().padStart(3,'0'),created:date,actor,industry:workspace.industry,state:'Draft',versions:[{number:1,created:date,actor,reason:'Imported from operational quotations',draft}],events:[]}
 })
 const catalog=ops.catalog??seedOperations(data.leads,owners,workspace.industry).catalog
 const prices:PriceItem[]=catalog.map(item=>({id:item.id,name:item.title,category:item.category,unit:'unit',cost:0,rate:Number(item.amount||0),tax:0,effective:day(),validUntil:'',status:'Pending',version:1,source:'Catalogue fixture · review rate and tax'}))
 return {quotes:[...(saved.quotes??seed.quotes),...imported],prices:saved.prices??prices,templates:saved.templates??[baseTemplate],qualifications:saved.qualifications??seed.qualifications,calls:saved.calls??seed.calls,campaigns:saved.campaigns??[],projects:saved.projects??[],questions:saved.questions,subIndustry:saved.subIndustry,quoteDefaults:saved.quoteDefaults,approvalRules:saved.approvalRules,quoteRules:saved.quoteRules}
}
export function read(scope:TenantScope){
 const s=useCRM.getState(),workspace=s.workspaces.find(w=>w.id===scope.workspaceId&&w.org===scope.organisationId),data=s.db[scope.workspaceId]
 if(!workspace||!data)throw Error('Workspace is unavailable.')
 return {data,workspace,state:s}
}
export function change<T>(scope:TenantScope,update:(b:BusinessData,d:WorkspaceData,w:Workspace)=>{value:T;business:BusinessData;data?:WorkspaceData},customer=false):T{
 const {state,data,workspace}=read(scope)
 if(!customer&&state.role==='Viewer')throw Error('Your demo role has read-only access.')
 const next=update(business(data,workspace),data,workspace)
 useCRM.setState({db:{...state.db,[workspace.id]:{...(next.data??data),extra:{...(next.data??data).extra,business:next.business}}}})
 return next.value
}
function put<T extends {id:string}>(items:T[],item:T){return items.some(i=>i.id===item.id)?items.map(i=>i.id===item.id?item:i):[item,...items]}
function logLead(data:WorkspaceData,id:string,text:string){
 return {...data,leads:data.leads.map(l=>l.id===id?{...l,activity:[{id:uid(),text,date:now()},...l.activity]}:l)}
}
function replaceQuote(b:BusinessData,quote:Quote){return {...b,quotes:put(b.quotes,quote)}}
function getQuote(b:BusinessData,id:string){const q=b.quotes.find(q=>q.id===id);if(!q)throw Error('Quotation unavailable.');return q}
export const canApprove=(role:string)=>['Owner','Admin','Super Admin'].includes(role)
export const hasBelowCost=(draft:QuoteDraft)=>draft.packages.some(pkg=>pkg.lines.some(line=>!line.optional&&line.cost!==undefined&&line.rate!==null&&line.rate<line.cost))
export function canReviewQuotation(role:string,draft:QuoteDraft,rules?:ApprovalRules){
 const threshold=rules?.ownerAbove??0
 const ownerRequired=threshold>0&&draft.packages.some(pkg=>calculate(draft,pkg).total>=threshold)
 return canApprove(role)&&(!ownerRequired||role==='Owner'||role==='Super Admin')
}
export const saveApprovalRules=(scope:TenantScope,rules:ApprovalRules)=>change(scope,b=>{
 if(!canApprove(useCRM.getState().role))throw Error('Only an owner or administrator can configure approval rules.')
 if(!Number.isFinite(rules.ownerAbove)||rules.ownerAbove<0)throw Error('Enter a non-negative approval amount.')
 return {value:undefined,business:{...b,approvalRules:rules}}
})
export const isEditableQuotation=(quote:Quote)=>!quote.archivedAt&&['Draft','Approved','Revision requested','Rejected'].includes(quote.state)
export const canArchiveQuotation=(quote:Quote)=>!!quote.archivedAt||(!quote.projectId&&!quote.deliveredVersion&&['Draft','Rejected','Revision requested'].includes(quote.state))
export const canDeleteQuotation=(quote:Quote)=>!!quote.archivedAt&&!quote.number.startsWith('Q-L')&&quote.state==='Draft'&&!quote.projectId&&!quote.deliveredVersion&&quote.versions.length===1&&quote.events.every(event=>event.message!=='Requested owner approval')
export function manageQuotation(scope:TenantScope,id:string,expectedVersion:number,action:'archive'|'restore'|'delete'|'duplicate'){
 return change(scope,(b,data,workspace)=>{
  const quote=getQuote(b,id), version=current(quote)
  if(version.number!==expectedVersion)throw Error('The quotation changed. Refresh and try again.')
  if(action==='delete'){
   if(!canDeleteQuotation(quote))throw Error('Only archived, unused drafts can be deleted.')
   return {value:undefined,business:{...b,quotes:b.quotes.filter(item=>item.id!==id)}}
  }
  if(action==='duplicate'){
   const created=now(),draft=structuredClone(version.draft)
   draft.validUntil=day(30);draft.followUp=day(3)
   if(draft.leadId&&!data.leads.some(lead=>lead.id===draft.leadId))draft.leadId=''
   const copy:Quote={id:uid(),number:nextQuoteNumber(b),industry:workspace.industry,created,actor,state:'Draft',versions:[{number:1,created,actor,reason:'Duplicated from '+quote.number,draft}],events:[]}
   return {value:copy,business:replaceQuote(b,copy),data:logLead(data,draft.leadId,copy.number+' duplicated from '+quote.number)}
  }
  if(!canArchiveQuotation(quote))throw Error('This quotation is active in a business workflow.')
  const archivedAt=action==='archive'?quote.archivedAt??now():undefined
  const next={...quote,archivedAt}
  return {value:next,business:replaceQuote(b,next)}
 })
}
function nextQuoteNumber(b:BusinessData){
 return 'Q-'+String(Math.max(1000,...b.quotes.map(quote=>Number(quote.number.slice(2))).filter(Number.isFinite))+1)
}
const actions:Record<string,{from:QuoteState[];to:QuoteState;event:string;owner?:true}>={
 submit:{from:['Draft'],to:'Pending approval',event:'Requested owner approval'},
 approve:{from:['Pending approval'],to:'Approved',event:'Approved by owner',owner:true},
 revise:{from:['Pending approval'],to:'Revision requested',event:'Requested modification',owner:true},
 reject:{from:['Pending approval'],to:'Rejected',event:'Rejected in approval',owner:true},
 deliver:{from:['Approved'],to:'Sent',event:'Simulated delivery created'}
}
export const quoteService:QuotationService={
 async save(scope,input){return change(scope,(b,data,workspace)=>{
   const previous=input.id?getQuote(b,input.id):undefined
   if(previous&&current(previous).number!==input.expectedVersion)throw Error('The quotation changed. Reload before editing.')
   if(previous&&!isEditableQuotation(previous))throw Error('This quotation is locked in its current workflow.')
   const stamp=now()
   const draft=structuredClone(input.draft)
   if(draft.leadId&&!data.leads.some(l=>l.id===draft.leadId))throw Error('Choose an available lead.')
   if(previous?.state==='Draft'&&JSON.stringify(current(previous).draft)===JSON.stringify(draft))return {value:previous,business:b}
   const version={number:previous?current(previous).number+1:1,created:stamp,actor,reason:input.reason||'Edited quotation',draft}
   const quote:Quote={id:uid(),number:nextQuoteNumber(b),industry:workspace.industry,created:stamp,actor,state:'Draft',versions:[],events:[],...previous,deliveredVersion:undefined,portalToken:undefined,responsePackage:undefined,portalViewedAt:undefined}
   quote.state='Draft';quote.versions=[...quote.versions,version];quote.events=[...quote.events,{date:stamp,actor,message:version.reason,version:version.number}]
   return {value:quote,business:replaceQuote(b,quote),data:logLead(data,draft.leadId,`${quote.number} draft v${version.number} saved`)}
 })},
 async transition(scope,{id,expectedVersion,action,note}){return change(scope,(b,data)=>{
   const q=getQuote(b,id),version=current(q),rule=actions[action]
   if(q.archivedAt||version.number!==expectedVersion||!rule||!rule.from.includes(q.state))throw Error('This action is unavailable for the current version.')
   if(rule.owner&&!canReviewQuotation(useCRM.getState().role,version.draft,b.approvalRules))throw Error('This quotation requires an eligible owner or administrator.')
   if(action==='approve'&&b.approvalRules?.explainBelowCost&&hasBelowCost(version.draft)&&!note?.trim())throw Error('Add a reason for approving a below-cost item.')
   if(['submit','approve','deliver'].includes(action)&&draftIssues(version.draft).length)throw Error('Resolve the quotation requirements before continuing.')
   const next={...q,state:rule.to,events:[...q.events,{date:now(),actor,message:rule.event+(note?.trim()?' · '+note.trim():''),version:version.number}]}
   if(action==='deliver'){next.deliveredVersion=version.number;next.portalToken=uid()}
   return {value:next,business:replaceQuote(b,next),data:logLead(data,version.draft.leadId,`${q.number}: ${rule.event}`)}
 })}
}
export function findPortal(token:string){
 const state=useCRM.getState()
 for(const w of state.workspaces){
   const data=state.db[w.id]
   const quote=business(data,w).quotes.find(q=>q.portalToken===token)
   const version=quote?.versions.find(v=>v.number===quote.deliveredVersion)
   if(quote&&version){const display=(data.extra.settings as {brandName?:string}|undefined)?.brandName;return {workspace:w,quote,version,brand:display&&display!==w.name?display:w.org}}
 }
}
export const deliveryService:CustomerDeliveryService={
 async preview(scope,id,version){const {data,workspace}=read(scope),q=getQuote(business(data,workspace),id);if(!q.portalToken||q.deliveredVersion!==version)throw Error('Simulate delivery first.');return {token:q.portalToken,expires:current(q).draft.validUntil}},
 async respond(token,response,packageId){
   const target=findPortal(token)
   if(!target)throw Error('Quotation unavailable.')
   change(scopeOf(target.workspace),(b,data)=>{
     const q=getQuote(b,target.quote.id),v=target.version
     if(q.state!=='Sent'||q.portalToken!==token||v.draft.validUntil<day()||!v.draft.packages.some(p=>p.id===packageId))throw Error('This quotation can no longer be answered.')
     const next:Quote={...q,state:response,responsePackage:packageId,events:[...q.events,{date:now(),actor:v.draft.customer,message:'Customer: '+response,version:v.number}]}
     return {value:undefined,business:replaceQuote(b,next),data:logLead(data,v.draft.leadId,`${q.number}: customer ${response.toLowerCase()}`)}
   },true)
 }
}
export const opsService:OperationsService={async handover(scope,quoteId,input){return change(scope,(b,data,w)=>{
 const q=getQuote(b,quoteId),v=current(q),pkg=v.draft.packages.find(p=>p.id===q.responsePackage)
 if(q.state!=='Accepted'||q.projectId||!pkg)throw Error('An accepted quotation without a handover is required.')
 if(!input.title.trim()||!input.owner||!input.deadline||input.deadline<day())throw Error('Provide a project title, owner and upcoming deadline.')
 const totals=calculate(v.draft,pkg)
 const project:Project={...input,id:uid(),quoteId,leadId:v.draft.leadId,amount:totals.total,advance:totals.advance,status:'Planned',created:now()}
 const ops=(data.extra.ops??{}) as OpsData,seed=seedOperations(data.leads,owners,w.industry)
 const task=record(uid(),'Confirm delivery for '+project.title,{owner:project.owner,date:project.deadline,status:'Open',kind:'Task',priority:'High',customer:project.leadId,project:project.id,reminder:'1 day before',recurrence:'Once'})
 const payment=record(uid(),'Review payment milestones for '+project.title,{owner:project.owner,date:project.deadline,status:'Open',kind:'Follow-up',priority:'Normal',customer:project.leadId,project:project.id,reminder:'On due date',recurrence:'Once'})
 const next=logLead({...data,extra:{...data.extra,ops:{...ops,tasks:[task,payment,...(ops.tasks??seed.tasks)]}}},project.leadId,`${getPack(w.industry).handover} created · ${q.number}`)
 return {value:project,business:{...replaceQuote(b,{...q,projectId:project.id,events:[...q.events,{date:now(),actor,message:'Operational handover created',version:v.number}]}),projects:[project,...b.projects]},data:next}
})}}

export const qualificationService:QualificationService={
 async questions(scope){const {data,workspace}=read(scope);return business(data,workspace).questions??getQuestions(workspace.industry,business(data,workspace).subIndustry)},
 async save(scope,q){change(scope,(b,d,w)=>{
   if(!d.leads.some(l=>l.id===q.leadId))throw Error('Lead unavailable.')
   if(q.status==='Qualified'&&(b.questions??getQuestions(w.industry,b.subIndustry)).some(i=>i.required&&!q.answers[i.id]?.trim()))throw Error('Complete the required qualification responses.')
   return {value:undefined,business:{...b,qualifications:[q,...b.qualifications.filter(old=>old.leadId!==q.leadId)]},data:logLead(d,q.leadId,'Qualification: '+q.status)}
 })}
}
export const callingService:TelecallingService={async simulate(scope,input){return change(scope,(b,d)=>{
 const lead=d.leads.find(l=>l.id===input.leadId)
 if(!lead||input.consent!==true)throw Error('Select a customer with confirmed demo consent.')
 const transcript={English:['Hello, may I confirm your requirements?','Please share the scope and available times.','I will prepare a written follow-up.'],Hindi:['नमस्ते, क्या हम आपकी ज़रूरतों की पुष्टि करें?','कृपया विवरण और उपलब्ध समय भेजें।','मैं लिखित जानकारी भेजने की तैयारी करूँगा।'],Telugu:['నమస్కారం, మీ అవసరాలను నిర్ధారించవచ్చా?','దయచేసి వివరాలు మరియు అందుబాటులో ఉన్న సమయాలు పంపండి.','నేను తదుపరి వివరాలు సిద్ధం చేస్తాను.'],Mixed:['Hello, क्या अभी बात कर सकते हैं?','Please send the scope and available times.','ధన్యవాదాలు, వివరాలు సిద్ధం చేస్తాను.']}
 const qualification=b.qualifications.find(q=>q.leadId===lead.id)
 const call:DemoCall={id:uid(),leadId:lead.id,customer:lead.name,campaignId:input.campaignId,language:input.language,outcome:'Connected',duration:input.duration??47,date:now(),transcript:input.transcript?.length?input.transcript:transcript[input.language].map((text,i)=>({offset:i*13,text})),summary:input.summary||'Simulated customer asked for written scope and available times.',requirements:Object.values(qualification?.answers??{}).filter(Boolean).join(' · ')||'Written scope and available dates',objections:'Pricing and timeline require confirmation.'}
 return {value:call,business:{...b,calls:[call,...b.calls]},data:logLead(d,lead.id,'Simulated qualifying call completed')}
})}}
export const quoteAI:QuotationAI={async generate({scope,description,draft}){
 read(scope)
 const lines=description.split(/\n|;/).map(s=>s.trim()).filter(Boolean).slice(0,10)
 if(!lines.length)throw Error('Confirm customer requirements before generating.')
 const next=structuredClone(draft)
 next.title ||= 'Quotation'
 next.requirements=description
 next.packages[0].lines=lines.map(description=>({...blankLine(),description}))
 return {draft:next,missing:['Confirm quantities and units','Select approved prices or enter reviewed rates and taxes'],simulated:true}
}}
export const pricesService:PriceBookService={
 async list(scope){const {data,workspace}=read(scope);return business(data,workspace).prices},
 async save(scope,item,expectedVersion){return change(scope,b=>{
   const previous=b.prices.find(p=>p.id===item.id)
   if(previous&&previous.version!==expectedVersion)throw Error('This price changed. Refresh and try again.')
   if(item.status==='Approved'&&!canApprove(useCRM.getState().role))throw Error('Owner review is required.')
   if(!item.name.trim()||!item.unit.trim()||![item.cost,item.rate,item.tax].every(v=>Number.isFinite(v)&&v>=0)||item.tax>100||!item.effective||item.validUntil&&item.validUntil<item.effective)throw Error('Check the price, tax, unit and validity dates.')
   if(b.prices.some(p=>p.id!==item.id&&p.name.trim().toLowerCase()===item.name.trim().toLowerCase()&&p.unit===item.unit))throw Error('This price item already exists.')
   const next={...item,version:previous?previous.version+1:1}
   return {value:next,business:{...b,prices:put(b.prices,next)}}
 })}
}
export const extractionService:TemplateExtractionService={async extract(scope,files){
 read(scope)
 if(files.length<5||files.length>10||files.some(f=>!f.size||f.size>15*1024*1024||! /\.(pdf|docx|xlsx|csv|jpe?g|png)$/i.test(f.name)))throw Error('Provide 5–10 supported, non-empty files of at most 15 MB each.')
 return {template:{...baseTemplate,id:uid(),name:'Imported layout draft',status:'Draft',logoName:'',header:'Proposal · review source header',footer:'Review business contact and signature fields',terms:''},unapprovedPrices:[],simulated:true}
}}
export const isUsablePrice=(p:PriceItem)=>p.status==='Approved'&&p.effective<=day()&&(!p.validUntil||p.validUntil>=day())
export const taskSeed=(d:WorkspaceData,w:Workspace)=>((d.extra.ops as OpsData|undefined)?.tasks??seedOperations(d.leads,owners,w.industry).tasks)
export function useBusiness(){
 const {workspaceId,workspaces,db,role,notify}=useCRM()
 const workspace=workspaces.find(w=>w.id===workspaceId)!
 return {workspace,data:db[workspaceId],b:business(db[workspaceId],workspace),scope:scopeOf(workspace),role,notify}
}
/** Many prices in one write of the browser store. Items already listed (same name and unit) are left as they are. */
export const importPrices=(scope:TenantScope,items:PriceItem[],approve:boolean)=>change(scope,b=>{
 const known=new Set(b.prices.map(p=>(p.name+'|'+p.unit).toLowerCase()))
 const fresh=items.filter(p=>!known.has((p.name+'|'+p.unit).toLowerCase())).map(p=>({...p,status:approve&&canApprove(useCRM.getState().role)?'Approved' as const:'Pending' as const}))
 return {value:fresh.length,business:{...b,prices:[...fresh,...b.prices]}}
})
export const deletePrice=(scope:TenantScope,id:string)=>change(scope,b=>{
 if(useCRM.getState().role==='Viewer')throw Error('Your demo role has read-only access.')
 return {value:undefined,business:{...b,prices:b.prices.filter(p=>p.id!==id)}}
})
export const approvePrices=(scope:TenantScope,ids:string[])=>change(scope,b=>{
 if(!canApprove(useCRM.getState().role))throw Error('Only an owner or administrator can approve prices.')
 const chosen=new Set(ids)
 return {value:undefined,business:{...b,prices:b.prices.map(p=>chosen.has(p.id)?{...p,status:'Approved' as const,version:p.version+1}:p)}}
})
export const saveQuoteRules=(scope:TenantScope,quoteRules:RulesProfile)=>change(scope,b=>{
 if(!canApprove(useCRM.getState().role))throw Error('Only an owner or administrator can change the quotation rules.')
 return {value:undefined,business:{...b,quoteRules}}
})
export const saveQuoteDefaults=(scope:TenantScope,quoteDefaults:QuoteDefaults)=>change(scope,b=>({
 value:undefined,business:{...b,quoteDefaults}
}))
export const saveBusinessSettings=(scope:TenantScope,values:Pick<BusinessData,'questions'|'subIndustry'>)=>change(scope,b=>({value:undefined,business:{...b,...values}}))
export const saveCampaign=(scope:TenantScope,campaign:Campaign)=>change(scope,b=>({value:undefined,business:{...b,campaigns:put(b.campaigns,campaign)}}))
export const saveTemplate=(scope:TenantScope,template:QuoteTemplate)=>change(scope,b=>{
 if(template.status==='Active'&&!canApprove(useCRM.getState().role))throw Error('Owner approval is required.')
 if(!template.name.trim()||!template.header.trim())throw Error('Provide a template name and document header.')
 const old=b.templates.find(x=>x.id===template.id)
 const next={...template,version:old?old.version+1:1}
 return {value:next,business:{...b,templates:put(b.templates,next)}}
})
export const demoBilling:BillingService={
 async usage(scope){const {data,workspace}=read(scope),b=business(data,workspace);return [{metric:'Calling minutes',quantity:Math.round(b.calls.reduce((n,c)=>n+c.duration,0)/60),unit:'min'},{metric:'Telephony',quantity:b.calls.length,unit:'calls'},{metric:'Quotations',quantity:b.quotes.reduce((n,q)=>n+q.versions.length,0),unit:'versions'},{metric:'WhatsApp',quantity:0,unit:'real sends'},{metric:'AI requests',quantity:b.calls.length,unit:'simulations'},{metric:'Document processing',quantity:0,unit:'files indexed'},{metric:'Storage',quantity:0,unit:'MB uploaded'}]},
 async previewPlan(scope,planId){const {data}=read(scope),plan=(data.extra.commercial??{}) as {monthlyInr?:number;trialDays?:number};return {planId,monthlyInr:plan.monthlyInr??0,trialDays:plan.trialDays??60}}
}
export const assistantService:AssistantService={
 async preview(scope,prompt){
  const {data,workspace}=read(scope),b=business(data,workspace),task=taskSeed(data,workspace).filter(t=>t.status==='Open'),open=b.quotes.filter(q=>['Draft','Pending approval'].includes(q.state))
  const ops={...seedOperations(data.leads,owners,workspace.industry),...((data.extra.ops??{}) as OpsData)}
  const overdue=ops.bookings.filter(book=>book.status!=='Cancelled'&&book.date<day()&&Number(book.amount)>ops.payments.filter(p=>p.booking===book.id&&p.status==='Paid').reduce((n,p)=>n+Number(p.amount),0))
  const answer=/overdue.*payment|payment.*overdue/i.test(prompt)?{text:`${overdue.length} overdue bookings with outstanding balances. Review payment history before following up.`,sources:['Bookings','Payment history']}
   :/quot/i.test(prompt)?{text:`${open.length} quotations need drafting or approval.`,sources:['Quotation workspace']}
   :/lead/i.test(prompt)?{text:`${data.leads.length} leads, including ${qualifiedLeads(data.leads,data.stages,b.qualifications,workspace.industry).length} qualified.`,sources:['Lead list','Qualification records']}
   :/task|callback|meeting|appoint/i.test(prompt)?{text:`${task.length} open activities, including ${task.filter(x=>x.date<day()).length} overdue.`,sources:['Workspace tasks and appointments']}
   :{text:'Clarify whether you want to review leads, quotations, tasks or overdue payments.',sources:[]}
  return {id:uid(),...answer,approvalRequired:/create|schedule|assign/i.test(prompt)}
 },
 async approve(scope,id){
  if(!canApprove(useCRM.getState().role))throw Error('An owner or administrator must confirm this action.')
  change(scope,(b,data,workspace)=>{
   const account=data.extra.ownerAccount as {enabled?:boolean;permissions?:string}|undefined
   if(!account?.enabled||account.permissions==='Read summaries only')throw Error('Enable the verified owner mapping and task permissions first.')
   const history=(data.extra.ownerChat??[]) as OwnerExchange[],exchange=history.find(item=>item.id===id)
   if(!exchange?.action)throw Error('This preview has no available action.')
   if(exchange.approved)return {value:undefined,business:b}
   const action=exchange.action,ops=(data.extra.ops??{}) as OpsData
   const task=record(id,action.title,{owner:action.owner,date:action.date,status:'Open',kind:action.kind??'Follow-up',priority:'Normal',recurrence:'Once',reminder:'On due date'})
   return {value:undefined,business:b,data:{...data,extra:{...data.extra,ownerChat:history.map(item=>item.id===id?{...item,approved:true}:item),ops:{...ops,tasks:[task,...taskSeed(data,workspace).filter(t=>t.id!==id)]}}}}
  })
 }
}

export function markPortalViewed(token:string) {
 const target=findPortal(token)
 if(!target||target.quote.portalViewedAt||target.version.draft.validUntil<day())return
 change(scopeOf(target.workspace),(b)=>{
  const q=getQuote(b,target.quote.id)
  if(q.portalViewedAt)return {value:undefined,business:b}
  const date=now()
  const next:Quote={...q,portalViewedAt:date,events:[...q.events,{date,actor:target.version.draft.customer,message:'Customer opened local portal',version:target.version.number}]}
  return {value:undefined,business:replaceQuote(b,next)}
 },true)
}

export function memorySources(b:BusinessData,workspace:Workspace){
 return [{id:'profile',title:workspace.org,type:'Business profile',ref:'settings'},
 ...b.templates.filter(t=>t.status==='Active').map(t=>({id:t.id,title:t.name,type:'Active template · v'+t.version,ref:'quotes/templates'})),
 ...b.prices.filter(isUsablePrice).map(p=>({id:p.id,title:p.name,type:'Approved price · v'+p.version,ref:'quotes/price-books'})),
 ...b.quotes.filter(q=>['Approved','Sent','Accepted'].includes(q.state)).map(q=>({id:q.id,title:current(q).draft.title,type:'Reviewed quotation · v'+current(q).number,ref:'quotes/'+q.id}))]
}
export const memoryService:BusinessMemoryService={async search(scope,query){
 const {data,workspace}=read(scope)
 return memorySources(business(data,workspace),workspace).filter(item=>item.title.toLowerCase().includes(query.trim().toLowerCase())).map(item=>({id:item.id,title:item.title,source:item.ref,approved:true}))
}}
