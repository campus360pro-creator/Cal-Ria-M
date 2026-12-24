import {expect as base,test,type APIRequestContext,type Page} from '@playwright/test'

// Dashboard activity, Analytics and Business memory against a running backend. Never point this at a shared database.
/** The database is hosted, so answers take longer than the default wait. */
const expect=base.configure({timeout:20_000})
const email=process.env.CRM_LIVE_EMAIL,password=process.env.CRM_LIVE_PASSWORD
test.skip(!email||!password,'needs a live test workspace')
const headers={'x-requested-with':'voice-ai'}
const tag=Math.random().toString(36).slice(2,8)

async function post(r:APIRequestContext,url:string,data?:object,extra:Record<string,string>={}){
 const res=await r.post('/api/v1'+url,{data,headers:{...headers,...extra}});expect(res.ok(),url).toBe(true);return res.json()
}
async function signIn(page:Page){
 await page.goto('/')
 await post(page.request,'/auth/login',{email,password})
 // A unit of its own, so the figures below are exactly what this test created.
 const unit=await post(page.request,'/business-units',{industry:'real',name:tag+' insights test'}) as {id:string}
 const me=await (await page.request.get('/api/v1/me')).json() as {org:{id:string}}
 await page.evaluate(([org,id])=>localStorage.setItem('cal-ria-live-unit:'+org,id),[me.org.id,unit.id])
 return `/business-units/${unit.id}`
}

test('dashboard feed, analytics and business memory show this unit\'s records',async({page})=>{
 test.setTimeout(120_000)
 page.setDefaultTimeout(15_000)
 const errors:string[]=[]
 page.on('pageerror',e=>errors.push(e.message))
 const unit=await signIn(page)
 const stages=Object.fromEntries(((await (await page.request.get(`/api/v1${unit}/pipelines`)).json()) as {items:{stages:{id:string;name:string}[]}[]}).items[0]!.stages.map(s=>[s.name,s.id]))
 const lead=(name:string,valuePaise:number)=>post(page.request,`${unit}/leads`,{contact:{name,phone:'9'+String(100000000+Math.floor(Math.random()*899999999))},valuePaise}) as Promise<{id:string;rowVersion:number}>
 const won=await lead(`Won ${tag}`,500_000_00),open=await lead(`Open ${tag}`,200_000_00)
 await post(page.request,`${unit}/leads/${open.id}/notes`,{body:`Asked about parking ${tag}`})
 await post(page.request,`${unit}/leads/${won.id}/stage`,{stageId:stages['Deal Closed'],outcome:'Booked',nextAction:'Send agreement'},{'if-match':String(won.rowVersion)})
 await post(page.request,`${unit}/voice/knowledge`,{title:`Parking policy ${tag}`,text:'Two covered parking slots come with every 3 BHK flat.'})

 await page.goto('/#dashboard');await page.reload()
 const feed=page.getByRole('region',{name:'Recent activity'}).or(page.locator('section',{has:page.getByRole('heading',{name:'Recent activity'})}))
 await expect(feed.getByText(`Open ${tag}`).first()).toBeVisible()
 await expect(feed.getByText(`Note: Asked about parking ${tag}`)).toBeVisible()
 await expect(feed.getByText(/Moved to Deal Closed/)).toBeVisible()

 await page.goto('/#analytics')
 await expect(page.getByText('Not connected to your workspace yet')).toHaveCount(0)
 const tile=(name:string)=>page.locator('.op-metrics > div',{has:page.getByText(name,{exact:true})})
 await expect(tile('New leads')).toContainText('2')
 await expect(tile('Won')).toContainText('₹5,00,000')
 await expect(tile('Open pipeline')).toContainText('₹2,00,000')
 await expect(tile('Win rate')).toContainText('1 won, 0 lost')
 await page.getByLabel('Report dimension').selectOption('Communication')
 await expect(page.getByText('Notes').first()).toBeVisible()
 await page.getByLabel('Report period').selectOption('7')
 await expect(tile('New leads')).toContainText('2')
 const download=page.waitForEvent('download')
 await page.getByRole('button',{name:'Export'}).click()
 expect((await download).suggestedFilename()).toBe('analytics.csv')

 await page.goto('/#memory')
 await expect(page.getByText('Not connected to your workspace yet')).toHaveCount(0)
 await page.getByLabel('Search business memory').fill(`parking policy ${tag}`)
 await expect(page.getByText(`Parking policy ${tag}`)).toBeVisible()
 await expect(page.getByText('Knowledge in use').first()).toBeVisible()
 await page.getByLabel('Search business memory').fill(`nothing matches ${tag}`)
 await expect(page.getByText('No approved source matches this search.')).toBeVisible()
 expect(errors).toEqual([])
})
