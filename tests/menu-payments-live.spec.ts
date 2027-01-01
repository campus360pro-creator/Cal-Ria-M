import {readdirSync,readFileSync} from 'node:fs'
import {join} from 'node:path'
import {expect,test} from '@playwright/test'

// Interiors menu names and payment wording, signed in against a running backend that writes email to CRM_MAIL_DIR.
const mail=process.env.CRM_MAIL_DIR
test.skip(!process.env.CRM_LIVE_EMAIL||!mail,'needs a running backend')
const headers={'x-requested-with':'voice-ai'}
const password='a long test passphrase'

test('Interiors shows distinct menu names and payments are not called simulated; a viewer only reads',async({page,browser})=>{
 test.setTimeout(120_000)
 const errors:string[]=[]
 page.on('pageerror',error=>errors.push(error.message))
 const stamp=Date.now()
 expect((await page.request.post('/api/v1/auth/signup',{headers,data:{name:'Menu Owner',email:`menu-${stamp}@example.test`,password}})).status()).toBe(201)
 expect((await page.request.post('/api/v1/orgs',{headers,data:{name:'Menu Test',industry:'interiors'}})).ok()).toBe(true)
 const unit=(await (await page.request.get('/api/v1/business-units')).json()).items[0].id as string
 const post=async(path:string,data:object)=>{const res=await page.request.post(path,{headers,data});expect(res.ok(),await res.text()).toBe(true);return res.json()}
 const root=`/api/v1/business-units/${unit}`
 const booking=await post(`${root}/bookings`,{name:'Flat 12 interiors',status:'confirmed',totalPaise:10_000_000,schedule:[]})
 for(const [name,status] of [['Advance','paid'],['Balance','pending']]) await post(`${root}/payments`,{name,bookingId:booking.id,paidOn:'2026-12-01',amountPaise:1_000_000,method:'upi',status})

 await page.goto('/#bookings')
 const menu=page.getByRole('navigation',{name:'Deals pages'})
 await expect(menu.getByRole('button',{name:'Project bookings'})).toHaveAttribute('aria-current','page')
 await expect(menu.getByRole('button',{name:'Projects',exact:true})).toHaveCount(0)
 await expect(page.getByRole('heading',{name:'Project bookings',level:1})).toBeVisible()
 await expect(page.getByRole('button',{name:'New project booking'})).toBeVisible()
 await expect(page.getByText('Flat 12 interiors')).toBeVisible()
 await menu.getByRole('button',{name:'Delivery'}).click()
 await expect(page.getByRole('heading',{name:'Delivery',level:1})).toBeVisible()

 await menu.getByRole('button',{name:'Payments'}).click()
 await expect(page.getByText('Record payments received from customers and print a receipt.',{exact:false})).toBeVisible()
 await expect(page.locator('#main-content')).not.toContainText(/simulat/i)
 await page.getByText('Advance',{exact:true}).click()
 const dialog=page.getByRole('dialog')
 await expect(dialog.getByRole('heading',{name:'Payment receipt'})).toBeVisible()
 await expect(dialog).toContainText('not a bank or payment gateway confirmation')
 await expect(dialog.getByRole('button',{name:'Print receipt'})).toBeVisible()
 await expect(dialog).not.toContainText(/simulat/i)
 await page.keyboard.press('Escape')
 await page.getByText('Balance',{exact:true}).click()
 await expect(dialog.getByRole('heading',{name:'Payment record (not yet received)'})).toBeVisible()
 await expect(dialog).toContainText('This is not a receipt.')
 await expect(dialog.getByRole('button',{name:'Print receipt'})).toHaveCount(0)
 await page.keyboard.press('Escape')

 // A viewer reaches both screens and can change nothing.
 const roles=await (await page.request.get('/api/v1/roles')).json()
 const viewerRole=(roles.items??roles).find((r:{key:string})=>r.key==='viewer').id
 const viewer=`viewer-${stamp}@example.test`
 await post('/api/v1/invitations',{email:viewer,roleId:viewerRole})
 let token=''
 await expect.poll(()=>{
  for(const file of readdirSync(mail!)){
   const text=readFileSync(join(mail!,file),'utf8')
   const found=text.startsWith(`To: ${viewer}\n`)&&/\/account\/invite#(?:token=)?([^\s]+)/.exec(text)
   if(found)token=found[1]
  }
  return token
 }).not.toBe('')
 const other=await browser.newContext()
 const seen=await other.newPage()
 seen.on('pageerror',error=>errors.push(error.message))
 expect((await seen.request.post('/api/v1/auth/invitations/accept',{headers,data:{token,name:'Vera Viewer',password}})).ok()).toBe(true)
 await seen.goto('/#bookings')
 await expect(seen.getByRole('heading',{name:'Project bookings',level:1})).toBeVisible()
 await expect(seen.getByRole('button',{name:'New project booking'})).toHaveCount(0)
 await seen.goto('/#payments')
 await expect(seen.getByRole('button',{name:'New payment'})).toHaveCount(0)
 expect((await seen.request.post(`${root}/payments`,{headers,data:{name:'No',bookingId:booking.id,paidOn:'2026-12-01',amountPaise:100,method:'upi',status:'paid'}})).status()).toBe(403)
 await other.close()

 await page.setViewportSize({width:390,height:844})
 for(const screen of ['bookings','payments']){
  await page.goto('/#'+screen)
  await expect(page.locator('#main-content h1')).toBeVisible()
  expect(await page.evaluate(()=>document.documentElement.scrollWidth-document.documentElement.clientWidth),screen).toBeLessThanOrEqual(1)
 }
 expect(errors).toEqual([])
})
