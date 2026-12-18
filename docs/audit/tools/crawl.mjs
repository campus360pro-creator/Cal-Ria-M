// Phase 0 UI audit crawler. Usage: node docs/audit/tools/crawl.mjs [baseUrl] [workspaceId,...]
// For every business type and route: screenshot the page, list every interactive control, then click each
// control once from a fresh seed state and record what it opened (dialog, drawer, menu, view, redirect, download).
// shortcut: one interaction level per route plus the controls inside whatever opened; deeper flows are scripted
// separately in journeys.mjs.
import {chromium} from '@playwright/test'
import {existsSync,mkdirSync,readFileSync,writeFileSync} from 'node:fs'
import {join} from 'node:path'

const base=process.argv[2]??'http://localhost:3000'
const only=process.argv[3]?.split(',')
const out=join(process.cwd(),'docs/audit/evidence')
const types={habitat:'real',studio:'interiors',academy:'education',clinic:'health',hq:'general',lending:'loans'}
const common=['dashboard','leads','deals','contacts','companies','qualification','qualification/qualified','telecalling','voice','calendar','tasks','tasks/overdue','quotes','quotes/new','quotes/templates','quotes/price-books','quotes/approvals','quotes/accepted','quotes/archived','quotes/reports','quotes/history','bookings','payments','projects','catalog','inbox','owner-assistant','analytics','marketing','intelligence','research','agents','automation','knowledge','memory','settings','admin','platform','commercial','security-controls']
const estate=['estate/intake','estate/match','estate/inventory','estate/inventory~cedar','estate/visits','estate/reservations','estate/team','estate/automation','estate/integrations']
const seedRecord={habitat:'habitat-0',studio:'studio-0',academy:'academy-0',clinic:'clinic-0',hq:'hq-0',lending:'lending-0'}
const skip=/^(Print|Print quotation|Print preview|Print sample)$/i
// Seed person names, so repeated per-record controls ("Call Ananya Rao") collapse to one audited pattern.
const people=/(Ananya Rao|Rahul Desai|Kavya Menon|Rohan Iyer|Meera Shah|Arjun Nair|Diya Kapoor|Siddharth Jain|Sneha Kulkarni|Aditya Banerjee|Ishita Verma|Karan Malhotra|Aditi Sinha|Vikram Das|Nisha Pillai|Dev Joshi|Sana Khan|Kabir Roy|Ayesha Mirza|Harsh Gupta|Rekha Shetty|Yash Prasad|Nandini Bhat|Manav Sen|Aarav Mehta|Priya Sharma|Neha Reddy|Vihaan Patel)/g
const pattern=name=>name.replace(people,'<person>').replace(/^[A-Z]{2} /,'').replace(/\d[\d,.]*/g,'#')

// RESUME=1 keeps routes already crawled in crawl-<units>.json and continues with the rest.
const resultFile=join(out,'crawl-'+(only?.join('-')??'all')+'.json')
const previous=process.env.RESUME&&existsSync(resultFile)?JSON.parse(readFileSync(resultFile,'utf8')).filter(r=>!r.error):[]
const browser=await chromium.launch({executablePath:process.env.CRM_CHROME_PATH})
const results=[...previous]
for(const [workspaceId,industry] of Object.entries(types)){
 if(only&&!only.includes(workspaceId))continue
 const routes=[...common,...(industry==='real'?estate:[]),'leads/'+seedRecord[workspaceId],'telecalling/call-'+seedRecord[workspaceId],'quotes/new-'+seedRecord[workspaceId]]
 const context=await browser.newContext({viewport:{width:1440,height:1000},reducedMotion:'reduce',acceptDownloads:true})
 const page=await context.newPage()
 const errors=[]
 page.on('pageerror',e=>errors.push(e.message))
 let lastNative=''
 page.on('dialog',d=>{lastNative=d.type()+': '+d.message();void d.dismiss()})
 // Every page load starts from the seed data of this business type.
 await context.addInitScript(id=>{localStorage.clear();localStorage.setItem('cal-ria-workspaces-v1',JSON.stringify({state:{workspaceId:id,role:'Owner'},version:3}))},workspaceId)
 let loads=0
 const fresh=async route=>{
  for(let attempt=1;;attempt++){
   try{
    await page.goto(base+'/?load='+(++loads)+'#'+route,{timeout:60000})
    await page.waitForSelector('.app-shell',{timeout:30000})
    break
   }catch(e){if(attempt>=3)throw e}
  }
  await page.waitForTimeout(400)
 }
 const snapshot=async()=>page.evaluate(()=>{
  const visible=el=>{const r=el.getBoundingClientRect();return r.width>0&&r.height>0&&getComputedStyle(el).visibility!=='hidden'}
  const name=el=>(el.getAttribute('aria-label')||el.innerText||el.getAttribute('placeholder')||el.getAttribute('name')||el.getAttribute('title')||'').trim().replace(/\s+/g,' ').slice(0,90)
  const scope=document.querySelector('[role=dialog]:not([aria-hidden=true]),dialog[open]')
  const root=scope??document
  const controls=[...root.querySelectorAll('button,a[href],select,input,textarea,[role=tab],[role=menuitem],[role=option],[role=switch],[role=checkbox]')].filter(visible).map(el=>({tag:el.tagName.toLowerCase(),type:el.getAttribute('type')??el.getAttribute('role')??'',name:name(el),disabled:el.disabled||el.getAttribute('aria-disabled')==='true',region:el.closest('header.lq-top')?'shell':el.closest('nav.lq-subnav')?'subnav':el.closest('tbody')?'row':'page'}))
  const h1=document.querySelector('main h1')?.textContent?.trim()??''
  const overlay=scope?((scope.querySelector('h1,h2,[slot=title]')?.textContent??scope.getAttribute('aria-label')??'').trim()):''
  const menu=[...document.querySelectorAll('[role=menu],.popup,[role=listbox]')].filter(visible).map(m=>[...m.querySelectorAll('button,[role=menuitem],[role=option]')].map(name).filter(Boolean))
  return {h1,overlay,controls,menu,text:document.querySelector('main')?.innerText.length??0}
 })
 for(const route of routes){
  if(previous.some(r=>r.workspaceId===workspaceId&&r.route===route))continue
  const safe=route.replace(/[\/~:]/g,'_')
  const dir=join(out,workspaceId)
  mkdirSync(dir,{recursive:true})
  try{await fresh(route)}catch(e){results.push({workspaceId,industry,route,error:'page did not load: '+String(e.message).split('\n')[0]});continue}
  const start=await snapshot()
  await page.screenshot({path:join(dir,safe+'.png'),fullPage:true})
  const entry={workspaceId,industry,route,h1:start.h1,controls:start.controls,interactions:[]}
  // Unique targets: the shell is audited once (on the dashboard), table rows once per route.
  const seen=new Set()
  const targets=start.controls.filter(c=>(c.tag==='button'||c.type==='tab'||c.tag==='a')&&!c.disabled&&c.name&&!skip.test(c.name)&&(route==='dashboard'||c.region!=='shell')).filter(c=>{const k=c.region+'|'+pattern(c.name);if(seen.has(k))return false;seen.add(k);return true})
  let dirty=false
  for(const [i,target] of targets.entries()){
   if(dirty)await fresh(route)
   dirty=false
   lastNative=''
   const before=page.url()
   const locator=page.locator('button,a[href],[role=tab]').filter({hasText:target.name}).or(page.getByRole(target.tag==='a'?'link':target.type==='tab'?'tab':'button',{name:target.name,exact:true})).first()
   const download=page.waitForEvent('download',{timeout:1500}).catch(()=>null)
   let result='no visible change'
   try{
    await locator.click({timeout:2500})
    await page.waitForTimeout(350)
    const file=await download
    const after=await snapshot()
    if(file)result='download: '+file.suggestedFilename()
    else if(lastNative)result='native '+lastNative
    else if(page.url()!==before)result='navigates: '+decodeURIComponent(page.url().replace(base,''))
    else if(after.overlay)result='opens overlay: '+after.overlay
    else if(after.menu.length)result='opens menu: '+after.menu.flat().slice(0,14).join(' | ')
    else if(after.h1!==start.h1||Math.abs(after.text-start.text)>40)result='changes view'+(after.h1!==start.h1?': '+after.h1:'')
    dirty=result!=='no visible change'||!!lastNative
    const changed=result!=='no visible change'&&!result.startsWith('download')
    if(changed&&!result.startsWith('navigates')){
     const shot=join(dir,safe+'__'+String(i).padStart(2,'0')+'.png')
     await page.screenshot({path:shot,fullPage:!after.overlay})
    }
    entry.interactions.push({control:target.name,kind:target.tag+(target.type?':'+target.type:''),region:target.region,result,inner:after.overlay?after.controls.map(c=>c.tag+':'+c.name).filter(Boolean).slice(0,60):undefined})
   }catch(e){dirty=true;entry.interactions.push({control:target.name,kind:target.tag,region:target.region,result:'not clickable: '+String(e.message).split('\n')[0].slice(0,120)})}
  }
  entry.errors=[...errors];errors.length=0
  results.push(entry)
  writeFileSync(resultFile,JSON.stringify(results,null,1))
  console.log(workspaceId,route,'h1='+entry.h1,'controls='+entry.controls.length,'clicked='+entry.interactions.length)
 }
 await context.close()
}
await browser.close()
