export type Question={id:string;label:string;required:boolean}
const pack=(segments:string[], prompts:string[], handover:string, scope:string)=>({segments,questions:prompts.map((label,i)=>({id:'q'+i,label,required:i<2})),handover,scope})
export const industryPacks:Record<string,ReturnType<typeof pack>>={
 real:pack(['Open ventures','Plots','Agricultural lands','Farmhouses','Apartments','Villas','Commercial properties'],['Preferred locality','Property type','Budget range','Purchase timeline','Financing requirements'],'Booking follow-up','Property and administrative services'),
 interiors:pack(['Residential interiors','Commercial interiors','Farmhouse interiors','Modular kitchens','Renovation'],['Property type','Rooms and dimensions','Design preferences','Budget range','Completion timeline'],'Interior project','Materials, labour and installation'),
 health:pack(['Cardiology','Orthopaedics','General medicine','Paediatrics','Diagnostics'],['Department','Reason for visit','Preferred appointment window','Insurance or cash'],'Appointment confirmation','Consultation and package estimate'),
 loans:pack(['Home loans','Personal loans','Business loans','Loan against property'],['Loan type','Loan amount needed','Monthly income','Employment type','Existing loans'],'Lender submission','Processing fee and service charges'),
 education:pack(['Schools','Colleges','Coaching','Educational consulting'],['Course preference','Preferred intake','Academic background','Admission requirements'],'Admission follow-up','Programme and administrative fees'),
 finance:pack(['Insurance','Personal loans','Business loans'],['Administrative enquiry type','Preferred contact window','Documents requested by customer'],'Administrative follow-up','Administrative service only'),
 security:pack(['CCTV','Security installation providers'],['Installation location','Camera requirements','Property size','Monitoring needs'],'Installation job','Equipment, materials and installation'),
 events:pack(['Event organisers','Venues','Wedding services'],['Event type','Event date','Venue','Guest count','Service requirements'],'Event project','Venue, staffing and service packages'),
 creative:pack(['Photography','Videography','Makeup','Printing','Design'],['Service requested','Delivery or event date','Deliverables','Usage and revision expectations'],'Production assignment','Deliverables, usage and revisions'),
 services:pack(['Corporate gifting','Consulting','Marketing agencies'],['Business objective','Delivery timeframe','Scope and stakeholders'],'Service assignment','Deliverables and service milestones'),
 custom:pack(['Tenant-defined'],['Customer requirements','Delivery timeframe','Budget range'],'Customer project','Tenant-defined deliverables')
}
export const getPack=(industry:string)=>industryPacks[industry]??industryPacks.custom
const segmentQuestions:Record<string,string>={
 'Open ventures':'Preferred venture layout and road access',Plots:'Preferred plot area and facing','Agricultural lands':'Existing access and irrigation information',Farmhouses:'Access, utilities and maintenance expectations',Apartments:'Preferred floor and unit configuration',Villas:'Preferred built-up area and outdoor space','Commercial properties':'Permitted use and access requirements',
 'Residential interiors':'Household requirements and room priorities','Commercial interiors':'Business hours and installation access','Farmhouse interiors':'Site access and weather-related material needs','Modular kitchens':'Kitchen layout and appliance dimensions',Renovation:'Existing finishes and demolition scope',
 Doctors:'New or returning administrative appointment',Psychologists:'Preferred contact method for scheduling',Therapists:'Session format requested', 'Wellness services':'Programme or service information requested',
 Schools:'Requested year group',Colleges:'Programme and entry term',Coaching:'Subjects and preferred batch timing','Educational consulting':'Application deadline and institutions of interest',
 Insurance:'Existing policy or new administrative enquiry','Personal loans':'Requested service appointment or document checklist','Business loans':'Business representative and contact availability',
 CCTV:'Existing camera points and recording locations','Security installation providers':'Installation access and handover contact',
 'Event organisers':'Run-of-show and supplier coordination',Venues:'Indoor or outdoor space and capacity','Wedding services':'Ceremony schedule and supplier requirements',
 Photography:'Coverage duration and image delivery format',Videography:'Coverage and recording deliverables',Makeup:'Number of people and service timings',Printing:'Print dimensions and finish',Design:'Required formats and review milestones',
 'Corporate gifting':'Recipient count and branding requirements',Consulting:'Stakeholders and decision deadline','Marketing agencies':'Campaign channels and reporting expectations',
 'Tenant-defined':'Additional business-specific constraints'
}
export function getQuestions(industry:string,segment?:string):Question[]{
 const standard=getPack(industry).questions, prompt=segment?segmentQuestions[segment]:undefined
 return prompt?[...standard,{id:'segment-'+segment,label:prompt,required:false}]:standard
}
