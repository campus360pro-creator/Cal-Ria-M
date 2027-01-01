'use client'
import {ScrollFade,useScrollFade} from '@/components/foundations/scroll-fade/scroll-fade'
import {CommandPalette,CommandPaletteItem,CommandPaletteSection} from '@/components/base/command-palette/command-palette'
import {Notification,NotificationViewport} from '@/components/base/notification/notification'
import {Skeleton} from '@/components/base/skeleton/skeleton'
import {business,current,taskSeed} from './business/model'
import {estate} from './real-estate/model'
import {owners} from './crm'
import {seedOperations,type OpsData} from './operations-data'
import {useLiveLeads} from './api/leads'
import {RiPlayCircleLine} from '@remixicon/react'
import {useEffect,useLayoutEffect,useRef,useState} from 'react'
import {useAppearanceBoot} from './appearance'
import {cx} from '@/utils/cx'
import {Home} from './home'
import {switchWorkspace as switchOrg,useLive,useSession,useSignOut} from './api/session'
import {useLiveNotifications} from './api/notifications'
import dynamic from 'next/dynamic'
import {Activity,AudioLines,Bell,BookOpen,Box,Briefcase,Building2,CalendarDays,ChartNoAxesCombined,Check,ChevronDown,ChevronsUpDown,CircleDollarSign,CircleHelp,Command,Contact,FileText,FlaskConical,GraduationCap,Grid2X2,Inbox,Landmark,LayoutDashboard,ListTodo,MessageSquareText,Moon,Plus,Search,Settings,ShieldCheck,SlidersHorizontal,Sofa,Stethoscope,Star,Sun,Users,Workflow} from 'lucide-react'
import {businessTypes,plural,templates,useCRM} from './crm'
import {Avatar} from './dashboard'
import {Dialog,LeadEditor,RecordDetail,Records} from './records'
import {usePreferencesSync} from './api/preferences'
import {useLiveFavourites,useLiveSearch} from './api/shell'
import {useUnitSettingsSync} from './api/config'
import {DEMO} from './api/mode'
const DemoWalkthrough=dynamic(()=>import('./demo').then(m=>m.DemoWalkthrough))
const loading = () => <div className="space-y-4 p-4" role="status" aria-label="Loading workspace module"><Skeleton shape="text" className="h-6 w-44"/><Skeleton className="h-36 w-full"/></div>
const WorkspaceSettings = dynamic(()=>import('./settings').then(m=>m.Settings),{loading})
const Auth = dynamic(()=>import('./settings').then(m=>m.Auth),{loading})
const Copilot = dynamic(()=>import('./studios').then(m=>m.Copilot),{loading})
const Studios = dynamic(()=>import('./studios').then(m=>m.Studios),{loading})
const Quotations=dynamic(()=>import('./business/quotations').then(m=>m.Quotations),{loading})
const QualificationWorkspace=dynamic(()=>import('./business/workspaces').then(m=>m.QualificationWorkspace),{loading})
const Telecalling=dynamic(()=>import('./business/workspaces').then(m=>m.Telecalling),{loading})
const VoiceDesk=dynamic(()=>import('./business/voice-desk').then(m=>m.VoiceDesk),{loading})
const Projects=dynamic(()=>import('./business/workspaces').then(m=>m.Projects),{loading})
const OwnerAssistant=dynamic(()=>import('./business/workspaces').then(m=>m.OwnerAssistant),{loading})
const BusinessMemory=dynamic(()=>import('./business/workspaces').then(m=>m.BusinessMemory),{loading})
const SecurityControls=dynamic(()=>import('./business/workspaces').then(m=>m.SecurityControls),{loading})
const Commercial=dynamic(()=>import('./business/commercial').then(m=>m.Commercial),{loading})
const LiveInventoryPage=dynamic(()=>import('./real-estate/inventory-live').then(m=>m.LiveInventoryPage),{loading})
const LiveEnquiriesPage=dynamic(()=>import('./real-estate/sales-live').then(m=>m.LiveEnquiriesPage),{loading})
const LiveMatchingPage=dynamic(()=>import('./real-estate/sales-live').then(m=>m.LiveMatchingPage),{loading})
const LiveBookingsPage=dynamic(()=>import('./real-estate/deals-live').then(m=>m.LiveBookingsPage),{loading})
const LiveAgentsPage=dynamic(()=>import('./real-estate/deals-live').then(m=>m.LiveAgentsPage),{loading})
const LiveBookingFilePage=dynamic(()=>import('./real-estate/booking-file-live').then(m=>m.LiveBookingFilePage),{loading})
const LiveReportsPage=dynamic(()=>import('./real-estate/reports-live').then(m=>m.LiveReportsPage),{loading})
const LiveRulesPage=dynamic(()=>import('./real-estate/rules-live').then(m=>m.LiveRulesPage),{loading})
const LiveIntegrationsPage=dynamic(()=>import('./real-estate/rules-live').then(m=>m.LiveIntegrationsPage),{loading})
const LiveVisitsPage=dynamic(()=>import('./real-estate/sales-live').then(m=>m.LiveVisitsPage),{loading})
const RealEstateWorkspace=dynamic(()=>import('./real-estate/workspace').then(m=>m.RealEstateWorkspace),{loading})
const Modules = dynamic(()=>import('./modules').then(m=>m.Modules),{loading})

const navigation=[
 {name:'Home',icon:LayoutDashboard,items:[['dashboard','Home',LayoutDashboard]]},
 {name:'Leads',icon:Users,items:[['leads','All leads',Users],['inbox','Inbox',Inbox],['estate/intake','Property enquiries',Inbox],['contacts','Customers',Contact],['estate/match','Find properties',SlidersHorizontal]]},
 {name:'Calls',icon:AudioLines,items:[['telecalling','Calls',AudioLines]]},
 {name:'Calendar',icon:CalendarDays,items:[['calendar','Calendar',CalendarDays],['estate/visits','Site visits',CalendarDays],['tasks','Tasks',ListTodo]]},
 {name:'Deals',icon:CircleDollarSign,items:[['quotes','Quotations',FileText],['estate/inventory','Inventory',Building2],['estate/reservations','Bookings',CircleDollarSign],['bookings','Bookings',CalendarDays],['payments','Payments',CircleDollarSign],['projects','Delivery',Box],['catalog','Catalogue',Box]]},
 {name:'Reports',icon:ChartNoAxesCombined,items:[['analytics','Analytics',ChartNoAxesCombined],['marketing','Marketing',Activity],['intelligence','Lead intelligence',ShieldCheck]]},
 {name:'More',icon:Workflow,items:[['automation','Workflows',Workflow],['voice','Voice agent',AudioLines],['agents','AI agents',SlidersHorizontal],['estate/integrations','Integrations',Box],['estate/team','Agents & team',Users],['owner-assistant','WhatsApp assistant',MessageSquareText],['memory','Business memory',BookOpen],['knowledge','Knowledge base',BookOpen],['research','Research',FlaskConical]]},
] as const
const parentModule:Record<string,string>={qualification:'leads',telecalling:'voice',projects:'tasks','owner-assistant':'inbox',memory:'knowledge','legacy-quotes':'quotes'}
/** Pages whose records come from and are saved to the API when signed in. */
const CONNECTED_PAGES=['dashboard','leads','deals','contacts','companies','tasks','calendar','qualification','quotes','telecalling','voice','settings','admin','catalog','bookings','payments','projects','analytics','memory','estate/reservations','estate/team','estate/inventory','estate/intake','estate/match','estate/visits','estate/automation','estate/integrations']
const studios=['intelligence','research','agents','voice','automation','knowledge']
const settings=['settings','admin','platform']
const administrativePages=[{id:'settings',label:'Business settings',icon:Settings},{id:'admin',label:'Administration',icon:Building2},{id:'commercial',label:'Subscription and usage',icon:CircleDollarSign},{id:'security-controls',label:'Security and data',icon:ShieldCheck}]
type MenuId='workspace'|'notifications'|'profile'|'create'|'recent'|'help'|'more'|''
function readRoute(){const [page,record]=window.location.hash.slice(1).replace(/^quotes~/,'quotes/').split('/');return {page:page==='legacy-quotes'?'quotes':page==='workflows'?'automation':page||'dashboard',record:record||''}}
const lastIn:Record<string,string>={}
const typeIcons:Record<string,typeof Building2>={real:Building2,interiors:Sofa,education:GraduationCap,health:Stethoscope,general:Briefcase,loans:Landmark}
const typeIcon=(industry:string)=>typeIcons[industry]??Box

export function Shell(){
 useAppearanceBoot()
 const tabsRef=useRef<HTMLElement>(null)
 const [pill,setPill]=useState({x:0,w:0})
 const mainFade=useScrollFade()
 const state=useCRM()
 const {workspaceId,workspaces,db,notifications,theme,role,patch}=state
 const live=useLive(),signOut=useSignOut()
 const signedOut=useSession().data===null
 usePreferencesSync()
 useUnitSettingsSync()
 // Live mode: the session's role drives permissions, and the demo screens not yet connected follow the unit's business type.
 const roleName=live?.session.role?.name,{setRole,openLiveWorkspace,switchWorkspace:openWorkspace}=state
 useEffect(()=>{if(roleName)setRole(roleName)},[roleName,setRole])
 useEffect(()=>{if(new URLSearchParams(window.location.search).has('auth_error'))setAuth(true)},[])
 const w=workspaces.find(x=>x.id===workspaceId)??workspaces[0]
 const t=templates[w.industry]
 // Signed in, search, favourites and recents work from the unit's own leads.
 const liveLeads=useLiveLeads()
 const d=liveLeads?{...db[w.id],leads:liveLeads.leads,stages:liveLeads.stages.length?liveLeads.stages:db[w.id].stages}:db[w.id]
 const config=d.extra.settings as {brandName?:string;navAliases?:Record<string,string>}|undefined
 const [,setGroupState]=useState<Record<string,boolean>>({})
 const noticeId=notifications[0]?.id
 const [hydrated,setHydrated]=useState(false),[page,setPage]=useState('dashboard'),[record,setRecord]=useState('')
 const [menu,setMenu]=useState<MenuId>(''),[,setMobile]=useState(false),[search,setSearch]=useState(false),[query,setQuery]=useState(''),[ai,setAi]=useState(false),[editor,setEditor]=useState<'new'|'edit'|''>(''),[auth,setAuth]=useState(false),[demo,setDemo]=useState(false),[demoStep,setDemoStep]=useState(0),[toast,setToast]=useState('')
 const bell=useLiveNotifications(menu==='notifications')
 useEffect(()=>{if(live&&hydrated&&workspaceId!=='live:'+live.unit.id)openLiveWorkspace(live.unit.id,live.unit.name,live.session.org.name,live.unit.industry.key)},[live,hydrated,workspaceId,openLiveWorkspace])
 useEffect(()=>{if(!live&&hydrated&&workspaceId.startsWith('live:'))openWorkspace('hq')},[live,hydrated,workspaceId,openWorkspace])
 useLayoutEffect(()=>{
   const nav=tabsRef.current;if(!nav)return
   const measure=()=>{const on=nav.querySelector<HTMLElement>('[aria-current=page]');setPill(on?{x:on.getBoundingClientRect().left-nav.getBoundingClientRect().left-nav.clientLeft,w:on.offsetWidth}:{x:0,w:0})}
   measure();const ro=new ResizeObserver(measure);ro.observe(nav);nav.addEventListener('scroll',measure);document.fonts?.ready.then(measure)
   return ()=>{ro.disconnect();nav.removeEventListener('scroll',measure)}
 },[page,record,hydrated,workspaceId,role])
 useEffect(()=>{
   void useCRM.persist.rehydrate()
   const update=()=>{const route=readRoute();setPage(route.page);setRecord(route.record)}
   update();setHydrated(true);window.addEventListener('hashchange',update)
   return ()=>window.removeEventListener('hashchange',update)
 },[])
 useEffect(()=>{document.documentElement.dataset.theme=theme;document.documentElement.classList.toggle('dark',theme==='dark')},[theme])
 useEffect(()=>{
   const listener=(e:KeyboardEvent)=>{
     if(e.key==='Escape'){setMenu('');setMobile(false)}
   }
   document.addEventListener('keydown',listener)
   return ()=>document.removeEventListener('keydown',listener)
 },[])
 useEffect(()=>{
   return useCRM.subscribe((s,previous)=>{
     if(s.notifications[0]?.id!==previous.notifications[0]?.id)setToast(s.notifications[0]?.message??'')
   })
 },[])
 useEffect(()=>{
   if(!menu||menu==='help')return
   const dismiss=(e:PointerEvent)=>{if(!(e.target as HTMLElement).closest('[data-popover]'))setMenu('')}
   document.addEventListener('pointerdown',dismiss)
   return ()=>document.removeEventListener('pointerdown',dismiss)
 },[menu])
 const liveFavs=useLiveFavourites()
 const favs=liveFavs?liveFavs.items.filter(f=>f.type==='lead').map(f=>f.recordId):(d.extra.favourites as string[]|undefined)??[]
 const lead=d.leads.find(l=>l.id===record)
 const labels:Record<string,string>={leads:plural(t.lead),deals:t.deal==='Deal'?'Pipelines':`${t.deal} pipeline`,catalog:t.catalog,bookings:t.booking,calendar:t.appointment==='Meetings'?'Calendar':t.appointment}
 const canAdmin=!['Member','Sales executive','Viewer','Agent','Executive'].includes(role)
 const canPlatform=/owner|super|platform/i.test(role)
 // Signed in to a production build: only screens that save to the workspace.
 const offered=(id:string)=>DEMO||!live||CONNECTED_PAGES.includes(id)
 const adminLinks=administrativePages.filter(p=>offered(p.id)&&(p.id==='settings'||(['admin','commercial','security-controls'].includes(p.id)&&canAdmin)||(p.id==='platform'&&canPlatform)))
 const activeNavigation=[...navigation.map(group=>({...group,items:group.items.filter(([id])=>!offered(id)||id==='bookings'&&w.industry==='real'&&offered('estate/reservations')?false:id.startsWith('estate/')?w.industry==='real':id==='dashboard'||((d.modules.includes(parentModule[id]??id)||['leads','qualification'].includes(id))&&(!['Viewer','Agent'].includes(role)||!['automation','agents','marketing'].includes(id))))})),
  {name:'Settings',icon:Settings,items:adminLinks.map(({id,label,icon})=>[id,label,icon] as const)}].filter(group=>group.items.length)

 const links=activeNavigation.flatMap(group=>group.items.map(([id,label,icon])=>({id,label:config?.navAliases?.[id]||labels[id]||label,icon})))
 const hiddenRoutes=[...(['deals','qualification','companies'] as const).filter(id=>id==='companies'?d.modules.includes('contacts'):true).map(id=>({id,label:labels[id]||id[0].toUpperCase()+id.slice(1),icon:Users})),
  // Real estate has one Bookings entry in the menu and reaches Property rules from Workflows; both pages still open by address.
  ...(w.industry==='real'?[{id:'estate/automation',label:'Property rules',icon:Workflow},...(offered('estate/reservations')?[{id:'bookings',label:'Booking records',icon:CalendarDays}]:[])]:[])]
 const visiblePage=page==='estate'&&w.industry==='real'&&(offered('estate')||offered('estate/'+record.split('~')[0]))||[...links,...hiddenRoutes].some(l=>l.id===page)?page:'dashboard'
 const location=visiblePage==='estate'?(record?'estate/'+record.split('~')[0]:'dashboard'):visiblePage
 const title=[...links,...hiddenRoutes].find(l=>l.id===location)?.label??'Overview'
 if(typeof document!=='undefined'&&hydrated)document.title=`${title} · Cal-Ria-M`
 const go=(id:string,recordId='')=>{
   setPage(id);setRecord(recordId);setMenu('');setMobile(false);setSearch(false);setQuery('')
   window.location.hash=recordId?`${id}/${recordId}`:id
   document.getElementById('main-content')?.scrollTo(0,0)
 }
 const openLead=(id:string)=>{
   patch(prev=>({...prev,extra:{...prev.extra,recent:[id,...((prev.extra.recent as string[]|undefined)??[]).filter(x=>x!==id)].slice(0,10)}}))
   go('leads',id)
 }
 const updateFavourite=()=>{
   if(liveFavs){liveFavs.toggle('lead',record,!favs.includes(record)).catch(()=>state.notify('Could not update the favourite. Try again.'));return}
   patch(prev=>({...prev,extra:{...prev.extra,favourites:favs.includes(record)?favs.filter(id=>id!==record):[...favs,record]}}))
 }
 const openSearch=()=>{setQuery('');setSearch(true);setMenu('')}
 const goLink=(id:string)=>{const [route,view]=id.split('/');go(route,view)}
 const openCreate=()=>{if(role==='Viewer'){state.notify('Your role has read-only access.');return}setEditor('new');setMenu('')}
 const toggleMenu=(id:MenuId)=>setMenu(menu===id?'':id)
 const switchWorkspace=(id:string)=>{state.switchWorkspace(id);setGroupState({});setAi(false);go('dashboard')}
 const searchText=query.trim().toLocaleLowerCase()
 const matches=(...values:(string|undefined)[])=>values.some(value=>value?.toLocaleLowerCase().includes(searchText))
 const ops=search&&searchText?{...seedOperations(liveLeads?[]:d.leads,owners,w.industry),...d.extra.ops as OpsData|undefined}:undefined
 const propertyData=ops&&w.industry==='real'?estate(d):undefined
 const quickActions=[
  ...(role!=='Viewer'?[{id:'create-lead',label:'New '+t.lead.toLowerCase(),run:openCreate}]:[]),
  ...(role!=='Viewer'&&d.modules.includes('quotes')?[{id:'create-quote',label:'Create quotation',run:()=>go('quotes','new')}]:[]),
  ...(role!=='Viewer'&&d.modules.includes('tasks')?[{id:'create-task',label:'Create task',run:()=>go('tasks','new')}]:[]),
  // The assistant only knows the sample records; for real ones it would claim to save things it does not.
  ...(live?[]:[{id:'copilot',label:'Open Copilot',run:()=>setAi(true)}]),
 ]
 const liveHits=useLiveSearch(query,search)
 const resultGroups:{title:string;items:{id:string;label:string;description?:string;run:()=>void}[]}[]=[
  {title:'Leads',items:liveHits?liveHits.leads.map(h=>({id:'lead:'+h.id,label:h.title,description:h.subtitle??undefined,run:()=>openLead(h.id)})):ops?d.leads.filter(l=>matches(l.name,l.company,l.email,l.phone)).slice(0,6).map(l=>({id:'lead:'+l.id,label:l.name,description:l.company||l.email,run:()=>openLead(l.id)})):[]},
  {title:'Customers',items:liveHits?[...liveHits.people.map(h=>({id:'contact:'+h.id,label:h.title,description:h.subtitle??undefined,run:()=>go('contacts',h.id)})),...liveHits.companies.map(h=>({id:'company:'+h.id,label:h.title,description:h.subtitle??undefined,run:()=>go('companies',h.id)}))]:ops?.contacts.filter(l=>matches(l.title,l.company,l.email,l.phone)).slice(0,4).map(l=>({id:'contact:'+l.id,label:l.title,description:l.company,run:()=>go('contacts',l.id)}))??[]},
  {title:'Quotations',items:ops&&d.modules.includes('quotes')?business(d,w).quotes.filter(q=>!q.archivedAt&&matches(q.number,current(q).draft.title,current(q).draft.customer)).slice(0,5).map(q=>({id:'quote:'+q.id,label:current(q).draft.title,description:q.number,run:()=>go('quotes',q.id)})):[]},
  {title:'Properties',items:propertyData?.projects.filter(p=>matches(p.name,p.location,p.builder)).slice(0,5).map(p=>({id:'property:'+p.id,label:p.name,description:p.location,run:()=>go('estate','inventory~'+p.id)}))??[]},
  {title:'Units and plots',items:propertyData?.units.filter(unit=>matches(unit.name,unit.tower,unit.block)).slice(0,5).map(unit=>({id:'unit:'+unit.id,label:unit.name,description:propertyData.projects.find(p=>p.id===unit.projectId)?.name,run:()=>go('estate','inventory~'+unit.projectId+':'+unit.id)}))??[]},
  {title:'Tasks',items:liveHits?liveHits.tasks.map(h=>({id:'task:'+h.id,label:h.title,description:h.subtitle??undefined,run:()=>go('tasks',h.id)})):ops&&d.modules.includes('tasks')?taskSeed(d,w).filter(task=>matches(task.title,task.owner)).slice(0,5).map(task=>({id:'task:'+task.id,label:task.title,description:task.owner,run:()=>go('tasks',task.id)})):[]},
  {title:'Quick actions',items:quickActions.filter(action=>matches(action.label)).map(action=>({...action,description:undefined}))},
  {title:'Pages',items:links.filter(l=>matches(l.label)).slice(0,searchText?8:4).map(l=>({id:l.id,label:l.label,description:undefined,run:()=>goLink(l.id)}))},
 ]
 const navLoc=({deals:'leads',qualification:'leads',companies:'contacts'} as Record<string,string>)[location]??location
 const currentGroup=activeNavigation.find(group=>group.items.some(([id])=>id===navLoc))
 const topGroups=activeNavigation.filter(group=>group.name!=='Settings'&&group.name!=='More')
 const moreGroup=activeNavigation.find(group=>group.name==='More')
 if(currentGroup)lastIn[currentGroup.name]=navLoc
 if(!hydrated)return <div className="boot"><span className="brand-mark"><Grid2X2 size={19}/></span><strong>Cal-Ria-M</strong><span>Loading…</span></div>
 return <div className="app-shell lq">
  <div className="ambient" aria-hidden><i/><i/><i/></div>
  <div className="work-area">
   <header className="lq-top">
    <div className="lq-brand">
     <button className="brand-mark" aria-label="Cal-Ria-M overview" onClick={()=>go('dashboard')}><Grid2X2 size={18}/></button>
     <div className="sidebar-selector" data-popover>
     <button className="workspace-select" onClick={()=>toggleMenu('workspace')} aria-expanded={menu==='workspace'} aria-label="Change business type"><span className="workspace-mark">{(()=>{const I=typeIcon(w.industry);return <I size={17}/>})()}</span><span className="workspace-label"><strong>{live?live.unit.displayName??live.unit.name:templates[w.industry]?.name??w.name}</strong></span><ChevronsUpDown className="select-arrow" size={15}/></button>
     {menu==='workspace'&&live&&<div className="popup sidebar-popup lq-types"><div className="popup-label">{live.session.org.name}</div>{live.units.map(u=>{const I=typeIcon(u.industry.key);return <button key={u.id} aria-current={live.unit.id===u.id?'true':undefined} onClick={()=>{live.setUnit(u.id);setMenu('');go('dashboard')}}><span className="lq-type-icon"><I size={17}/></span><span><strong>{u.displayName??u.name}</strong><small>{u.industry.name}{u.segment?` · ${u.segment.name}`:''}</small></span>{live.unit.id===u.id&&<Check size={15}/>}</button>})}</div>}
     {menu==='workspace'&&!live&&<div className="popup sidebar-popup lq-types"><div className="popup-label">Business type</div>{workspaces.map(x=>{const I=typeIcon(x.industry);return <button key={x.id} aria-current={w.id===x.id?'true':undefined} onClick={()=>{switchWorkspace(x.id);setMenu('');go('dashboard')}}><span className="lq-type-icon"><I size={17}/></span><span><strong>{templates[x.industry]?.name??x.name}</strong><small>{businessTypes[x.industry]??'Your own setup'}</small></span>{w.id===x.id&&<Check size={15}/>}</button>})}</div>}
   </div>
    </div>
    <nav className="lq-tabs" aria-label="Main navigation" ref={tabsRef}>
     <span className="lq-pill" aria-hidden style={{inlineSize:pill.w,transform:`translateX(${pill.x}px)`,opacity:pill.w?1:0}}/>
     {topGroups.map(group=>{const on=group.name===currentGroup?.name;return <button type="button" key={group.name} data-group={group.name} aria-label={group.name} className="lq-tab" aria-current={on?'page':undefined} onClick={()=>goLink(lastIn[group.name]&&group.items.some(([id])=>id===lastIn[group.name])?lastIn[group.name]:group.items[0][0])}>{group.name}</button>})}
     {moreGroup&&<div className="top-pop" data-popover><button type="button" className="lq-tab" aria-label="More" aria-current={currentGroup?.name==='More'||currentGroup?.name==='Settings'?'page':undefined} aria-expanded={menu==='more'} onClick={()=>toggleMenu('more')}>More<ChevronDown size={14}/></button>{menu==='more'&&<div className="popup lq-more">{[moreGroup,...activeNavigation.filter(g=>g.name==='Settings')].map(g=><div key={g.name}><div className="popup-label">{g.name==='More'?'Automation & AI':'Admin'}</div>{g.items.map(([id,label,Icon])=><button key={id} onClick={()=>{goLink(id);setMenu('')}}><Icon size={15}/>{config?.navAliases?.[id]||labels[id]||label}</button>)}</div>)}</div>}</div>}
    </nav>
    <div className="lq-actions">
     <button className="lq-search" onClick={openSearch} aria-label="Open search"><Search size={16}/><span>Search</span><kbd>⌘K</kbd></button>
     {!live&&<button className={cx('lq-ai',ai&&'is-on')} onClick={()=>setAi(!ai)} aria-label="Open Copilot" aria-pressed={ai}><MessageSquareText size={16}/><span>Ask AI</span></button>}
     <div className="top-pop" data-popover><button className="lq-new" aria-label="Quick create" aria-expanded={menu==='create'} disabled={role==='Viewer'} onClick={()=>toggleMenu('create')}><Plus size={17}/><span>New</span></button>{menu==='create'&&<div className="popup"><div className="popup-label">Create</div><button onClick={openCreate}><Users size={16}/> New {t.lead.toLowerCase()}</button>{links.some(l=>l.id==='telecalling')&&<button onClick={()=>go('telecalling')}><AudioLines size={16}/> Start a call</button>}{links.some(l=>l.id==='calendar')&&<button onClick={()=>go('calendar','new')}><CalendarDays size={16}/> Schedule appointment</button>}{links.some(l=>l.id==='quotes')&&<button onClick={()=>go('quotes','new')}><FileText size={16}/> Create quotation</button>}{links.some(l=>l.id==='tasks')&&<button onClick={()=>go('tasks','new')}><ListTodo size={16}/> Create task</button>}</div>}</div>
     <div className="top-pop" data-popover><button className="lq-round bell" title="Notifications" aria-label="Notifications" aria-expanded={menu==='notifications'} onClick={()=>toggleMenu('notifications')}><Bell size={18}/>{(bell?bell.unread>0:notifications.some(n=>!n.read))&&<i className="lq-dot"/>}</button>{menu==='notifications'&&bell&&<div className="popup notice-popup"><div className="popup-label">Notifications <button className="text-link" disabled={!bell.unread} onClick={bell.readAll}>Mark all read</button></div>{bell.loading?<p role="status">Loading…</p>:bell.error?<p role="alert">Could not load notifications.</p>:bell.items.length?bell.items.map(n=><button key={n.id} type="button" className={'notice-item'+(n.readAt?'':' unread')} onClick={()=>{if(!n.readAt)bell.read(n.id);if(n.linkType==='task'&&n.linkId){setMenu('');go('tasks',n.linkId)}}}><strong>{n.title}</strong>{n.body&&<small>{n.body}</small>}</button>):<p>No notifications yet.</p>}</div>}{menu==='notifications'&&!bell&&<div className="popup notice-popup"><div className="popup-label">Notifications <button className="text-link" onClick={state.readNotifications}>Mark all read</button></div>{notifications.map(n=><p key={n.id} className={!n.read?'unread':''}>{n.message}</p>)}</div>}</div>
     <div className="top-pop" data-popover><button className="profile-trigger" title="User profile" aria-label="User profile" onClick={()=>toggleMenu('profile')}><Avatar name={live?.session.user.name??'Aarav Mehta'}/></button>{menu==='profile'&&<div className="popup"><div className="popup-label">{live?.session.user.name??'Aarav Mehta'} · {role}</div><button onClick={()=>{state.toggleTheme();setMenu('')}}>{theme==='light'?<Moon size={16}/>:<Sun size={16}/>} {theme==='light'?'Dark':'Light'} theme</button><button onClick={()=>{go('settings');setMenu('')}}><Settings size={16}/> Settings and appearance</button><div className="popup-label">Favourites</div>{favs.length?d.leads.filter(l=>favs.includes(l.id)).slice(0,4).map(l=><button key={l.id} onClick={()=>openLead(l.id)}><Star size={14}/>{l.name}</button>):<p>Star a lead to pin it here.</p>}<div className="popup-label">Help</div>{!live&&<button onClick={()=>{setDemo(true);setMenu('')}} aria-label="Open product walkthrough"><RiPlayCircleLine size={16}/> Product walkthrough</button>}<button onClick={()=>setMenu('help')}><CircleHelp size={16}/> Shortcuts</button>{live?live.session.orgs.length>1&&<label className="profile-role">Workspace<select aria-label="Switch workspace" value={live.session.org.slug} onChange={e=>{setMenu('');void switchOrg(e.target.value)}}>{live.session.orgs.map(o=><option key={o.id} value={o.slug}>{o.name}</option>)}</select></label>:<label className="profile-role">Demo role<select aria-label="Switch demo role" value={role} onChange={e=>{state.setRole(e.target.value);setMenu('')}}>{[...new Set(['Owner','Admin','Manager','Executive','Viewer','Super Admin',role])].map(r=><option key={r}>{r}</option>)}</select></label>}{live?<button disabled={signOut.isPending} onClick={()=>{setMenu('');signOut.mutate()}}><Contact size={16}/> Sign out</button>:<button onClick={()=>{setMenu('');setAuth(true)}}><Contact size={16}/> Sign-in and onboarding</button>}</div>}</div>
    </div>
   </header>
   {currentGroup&&currentGroup.items.length>1&&<nav className="lq-subnav" aria-label={currentGroup.name+' pages'}>{currentGroup.items.map(([id,label,Icon])=><button type="button" key={id} className="lq-subtab" aria-current={id===navLoc?'page':undefined} onClick={()=>goLink(id)}><Icon size={14}/>{config?.navAliases?.[id]||labels[id]||label}</button>)}</nav>}
   <div className="workspace-scroll">
   <main id="main-content" className="main" onScroll={mainFade.onScroll}><div className="content" key={w.id}>
    {/* Module navigation lives in the primary sidebar. Module views can use local tabs for tightly related work. */}
    {signedOut&&visiblePage==='dashboard'&&<p className="business-warning" role="note">You are viewing sample data. <button type="button" className="text-link" onClick={()=>setAuth(true)}>Sign in</button> to see your workspace.</p>}
    {live&&!CONNECTED_PAGES.includes(visiblePage==='estate'?location:visiblePage)&&<p className="business-warning" role="note">Not connected to your workspace yet: anything entered on this screen stays in this browser only{w.industry==='real'?', and property listings shown are samples':''}.</p>}
    {visiblePage==='estate'?live&&location==='estate/automation'?<LiveRulesPage role={role}/>:live&&location==='estate/integrations'?<LiveIntegrationsPage/>:live&&location==='estate/inventory'?<LiveInventoryPage key={record} projectId={record.split('~')[1]??''} role={role}/>:live&&location==='estate/reservations'&&record.split('~')[1]==='reports'?<LiveReportsPage role={role}/>:live&&location==='estate/reservations'&&record.split('~')[1]?<LiveBookingFilePage key={record} reservationId={record.split('~')[1]} role={role} openLead={openLead}/>:live&&location==='estate/reservations'?<LiveBookingsPage role={role} openLead={openLead}/>:live&&location==='estate/team'?<LiveAgentsPage role={role}/>:live&&location==='estate/intake'?<LiveEnquiriesPage role={role} openLead={openLead}/>:live&&location==='estate/match'?<LiveMatchingPage key={record} leadId={record.split('~')[1]??''} role={role} openLead={openLead}/>:live&&location==='estate/visits'?<LiveVisitsPage key={record} leadId={record.split('~')[1]??''} role={role} openLead={openLead}/>:<RealEstateWorkspace key={record} route={record} openLead={openLead}/>:visiblePage==='dashboard'?w.industry==='real'&&!live?<RealEstateWorkspace key={record} route={page==='estate'?record:''} openLead={openLead}/>:<Home go={go} openLead={openLead} create={openCreate} onAI={()=>setAi(true)}/>:visiblePage==='leads'||visiblePage==='deals'?(record?<RecordDetail key={record} id={record} onClose={()=>go('leads')} onEdit={()=>setEditor('edit')} onAI={()=>setAi(true)} onFavourite={updateFavourite} favourite={favs.includes(record)}/>:<Records key={visiblePage} deals={visiblePage==='deals'} openLead={openLead} create={openCreate}/>):visiblePage==='quotes'?<Quotations key={w.id} route={record} openLead={openLead}/>:visiblePage==='qualification'?<QualificationWorkspace key={record} route={record} openLead={openLead}/>:live&&(visiblePage==='telecalling'||visiblePage==='voice')?<VoiceDesk key={record} route={record}/>:visiblePage==='telecalling'?<Telecalling key={record} route={record} openLead={openLead}/>:visiblePage==='projects'?<Projects route={record}/>:visiblePage==='owner-assistant'?<OwnerAssistant/>:visiblePage==='memory'?<BusinessMemory/>:visiblePage==='commercial'?<Commercial/>:visiblePage==='security-controls'?<SecurityControls/>:settings.includes(visiblePage)?<WorkspaceSettings key={visiblePage} page={visiblePage}/>:studios.includes(visiblePage)?<Studios key={visiblePage} page={visiblePage}/>:<Modules key={visiblePage+record} page={visiblePage==='legacy-quotes'?'quotes':visiblePage} route={record} openLead={openLead}/>}
   </div></main>
   <ScrollFade progress={mainFade.progress} surfaceClassName="from-background-secondary-default"/>
   </div>
  </div>
  <CommandPalette isOpen={search} onOpenChange={open=>{setSearch(open);if(open)setMenu('')}} aria-label="Search pages and records" inputValue={query} onInputChange={setQuery} filter={null} placeholder="Search customers, properties, tasks…" onAction={key=>resultGroups.flatMap(group=>group.items).find(item=>item.id===key)?.run()}>
   {resultGroups.filter(group=>group.items.length).map(group=><CommandPaletteSection key={group.title} title={group.title}>
    {group.items.map(item=><CommandPaletteItem key={item.id} id={item.id} textValue={item.label} description={item.description}>{item.label}</CommandPaletteItem>)}
   </CommandPaletteSection>)}
  </CommandPalette>
  {menu==='help'&&<Dialog title="Keyboard shortcuts" onClose={()=>setMenu('')}><div className="dialog-form shortcuts"><p><Command size={16}/> Open search <kbd>⌘ / Ctrl + K</kbd></p><p>Close menus and dialogs <kbd>Esc</kbd></p><p>Open selected search result <kbd>Enter</kbd></p></div></Dialog>}
  {demo&&<DemoWalkthrough step={demoStep} onStepChange={setDemoStep} onClose={()=>setDemo(false)} go={go}/>}
  {editor&&<LeadEditor record={editor==='edit'?lead:undefined} onClose={()=>setEditor('')} onSave={id=>{setEditor('');openLead(id)}}/>}
  {auth&&<Auth onClose={()=>{setAuth(false);go('dashboard')}}/>}
  {ai&&!live&&<Copilot key={w.id} onClose={()=>setAi(false)} recordId={record||undefined}/>}
  {toast&&<NotificationViewport position="bottom-right" className="max-[760px]:bottom-24"><Notification key={noticeId} status="information" role="status" title={toast} dismissible autoDismissDuration={3600} closeLabel="Dismiss notification" onDismiss={()=>setToast('')}/></NotificationViewport>}
 </div>
}
