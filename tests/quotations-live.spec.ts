import {expect as base,test,type Locator} from '@playwright/test'

/** A menu closes on any scroll, including the one that brings its button into view, so retry until the pick lands. */
const fromMenu=async(trigger:Locator,item:Locator)=>expect(async()=>{
 if(!await item.isVisible())await trigger.click({timeout:2000})
 await item.click({timeout:1000})
}).toPass({timeout:20_000})

// Signed-in quotations against a running backend with the assistant on. Never point this at a shared database.
// CRM_LIVE_EMAIL and CRM_LIVE_PASSWORD are a test workspace's owner; the test adds a business unit of its own.
/** The database is hosted, so answers take longer than the default wait. */
const expect=base.configure({timeout:20_000})
const email=process.env.CRM_LIVE_EMAIL,password=process.env.CRM_LIVE_PASSWORD
test.skip(!email||!password,'needs a live test workspace')

test('setup, prices, AI draft, typing on the document, theme, approval and sent',async({page},info)=>{
 test.setTimeout(150_000)
 page.setDefaultTimeout(15_000)
 const errors:string[]=[]
 page.on('pageerror',e=>errors.push(e.message))
 const shot=(name:string)=>process.env.CRM_QUOTE_SCREENSHOTS?page.waitForTimeout(700).then(()=>page.screenshot({path:info.outputPath(name+'.png')})):undefined
 await page.goto('/')
 const login=await page.request.post('/api/v1/auth/login',{data:{email,password},headers:{'x-requested-with':'voice-ai'}})
 expect(login.ok()).toBe(true)
 const unit=await page.request.post('/api/v1/business-units',{data:{industry:'interiors',name:'Quotation test '+Date.now()},headers:{'x-requested-with':'voice-ai'}})
 expect(unit.ok()).toBe(true)
 const me=await (await page.request.get('/api/v1/me')).json() as {org:{id:string}},created=await unit.json() as {id:string}
 await page.evaluate(([org,id])=>localStorage.setItem('cal-ria-live-unit:'+org,id),[me.org.id,created.id])

 await page.goto('/#quotes');await page.reload()
 await page.getByRole('button',{name:'Start setup'}).click()
 await page.getByLabel('Business name').fill('Sample Interiors')
 await page.getByRole('radio',{name:/^Modern/}).click()
 await page.getByRole('tab',{name:'Style and terms'}).or(page.getByRole('button',{name:'Style and terms'})).first().click()
 const sample='QUOTATION\nTo: Test Person\nMASTER BEDROOM\nWardrobe with loft, 18 mm BWP ply | 63 sqft | 1650 | 103950\nKITCHEN\nBase cabinet, acrylic shutter | 45 sqft | 1850 | 83250\nGST 18% extra\nPayment: 40% advance, 40% on material delivery, 20% on handover\nTerms: Civil work not included. Work completes in 45 working days.'
 await page.locator('input[type=file]').first().setInputFiles({name:'old-quote.txt',mimeType:'text/plain',buffer:Buffer.from(sample)})
 await page.getByRole('button',{name:'Learn from this quotation'}).click()
 await expect(page.getByText(/^Prices found/)).toBeVisible({timeout:20_000})
 await expect(page.getByRole('textbox',{name:/^Payment schedule/})).toHaveValue(/40% advance/)
 await page.getByRole('textbox',{name:/^Rules and instructions/}).fill('Group interior items by room.')
 await page.getByRole('textbox',{name:'Discount % for Designer or contractor'}).fill('8')
 await shot('1-setup')
 await page.getByRole('button',{name:'Save setup'}).click()

 await expect(page.getByRole('heading',{name:'Price books'})).toBeVisible()
 await page.getByRole('button',{name:/^Wardrobe with loft/}).click()
 await page.getByRole('button',{name:'Approve price'}).click()
 await expect(page.getByRole('dialog')).toHaveCount(0)

 await page.goto('/#quotes/new')
 await page.getByLabel('Quote instructions').fill('Interior designer customer. Master bedroom: wardrobe with loft 80 sqft. Kitchen: tall unit 7 x 2 feet at 1900 per sqft.')
 await page.getByRole('button',{name:'Generate quotation'}).click()
 // The draft asks for what the request left out (the customer's name) before it opens the editor.
 await expect(page.getByRole('textbox',{name:'Item for Wardrobe with loft'})).toBeVisible({timeout:30_000})
 await shot('2-proposal')
 await page.getByRole('button',{name:'Fill the rest in the editor'}).click()
 const paper=page.locator('.quote-paper')
 await expect(paper).toHaveAttribute('data-theme','starlight')
 await expect(paper).toContainText(/Sample\s*Interiors/)
 await page.getByLabel('Customer name').fill('Test Customer')
 await page.getByLabel('Quotation title').fill('Home interiors')
 await page.getByLabel('Item 1 rate').fill('1700')
 await page.getByLabel('Item 1 discount').fill('10')
 await expect(paper).toContainText('₹1,22,400.00')
 const tax=page.getByLabel(/^Item \d tax$/)
 for(let i=0;i<await tax.count();i++)await tax.nth(i).fill('18')
 await shot('3-editor')
 await fromMenu(page.getByRole('button',{name:'Change theme'}),page.getByRole('button',{name:/^Bold/}))
 await expect(paper).toHaveAttribute('data-theme','bold')
 const total=await paper.locator('.paper-total dd').textContent()
 await page.getByRole('button',{name:'Review quotation'}).click()
 await page.getByRole('button',{name:'Request approval'}).click()

 await page.getByRole('button',{name:'Review approval'}).click()
 await page.getByRole('button',{name:'Approve quotation',exact:true}).click()
 await page.getByRole('button',{name:'Mark as sent'}).click()
 await page.getByRole('dialog').getByRole('button',{name:'Mark as sent'}).click()
 await expect(page.getByRole('button',{name:'Mark as accepted'})).toBeVisible()
 await expect(paper.locator('.paper-total dd')).toHaveText(total??'')
 await shot('4-sent')
 for(const name of ['PDF','Word (.docx)']){
  await page.getByRole('button',{name:'Download',exact:true}).click()
  const download=page.waitForEvent('download')
  await page.getByRole('button',{name,exact:true}).click()
  await (await download).saveAs(info.outputPath(name==='PDF'?'quote.pdf':'quote.docx'))
 }
 await page.getByRole('button',{name:'Mark as accepted'}).click()
 await page.goto('/#quotes')
 const row=page.getByRole('row').filter({hasText:'Test Customer'}).first()
 await expect(row).toContainText('Accepted')
 await expect(row).toContainText(total??'')
 await shot('5-register')
 expect(errors).toEqual([])
})
