'use client'
import {useMutation,useQuery,useQueryClient} from '@tanstack/react-query'
import {api,keys,type Res} from './client'
import {useLive} from './session'

type List = Res<'notificationList'>
// Only the small unread-count call is polled, and only while the tab is visible (TanStack's default), so an idle
// browser does not keep the serverless database awake (Campus 360 lesson 5).
const POLL_MS = 60_000

/** The signed-in user's notifications in the current workspace. Null in demo mode. */
export function useLiveNotifications(open:boolean){
 const live = useLive(), client = useQueryClient()
 const org = live?.session.org.id??''
 const key = keys.notifications(org)
 const count = useQuery({queryKey:[...key,'unread'],enabled:Boolean(live),refetchInterval:POLL_MS,queryFn:()=>api<Res<'notificationUnreadCount'>>('GET','/v1/notifications/unread-count')})
 const list = useQuery({queryKey:[...key,'list'],enabled:Boolean(live)&&open,queryFn:()=>api<List>('GET','/v1/notifications',{query:{limit:20}})})
 const refresh = () => client.invalidateQueries({queryKey:key})
 const read = useMutation({mutationFn:(id:string)=>api('POST',`/v1/notifications/${id}/read`),onSettled:refresh})
 const readAll = useMutation({mutationFn:()=>api('POST','/v1/notifications/read-all'),onSettled:refresh})
 if(!live) return null
 return {unread:count.data?.count??0,items:list.data?.items??[],loading:list.isPending,error:list.error,read:read.mutate,readAll:()=>readAll.mutate()}
}
