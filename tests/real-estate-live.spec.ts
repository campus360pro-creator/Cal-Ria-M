import {expect,test} from '@playwright/test'

// Inventory of a signed-in Real estate workspace, against a running backend. Creates its own workspace each time.
test.skip(!process.env.CRM_LIVE_EMAIL,'needs a running backend')
const headers={'x-requested-with':'voice-ai'}

test('projects and units of a signed-in workspace are saved on the server',async({page})=>{
 const errors:string[]=[]
 page.on('pageerror',error=>errors.push(error.message))
 const email=`estate-${Date.now()}@example.test`
 expect((await page.request.post('/api/v1/auth/signup',{headers,data:{name:'Estate Test',email,password:'a long test passphrase'}})).status()).toBe(201)
 expect((await page.request.post('/api/v1/orgs',{headers,data:{name:'Estate Test',industry:'real'}})).ok()).toBe(true)

 await page.goto('/#estate/inventory')
 await expect(page.getByText('No projects yet. Add your first project.')).toBeVisible()
 await expect(page.getByText('Not connected to your workspace yet')).toHaveCount(0)
 await page.getByRole('button',{name:'New project'}).click()
 await page.getByLabel('Project name').fill('Cedar Heights')
 await page.getByLabel('Location').fill('Kokapet')
 await page.getByLabel('Booking amount INR').fill('100000')
 await page.getByRole('button',{name:'Save project'}).click()
 await page.getByRole('button',{name:'Cedar Heights'}).click()
 await expect(page.getByText('Booking amount ₹1,00,000')).toBeVisible()

 await page.getByRole('button',{name:'Add unit'}).click()
 await page.getByLabel('Unit or plot name').fill('101')
 await page.getByLabel('Area',{exact:true}).fill('1320')
 await page.getByLabel('Base price INR').fill('9800000')
 await page.getByRole('button',{name:'Save unit'}).click()
 await expect(page.getByRole('row',{name:/101.*₹98,00,000.*Available/})).toBeVisible()

 await page.getByRole('button',{name:'101',exact:true}).click()
 await page.getByLabel('Inventory status').selectOption('blocked')
 await page.getByRole('button',{name:'Save unit'}).click()
 await expect(page.getByRole('row',{name:/101.*Blocked/})).toBeVisible()
 await page.getByRole('button',{name:'101',exact:true}).click()
 await page.getByRole('button',{name:'Show history'}).click()
 await expect(page.getByText(/Available → Blocked/)).toBeVisible()
 await page.getByRole('button',{name:'Close dialog'}).click()

 await page.getByRole('button',{name:'Import units'}).click()
 await page.getByLabel('Inventory CSV').setInputFiles({name:'units.csv',mimeType:'text/csv',buffer:Buffer.from('Unit,Area,Price INR,BHK,Facing\n102,1400,10500000,3,East\n103,1500,11000000,3,West\n')})
 await page.getByRole('button',{name:'Import 2 units'}).click()
 await expect(page.getByRole('row',{name:/103/})).toBeVisible()

 await page.reload()
 await expect(page.getByRole('row',{name:/101.*Blocked/})).toBeVisible()
 await expect(page.getByRole('row',{name:/102.*East/})).toBeVisible()
 expect(errors).toEqual([])
})

test('an enquiry is matched, a visit is offered and the customer confirms it from the link',async({page,browser})=>{
 const errors:string[]=[]
 page.on('pageerror',error=>errors.push(error.message))
 const email=`estate-visit-${Date.now()}@example.test`
 expect((await page.request.post('/api/v1/auth/signup',{headers,data:{name:'Estate Agent',email,password:'a long test passphrase'}})).status()).toBe(201)
 expect((await page.request.post('/api/v1/orgs',{headers,data:{name:'Visit Test',industry:'real'}})).ok()).toBe(true)
 const unit=(await (await page.request.get('/api/v1/business-units')).json()).items[0].id as string
 const api=`/api/v1/business-units/${unit}/real-estate`
 const project=await (await page.request.post(`${api}/projects`,{headers,data:{name:'Lake View',location:'Kokapet'}})).json()
 expect((await page.request.post(`${api}/units`,{headers,data:{projectId:project.id,name:'101',area:1200,basePricePaise:900000000}})).status()).toBe(201)

 await page.goto('/#estate/intake')
 await page.getByRole('button',{name:'New enquiry'}).click()
 await page.getByLabel('Buyer name').fill('Meera Rao')
 await page.getByLabel('Phone').fill('9876501234')
 await page.getByRole('button',{name:'Save enquiry'}).click()

 await page.getByLabel('Preferred localities').fill('Kokapet')
 await page.getByLabel('Budget to INR').fill('10000000')
 await page.getByRole('button',{name:'Save requirements'}).click()
 await expect(page.getByRole('row',{name:/101.*100%/})).toBeVisible()
 await page.getByRole('button',{name:'Shortlist'}).click()
 await expect(page.getByRole('row',{name:/101.*Shortlisted/})).toBeVisible()

 await page.getByRole('button',{name:'Arrange visit'}).click()
 await page.getByLabel('Meeting location').fill('Site office, Kokapet')
 const tomorrow=new Date(Date.now()+86_400_000)
 await page.getByLabel('First time').fill(`${tomorrow.toISOString().slice(0,10)}T11:00`)
 await page.getByRole('button',{name:'Create booking link'}).click()
 const link=await page.getByLabel('Link',{exact:true}).inputValue()

 // The customer has no session.
 const customer=await (await browser.newContext()).newPage()
 await customer.goto(link)
 await expect(customer.getByRole('heading',{name:'Lake View'})).toBeVisible()
 await customer.getByLabel('Available visit times').selectOption({index:1})
 await customer.getByRole('button',{name:'Confirm visit'}).click()
 await expect(customer.getByText(/Your visit is confirmed/)).toBeVisible()
 await customer.context().close()

 await page.getByRole('button',{name:'Close dialog'}).click()
 await page.goto('/#estate/visits')
 await expect(page.getByRole('row',{name:/Meera Rao.*Confirmed/})).toBeVisible()
 await page.getByRole('button',{name:'Complete'}).click()
 await page.getByLabel('Notes').fill('Liked the layout')
 await page.getByRole('button',{name:'Save'}).click()
 await expect(page.getByRole('row',{name:/Meera Rao.*Completed.*Liked the layout/})).toBeVisible()
 expect(errors).toEqual([])
})

test('money rules start unset; a reserved unit is paid, confirmed, cancelled and refunded',async({page})=>{
 const errors:string[]=[]
 page.on('pageerror',error=>errors.push(error.message))
 const email=`estate-deal-${Date.now()}@example.test`
 expect((await page.request.post('/api/v1/auth/signup',{headers,data:{name:'Estate Owner',email,password:'a long test passphrase'}})).status()).toBe(201)
 expect((await page.request.post('/api/v1/orgs',{headers,data:{name:'Deal Test',industry:'real'}})).ok()).toBe(true)
 const unit=(await (await page.request.get('/api/v1/business-units')).json()).items[0].id as string
 const root=`/api/v1/business-units/${unit}`,api=`${root}/real-estate`
 const project=await (await page.request.post(`${api}/projects`,{headers,data:{name:'Lake View',location:'Kokapet'}})).json()
 const property=await (await page.request.post(`${api}/units`,{headers,data:{projectId:project.id,name:'201',area:1200,basePricePaise:100000000}})).json()
 const lead=await (await page.request.post(`${root}/leads`,{headers,data:{contact:{name:'Ravi Kumar',phone:'9876501299'}}})).json()

 // The cost sheet opens from the buyer and the unit, priced from inventory.
 await page.goto(`/#quotes/cost-${lead.id}:${property.id}`)
 await expect(page.getByText('Lake View · 201 cost sheet').first()).toBeVisible()

 // Approve and accept a cost sheet for the same unit through the quotation API.
 const draft={leadId:lead.id,customer:'Ravi Kumar',title:'Lake View 201 cost sheet',requirements:'',validUntil:'2099-01-31',followUp:'',terms:'',notes:'',discount:0,taxInclusive:false,round:true,advance:0,milestones:'',
  property:{unitId:property.id,projectName:'Lake View',unitName:'201',area:1200,measure:'sq ft'},
  template:{id:'classic',name:'Classic',version:1,status:'Active',theme:'classic',header:'Quotation',footer:'',terms:'',color:'#1f4e79',logoName:'',logoPosition:'Left',signature:'',paper:'A4',margin:16,typeface:'Sans',showTax:true},
  packages:[{id:'p1',name:'Price',warranty:'',lines:[{id:'l1',description:'Base price',specification:'',quantity:1,unit:'unit',rate:1000000,discount:0,tax:0,optional:false,priceSource:'Manual entry'}]}]}
 let quote=await (await page.request.post(`${root}/quotes`,{headers,data:{draft}})).json()
 for(const action of ['submit','approve','mark_sent','mark_accepted']){
  const moved=await page.request.post(`${root}/quotes/${quote.id}/actions`,{headers:{...headers,'if-match':`"${quote.rowVersion}"`},data:{action,note:'ok'}})
  expect(moved.ok(),await moved.text()).toBe(true)
  quote=await moved.json()
 }

 // With no rules decided, the unit cannot be held.
 await page.goto(`/#quotes/${quote.id}`)
 await page.getByRole('button',{name:'Reserve property unit'}).first().click()
 await expect(page.getByText(/hold duration has not been decided/i)).toBeVisible()

 await page.goto('/#estate/reservations')
 await expect(page.getByText(/Not decided yet: Minimum booking amount/)).toBeVisible()
 await expect(page.getByText('Not connected to your workspace yet')).toHaveCount(0)
 await page.getByRole('button',{name:'Edit rules'}).click()
 await page.getByLabel('Minimum booking amount INR').fill('100000')
 await page.getByLabel('Unit hold duration (hours)').fill('48')
 await page.getByLabel('Paid hold after expiry').selectOption('block_confirmation')
 await page.getByRole('checkbox',{name:'Owner'}).check()
 await page.getByLabel('Cancellation deduction').selectOption('percent')
 await page.getByLabel('Deduction %').fill('10')
 await page.getByLabel('Close a deal before full payment').selectOption('no')
 await page.getByLabel('Commission is earned').selectOption('closed')
 await page.getByLabel('Channel partner rate',{exact:true}).fill('2')
 await page.getByRole('button',{name:'Save rules'}).click()
 await expect(page.getByText(/Not decided yet/)).toHaveCount(0)

 await page.goto(`/#quotes/${quote.id}`)
 await page.getByRole('button',{name:'Reserve property unit'}).first().click()
 await expect(page.getByRole('heading',{name:'Lake View · 201'})).toBeVisible()
 await page.getByRole('button',{name:'Confirm booking'}).click()
 await expect(page.getByText(/booking amount of ₹1,00,000 has not been paid/)).toBeVisible()
 await page.getByRole('button',{name:'Record payment'}).first().click()
 await page.getByLabel('Amount INR').fill('200000')
 await page.getByLabel('Reference').fill('UTR-1')
 await page.getByRole('dialog').getByRole('button',{name:'Record payment'}).click()
 await expect(page.getByRole('dialog')).toHaveCount(0)
 await page.getByRole('button',{name:'Confirm booking'}).click()
 await expect(page.getByText('Ravi Kumar · Booked')).toBeVisible()

 await page.getByRole('button',{name:'Request cancellation'}).click()
 await page.getByLabel('Reason').fill('Buyer moved city')
 await page.getByRole('button',{name:'Send for approval'}).click()
 await page.getByRole('button',{name:'Review cancellation'}).click()
 await page.getByLabel('Note').fill('Approved')
 await page.getByRole('button',{name:'Save decision'}).click()
 await expect(page.getByText(/Deduction ₹20,000\.00 · Refund ₹1,80,000\.00/)).toBeVisible()
 await page.getByRole('button',{name:'Record refund'}).click()
 await page.getByLabel('Reference').fill('RF-1')
 await page.getByRole('dialog').getByRole('button',{name:'Record refund'}).click()
 await expect(page.getByText('Ravi Kumar · Cancelled')).toBeVisible()
 await page.reload()
 await expect(page.getByText('Ravi Kumar · Cancelled')).toBeVisible()

 await page.goto('/#estate/team')
 await page.getByRole('checkbox',{name:'Estate Owner takes new enquiries'}).check()
 const saved=()=>page.waitForResponse(r=>r.request().method()==='PUT'&&r.url().includes('/real-estate/rules')&&r.ok())
 await Promise.all([saved(),page.getByLabel('Assignment rule').selectOption('round_robin')])
 await page.reload()
 await expect(page.getByLabel('Assignment rule')).toHaveValue('round_robin')
 await expect(page.getByRole('checkbox',{name:'Estate Owner takes new enquiries'})).toBeChecked()
 expect(errors).toEqual([])
})

test('a booked unit goes from KYC to handover and after-sales in the booking file',async({page})=>{
 test.setTimeout(240_000)
 const errors:string[]=[]
 page.on('pageerror',error=>errors.push(error.message))
 const email=`estate-file-${Date.now()}@example.test`
 expect((await page.request.post('/api/v1/auth/signup',{headers,data:{name:'Estate Owner',email,password:'a long test passphrase'}})).status()).toBe(201)
 expect((await page.request.post('/api/v1/orgs',{headers,data:{name:'File Test',industry:'real'}})).ok()).toBe(true)
 const unit=(await (await page.request.get('/api/v1/business-units')).json()).items[0].id as string
 const root=`/api/v1/business-units/${unit}`,api=`${root}/real-estate`
 const post=async(url:string,data:object,version?:number,method:'post'|'put'='post')=>{
  const res=await page.request[method](url,{headers:version===undefined?headers:{...headers,'if-match':`"${version}"`},data})
  expect(res.ok(),`${url}: ${await res.text()}`).toBe(true)
  return res.json()
 }
 await post(`${api}/rules`,{routingMethod:null,minBookingAmountPaise:10000000,holdHours:48,paidHoldExpiry:'block_confirmation',cancellationApproverRoles:null,deductionKind:null,deductionValue:null,closeBeforeFullPayment:false,closeMinPaidBps:null,deductionSlabs:null,visitReminderHours:null,holdReminderHours:null,paymentReminderDays:null,visitReminderText:null,holdReminderText:null,paymentReminderText:null,commission:{payableOn:'closed',agent:null,partner:{kind:'percent',value:200}},rowVersion:0},undefined,'put')
 const project=await post(`${api}/projects`,{name:'Sky Court',location:'Kondapur'})
 const property=await post(`${api}/units`,{projectId:project.id,name:'901',area:900,basePricePaise:100000000})
 const lead=await post(`${root}/leads`,{contact:{name:'Anil Varma',phone:'9876501277'}})

 await page.goto(`/#estate/inventory~${project.id}`)
 await page.getByLabel('Milestone name').fill('Foundation')
 await page.getByRole('button',{name:'Add milestone'}).click()
 await page.getByRole('button',{name:'Mark complete'}).click()
 await expect(page.getByText(/Completed \d{4}/)).toBeVisible()

 const draft={leadId:lead.id,customer:'Anil Varma',title:'Sky Court 901',requirements:'',validUntil:'2099-01-31',followUp:'',terms:'',notes:'',discount:0,taxInclusive:false,round:true,advance:0,milestones:'',
  property:{unitId:property.id,projectName:'Sky Court',unitName:'901',area:900,measure:'sq ft'},
  template:{id:'classic',name:'Classic',version:1,status:'Active',theme:'classic',header:'Quotation',footer:'',terms:'',color:'#1f4e79',logoName:'',logoPosition:'Left',signature:'',paper:'A4',margin:16,typeface:'Sans',showTax:true},
  packages:[{id:'p1',name:'Price',warranty:'',lines:[{id:'l1',description:'Base price',specification:'',quantity:1,unit:'unit',rate:1000000,discount:0,tax:0,optional:false,priceSource:'Manual entry'}]}]}
 let quote=await post(`${root}/quotes`,{draft})
 for(const action of ['submit','approve','mark_sent','mark_accepted']) quote=await post(`${root}/quotes/${quote.id}/actions`,{action,note:'ok'},quote.rowVersion)
 let r=await post(`${api}/reservations`,{quoteId:quote.id})
 r=await post(`${api}/reservations/${r.id}/payments`,{amountPaise:10000000,paidOn:'2026-12-01',method:'upi'},r.rowVersion)
 r=await post(`${api}/reservations/${r.id}/confirm`,{},r.rowVersion)

 await page.goto('/#estate/reservations')
 await page.getByRole('button',{name:'Booking file'}).click()
 await expect(page.getByRole('heading',{name:'Booking file · Sky Court 901'})).toBeVisible()
 const file={name:'id.pdf',mimeType:'application/pdf',buffer:Buffer.from('%PDF-1.4\n%test\n')}
 await page.getByLabel(/File \(PDF/).setInputFiles(file)
 await page.getByRole('button',{name:'Upload document'}).click()
 await page.getByRole('row',{name:/id\.pdf/}).getByRole('button',{name:'Verify'}).click()
 await expect(page.getByRole('row',{name:/id\.pdf.*Verified/})).toBeVisible()
 await page.getByRole('button',{name:'Mark KYC complete'}).click()
 await expect(page.getByText('KYC complete',{exact:true})).toBeVisible()

 // The agreement is refused until its document is there.
 await page.getByLabel('Agreement number').fill('AGR-9')
 await page.getByLabel('Signed on').fill('2026-12-02')
 await page.getByRole('button',{name:'Save agreement'}).click()
 await expect(page.getByText('Upload the agreement document first.')).toBeVisible()
 await page.getByLabel('Document type').selectOption('agreement')
 await page.getByLabel(/File \(PDF/).setInputFiles({...file,name:'sale.pdf'})
 await page.getByRole('button',{name:'Upload document'}).click()
 await expect(page.getByRole('row',{name:/sale\.pdf/})).toBeVisible()
 await page.getByLabel('Agreement number').fill('AGR-9')
 await page.getByLabel('Signed on').fill('2026-12-02')
 await page.getByRole('button',{name:'Save agreement'}).click()
 await expect(page.getByText('Signed 2026-12-02')).toBeVisible()
 const download=page.waitForEvent('download')
 await page.getByRole('row',{name:/sale\.pdf/}).getByRole('button',{name:'Download'}).click()
 expect((await download).suggestedFilename()).toBe('sale.pdf')

 await page.getByLabel('Registration number').fill('REG-9')
 await page.getByLabel('Registered on').fill('2026-12-03')
 await page.getByRole('button',{name:'Save registration'}).click()
 await expect(page.getByText('Registered 2026-12-03')).toBeVisible()
 await page.getByLabel('Inspected on').fill('2026-12-04')
 await page.getByRole('button',{name:'Save inspection'}).click()
 await expect(page.getByText('Inspected 2026-12-04')).toBeVisible()
 await page.getByRole('textbox',{name:'Snag'}).fill('Tap leaks')
 await page.getByRole('button',{name:'Log snag'}).click()
 page.once('dialog',dialog=>void dialog.accept('Tap replaced'))
 await page.getByRole('button',{name:'Resolve'}).click()
 await expect(page.getByText('Resolved: Tap replaced')).toBeVisible()

 r=(await (await page.request.get(`${api}/reservations?leadId=${lead.id}`)).json()).items[0]
 r=await post(`${api}/reservations/${r.id}/payments`,{amountPaise:90000000,paidOn:'2026-12-05',method:'bank_transfer'},r.rowVersion)
 await post(`${api}/reservations/${r.id}/close`,{},r.rowVersion)
 await page.reload()
 await page.getByRole('button',{name:'Confirm possession'}).click()
 await expect(page.getByText(/^Given /)).toBeVisible()
 await page.getByLabel('Checklist item').fill('Keys handed over')
 await page.getByRole('button',{name:'Add item'}).click()
 await page.getByRole('checkbox',{name:'Keys handed over'}).check()
 // The next change needs the saved file, so wait for the reload that follows the save.
 const reloaded=page.waitForResponse(x=>x.request().method()==='GET'&&x.url().endsWith('/file')&&x.ok())
 await page.getByRole('button',{name:'Save checklist'}).click()
 await reloaded
 await page.getByLabel('Warranty until').fill('2099-01-01')
 await page.getByRole('button',{name:'Complete handover'}).click()
 await expect(page.getByText(/^Handed over /)).toBeVisible()
 await page.getByRole('textbox',{name:'Service request'}).fill('Door alignment')
 await page.getByRole('button',{name:'Log request'}).click()
 await expect(page.getByText('Open · Under warranty')).toBeVisible()

 // Commission: recorded from the sale, paid out on Agents & team.
 await page.goto('/#estate/reservations')
 await page.getByRole('button',{name:'Record commission'}).click()
 await page.getByLabel('Paid to').selectOption('partner')
 await page.getByLabel('Channel partner name').fill('Home Connect')
 await page.getByRole('dialog').getByRole('button',{name:'Record commission'}).click()
 await expect(page.getByRole('dialog')).toHaveCount(0)
 await page.goto('/#estate/team')
 const row=page.getByRole('row',{name:/Home Connect/})
 await expect(row).toContainText('₹20,000')
 await row.getByRole('button',{name:'Approve'}).click()
 await row.getByRole('button',{name:'Record payout'}).click()
 await page.getByLabel('Payment reference').fill('UTR-1')
 await page.getByRole('dialog').getByRole('button',{name:'Record payout'}).click()
 await expect(row).toContainText('Paid')
 await page.goto('/#estate/automation')
 await page.getByRole('button',{name:'Send due reminders now'}).click()
 await expect(page.getByText(/sent, \d+ expired holds released\./)).toBeVisible()

 await page.goto('/#dashboard')
 const figures=page.getByRole('list',{name:'Property figures'})
 await expect(figures.getByRole('button',{name:/Sales value/})).toContainText('₹10,00,000')
 await expect(figures.getByRole('button',{name:/Collected/})).toContainText('₹10,00,000')
 await expect(page.getByRole('row',{name:/Sky Court/})).toBeVisible()

 // The company's rules are also under Business settings, like the rest of its setup.
 await page.goto('/#settings')
 await page.getByRole('button',{name:'Booking rules'}).click()
 await expect(page.getByText(/Least paid to close early/)).toBeVisible()
 await expect(page.getByRole('button',{name:'Edit rules'})).toBeVisible()

 // Every Real estate screen, on a phone and a desktop, light and dark: it loads, fits the width and is connected.
 const screens=['dashboard','settings','estate/intake','estate/match','estate/inventory','estate/inventory~'+project.id,'estate/visits','estate/reservations','estate/reservations~'+r.id,'estate/team','estate/automation','estate/integrations']
 for(const theme of ['light','dark']) for(const [width,height] of [[390,844],[1440,900]]){
  await page.setViewportSize({width,height})
  for(const screen of screens){
   await page.goto('/#'+screen)
   await expect(page.locator('#main-content h1').first()).toBeVisible()
   await page.evaluate(t=>{document.documentElement.dataset.theme=t;document.documentElement.classList.toggle('dark',t==='dark')},theme)
   await expect(page.getByRole('status').filter({hasText:/Loading/})).toHaveCount(0)
   await expect(page.getByText('Not connected to your workspace yet'),screen).toHaveCount(0)
   const overflow=await page.evaluate(()=>document.documentElement.scrollWidth-document.documentElement.clientWidth)
   expect(overflow,`${screen} ${theme} ${width}px overflows`).toBeLessThanOrEqual(1)
   if(screen==='dashboard') await expect(page.locator('.hm-hero')).toHaveCSS('opacity','1')
  await page.screenshot({path:`${process.env.TMP}/screens/${screen.replace(/[^a-z]+/gi,'-').slice(0,30)}-${theme}-${width}.png`})
  }
 }
 expect(errors).toEqual([])
})

test('a company sets slabs and reminder timing, and moves a payment to another unit after approval',async({page})=>{
 test.setTimeout(90_000)
 const errors:string[]=[]
 page.on('pageerror',error=>errors.push(error.message))
 const email=`estate-move-${Date.now()}@example.test`
 expect((await page.request.post('/api/v1/auth/signup',{headers,data:{name:'Estate Owner',email,password:'a long test passphrase'}})).status()).toBe(201)
 expect((await page.request.post('/api/v1/orgs',{headers,data:{name:'Move Test',industry:'real'}})).ok()).toBe(true)
 const unit=(await (await page.request.get('/api/v1/business-units')).json()).items[0].id as string
 const root=`/api/v1/business-units/${unit}`,api=`${root}/real-estate`
 const post=async(url:string,data:object,version?:number)=>{
  const res=await page.request.post(url,{headers:version===undefined?headers:{...headers,'if-match':`"${version}"`},data})
  expect(res.ok(),`${url}: ${await res.text()}`).toBe(true)
  return res.json()
 }

 await page.goto('/#settings')
 await page.getByRole('button',{name:'Booking rules'}).click()
 await page.getByRole('button',{name:'Edit rules'}).click()
 await page.getByLabel('Minimum booking amount INR').fill('100000')
 await page.getByLabel('Unit hold duration (hours)').fill('48')
 await page.getByLabel('Paid hold after expiry').selectOption('block_confirmation')
 await page.getByRole('checkbox',{name:'Owner'}).check()
 await page.getByLabel('Cancellation deduction').selectOption('slabs')
 await page.getByLabel('Deducted').fill('5')
 await page.getByRole('button',{name:'Add slab'}).click()
 await page.getByLabel('From day').nth(1).fill('15')
 await page.getByLabel('Deducted').nth(1).fill('20')
 await page.getByLabel('Instalment due, days ahead').fill('7')
 await page.getByRole('button',{name:'Save rules'}).click()
 await expect(page.getByText('from day 0: 5%; from day 15: 20%')).toBeVisible()
 await expect(page.getByText('7 days ahead')).toBeVisible()

 const project=await post(`${api}/projects`,{name:'Lake View',location:'Kokapet'})
 const lead=await post(`${root}/leads`,{contact:{name:'Meena Rao',phone:'9876501288'}})
 const reserve=async(name:string)=>{
  const property=await post(`${api}/units`,{projectId:project.id,name,area:900,basePricePaise:100000000})
  const draft={leadId:lead.id,customer:'Meena Rao',title:`Lake View ${name}`,requirements:'',validUntil:'2099-01-31',followUp:'',terms:'',notes:'',discount:0,taxInclusive:false,round:true,advance:0,milestones:'',
   property:{unitId:property.id,projectName:'Lake View',unitName:name,area:900,measure:'sq ft'},
   template:{id:'classic',name:'Classic',version:1,status:'Active',theme:'classic',header:'Quotation',footer:'',terms:'',color:'#1f4e79',logoName:'',logoPosition:'Left',signature:'',paper:'A4',margin:16,typeface:'Sans',showTax:true},
   packages:[{id:'p1',name:'Price',warranty:'',lines:[{id:'l1',description:'Base price',specification:'',quantity:1,unit:'unit',rate:1000000,discount:0,tax:0,optional:false,priceSource:'Manual entry'}]}]}
  let quote=await post(`${root}/quotes`,{draft})
  for(const action of ['submit','approve','mark_sent','mark_accepted']) quote=await post(`${root}/quotes/${quote.id}/actions`,{action,note:'ok'},quote.rowVersion)
  return post(`${api}/reservations`,{quoteId:quote.id})
 }
 const first=await reserve('101')
 await post(`${api}/reservations/${first.id}/payments`,{amountPaise:10000000,paidOn:'2026-12-01',method:'upi'},first.rowVersion)
 await reserve('202')

 await page.goto('/#estate/reservations')
 // The holds were made outside the page, so load it afresh.
 await page.reload()
 await page.getByRole('button',{name:'Move payment'}).click()
 await page.getByLabel('Reason').fill('Wants a higher floor')
 await page.getByRole('button',{name:'Send for approval'}).click()
 await expect(page.getByRole('dialog')).toHaveCount(0)
 await expect(page.getByRole('row',{name:/Meena Rao.*Waiting for approval/})).toBeVisible()
 await page.getByRole('button',{name:'Review transfer'}).click()
 await page.getByLabel('Note').fill('Agreed')
 await page.getByRole('button',{name:'Save decision'}).click()
 await expect(page.getByRole('row',{name:/Meena Rao.*Approved/})).toBeVisible()
 const rows=(await (await page.request.get(`${api}/reservations?leadId=${lead.id}`)).json()).items as {propertyName:string;status:string;paidPaise:number}[]
 expect(rows.find(x=>x.propertyName==='101')).toMatchObject({status:'cancelled',paidPaise:0})
 expect(rows.find(x=>x.propertyName==='202')).toMatchObject({status:'held',paidPaise:10000000})
 await page.setViewportSize({width:390,height:844})
 expect(await page.evaluate(()=>document.documentElement.scrollWidth-document.documentElement.clientWidth)).toBeLessThanOrEqual(1)
 expect(errors).toEqual([])
})

test('duplicate warning, customer reschedule and cancel, receipt and reminder wording',async({page,browser})=>{
 test.setTimeout(120_000)
 const errors:string[]=[]
 page.on('pageerror',error=>errors.push(error.message))
 const email=`estate-final-${Date.now()}@example.test`
 expect((await page.request.post('/api/v1/auth/signup',{headers,data:{name:'Estate Owner',email,password:'a long test passphrase'}})).status()).toBe(201)
 expect((await page.request.post('/api/v1/orgs',{headers,data:{name:'Final Test',industry:'real'}})).ok()).toBe(true)
 const unit=(await (await page.request.get('/api/v1/business-units')).json()).items[0].id as string
 const who=await (await page.request.get('/api/v1/me')).json()
 const me=(who.user?.id??who.id) as string
 const root=`/api/v1/business-units/${unit}`,api=`${root}/real-estate`
 const post=async(url:string,data:object,version?:number)=>{
  const res=await page.request.post(url,{headers:version===undefined?headers:{...headers,'if-match':`"${version}"`},data})
  expect(res.ok(),`${url}: ${await res.text()}`).toBe(true)
  return res.json()
 }
 const put=async(url:string,data:object)=>{const res=await page.request.put(url,{headers,data});expect(res.ok(),await res.text()).toBe(true);return res.json()}

 // Duplicate enquiry: refused once, saved only when meant.
 await page.goto('/#estate/intake')
 for(const round of [1,2]){
  await page.getByRole('button',{name:'New enquiry'}).click()
  await page.getByLabel('Buyer name').fill('Kiran Das')
  await page.getByLabel('Phone').fill('9876501299')
  await page.getByRole('button',{name:'Save enquiry'}).click()
  if(round===1){await expect(page.getByRole('dialog')).toHaveCount(0);await page.goto('/#estate/intake')}
 }
 await expect(page.getByText('An open enquiry already exists')).toBeVisible()
 await page.getByRole('button',{name:'Save as a second enquiry'}).click()
 await expect(page.getByRole('dialog')).toHaveCount(0)

 const lead=(await (await page.request.get(`${root}/leads?limit=1`)).json()).items[0]
 const project=await post(`${api}/projects`,{name:'Lake View',location:'Kokapet'})
 const property=await post(`${api}/units`,{projectId:project.id,name:'305',area:900,basePricePaise:100000000})

 // The customer moves and then cancels a visit from the link, signed out.
 const slot=(days:number)=>{const at=Date.now()+days*86_400_000;return {startsAt:new Date(at).toISOString(),endsAt:new Date(at+3_600_000).toISOString()}}
 const made=await post(`${api}/visits`,{leadId:lead.id,propertyUnitId:property.id,agentUserId:me,location:'Site office',slots:[slot(3),slot(4)]})
 const customer=await browser.newContext({viewport:{width:390,height:844}})
 const phone=await customer.newPage()
 phone.on('pageerror',error=>errors.push(error.message))
 const base=new URL(page.url()).origin
 await phone.goto(`${base}/visit/${made.token}`)
 await phone.getByLabel('Available visit times').selectOption({index:1})
 await phone.getByRole('button',{name:'Confirm visit'}).click()
 await expect(phone.getByRole('status')).toContainText('confirmed')
 await phone.getByLabel('Move to another time').selectOption({index:1})
 await phone.getByRole('button',{name:'Move visit'}).click()
 await expect(phone.getByRole('button',{name:'Move visit'})).toBeEnabled()
 await phone.getByRole('button',{name:'Cancel visit'}).click()
 await phone.getByLabel('Reason (optional)').fill('Out of town')
 await phone.getByRole('button',{name:'Yes, cancel the visit'}).click()
 await expect(phone.getByRole('status')).toContainText('cancelled')
 expect(await phone.evaluate(()=>document.documentElement.scrollWidth-document.documentElement.clientWidth)).toBeLessThanOrEqual(1)
 await customer.close()

 // Receipt from a recorded payment, and what actually prints.
 await put(`${api}/rules`,{routingMethod:null,minBookingAmountPaise:10000000,holdHours:48,paidHoldExpiry:'block_confirmation',cancellationApproverRoles:['owner'],deductionKind:'approver',deductionValue:null,deductionSlabs:null,visitReminderHours:null,holdReminderHours:null,paymentReminderDays:null,visitReminderText:null,holdReminderText:null,paymentReminderText:null,closeBeforeFullPayment:false,closeMinPaidBps:null,commission:null,rowVersion:0})
 const draft={leadId:lead.id,customer:'Kiran Das',title:'Lake View 305',requirements:'',validUntil:'2099-01-31',followUp:'',terms:'',notes:'',discount:0,taxInclusive:false,round:true,advance:0,milestones:'',
  property:{unitId:property.id,projectName:'Lake View',unitName:'305',area:900,measure:'sq ft'},
  template:{id:'classic',name:'Classic',version:1,status:'Active',theme:'classic',header:'Quotation',footer:'',terms:'',color:'#1f4e79',logoName:'',logoPosition:'Left',signature:'',paper:'A4',margin:16,typeface:'Sans',showTax:true},
  packages:[{id:'p1',name:'Price',warranty:'',lines:[{id:'l1',description:'Base price',specification:'',quantity:1,unit:'unit',rate:1000000,discount:0,tax:0,optional:false,priceSource:'Manual entry'}]}]}
 let quote=await post(`${root}/quotes`,{draft})
 for(const action of ['submit','approve','mark_sent','mark_accepted']) quote=await post(`${root}/quotes/${quote.id}/actions`,{action,note:'ok'},quote.rowVersion)
 const held=await post(`${api}/reservations`,{quoteId:quote.id})
 await post(`${api}/reservations/${held.id}/payments`,{amountPaise:10000000,paidOn:'2026-12-01',method:'upi',reference:'UTR-778'},held.rowVersion)
 await page.goto('/#estate/reservations')
 await page.reload()
 await page.getByRole('button',{name:'Receipts'}).click()
 await page.getByRole('button',{name:'View receipt'}).click()
 const sheet=page.getByRole('dialog').locator('.estate-receipt')
 await expect(sheet).toContainText('Kiran Das')
 await expect(sheet).toContainText('UTR-778')
 await expect(sheet).toContainText('₹9,00,000')
 await page.emulateMedia({media:'print'})
 await expect(page.locator('.estate-receipt-print')).toBeVisible()
 await expect(page.getByRole('button',{name:'Print receipt'})).toBeHidden()
 await page.screenshot({path:test.info().outputPath('receipt-print.png'),fullPage:true})
 await page.emulateMedia({media:'screen'})

 await page.goto('/#estate/automation')
 await page.reload()
 await page.getByRole('button',{name:'Edit wording'}).click()
 await page.getByLabel(/Booking hold reminder/).fill('Call {nobody}')
 await page.getByRole('button',{name:'Save wording'}).click()
 await expect(page.getByRole('alert').filter({hasText:'Use only'})).toBeVisible()
 await page.getByLabel(/Booking hold reminder/).fill('Call {customer} about {property} before {when}')
 await page.getByRole('button',{name:'Save wording'}).click()
 await expect(page.getByText('Booking hold reminder: Call {customer} about {property}')).toBeVisible()
 expect(errors).toEqual([])
})

test('weights, availability, milestones, approvals, reports and export are saved on the server',async({page})=>{
 test.setTimeout(150_000)
 const errors:string[]=[]
 page.on('pageerror',error=>errors.push(error.message))
 const email=`estate-gaps-${Date.now()}@example.test`
 expect((await page.request.post('/api/v1/auth/signup',{headers,data:{name:'Estate Owner',email,password:'a long test passphrase'}})).status()).toBe(201)
 expect((await page.request.post('/api/v1/orgs',{headers,data:{name:'Gap Test',industry:'real'}})).ok()).toBe(true)
 const unit=(await (await page.request.get('/api/v1/business-units')).json()).items[0].id as string
 const root=`/api/v1/business-units/${unit}`,api=`${root}/real-estate`
 const project=await (await page.request.post(`${api}/projects`,{headers,data:{name:'Palm Grove',location:'Kokapet'}})).json()
 expect((await page.request.post(`${api}/units`,{headers,data:{projectId:project.id,name:'11',area:900,basePricePaise:500000000}})).status()).toBe(201)
 const lead=await (await page.request.post(`${root}/leads`,{headers,data:{contact:{name:'Sita Devi',phone:'9876501266'}}})).json()

 // A company's own matching weights, and the explanation they produce.
 await page.goto('/#settings')
 await page.getByRole('button',{name:'Booking rules'}).click()
 await page.getByRole('button',{name:'Edit rules'}).click()
 const weights=page.getByRole('group',{name:/Property matching weights/})
 await weights.getByLabel('Budget').fill('60')
 await weights.getByLabel('Location').fill('40')
 await page.getByRole('button',{name:'Save rules'}).click()
 await expect(page.getByText(/Matching weights: Budget 60, Location 40/)).toBeVisible()
 await page.goto(`/#estate/match~${lead.id}`)
 await page.getByLabel('Preferred localities').fill('Gachibowli')
 await page.getByLabel('Budget to INR').fill('6000000')
 await page.getByRole('button',{name:'Save requirements'}).click()
 await page.getByText('Why',{exact:true}).click()
 await expect(page.getByText(/Meets .*\(60 points\)/)).toBeVisible()
 await expect(page.getByText(/Misses .*\(40 points\)/)).toBeVisible()

 // Agent availability.
 await page.goto('/#estate/team')
 await page.getByRole('button',{name:'Set'}).click()
 await page.getByLabel('Mon').check()
 await page.getByLabel('From').fill('10:00')
 await page.getByLabel('Until').fill('17:00')
 await page.getByLabel('Most visits in a day').fill('3')
 await page.getByRole('button',{name:'Save availability'}).click()
 await expect(page.getByRole('dialog')).toHaveCount(0)
 await page.reload()
 await expect(page.getByText('Mon, 10:00–17:00, up to 3 a day')).toBeVisible()

 // A milestone past its planned date shows as delayed.
 await page.goto(`/#estate/inventory~${project.id}`)
 await page.getByLabel('Milestone name').fill('Slab')
 await page.getByLabel('Planned date').fill('2020-01-01')
 await page.getByRole('button',{name:'Add milestone'}).click()
 await expect(page.getByRole('status').filter({hasText:'Delayed'})).toBeVisible()
 await page.getByLabel('Progress %').fill('40')
 const saved=page.waitForResponse(r=>r.request().method()==='PATCH'&&r.url().includes('/milestones/')&&r.ok())
 await page.getByLabel('Progress %').blur()
 await saved
 await page.reload()
 await expect(page.getByText('40% done · planned 2020-01-01')).toBeVisible()

 // Server export, reports and data checks.
 await page.goto('/#estate/inventory')
 const download=page.waitForEvent('download')
 await page.getByRole('button',{name:'Export all units'}).click()
 expect((await download).suggestedFilename()).toMatch(/\.csv$/)
 await page.goto('/#estate/reservations')
 await page.locator('#main-content').getByRole('button',{name:'Reports'}).click()
 await expect(page.getByText('New enquiries: 1')).toBeVisible()
 await expect(page.getByText('No disagreements found.')).toBeVisible()
 await page.getByLabel('Project').selectOption(project.id)
 await expect(page.getByText(/available \/ reserved.*1 \/ 0 \/ 0 \/ 0 \/ 0/)).toBeVisible()
 await page.setViewportSize({width:390,height:844})
 expect(await page.evaluate(()=>document.documentElement.scrollWidth-document.documentElement.clientWidth)).toBeLessThanOrEqual(1)
 expect(errors).toEqual([])
})
