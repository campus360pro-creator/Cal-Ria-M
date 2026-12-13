'use client'
import {ScrollFade,useScrollFade} from '@/components/foundations/scroll-fade/scroll-fade'
import {CommandPalette,CommandPaletteItem,CommandPaletteSection} from '@/components/base/command-palette/command-palette'
import {Notification,NotificationViewport} from '@/components/base/notification/notification'
import {Counter} from '@/components/base/badges/counter'
import {Skeleton} from '@/components/base/skeleton/skeleton'
import {business,current,taskSeed} from './business/model'
import {estate} from './real-estate/model'
import {owners} from './crm'
import {seedOperations,type OpsData} from './operations-data'
import {Button} from '@/components/base/buttons/button'
import {RiPlayCircleLine,RiChat1Line} from '@remixicon/react'
import {cx} from '@/utils/cx'
import {useEffect,useState} from 'react'
import dynamic from 'next/dynamic'
import {Activity,AudioLines,Bell,BookOpen,Box,Building2,CalendarDays,ChartNoAxesCombined,Check,ChevronDown,ChevronRight,ChevronsUpDown,CircleDollarSign,CircleHelp,Command,Contact,FileText,FlaskConical,GitBranch,Grid2X2,Inbox,LayoutDashboard,ListTodo,Menu,MessageSquareText,Moon,PanelLeftClose,Plus,Search,Settings,ShieldCheck,SlidersHorizontal,Star,Sun,Users,Workflow} from 'lucide-react'
import {plural,templates,useCRM} from './crm'
import {Avatar,Dashboard} from './dashboard'
import {Dialog,LeadEditor,RecordDetail,Records} from './records'
import {DemoWalkthrough} from './demo'
const loading = () => <div className="space-y-4 p-4" role="status" aria-label="Loading workspace module"><Skeleton shape="text" className="h-6 w-44"/><Skeleton className="h-36 w-full"/></div>
const WorkspaceSettings = dynamic(()=>import('./settings').then(m=>m.Settings),{loading})
const Auth = dynamic(()=>import('./settings').then(m=>m.Auth),{loading})
const Copilot = dynamic(()=>import('./studios').then(m=>m.Copilot),{loading})
const Studios = dynamic(()=>import('./studios').then(m=>m.Studios),{loading})
const Quotations=dynamic(()=>import('./business/quotations').then(m=>m.Quotations),{loading})
const QualificationWorkspace=dynamic(()=>import('./business/workspaces').then(m=>m.QualificationWorkspace),{loading})
const Telecalling=dynamic(()=>import('./business/workspaces').then(m=>m.Telecalling),{loading})
const Projects=dynamic(()=>import('./business/workspaces').then(m=>m.Projects),{loading})
const OwnerAssistant=dynamic(()=>import('./business/workspaces').then(m=>m.OwnerAssistant),{loading})
const BusinessMemory=dynamic(()=>import('./business/workspaces').then(m=>m.BusinessMemory),{loading})
const SecurityControls=dynamic(()=>import('./business/workspaces').then(m=>m.SecurityControls),{loading})
const Commercial=dynamic(()=>import('./business/workspaces').then(m=>m.Commercial),{loading})
const RealEstateWorkspace=dynamic(()=>import('./real-estate/workspace').then(m=>m.RealEstateWorkspace),{loading})
const Modules = dynamic(()=>import('./modules').then(m=>m.Modules),{loading})

const navigation=[
 {name:'Overview',icon:LayoutDashboard,items:[['dashboard','Overview',LayoutDashboard]]},
 {name:'Inbox',icon:Inbox,items:[['inbox','Inbox',Inbox]]},
 {name:'Sales',icon:Users,items:[['leads','Leads',Users],['quotes','Quotations',FileText],['contacts','Customers',Contact]]},
 {name:'Properties',icon:Building2,items:[['estate/intake','Property enquiries',Inbox],['estate/inventory','Projects & inventory',Building2],['estate/match','Property matching',SlidersHorizontal],['estate/visits','Site visits',CalendarDays],['estate/reservations','Reservations & bookings',CircleDollarSign],['estate/team','Property agents',Users]]},
 {name:'Operations',icon:Box,items:[['projects','Delivery projects',Box],['catalog','Catalogue',Box],['bookings','Bookings',CalendarDays],['payments','Payments',CircleDollarSign]]},
 {name:'Activities',icon:CalendarDays,items:[['tasks','Tasks',ListTodo],['calendar','Calendar',CalendarDays],['telecalling','Telecalling',AudioLines]]},
 {name:'Automation',icon:Workflow,items:[['automation','Workflows',Workflow],['voice','Voice studio',AudioLines],['agents','Agent studio',SlidersHorizontal],['estate/automation','Property rules',Workflow],['estate/integrations','Property integrations',Box]]},
 {name:'Reports',icon:ChartNoAxesCombined,items:[['analytics','Analytics',ChartNoAxesCombined],['marketing','Marketing',Activity],['intelligence','Lead intelligence',ShieldCheck]]},
 {name:'Knowledge & AI',icon:BookOpen,items:[['memory','Business memory',BookOpen],['owner-assistant','WhatsApp owner assistant',MessageSquareText],['research','Research studio',FlaskConical],['knowledge','Knowledge base',BookOpen]]},
] as const
const parentModule:Record<string,string>={qualification:'leads',telecalling:'voice',projects:'tasks','owner-assistant':'inbox',memory:'knowledge','legacy-quotes':'quotes'}
const studios=['intelligence','research','agents','voice','automation','knowledge']
const settings=['settings','admin','platform']
const administrativePages=[{id:'settings',label:'Workspace settings',icon:Settings},{id:'admin',label:'Administration',icon:Building2},{id:'platform',label:'Platform admin',icon:ShieldCheck},{id:'commercial',label:'Subscription and usage',icon:CircleDollarSign},{id:'security-controls',label:'Security and data',icon:ShieldCheck}]
type MenuId='workspace'|'notifications'|'profile'|'create'|'recent'|'help'|''
function readRoute(){const [page,record]=window.location.hash.slice(1).split('/');return {page:page==='legacy-quotes'?'quotes':page||'dashboard',record:record||''}}
export function Shell(){
 const mainFade=useScrollFade()
 const state=useCRM()
 const {workspaceId,workspaces,db,notifications,theme,role,patch}=state
 const w=workspaces.find(x=>x.id===workspaceId)??workspaces[0]
 const t=templates[w.industry],d=db[w.id]
 const config=d.extra.settings as {brandName?:string;navAliases?:Record<string,string>}|undefined
 const [groupState,setGroupState]=useState<Record<string,boolean>>({})
 const noticeId=notifications[0]?.id
 const [hydrated,setHydrated]=useState(false),[page,setPage]=useState('dashboard'),[record,setRecord]=useState('')
 const [menu,setMenu]=useState<MenuId>(''),[compact,setCompact]=useState(false),[mobile,setMobile]=useState(false),[search,setSearch]=useState(false),[query,setQuery]=useState(''),[ai,setAi]=useState(false),[editor,setEditor]=useState<'new'|'edit'|''>(''),[auth,setAuth]=useState(false),[demo,setDemo]=useState(false),[demoStep,setDemoStep]=useState(0),[toast,setToast]=useState('')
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
 const favs=(d.extra.favourites as string[]|undefined)??[]
 const recent=(d.extra.recent as string[]|undefined)??[]
 const lead=d.leads.find(l=>l.id===record)
 const labels:Record<string,string>={leads:plural(t.lead),deals:t.deal==='Deal'?'Pipelines':`${t.deal} pipeline`,catalog:t.catalog,bookings:t.booking,calendar:t.appointment==='Meetings'?'Calendar':t.appointment}
 const canAdmin=!['Member','Sales executive','Viewer','Agent','Executive'].includes(role)
 const canPlatform=/owner|super|platform/i.test(role)
 const adminLinks=administrativePages.filter(p=>p.id==='settings'||(['admin','commercial','security-controls'].includes(p.id)&&canAdmin)||(p.id==='platform'&&canPlatform))
 const activeNavigation=[...navigation.map(group=>({...group,items:group.items.filter(([id])=>id.startsWith('estate/')?w.industry==='real'&&(!['Viewer','Agent'].includes(role)||id!=='estate/automation'):id==='dashboard'||((d.modules.includes(parentModule[id]??id)||['leads','qualification'].includes(id))&&(!['Viewer','Agent'].includes(role)||!['automation','agents','marketing'].includes(id))))})),
  {name:'Settings',icon:Settings,items:adminLinks.map(({id,label,icon})=>[id,label,icon] as const)}].filter(group=>group.items.length)

 const links=activeNavigation.flatMap(group=>group.items.map(([id,label,icon])=>({id,label:config?.navAliases?.[id]||labels[id]||label,icon})))
 const hiddenRoutes=(['deals','qualification','companies'] as const).filter(id=>id==='companies'?d.modules.includes('contacts'):true).map(id=>({id,label:labels[id]||id,icon:Users}))
 const visiblePage=page==='estate'&&w.industry==='real'||[...links,...hiddenRoutes].some(l=>l.id===page)?page:'dashboard'
 const location=visiblePage==='estate'?(record?'estate/'+record.split('~')[0]:'dashboard'):visiblePage
 const title=[...links,...hiddenRoutes].find(l=>l.id===location)?.label??'Overview'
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
   patch(prev=>({...prev,extra:{...prev.extra,favourites:favs.includes(record)?favs.filter(id=>id!==record):[...favs,record]}}))
 }
 const openSearch=()=>{setQuery('');setSearch(true);setMenu('')}
 const goLink=(id:string)=>{const [route,view]=id.split('/');go(route,view)}
 const openCreate=()=>{if(role==='Viewer'){state.notify('Your demo role has read-only record access.');return}setEditor('new');setMenu('')}
 const toggleMenu=(id:MenuId)=>setMenu(menu===id?'':id)
 const switchWorkspace=(id:string)=>{state.switchWorkspace(id);setGroupState({});setAi(false);go('dashboard')}
 const chooseOrg=(org:string)=>{const target=workspaces.find(x=>x.org===org);if(target)switchWorkspace(target.id)}
 const searchText=query.trim().toLocaleLowerCase()
 const matches=(...values:(string|undefined)[])=>values.some(value=>value?.toLocaleLowerCase().includes(searchText))
 const ops=search&&searchText?{...seedOperations(d.leads,owners,w.industry),...d.extra.ops as OpsData|undefined}:undefined
 const propertyData=ops&&w.industry==='real'?estate(d):undefined
 const quickActions=[
  ...(role!=='Viewer'?[{id:'create-lead',label:'New '+t.lead.toLowerCase(),run:openCreate}]:[]),
  ...(role!=='Viewer'&&d.modules.includes('quotes')?[{id:'create-quote',label:'Create quotation',run:()=>go('quotes','new')}]:[]),
  ...(role!=='Viewer'&&d.modules.includes('tasks')?[{id:'create-task',label:'Create task',run:()=>go('tasks','new')}]:[]),
  {id:'copilot',label:'Open Copilot',run:()=>setAi(true)},
 ]
 const resultGroups:{title:string;items:{id:string;label:string;description?:string;run:()=>void}[]}[]=[
  {title:'Leads',items:ops?d.leads.filter(l=>matches(l.name,l.company,l.email,l.phone)).slice(0,6).map(l=>({id:'lead:'+l.id,label:l.name,description:l.company||l.email,run:()=>openLead(l.id)})):[]},
  {title:'Customers',items:ops?.contacts.filter(l=>matches(l.title,l.company,l.email,l.phone)).slice(0,4).map(l=>({id:'contact:'+l.id,label:l.title,description:l.company,run:()=>go('contacts',l.id)}))??[]},
  {title:'Quotations',items:ops&&d.modules.includes('quotes')?business(d,w).quotes.filter(q=>matches(q.number,current(q).draft.title,current(q).draft.customer)).slice(0,5).map(q=>({id:'quote:'+q.id,label:current(q).draft.title,description:q.number,run:()=>go('quotes',q.id)})):[]},
  {title:'Properties',items:propertyData?.projects.filter(p=>matches(p.name,p.location,p.builder)).slice(0,5).map(p=>({id:'property:'+p.id,label:p.name,description:p.location,run:()=>go('estate','inventory~'+p.id)}))??[]},
  {title:'Units and plots',items:propertyData?.units.filter(unit=>matches(unit.name,unit.tower,unit.block)).slice(0,5).map(unit=>({id:'unit:'+unit.id,label:unit.name,description:propertyData.projects.find(p=>p.id===unit.projectId)?.name,run:()=>go('estate','inventory~'+unit.projectId+':'+unit.id)}))??[]},
  {title:'Tasks',items:ops&&d.modules.includes('tasks')?taskSeed(d,w).filter(task=>matches(task.title,task.owner)).slice(0,5).map(task=>({id:'task:'+task.id,label:task.title,description:task.owner,run:()=>go('tasks',task.id)})):[]},
  {title:'Quick actions',items:quickActions.filter(action=>matches(action.label)).map(action=>({...action,description:undefined}))},
  {title:'Pages',items:links.filter(l=>matches(l.label)).slice(0,searchText?8:4).map(l=>({id:l.id,label:l.label,description:undefined,run:()=>goLink(l.id)}))},
 ]
 if(!hydrated)return <div className="boot"><span className="brand-mark"><Grid2X2 size={19}/></span><strong>Cal-Ria-M</strong><span>Loading workspace…</span></div>
 return <div className={cx("app-shell",compact&&"sidebar-compact")}>
  {mobile&&<button className="mobile-scrim" aria-label="Close navigation" onClick={()=>setMobile(false)}/>}
  <aside className={cx("sidebar",mobile&&"sidebar-open")}>
   <button className="workspace-brand" aria-label="Cal-Ria-M overview" onClick={()=>go('dashboard')}><span className="brand-mark"><Grid2X2 size={18}/></span><strong>Cal-Ria-M</strong></button>
   <nav className="sidebar-nav" aria-label="Main navigation">
    {activeNavigation.map(({name,items,icon:GroupIcon})=>{
     const leaf=name==='Overview'||name==='Inbox'
     const navLoc=({deals:'leads',qualification:'leads',companies:'contacts'} as Record<string,string>)[location]??location
     const selected=items.some(([id])=>id===navLoc)
     const expanded=(!compact||mobile)&&(groupState[name]??(selected||name==='Properties'&&w.industry==='real'&&location==='dashboard'))
     const groupId='nav-'+name.replace(/[^a-z]+/gi,'-').toLowerCase()
     return <div className="navigation-branch" key={name}>
      <button type="button" className={cx('navigation-row',selected&&'current-branch')} aria-label={name} title={name} aria-current={leaf&&selected?'page':undefined} aria-expanded={leaf?undefined:expanded} aria-controls={leaf?undefined:groupId} onClick={()=>{
       if(leaf){goLink(items[0][0]);return}
       if(compact)setCompact(false)
       setGroupState(prev=>({...prev,[name]:!expanded}))
      }}><GroupIcon size={17}/><span>{name}</span>{!leaf&&<ChevronRight className={cx('group-chevron',expanded&&'open')} size={14}/>}
      {name==='Inbox'&&notifications.some(n=>!n.read)&&<Counter>{notifications.filter(n=>!n.read).length}</Counter>}</button>
      {!leaf&&<div id={groupId} className="navigation-children" hidden={!expanded}>{items.map(([id,label,Icon])=><button type="button" className="navigation-row navigation-child" key={id} aria-current={id===location?'page':undefined} onClick={()=>goLink(id)}><Icon size={15}/><span>{config?.navAliases?.[id]||labels[id]||label}</span></button>)}</div>}
     </div>
    })}
   </nav>
   <div className="sidebar-footer">
    <button type="button" className="navigation-row rail-expand" aria-label={compact?'Expand navigation':'Collapse navigation'} aria-expanded={!compact} title={compact?'Expand navigation':'Collapse navigation'} onClick={()=>setCompact(!compact)}><PanelLeftClose size={17}/><span>Collapse navigation</span></button>
    <button type="button" className="navigation-row" aria-label="Help & shortcuts" title="Help & shortcuts" onClick={()=>setMenu('help')}><CircleHelp size={17}/><span>Help & shortcuts</span></button>
   </div>
  </aside>
  <div className="work-area">
   <header className="topbar">
     <button aria-label="Open navigation" aria-expanded={mobile} className="icon-button mobile-toggle" onClick={()=>setMobile(!mobile)}><Menu size={20}/></button>
     <div className="header-context"><strong className="wordmark">Cal-Ria-M</strong>   <div className="sidebar-selector" data-popover>
     <button className="workspace-select" onClick={()=>toggleMenu('workspace')} aria-expanded={menu==='workspace'} aria-label="Switch workspace"><span className="workspace-mark"><Building2 size={17}/></span><span className="workspace-label"><strong>{config?.brandName||w.name}</strong><small>{w.org}</small></span><ChevronsUpDown className="select-arrow" size={15}/></button>
     {menu==='workspace'&&<div className="popup sidebar-popup"><div className="popup-label">Workspaces</div>{workspaces.map(x=><button key={x.id} onClick={()=>switchWorkspace(x.id)}><Building2 size={16}/><span>{x.name}<small>{x.org}</small></span>{w.id===x.id&&<Check size={15}/>}</button>)}<button onClick={()=>{setMenu('');setAuth(true)}}><Plus size={16}/> Set up a workspace</button><div className="popup-label">Organisations</div>{[...new Set(workspaces.map(x=>x.org))].map(org=><button key={org} onClick={()=>chooseOrg(org)}><Building2 size={15}/>{org}{org===w.org&&<Check size={14}/>}</button>)}</div>}
   </div>
<div className="crumbs" aria-label="Current location"><ChevronRight size={13}/><span>{title}</span>{lead&&<><ChevronRight size={13}/><span>{lead.name}</span></>}</div></div>
     <div className="top-actions">
      <button className="search-trigger" onClick={openSearch} aria-label="Search and command palette"><Search size={16}/><span>Search anything…</span><kbd>⌘ K</kbd></button>
      <Button variant="secondary" className="demo-trigger" leadingIcon={RiPlayCircleLine} onClick={()=>{setDemo(true);setMenu('')}} aria-label="Open product walkthrough">Product demo</Button>
      <div className="top-pop" data-popover><button className="icon-button" title="Quick create" aria-label="Quick create" aria-expanded={menu==='create'} onClick={()=>toggleMenu('create')}><Plus size={20}/></button>{menu==='create'&&<div className="popup"><div className="popup-label">Quick create</div><button onClick={openCreate}><Users size={16}/> New {t.lead.toLowerCase()}</button><button onClick={()=>go('tasks','new')}><ListTodo size={16}/> Create task</button><button onClick={()=>go('quotes','new')}><FileText size={16}/> Create quotation</button><button onClick={()=>go('calendar','new')}><CalendarDays size={16}/> Schedule appointment</button></div>}</div>
      <div className="top-pop recent-control" data-popover><button className="icon-button" title="Recent records and favourites" aria-label="Recent records and favourites" onClick={()=>toggleMenu('recent')}><Star size={18}/></button>{menu==='recent'&&<div className="popup"><div className="popup-label">Favourites</div>{favs.length?d.leads.filter(l=>favs.includes(l.id)).map(l=><button key={l.id} onClick={()=>openLead(l.id)}><Star size={14}/>{l.name}</button>):<p>No favourites yet.</p>}<div className="popup-label">Recent records</div>{recent.length?recent.map(id=>d.leads.find(l=>l.id===id)).map(l=>l&&<button key={l.id} onClick={()=>openLead(l.id)}><Users size={14}/>{l.name}</button>):<p>No recent records yet.</p>}</div>}</div>
      <div className="top-pop" data-popover><button className="icon-button bell" title="Notifications" aria-label="Notifications" aria-expanded={menu==='notifications'} onClick={()=>toggleMenu('notifications')}><Bell size={18}/>{notifications.some(n=>!n.read)&&<i/>}</button>{menu==='notifications'&&<div className="popup notice-popup"><div className="popup-label">Notifications <button className="text-link" onClick={state.readNotifications}>Mark all read</button></div>{notifications.map(n=><p key={n.id} className={!n.read?'unread':''}>{n.message}</p>)}</div>}</div>
      <Button variant="ghost" className="copilot-trigger" leadingIcon={RiChat1Line} aria-label="Open Copilot" aria-pressed={ai} onClick={()=>setAi(!ai)}>Copilot</Button>
      <div className="top-pop" data-popover><button className="profile-trigger" title="User profile" aria-label="User profile" onClick={()=>toggleMenu('profile')}><Avatar name="Aarav Mehta"/><ChevronDown size={13}/></button>{menu==='profile'&&<div className="popup"><div className="popup-label">Aarav Mehta · {role}</div><label className="profile-role">Demo role<select aria-label="Switch demo role" value={role} onChange={e=>{state.setRole(e.target.value);setMenu('')}}>{[...new Set(['Owner','Admin','Manager','Executive','Viewer','Super Admin',role])].map(r=><option key={r}>{r}</option>)}</select></label><button onClick={()=>{state.toggleTheme();setMenu('')}}>{theme==='light'?<Moon size={16}/>:<Sun size={16}/>} {theme==='light'?'Dark':'Light'} theme</button><button onClick={()=>{setMenu('');setAuth(true)}}><Contact size={16}/> Sign-in and onboarding</button></div>}</div>
     </div>
   </header>
   <div className="workspace-scroll">
   <main id="main-content" className="main" onScroll={mainFade.onScroll}><div className="content" key={w.id}>
    {/* Module navigation lives in the primary sidebar. Module views can use local tabs for tightly related work. */}
    {visiblePage==='estate'?<RealEstateWorkspace key={record} route={record} openLead={openLead}/>:visiblePage==='dashboard'?w.industry==='real'?<RealEstateWorkspace key={record} route={page==='estate'?record:''} openLead={openLead}/>:<Dashboard go={go} openLead={openLead} create={openCreate} onAI={()=>setAi(true)}/>:visiblePage==='leads'||visiblePage==='deals'?(record?<RecordDetail key={record} id={record} onClose={()=>go('leads')} onEdit={()=>setEditor('edit')} onAI={()=>setAi(true)} onFavourite={updateFavourite} favourite={favs.includes(record)}/>:<Records key={visiblePage} deals={visiblePage==='deals'} openLead={openLead} create={openCreate}/>):visiblePage==='quotes'?<Quotations key={record} route={record} openLead={openLead}/>:visiblePage==='qualification'?<QualificationWorkspace key={record} route={record} openLead={openLead}/>:visiblePage==='telecalling'?<Telecalling key={record} route={record} openLead={openLead}/>:visiblePage==='projects'?<Projects route={record}/>:visiblePage==='owner-assistant'?<OwnerAssistant/>:visiblePage==='memory'?<BusinessMemory/>:visiblePage==='commercial'?<Commercial/>:visiblePage==='security-controls'?<SecurityControls/>:settings.includes(visiblePage)?<WorkspaceSettings key={visiblePage} page={visiblePage}/>:studios.includes(visiblePage)?<Studios key={visiblePage} page={visiblePage}/>:<Modules key={visiblePage+record} page={visiblePage==='legacy-quotes'?'quotes':visiblePage} route={record} openLead={openLead}/>}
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
  {ai&&<Copilot key={w.id} onClose={()=>setAi(false)} recordId={record||undefined}/>}
  {toast&&<NotificationViewport position="bottom-right"><Notification key={noticeId} status="information" role="status" title={toast} dismissible autoDismissDuration={3600} closeLabel="Dismiss notification" onDismiss={()=>setToast('')}/></NotificationViewport>}
 </div>
}
