import {notFound} from 'next/navigation'
import {DEMO} from '../../../src/api/mode'
import {CustomerQuote} from '../../../src/business/portal'
/** Sample quotations only: real ones have no customer link yet. */
export default async function Page({params}:{params:Promise<{token:string}>}){
 if(!DEMO)notFound()
 return <CustomerQuote token={(await params).token}/>
}
