import {notFound} from 'next/navigation'
import {DEMO} from '../../../src/api/mode'
import {VisitPortal} from '../../../src/real-estate/portal'
/** Sample site visits only. */
export default async function Page({params}:{params:Promise<{token:string}>}){
 if(!DEMO)notFound()
 return <VisitPortal token={(await params).token}/>
}
