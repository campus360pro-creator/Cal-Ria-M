import {expect,test} from '@playwright/test'

const routes = [
 ['dashboard','Overview'], ['leads','Leads'], ['leads/hq-0','Ananya Rao'], ['deals','Deal pipeline'],
 ['contacts','Customers'], ['companies','Customers'], ['tasks','Tasks'], ['calendar','Calendar'],
 ['inbox','Inbox'], ['catalog','Catalogue'], ['quotes','Quotations'], ['bookings','Bookings'],
 ['payments','Payments'], ['marketing','Marketing'], ['analytics','Analytics'],
 ['intelligence','Lead intelligence'], ['research','Research studio'], ['agents','Agent studio'],
 ['voice','Voice studio'], ['automation','Automation studio'], ['knowledge','Knowledge base'],
 ['qualification','Lead qualification'], ['telecalling','Telecalling'], ['quotes/new','New quotation'],
 ['quotes/templates','Quotation templates'], ['quotes/price-books','Price books'], ['quotes/approvals','Quotations'],
 ['projects','Operations'], ['owner-assistant','WhatsApp owner assistant'], ['memory','Business memory'],
 ['commercial','Subscription and usage'], ['security-controls','Security and data'], ['settings','Settings'], ['admin','Administration'], ['platform','Platform administration']
]
const viewports=[['desktop',1440,1000],['laptop',1100,780],['tablet',820,1000],['mobile',390,844]] as const

for(const [device,width,height] of viewports){
 test(`all CRM views render on ${device}`,async({page},info)=>{
  test.setTimeout(90000)
  await page.setViewportSize({width,height})
  const errors:string[]=[]
  page.on('pageerror',error=>errors.push(error.message))
  for(const [route,heading] of routes){
   await test.step(route,async()=>{
    await page.goto('/#'+route)
    const title=page.locator('main h1').first()
    await expect(title).toBeVisible()
    await expect(title).toContainText(new RegExp(heading,'i'))
    expect(await page.evaluate(()=>document.documentElement.scrollWidth)).toBe(width)
    const overflow=await page.locator('main').evaluate(el=>el.scrollWidth-el.clientWidth)
    expect(overflow).toBeLessThanOrEqual(1)
    if(process.env.CRM_ROUTE_SCREENSHOTS){
     await page.evaluate(()=>document.fonts.ready)
     await page.screenshot({path:info.outputPath(route.replace('/','-')+'.png'),animations:'disabled'})
    }
   })
  }
  expect(errors).toEqual([])
 })
}

test('labeled sidebar collapses and preserves workspace and organisation switching',async({page})=>{
 await page.goto('/')
 const nav=page.getByRole('navigation',{name:'Main navigation'})
 await expect(nav.getByRole('button',{name:'Overview',exact:true})).toHaveAttribute('aria-current','page')
 await expect(nav.getByRole('button',{name:'Research studio'})).toBeHidden()
 await nav.getByRole('button',{name:'Automation & AI',exact:true}).click()
 await expect(nav.getByRole('button',{name:'Research studio'})).toBeVisible()
 await page.getByRole('button',{name:'Collapse navigation'}).click()
 await expect(nav.getByRole('button',{name:'Research studio'})).toBeHidden()
 await page.getByRole('button',{name:'Expand navigation'}).click()
 await nav.getByRole('button',{name:'Research studio'}).click()
 await expect(page.getByRole('heading',{name:'Research studio'})).toBeVisible()
 await expect(nav.getByRole('button',{name:'Research studio'})).toHaveAttribute('aria-current','page')
 await page.getByRole('button',{name:'Collapse navigation'}).click()
 await page.getByRole('button',{name:'Switch workspace'}).click()
 await page.getByRole('button',{name:'Habitat Collective',exact:true}).click()
 await expect(page.getByRole('button',{name:'New enquiry',exact:true})).toBeVisible()
 await page.getByRole('button',{name:'Switch workspace'}).click()
 await page.getByRole('button',{name:/Admissions desk/}).click()
 await expect(page.getByRole('button',{name:'New student enquiry',exact:true})).toBeVisible()
})

test('redesigned dialogs and inbox work on a narrow display',async({page},info)=>{
 await page.setViewportSize({width:390,height:844})
 await page.goto('/#inbox')
 await page.getByRole('heading',{name:'Inbox',exact:true}).waitFor()
 await page.locator('.op-thread').first().click()
 await expect(page.locator('.op-conversation')).toBeVisible()
 if(process.env.CRM_ROUTE_SCREENSHOTS) await page.screenshot({path:info.outputPath('inbox-mobile.png')})
 await page.getByRole('button',{name:'Open Copilot'}).click()
 const copilot=page.getByRole('dialog')
 await expect(copilot).toBeVisible()
 await page.keyboard.press('Escape')
 await expect(copilot).toBeHidden()
 await page.getByRole('button',{name:'User profile'}).click()
 await page.getByRole('button',{name:'Sign-in and onboarding'}).click()
 const auth=page.getByRole('dialog')
 await expect(auth).toBeVisible()
 if(process.env.CRM_ROUTE_SCREENSHOTS) await page.screenshot({path:info.outputPath('auth-mobile.png')})
 await page.keyboard.press('Escape')
 await expect(auth).toBeHidden()
 expect(await page.evaluate(()=>document.documentElement.scrollWidth)).toBe(390)
})

test('industry labels and forms remain usable across all templates',async({page})=>{
 test.setTimeout(90000)
 const variants=[
  ['real','enquiry','Preferred locality','Properties'],
  ['education','student enquiry','Course preference','Courses'],
  ['auto','vehicle enquiry','Preferred vehicle','Vehicles'],
  ['interiors','client enquiry','Property type','Services'],
  ['services','prospect','Service requirement','Service catalogue'],
  ['health','service enquiry','Service requested','Services'],
  ['retail','customer enquiry','Product interest','Products'],
  ['travel','trip enquiry','Destination','Packages'],
  ['recruitment','candidate','Target role',''],
  ['custom','record','Requirement','Offerings'],
  ['general','lead','Business requirement','Catalogue']
 ]
 page.on('dialog',dialog=>void dialog.accept())
 for(const [id,lead,field,catalog] of variants){
  await test.step(id,async()=>{
   await page.goto('/#settings')
   await page.getByRole('button',{name:'Industry',exact:true}).click()
   await page.getByLabel('Preview industry').selectOption(id)
   await page.getByRole('button',{name:'Apply template',exact:true}).click()
   await page.goto('/#dashboard')
   await page.getByRole('button',{name:'New '+lead,exact:true}).click()
   await expect(page.getByRole('dialog').getByLabel(field,{exact:true})).toBeVisible()
   await page.keyboard.press('Escape')
   if(catalog){
    await page.goto('/#catalog')
    await expect(page.getByRole('heading',{name:catalog,exact:true})).toBeVisible()
   }
  })
 }
})

test('command palette searches within the current workspace and opens linked records',async({page})=>{
 await page.goto('/')
 const input=page.getByRole('searchbox',{name:'Search pages and records'})
 await page.keyboard.press('Control+k')
 await input.fill('Confirm next appointment')
 await page.getByRole('menuitem',{name:/Confirm next appointment/}).click()
 await expect(page.getByRole('dialog',{name:'Confirm next appointment'})).toBeVisible()
 await page.keyboard.press('Escape')
 await page.getByRole('button',{name:'Switch workspace'}).click()
 await page.getByRole('button',{name:/Hyderabad sales/}).click()
 await page.keyboard.press('Control+k')
 await input.fill('Cedar Heights')
 await page.getByRole('menuitem').getByText('Cedar Heights',{exact:true}).click()
 await expect(page.getByRole('heading',{name:'Cedar Heights',exact:true})).toBeVisible()
 await expect(page.getByRole('navigation',{name:'Main navigation'}).getByRole('button',{name:'Projects & inventory'})).toHaveAttribute('aria-current','page')
})
