import {notFound} from 'next/navigation'
import {DEMO} from '../../../src/api/mode'
import {VisitPortal} from '../../../src/real-estate/portal'
import {LiveVisitPortal} from '../../../src/real-estate/portal-live'
/** A server link (43-character random token) works everywhere; sample links only in the demo. */
export default async function Page({params}:{params:Promise<{token:string}>}){
 const {token}=await params
 if(/^[A-Za-z0-9_-]{43}$/.test(token))return <LiveVisitPortal token={token}/>
 if(!DEMO)notFound()
 return <VisitPortal token={token}/>
}
