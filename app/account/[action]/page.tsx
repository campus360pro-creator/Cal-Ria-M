import {notFound} from 'next/navigation'
import {AccountLink,type AccountAction} from '../../../src/account'

const ACTIONS:AccountAction[]=['invite','reset','verify']

/** Where the emailed links land. The secret is after `#`, so it never reaches a server log. */
export default async function Page({params}:{params:Promise<{action:string}>}){
 const {action}=await params
 const known=ACTIONS.find(a=>a===action)
 if(!known)notFound()
 return <AccountLink action={known}/>
}
