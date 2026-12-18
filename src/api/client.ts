import type {operations} from './schema'

type Json<R> = R extends {content:{'application/json':infer B}} ? B : never
type Op = keyof operations
/** Response body of a route (its 200 or 201 response). Route names match `packages/contracts/src/routes.ts`. */
export type Res<O extends Op> = operations[O] extends {responses:infer R} ? (R extends {200:infer A} ? Json<A> : R extends {201:infer C} ? Json<C> : never) : never
/** Request body of a route. */
export type Req<O extends Op> = operations[O] extends {requestBody?:{content:{'application/json':infer B}}} ? B : never

/** The backend's ErrorBody as an Error: branch on `code`, show `message` and `requestId`. */
export class ApiError extends Error {
 constructor(readonly status:number, readonly code:string, message:string, readonly requestId?:string, readonly details?:unknown){super(message)}
 /** Message for the UI, with the request id support needs. */
 get display(){return this.requestId?`${this.message} (ref ${this.requestId.slice(0,8)})`:this.message}
}

const CSRF = {'x-requested-with':'voice-ai'}

type Options = {body?:unknown; query?:Record<string,string|number|boolean|undefined|null>; ifMatch?:number}

/**
 * Calls the backend through the same-origin `/api` proxy (next.config.mjs), so the httpOnly session cookie is sent
 * automatically. Writes carry the CSRF header; edits carry `If-Match: "<rowVersion>"`.
 */
export async function api<T>(method:'GET'|'POST'|'PATCH'|'PUT'|'DELETE', path:string, opts:Options={}):Promise<T> {
 const qs = new URLSearchParams()
 for(const [k,v] of Object.entries(opts.query??{})) if(v!==undefined&&v!==null&&v!=='') qs.set(k,String(v))
 const headers:Record<string,string> = method==='GET'?{}:{...CSRF}
 if(opts.body!==undefined) headers['content-type']='application/json'
 if(opts.ifMatch!==undefined) headers['if-match']=`"${opts.ifMatch}"`
 let res:Response
 try{
  res = await fetch(`/api${path}${qs.size?`?${qs}`:''}`,{method,headers,credentials:'same-origin',body:opts.body===undefined?undefined:JSON.stringify(opts.body)})
 }catch{
  throw new ApiError(0,'network','Cannot reach the server. Check your connection and try again.')
 }
 if(res.status===204) return undefined as T
 const body = await res.json().catch(()=>null) as {error?:{code:string;message:string;requestId?:string;details?:unknown}}|null
 if(!res.ok){
  const e = body?.error
  throw new ApiError(res.status, e?.code??'internal', e?.message??`Request failed (${res.status}).`, e?.requestId, e?.details)
 }
 return body as T
}

/** Query keys: everything a screen shows is keyed by organisation and business unit, so switching either refetches. */
export const keys = {
 me: ['me'] as const,
 providers: ['auth','providers'] as const,
 catalog: ['catalog','industry-templates'] as const,
 units: (org:string) => ['org',org,'units'] as const,
 unit: (org:string,unit:string) => ['org',org,'unit',unit] as const,
 pipelines: (org:string,unit:string) => ['org',org,'unit',unit,'pipelines'] as const,
 sources: (org:string,unit:string) => ['org',org,'unit',unit,'lead-sources'] as const,
 leads: (org:string,unit:string,params:Record<string,string>={}) => ['org',org,'unit',unit,'leads',params] as const,
 leadCounts: (org:string,unit:string) => ['org',org,'unit',unit,'leads','counts'] as const,
 notifications: (org:string) => ['org',org,'notifications'] as const,
}
