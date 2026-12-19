'use client'
import {useMutation,useQuery,useQueryClient} from '@tanstack/react-query'
import {api,type Req,type Res} from './client'
import {useLive} from './session'

export type TeamMember = Res<'memberList'>['items'][number]
export type TeamRole = Res<'roleList'>['items'][number]
export type LiveTeam = Res<'teamList'>['items'][number]

/**
 * Members, roles and teams of the workspace (Settings → Members and Teams). Null in demo mode. The reads need the
 * `admin` permission: without it the queries fail with 403 and `forbidden` is true, so the screen can say so.
 */
export function useWorkspaceTeam(){
 const live = useLive(), client = useQueryClient()
 const org = live?.session.org.id??''
 const enabled = Boolean(live)
 const members = useQuery({queryKey:['org',org,'members'],enabled,queryFn:()=>api<Res<'memberList'>>('GET','/v1/members',{query:{limit:100}})})
 const roles = useQuery({queryKey:['org',org,'roles'],enabled,queryFn:()=>api<Res<'roleList'>>('GET','/v1/roles')})
 const teams = useQuery({queryKey:['org',org,'teams'],enabled,queryFn:()=>api<Res<'teamList'>>('GET','/v1/teams')})
 const refresh = () => Promise.all(['members','teams','roles'].map(k=>client.invalidateQueries({queryKey:['org',org,k]})))
 const update = useMutation({
  mutationFn:(a:{userId:string;body:Req<'memberUpdate'>})=>api<Res<'memberUpdate'>>('PATCH',`/v1/members/${a.userId}`,{body:a.body}),
  onSettled:refresh,
 })
 const createTeam = useMutation({
  mutationFn:(body:Req<'teamCreate'>)=>api<Res<'teamCreate'>>('POST','/v1/teams',{body}),
  onSettled:refresh,
 })
 const setPermissions = useMutation({
  mutationFn:(a:{roleId:string;body:Req<'rolePermissionsSet'>})=>api<Res<'rolePermissionsSet'>>('PUT',`/v1/roles/${a.roleId}/permissions`,{body:a.body}),
  onSettled:refresh,
 })
 if(!live) return null
 const failed = [members,roles,teams].find(q=>q.error)?.error
 return {
  members:members.data?.items??[], roles:roles.data?.items??[], teams:teams.data?.items??[],
  loading:members.isPending||roles.isPending||teams.isPending,
  error:failed, forbidden:(failed as {status?:number}|undefined)?.status===403,
  me:live.session.user.id,
  update, createTeam, setPermissions,
 modules:roles.data?.modules??[], levels:roles.data?.levels??[],
 }
}
