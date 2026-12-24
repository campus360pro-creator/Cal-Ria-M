'use client'
import dynamic from 'next/dynamic'
import type {ReactNode} from 'react'
import {DEMO} from './api/mode'
import {useSession} from './api/session'

const Auth=dynamic(()=>import('./settings').then(m=>m.Auth))
const stay=()=>{}

/** Without the demo there is nothing to show before sign-in, or before the account has a workspace. */
export function Gate({children}:{children:ReactNode}){
 const session=useSession()
 if(DEMO||session.isError||session.data?.org) return children
 if(session.isPending) return <p role="status" className="muted p-6">Loading…</p>
 return <main className="gate"><Auth onClose={stay} initial={session.data?'workspace':'signin'}/></main>
}
