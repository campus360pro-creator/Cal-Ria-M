import {expect,test,type Page} from '@playwright/test'

test.use({actionTimeout:10000})
const open=async(page:Page,hash:string)=>{
 await page.goto('/')
 await page.getByRole('button',{name:'Change business type'}).click()
 await page.getByRole('button',{name:/^Real estate/}).click()
 await expect(page.getByRole('heading',{name:'Real estate overview'})).toBeVisible()
 await page.goto('/#'+hash)
}
const pay=async(page:Page,amount:string)=>{
 await page.getByRole('button',{name:'Record mock payment'}).click()
 await page.getByLabel('Payment amount INR').fill(amount)
 await page.getByRole('button',{name:'Save mock payment'}).click()
 await expect(page.getByRole('dialog')).toHaveCount(0)
}

test('a paid reservation is cancelled only through approval and refund',async({page})=>{
 await open(page,'estate/reservations~demo-reservation-accepted')
 await pay(page,'100000')
 await expect(page.getByRole('button',{name:'Cancel reservation'})).toHaveCount(0)
 await page.getByRole('button',{name:'Request cancellation'}).click()
 await page.getByLabel('Reason for cancellation').fill('Buyer moved to another city.')
 await page.getByRole('button',{name:'Send request'}).click()
 await expect(page.getByRole('button',{name:'Record mock payment'})).toHaveCount(0)
 await expect(page.getByRole('button',{name:'Confirm booking',exact:true})).toBeDisabled()
 await page.getByRole('button',{name:'Review cancellation'}).click()
 await page.getByLabel('Deduction (INR)').fill('10000')
 await page.getByRole('button',{name:'Approve cancellation'}).click()
 await expect(page.getByText('refund ₹90,000',{exact:false})).toBeVisible()
 // The unit stays held until the refund is recorded.
 await expect(page.locator('.estate-kpis').getByText('Reserved',{exact:true})).toBeVisible()
 await page.getByRole('button',{name:'Record refund'}).click()
 await page.getByLabel('Refund reference').fill('NEFT-001')
 await page.getByRole('button',{name:'Save refund'}).click()
 await expect(page.locator('.estate-kpis').getByText('Available',{exact:true})).toBeVisible()
 await expect(page.getByText('reference NEFT-001',{exact:false})).toBeVisible()
})

test('booking and deal closed cannot be reached by moving the stage by hand',async({page})=>{
 await open(page,'leads')
 await page.goto('/#leads/habitat-4')
 for(const stage of ['Booking','Deal Closed']){
  await page.getByRole('list',{name:'Stage'}).getByRole('button',{name:stage,exact:true}).click()
  const dialog=page.getByRole('dialog')
  await expect(dialog).toContainText('property booking')
  await expect(dialog.getByRole('button',{name:'Move to '+stage,exact:true})).toBeDisabled()
  await page.keyboard.press('Escape')
  await expect(dialog).toHaveCount(0)
 }
})

test('sales statuses cannot be set by hand, and only one Bookings menu entry shows',async({page})=>{
 await open(page,'estate/inventory~cedar:cedar-0')
 const status=page.getByLabel('Inventory status')
 await expect(status.locator('option')).toHaveText(['Available','Blocked'])
 await page.keyboard.press('Escape')
 await page.goto('/#estate/reservations')
 await page.getByRole('navigation',{name:'Main navigation'}).getByRole('button',{name:'Deals',exact:true}).click().catch(()=>{})
 await expect(page.getByText('Bookings',{exact:true})).toHaveCount(1)
})

test('overlapping visits are refused and a new link can be cancelled or re-offered',async({page})=>{
 await open(page,'estate/visits~new')
 const dialog=page.getByRole('dialog')
 await dialog.getByLabel('Visit customer').selectOption({index:1})
 await dialog.getByLabel('Visit property').selectOption({index:1})
 await dialog.getByLabel('Meeting location or map pin').fill('Sales office, Kokapet')
 await dialog.getByRole('button',{name:'Create customer booking link'}).click()
 await expect(page.getByRole('button',{name:'Offer new times'})).toBeVisible()
 await expect(page.getByRole('button',{name:'Cancel visit'})).toBeVisible()
 // Confirm it, then try a second visit for the same agent 30 minutes later.
 const agent=await page.locator('.business-table-panel tbody tr').first().locator('td').nth(2).innerText()
 await page.getByRole('link',{name:'Open customer booking page'}).click()
 await page.getByLabel('Available visit slots').selectOption({index:1})
 await page.getByRole('button',{name:'Confirm site visit',exact:true}).click()
 await expect(page.getByText('Confirmed',{exact:true})).toBeVisible()
 await page.goto('/#estate/visits~new')
 const second=page.getByRole('dialog'),half=(value:string)=>value.slice(0,11)+'11:30'
 await second.getByLabel('Visit customer').selectOption({index:2})
 await second.getByLabel('Visit property').selectOption({index:2})
 await second.getByLabel('Visit agent').selectOption(agent)
 await second.getByLabel('Meeting location or map pin').fill('Sales office, Kokapet')
 const first=await second.getByLabel('First available slot').inputValue()
 await second.getByLabel('First available slot').fill(half(first))
 await second.getByLabel('Alternative slot').fill(half(first))
 await second.getByRole('button',{name:'Create customer booking link'}).click()
 await expect(second.getByRole('alert')).toContainText('future slot')
})

test('an agent cannot change commission or routing',async({page})=>{
 await open(page,'estate/team')
 await page.evaluate(()=>{const key='cal-ria-workspaces-v1',saved=JSON.parse(localStorage.getItem(key)!);saved.state.role='Agent';localStorage.setItem(key,JSON.stringify(saved))})
 await page.reload()
 await expect(page.getByText('Only an Owner or Admin can change agents, commission and routing.')).toBeVisible()
 await expect(page.getByRole('button',{name:'Add agent'})).toBeDisabled()
 await expect(page.getByLabel('Routing rule')).toBeDisabled()
})
