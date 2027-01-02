import type {TenantScope} from '../crm'
import type {Question} from './industry'

export type QualificationStatus='Qualified'|'Follow-up required'|'Disqualified'|'Manual review'
export interface Qualification {leadId:string;answers:Record<string,string>;status:QualificationStatus;evidence:string;next:string;updated:string}
export type CallLanguage='English'|'Hindi'|'Telugu'|'Mixed'
export interface DemoCall {id:string;leadId:string;customer:string;campaignId?:string;language:CallLanguage;outcome:'Connected'|'Missed'|'Callback requested';duration:number;date:string;transcript:{offset:number;text:string;speaker?:string}[];summary:string;requirements:string;objections:string;callback?:string;notes?:string}
export interface Campaign {id:string;name:string;leadIds:string[];consentIds:string[];language:CallLanguage;agent:string;schedule:string;script:string;questions:string;retry:number;handover:string}
export type QuoteMode='Text'|'Voice'|'Image'|'Manual'
export type QuoteState='Draft'|'Pending approval'|'Approved'|'Sent'|'Accepted'|'Rejected'|'Revision requested'
export interface PriceItem {id:string;name:string;category:string;unit:string;cost:number;rate:number;tax:number;effective:string;validUntil:string;status:'Pending'|'Approved';version:number;source:string;hsn?:string;length?:number|null;width?:number|null;
 /** Fixed prices for some customer types, by type key. Others get the standard price less the type's discount. */
 tierRates?:Record<string,number>}
export type QuoteTheme='simple'|'prestige'|'offer'|'classic'|'modern'|'ledger'|'elegant'|'bold'|'minimal'
export interface CustomerType {key:string;name:string;discountPercent:number}
export type IdentityField='contact'|'phone'|'email'|'website'|'taxId'
export interface Watermark {fileId:string;position:'top'|'center'|'bottom';scale:number;opacity:number}
/** Where a list price was printed. */
export interface PriceOrigin {brand:string;catalogue:string;version:number;versionId:string;fileId:string;page:number;row:number;text:string}
type Side='left'|'center'|'right'
export interface TemplateLayout {name?:Side;customer?:Side;table?:Side;totals?:Side;wording?:Side;tableWidth?:number}
export interface QuoteTemplate {theme?:QuoteTheme;phone?:string;email?:string;website?:string;headerFields?:IdentityField[];footerFields?:IdentityField[];footerStyle?:'band'|'line'|'none';logoFileId?:string|null;watermark?:Watermark|null;
 /** Loaded for a download; never saved. */
 watermarkData?:string;taxId?:string;bankDetails?:string;id:string;name:string;version:number;status:'Draft'|'Active';header:string;footer:string;terms:string;color:string;logoName:string;businessName?:string;businessContact?:string;logoData?:string;logoPosition:'Left'|'Right';signature:string;paper:'A4'|'Letter';margin:number;typeface:'Sans'|'Serif';showTax:boolean;
 font?:'arial'|'calibri'|'georgia'|'times'|'verdana';textScale?:number;layout?:TemplateLayout;
 /** Wording copied from the Rules page when the quotation was written. */
 taxConditions?:string;exclusiveTerms?:string}
export interface QuoteLine {id:string;description:string;specification:string;quantity:number;unit:string;rate:number|null;discount:number;tax:number|null;optional:boolean;priceSource:string;cost?:number;section?:string;hsn?:string;
 /** The rate is a fixed price for the customer category, so the category discount is not taken again. */
 fixedPrice?:boolean;
 /** With both sides set, the billed measure is quantity × length × width. */
 length?:number|null;width?:number|null;priceItemId?:string;
 /** BSK offer: the erection part of the rate, and the description of materials. */
 erectionRate?:number;materials?:string;origin?:PriceOrigin;
 /** What the list says when somebody stated or typed another rate. */
 listRate?:number}
export interface QuotePackage {id:string;name:string;lines:QuoteLine[];warranty:string}
export interface QuoteDraft {
 /** The theme's fixed wording as changed on this quotation; '' means deleted. */
 wording?:Record<string,string>
 property?:{unitId:string;projectName:string;unitName:string;area:number;measure:string;configuration?:string;image?:string};leadId:string;customer:string;date?:string;customerType?:string;customerDetails?:string;hiddenSections?:('milestones'|'warranty'|'terms'|'notes')[];categoryDiscount?:{key:string;name:string;percent:number};title:string;requirements:string;validUntil:string;followUp:string;terms:string;notes:string;discount:number;taxInclusive:boolean;round:boolean;advance:number;milestones:string;template:QuoteTemplate;packages:QuotePackage[]}
export interface QuoteVersion {number:number;created:string;actor:string;reason:string;draft:QuoteDraft}
export interface QuoteEvent {date:string;actor:string;message:string;version:number}
export interface Quote {id:string;number:string;industry:string;created:string;actor:string;state:QuoteState;versions:QuoteVersion[];events:QuoteEvent[];deliveredVersion?:number;portalToken?:string;responsePackage?:string;projectId?:string;portalViewedAt?:string;archivedAt?:string;
 /** Live quotations only: the row version every write must match. */
 rowVersion?:number}
export interface Calculation {subtotal:number;discount:number;itemDiscount:number;categoryDiscount:number;overallDiscount:number;tax:number;rounding:number;total:number;advance:number;due:number;taxes:{rate:number;amount:number}[]}
export interface Project {id:string;quoteId:string;leadId:string;title:string;owner:string;deadline:string;amount:number;advance:number;status:'Planned'|'In progress'|'Complete';milestones:string;documents:string;created:string}
export interface QuotationAI {generate(input:{scope:TenantScope;mode:QuoteMode;description:string;draft:QuoteDraft}):Promise<{draft:QuoteDraft;missing:string[];simulated:true}>}
export interface QualificationService {save(scope:TenantScope,qualification:Qualification):Promise<void>;questions(scope:TenantScope):Promise<Question[]>}
export interface TelecallingService {simulate(scope:TenantScope,input:{leadId:string;language:CallLanguage;consent:true;campaignId?:string;transcript?:{offset:number;text:string;speaker?:string}[];duration?:number;summary?:string}):Promise<DemoCall>}
export interface QuotationService {save(scope:TenantScope,input:{id?:string;expectedVersion?:number;draft:QuoteDraft;reason:string}):Promise<Quote>;transition(scope:TenantScope,input:{id:string;expectedVersion:number;action:string;note?:string}):Promise<Quote>}
export interface PriceBookService {list(scope:TenantScope):Promise<PriceItem[]>;save(scope:TenantScope,item:PriceItem,expectedVersion?:number):Promise<PriceItem>}
export interface TemplateExtractionService {extract(scope:TenantScope,files:{name:string;size:number;type:string}[]):Promise<{template:QuoteTemplate;unapprovedPrices:PriceItem[];simulated:true}>}
export interface OperationsService {handover(scope:TenantScope,quoteId:string,input:Pick<Project,'title'|'owner'|'deadline'|'milestones'|'documents'>):Promise<Project>}
export interface CustomerDeliveryService {preview(scope:TenantScope,id:string,version:number):Promise<{token:string;expires:string}>;respond(token:string,response:'Accepted'|'Rejected'|'Revision requested',packageId:string):Promise<void>}
export interface BusinessMemoryService {search(scope:TenantScope,query:string):Promise<{id:string;title:string;source:string;approved:boolean}[]>}
export interface OwnerExchange {id:string;prompt:string;text:string;sources:string[];action?:{title:string;owner:string;date:string;kind?:'Task'|'Appointment'|'Follow-up'};approved?:boolean}
export interface AssistantService {preview(scope:TenantScope,prompt:string):Promise<{id:string;text:string;sources:string[];approvalRequired:boolean}>;approve(scope:TenantScope,id:string):Promise<void>}
export interface BillingService {usage(scope:TenantScope):Promise<{metric:string;quantity:number;unit:string}[]>;previewPlan(scope:TenantScope,planId:string):Promise<{planId:string;monthlyInr:number;trialDays:number}>}

export interface CalculationService {calculate(scope:TenantScope,draft:QuoteDraft,packageId:string):Promise<Calculation>}
export interface SecuritySettings {approvalLimitInr:number;retentionDays:number;linkExpiryDays:number;sessionMinutes:number;documentAccess:'Owners'|'Assigned team';requireConsent:boolean;allowIntegrations:boolean}
export interface AccessControlService {validate(scope:TenantScope,input:{resource:string;action:string;recordId?:string}):Promise<{allowed:boolean;reason?:string}>}
export interface StorageAccessService {requestUpload(scope:TenantScope,input:{filename:string;mediaType:string;bytes:number;purpose:string}):Promise<{id:string;uploadUrl:string;expiresAt:string}>}
