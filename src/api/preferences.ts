'use client'
import {useMutation,useQuery,useQueryClient} from '@tanstack/react-query'
import {useEffect,useRef} from 'react'
import {useCRM} from '../crm'
import {api,type Req,type Res} from './client'
import {useSession} from './session'

export type Preferences = Res<'preferencesGet'>
const key = (userId:string) => ['user',userId,'preferences'] as const

/** The signed-in user's own preferences (theme, notification switches). Works before a workspace exists. Null when signed out. */
export function usePreferences(){
 const session = useSession().data, client = useQueryClient()
 const userId = session?.user.id??''
 const q = useQuery({queryKey:key(userId),enabled:Boolean(userId),queryFn:()=>api<Preferences>('GET','/v1/me/preferences')})
 const save = useMutation({
  mutationFn:(body:Req<'preferencesUpdate'>)=>api<Preferences>('PATCH','/v1/me/preferences',{body}),
  onSuccess:data=>client.setQueryData(key(userId),data),
 })
 if(!userId) return null
 return {data:q.data,loading:q.isPending,error:q.error,save}
}

/**
 * Keeps the app theme and the saved preference together: a saved light/dark theme is applied after sign-in, and a theme the
 * user changes afterwards is saved. A saved "system" preference leaves the current theme alone. Mounted once, in the shell.
 */
export function usePreferencesSync(){
 const prefs = usePreferences(), theme = useCRM(s=>s.theme)
 const applied = useRef<string|null>(null), previous = useRef(theme), saved = prefs?.data?.theme
 // The latest saved value and save function, read by the theme-change effect without re-running it.
 const latest = useRef({saved,save:prefs?.save})
 latest.current = {saved,save:prefs?.save}
 useEffect(()=>{
  if(!saved||applied.current===saved) return
  applied.current = saved
  if(saved!=='system'&&saved!==theme) useCRM.setState({theme:saved})
 },[saved,theme])
 useEffect(()=>{
  const changedByUser = previous.current!==theme&&applied.current!==null
  previous.current = theme
  if(changedByUser&&latest.current.saved!==theme) latest.current.save?.mutate({theme})
 },[theme])
}
