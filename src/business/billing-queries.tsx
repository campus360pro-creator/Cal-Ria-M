'use client'

import {queryOptions,useQuery,useQueryClient} from '@tanstack/react-query'
import type {ReactNode} from 'react'
import type {TenantScope,WorkspaceData} from '../crm'
import {demoBilling} from './model'

const snapshots=new WeakMap<WorkspaceData,number>()
let nextSnapshot=0

function billingKey(scope:TenantScope,data:WorkspaceData){
 // Zustand replaces workspace snapshots when data changes. A read from an
 // older snapshot cannot fill the cache entry for the current one.
 let revision=snapshots.get(data)
 if(revision===undefined){
  revision=++nextSnapshot
  snapshots.set(data,revision)
 }
 return ['billing',scope.organisationId,scope.workspaceId,revision] as const
}

// Demo billing reads run without a network and never go stale (the snapshot revision in the key changes instead).
const demoQuery={staleTime:Infinity,networkMode:'always',retry:false} as const

/** Kept for call sites; the app-wide client comes from AppQueryProvider (src/api/session.tsx). */
export function BillingQueryProvider({children}:{children:ReactNode}){
 return <>{children}</>
}

export function useBillingUsage(scope:TenantScope,data:WorkspaceData){
 return useQuery(queryOptions({
  queryKey:[...billingKey(scope,data),'usage'],
  queryFn:()=>demoBilling.usage(scope),
  ...demoQuery,
 })).data??[]
}

export function useBillingPreview(scope:TenantScope,data:WorkspaceData){
 const client=useQueryClient()
 return (plan:string)=>client.fetchQuery({
  queryKey:[...billingKey(scope,data),'plan',plan],
  queryFn:()=>demoBilling.previewPlan(scope,plan),
  ...demoQuery,
 })
}
