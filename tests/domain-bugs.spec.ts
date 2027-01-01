/** Regression tests for the Sales & services, Loans, Admissions, Hospital and Interiors bugs. */
import {expect,test,type Page} from '@playwright/test'
import {missingFor,type Evidence,type RuledLead} from '../src/domain-rules'
import {seedOperations} from '../src/operations-data'
import {qualifiedLeads} from '../src/report-figures'
import {useCRM} from '../src/crm'

const domains=[
 {name:'Sales & services',industry:'general',ws:'hq',lead:'lead',first:'New lead',final:'Won',path:[] as string[],answers:2,needs:'qualification as “Qualified”'},
 {name:'Loans',industry:'loans',ws:'lending',lead:'loan enquiry',first:'New enquiry',final:'Disbursed',path:['Eligibility check','Documents pending','Sent to lender','Sanctioned'],answers:0,needs:'Move the record to “Eligibility check” first'},
 {name:'Admissions',industry:'education',ws:'academy',lead:'student enquiry',first:'New enquiry',final:'Admitted',path:[],answers:0,needs:'Verify the fee'},
 {name:'Hospital',industry:'health',ws:'clinic',lead:'patient enquiry',first:'New enquiry',final:'Treatment started',path:['Visited'],answers:0,needs:'Approval'},
 {name:'Interiors',industry:'interiors',ws:'studio',lead:'client enquiry',first:'New enquiry',final:'Signed',path:['Proposal'],answers:0,needs:'Customer acceptance'},
]
type Domain=typeof domains[number]
const PERSON='Zoya Fernandes'
const errors=new WeakMap<Page,string[]>()

test.use({actionTimeout:10000})
test.beforeEach(({page})=>{
 const seen:string[]=[];errors.set(page,seen)
 page.on('pageerror',e=>seen.push(e.message))
 // Without a backend the app's /api probes fail by design; anything else in the console is a defect.
 page.on('console',m=>{if(m.type()==='error'&&!/Failed to load resource/.test(m.text()))seen.push(m.text())})
})
test.afterEach(({page})=>{expect(errors.get(page)).toEqual([])})

async function open(page:Page,d:Domain){
 await page.goto('/')
 await page.getByRole('button',{name:'Change business type'}).click()
 await page.getByRole('button',{name:new RegExp('^'+d.name)}).click()
 await expect(page.getByRole('button',{name:'New '+d.lead,exact:true})).toBeVisible()
}
async function create(page:Page,d:Domain){
 await open(page,d)
 await page.getByRole('button',{name:'New '+d.lead,exact:true}).click()
 const form=page.getByRole('dialog')
 await form.getByLabel('Name',{exact:true}).fill(PERSON)
 await form.getByLabel('Company').fill('Fernandes Household')
 await form.getByLabel('Phone').fill('+91 90000 55555')
 // No choosing a later stage while creating.
 await expect(form.getByLabel('Stage')).toHaveValue(d.first)
 await expect(form.getByLabel('Stage')).not.toBeEditable()
 await form.getByRole('button',{name:'Create record'}).click()
 await expect(page.getByRole('heading',{name:PERSON,exact:true})).toBeVisible()
 return page.url().split('/').at(-1)!
}
const stageButton=(page:Page,stage:string)=>page.getByRole('list',{name:'Stage'}).getByRole('button',{name:stage,exact:true})
async function move(page:Page,stage:string){
 await stageButton(page,stage).click()
 const dialog=page.getByRole('dialog')
 await dialog.getByLabel(/What was the outcome/).fill('Spoke to the customer')
 await dialog.getByLabel(/What is the next action/).fill('Follow up')
 await dialog.getByRole('button',{name:'Move to '+stage,exact:true}).click()
 await expect(stageButton(page,stage)).toHaveAttribute('aria-current','step')
}
/** Opens the final-stage dialog with both answers filled, so only the domain rule can still block it. */
async function tryFinal(page:Page,d:Domain){
 await stageButton(page,d.final).click()
 const dialog=page.getByRole('dialog')
 await dialog.getByLabel(/What was the outcome/).fill('Customer is ready')
 await dialog.getByLabel(/What is the next action/).fill('Close')
 return {dialog,confirm:dialog.getByRole('button',{name:'Move to '+d.final,exact:true})}
}

async function satisfy(page:Page,d:Domain,id:string){
 if(d.industry==='general'){
  const panel=page.getByRole('region',{name:'Qualification questions'})
  const inputs=panel.getByRole('textbox')
  for(let i=0;i<d.answers;i++)await inputs.nth(i).fill('Confirmed with customer')
  await panel.getByRole('button',{name:'Save requirements'}).click()
  await expect(panel.getByText('Complete')).toBeVisible()
 }
 if(d.industry==='education'){
  await page.goto('/#bookings')
  await page.getByRole('button',{name:'New admission'}).click()
  let dialog=page.getByRole('dialog')
  await dialog.getByLabel('Name',{exact:true}).fill('Fee for '+PERSON)
  await dialog.getByLabel('Related CRM record').selectOption(id)
  await dialog.getByLabel('Total (₹)').fill('5000')
  await dialog.getByRole('button',{name:'Save record'}).click()
  await page.goto('/#payments')
  await page.getByRole('button',{name:'New payment'}).click()
  dialog=page.getByRole('dialog')
  await dialog.getByLabel('Name',{exact:true}).fill('Admission fee')
  await dialog.getByLabel('Booking').selectOption({label:'Fee for '+PERSON})
  await dialog.getByLabel('Amount (₹)').fill('5000')
  await dialog.getByRole('button',{name:'Save record'}).click()
  await page.goto('/#leads/'+id)
 }
 for(const stage of d.path)await move(page,stage)
 if(d.industry==='interiors'){
  await page.goto('/#quotes/new-'+id)
  await page.getByLabel('Quote instructions').fill('Reviewed delivery scope')
  await page.getByRole('button',{name:'Generate quotation'}).click()
  await page.getByRole('button',{name:'Fill the rest in the editor'}).click()
  await page.getByLabel('Item 1 quantity').fill('2')
  await page.getByLabel('Item 1 rate').fill('2500')
  await page.getByLabel('Item 1 tax').fill('18')
  await page.getByRole('button',{name:'Review quotation'}).click()
  await page.getByRole('button',{name:'Request approval'}).click()
  await page.getByRole('button',{name:'Review approval'}).click()
  await page.getByRole('button',{name:'Approve quotation',exact:true}).click()
  await page.getByRole('button',{name:'Simulate delivery',exact:true}).click()
  await page.getByRole('button',{name:'Confirm simulated delivery'}).click()
  await page.getByRole('button',{name:'Open customer portal'}).click()
  await page.getByRole('button',{name:'Accept quotation',exact:true}).click()
  await page.getByRole('button',{name:'Confirm acceptance'}).click()
  await expect(page.getByText('Accepted',{exact:true})).toBeVisible()
  await page.goto('/#leads/'+id)
 }
}

for(const d of domains){
 test(`${d.name}: a new enquiry has only its own history and becomes a customer`,async({page})=>{
  const id=await create(page,d)
  const filter=page.getByRole('group',{name:'Filter timeline'})
  await expect(filter.getByRole('button',{name:'Calls 0'})).toBeVisible()
  await expect(filter.getByRole('button',{name:'Quotes and visits 0'})).toBeVisible()
  await expect(page.getByRole('list',{name:'Upcoming'})).toHaveCount(0)
  await page.getByRole('tab',{name:'Related'}).click()
  await expect(page.getByText('No quotations yet.')).toBeVisible()
  await page.goto('/#inbox')
  await expect(page.getByRole('complementary',{name:'Conversations'})).toContainText('Ananya Rao')
  await expect(page.getByRole('complementary',{name:'Conversations'})).not.toContainText(PERSON)
  // The sample history stays with the sample record it was written for.
  await page.goto(`/#leads/${d.ws}-0`)
  await expect(page.getByRole('list',{name:'Upcoming'})).toContainText('Confirm next appointment')
  await page.goto('/#contacts')
  await expect(page.getByText('25 records',{exact:true})).toBeVisible()
  await page.getByRole('searchbox',{name:/Search/}).last().fill(PERSON)
  await page.getByRole('button',{name:PERSON,exact:true}).click()
  await page.getByRole('button',{name:PERSON,exact:true}).last().click()
  await expect(page).toHaveURL(new RegExp('leads/'+id))
 })

 test(`${d.name}: enquiry to ${d.final} only through the required steps, and it persists`,async({page})=>{
  test.setTimeout(120000)
  const id=await create(page,d)
  const blocked=await tryFinal(page,d)
  await expect(blocked.dialog.getByRole('alert')).toContainText(d.needs)
  await expect(blocked.confirm).toBeDisabled()
  await blocked.dialog.getByRole('button',{name:'Cancel'}).click()
  // The edit form is held to the same rule.
  await page.getByRole('button',{name:'Edit record'}).click()
  await page.getByRole('dialog').getByLabel('Stage').selectOption(d.final)
  await page.getByRole('dialog').getByRole('button',{name:'Save changes'}).click()
  await expect(page.getByRole('dialog').getByRole('alert')).toContainText('Not ready for '+d.final)
  await page.getByRole('dialog').getByRole('button',{name:'Cancel'}).click()
  await expect(stageButton(page,d.first)).toHaveAttribute('aria-current','step')

  await satisfy(page,d,id)
  const ready=await tryFinal(page,d)
  if(d.industry==='health'){
   await expect(ready.confirm).toBeDisabled()
   await ready.dialog.getByLabel('I approve starting treatment').check()
  }
  await ready.confirm.click()
  await expect(stageButton(page,d.final)).toHaveAttribute('aria-current','step')
  await page.reload()
  await expect(stageButton(page,d.final)).toHaveAttribute('aria-current','step')
 })

 test(`${d.name}: every sample customer is reachable and qualified counts agree`,async({page})=>{
  await open(page,d)
  await page.goto('/#contacts')
  await expect(page.getByText('24 records',{exact:true})).toBeVisible()
  await page.goto('/')
  const home=await page.getByTestId('home-qualified').locator('strong').innerText()
  await page.goto('/#analytics')
  const funnel=page.locator('.op-report',{hasText:'Lead funnel'}).locator('.op-bar-row',{hasText:'Qualified'}).locator('strong')
  await expect(funnel).toHaveText(home)
  // Example campaign spend is shown apart and never divided into the workspace's own leads.
  await expect(page.locator('.op-metrics').first()).toContainText('₹0')
  if(d.industry!=='health')await expect(page.getByRole('region',{name:'Sample campaign data'})).toContainText('not your results')
  await page.getByRole('combobox',{name:'Report period'}).selectOption('')
  const all=await funnel.innerText()
  await page.goto('/#qualification/qualified')
  await expect(page.locator('.business-toolbar')).toContainText(all+' leads')
  // Nobody in the Qualified queue is badged as unqualified.
  await expect(page.locator('tbody .badge',{hasText:/^Unqualified$/})).toHaveCount(0)
 })

 test(`${d.name}: bulk and table stage changes are held to the same rule`,async({page})=>{
  await create(page,d)
  await page.goto('/#leads')
  await page.getByRole('searchbox',{name:'Search records'}).fill(PERSON)
  await page.getByLabel('Select '+PERSON).check()
  await page.getByLabel('Bulk stage').selectOption(d.final)
  const dialog=page.getByRole('dialog')
  await dialog.getByLabel(/What was the outcome/).fill('Bulk')
  await dialog.getByLabel(/What is the next action/).fill('Bulk')
  await expect(dialog.getByRole('button',{name:'Move to '+d.final,exact:true})).toBeDisabled()
  await dialog.getByRole('button',{name:'Fill it for me'}).click()
  await expect(dialog.getByRole('button',{name:'Confirm move to '+d.final})).toBeDisabled()
 })
}

test('sample campaigns are labelled on the Marketing page',async({page})=>{
 await page.goto('/#marketing')
 await expect(page.getByRole('row',{name:/Search discovery campaign/})).toContainText('Sample')
})

test('a deleted customer stays deleted while new enquiries still appear',async({page})=>{
 await page.goto('/#contacts')
 await page.getByRole('button',{name:'Delete Aditi Sinha'}).click()
 await page.getByRole('button',{name:'Delete record'}).click()
 await expect(page.getByText('23 records',{exact:true})).toBeVisible()
 await create(page,domains[0])
 await page.goto('/#contacts')
 await expect(page.getByText('24 records',{exact:true})).toBeVisible()
})

test('appearance preview is not presented as a working button',async({page})=>{
 await page.goto('/#settings')
 await page.getByRole('button',{name:/Appearance/}).first().click()
 const preview=page.getByRole('complementary',{name:'Preview'})
 await expect(preview.getByText('Preview only')).toBeVisible()
 await expect(preview.getByRole('button')).toHaveCount(0)
})

for(const d of [domains[3],domains[4]]){
 test(`${d.name}: sign-in with no server shows an error and does not pretend to succeed`,async({page})=>{
  await page.route('**/api/**',route=>route.abort())
  await open(page,d)
  await page.getByRole('button',{name:'Sign in',exact:true}).click()
  const dialog=page.getByRole('dialog')
  await expect(dialog.getByText(/offline demo|can’t be reached/i).first()).toBeVisible()
  await dialog.getByLabel('Work email').fill('someone@example.test')
  await dialog.getByLabel('Password',{exact:true}).fill('example-password')
  await dialog.getByRole('button',{name:'Sign in'}).click()
  await expect(dialog.getByRole('status')).toContainText('You are not signed in')
  await expect(page.getByText('Signed in to the offline demo')).toHaveCount(0)
 })
}

for(const d of [domains[1],domains[2]]){
 test(`${d.name}: Fit View brings every workflow step back into view`,async({page})=>{
  await open(page,d)
  await page.goto('/#automation')
  const canvas=page.locator('.studio-flow-canvas'),viewport=canvas.locator('.react-flow__viewport')
  await expect(canvas.locator('.react-flow__node').first()).toBeVisible()
  const box=(await canvas.boundingBox())!
  await page.mouse.move(box.x+box.width-20,box.y+20)
  await page.mouse.down();await page.mouse.move(box.x-600,box.y+400,{steps:6});await page.mouse.up()
  const moved=await viewport.getAttribute('style')
  await canvas.getByRole('button',{name:/fit view/i}).click()
  await expect(viewport).not.toHaveAttribute('style',moved!)
  for(const node of await canvas.locator('.react-flow__node').all())await expect(node).toBeInViewport({ratio:.9})
 })
}

test('the rules themselves',()=>{
 const none:Evidence={paidFee:false,acceptedQuote:false,approvedNow:false}
 const lead=(stage:string,more:Partial<RuledLead>={}):RuledLead=>({id:'new',stage,activity:[],...more})
 const loans=['New enquiry','Eligibility check','Documents pending','Sent to lender','Sanctioned','Disbursed']
 expect(missingFor('loans',lead('Sanctioned'),'Disbursed',loans,none)).toHaveLength(3)
 expect(missingFor('loans',lead('Sanctioned',{reached:loans.slice(0,5)}),'Disbursed',loans,none)).toEqual([])
 // A sample record that has since been moved keeps only what was recorded.
 expect(missingFor('loans',lead('New enquiry',{id:'lending-0',reached:['New enquiry']}),'Disbursed',loans,none)).toHaveLength(4)
 // Real estate closes only through a closed property booking.
 expect(missingFor('real',lead('New Lead'),'Deal Closed',['New Lead','Deal Closed'],none)).toHaveLength(1)
 expect(missingFor('real',lead('Negotiation'),'Deal Closed',['Negotiation','Deal Closed'],{...none,booked:true,closed:true})).toEqual([])
 expect(missingFor('real',lead('Negotiation'),'Booking',['Negotiation','Booking'],none)).toHaveLength(1)
 // A renamed final stage is still guarded.
 expect(missingFor('education',lead('New enquiry'),'Enrolled',['New enquiry','Enrolled'],none)).toHaveLength(1)
})

test('one qualified rule',()=>{
 const stages=['New lead','Qualified','Proposal','Won']
 const leads=stages.map((stage,i)=>({id:String(i),stage}))
 const ids=(q:{leadId:string;status:string}[])=>qualifiedLeads(leads,stages,q,'general').map(l=>l.id)
 expect(ids([])).toEqual(['1','2','3'])
 expect(ids([{leadId:'0',status:'Qualified'},{leadId:'1',status:'Disqualified'},{leadId:'3',status:'Manual review'}])).toEqual(['0','2','3'])
})

test('new records never receive sample history, and every record becomes a customer',()=>{
 const samples=Array.from({length:14},(_,i)=>({id:'hq-'+i,name:'Sample '+i}))
 const ops=seedOperations([{id:'new',name:'New person'},...samples],['A'],'general')
 expect(ops.contacts).toHaveLength(15)
 expect([...ops.tasks,...ops.inbox,...ops.bookings,...ops.quotes].map(r=>r.customer)).not.toContain('new')
 expect(seedOperations([{id:'new',name:'New person'}],['A'],'general').inbox).toEqual([])
})

test('changing the business type never closes an open record',()=>{
 const {switchWorkspace,changeIndustry}=useCRM.getState()
 const stagesOf=()=>useCRM.getState().db.lending
 switchWorkspace('lending')
 const open=new Set(stagesOf().leads.filter(l=>l.stage!=='Disbursed').map(l=>l.id))
 changeIndustry('education')
 expect(stagesOf().leads.filter(l=>open.has(l.id)&&l.stage==='Admitted')).toEqual([])
})

test('the search box is not hidden under the top menu',async({page})=>{
 for(const width of [1920,1440,1280,1181]){
  await page.setViewportSize({width,height:900})
  await page.goto('/')
  const menu=(await page.getByRole('navigation',{name:'Main navigation'}).boundingBox())!
  const search=(await page.getByRole('button',{name:'Open search'}).boundingBox())!
  expect(search.x,`at ${width}px`).toBeGreaterThanOrEqual(menu.x+menu.width)
  expect(await page.evaluate(()=>document.documentElement.scrollWidth),`at ${width}px`).toBe(width)
 }
})

test('a lead qualified by its stage is not badged Unqualified in the Qualified queue',async({page})=>{
 await create(page,domains[0])
 await move(page,'Qualified')
 await page.goto('/#qualification/qualified')
 const row=page.getByRole('row').filter({hasText:PERSON})
 await expect(row.locator('.badge')).toHaveText('Qualified by stage')
})

test('Admissions: a part payment does not verify the fee, the full fee does',async({page})=>{
 const d=domains[2]
 const id=await create(page,d)
 await page.goto('/#bookings')
 await page.getByRole('button',{name:'New admission'}).click()
 const booking=page.getByRole('dialog')
 await booking.getByLabel('Name',{exact:true}).fill('Fee for '+PERSON)
 await booking.getByLabel('Related CRM record').selectOption(id)
 await booking.getByLabel('Total (₹)').fill('5000')
 await booking.getByRole('button',{name:'Save record'}).click()
 for(const [amount,allowed] of [['1',false],['4999',true]] as const){
  await page.goto('/#payments')
  await page.getByRole('button',{name:'New payment'}).click()
  const payment=page.getByRole('dialog')
  await payment.getByLabel('Name',{exact:true}).fill('Fee part '+amount)
  await payment.getByLabel('Booking').selectOption({label:'Fee for '+PERSON})
  await payment.getByLabel('Amount (₹)').fill(amount)
  await payment.getByRole('button',{name:'Save record'}).click()
  await expect(payment).toBeHidden()
  await page.goto('/#leads/'+id)
  const {dialog,confirm}=await tryFinal(page,d)
  if(allowed)await expect(confirm).toBeEnabled()
  else{await expect(confirm).toBeDisabled();await expect(dialog).toContainText('full fee')}
  await dialog.getByRole('button',{name:'Cancel'}).click()
 }
})

for(const d of domains){
 test(`${d.name}: the due date column is named for what it shows`,async({page})=>{
  await open(page,d)
  await page.goto('/#bookings')
  const headers=page.locator('main thead th')
  await expect(headers.filter({hasText:'Due date'})).toHaveCount(1)
  await expect(headers.filter({hasText:'Balance due'})).toHaveCount(0)
  await expect(headers.filter({hasText:'Outstanding'})).toHaveCount(1)
 })

 test(`${d.name}: both workflow addresses open Workflows`,async({page})=>{
  await open(page,d)
  for(const address of ['workflows','automation']){
   await page.goto('/#dashboard')
   await page.goto('/#'+address)
   await expect(page.getByRole('heading',{name:'Automation studio',level:1})).toBeVisible()
   await page.reload()
   await expect(page.getByRole('heading',{name:'Automation studio',level:1})).toBeVisible()
  }
 })

 test(`${d.name}: the settings page has the same name as its menu item`,async({page})=>{
  await open(page,d)
  await page.getByRole('button',{name:/^More/}).click()
  await page.locator('.lq-more').getByText('Business settings',{exact:true}).click()
  await expect(page.getByRole('heading',{name:'Business settings',level:1})).toBeVisible()
 })

 test(`${d.name}: the Delivery page has the same name as its tab, and #projects still opens it`,async({page})=>{
  await open(page,d)
  await page.goto('/#projects')
  await expect(page.getByRole('heading',{name:'Delivery',level:1})).toBeVisible()
  await expect(page.locator('[aria-current="page"]').filter({hasText:'Delivery'})).toBeVisible()
  expect(new URL(page.url()).hash).toBe('#projects')
 })
}
