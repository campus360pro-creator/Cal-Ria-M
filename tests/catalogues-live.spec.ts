import {extractText,getDocumentProxy} from 'unpdf'
import {readFileSync} from 'node:fs'
// Comes with jspdf, which the app uses to write PDFs.
import {strFromU8,unzipSync} from 'fflate'
import {expect as base,test,type APIRequestContext,type Page,type Locator} from '@playwright/test'

/** A menu closes on any scroll, including the one that brings its button into view, so retry until the pick lands. */
const fromMenu=async(trigger:Locator,item:Locator)=>expect(async()=>{
 if(!await item.isVisible())await trigger.click({timeout:2000})
 await item.click({timeout:1000})
}).toPass({timeout:20_000})

// Supplier catalogues and branding against a running backend. Never point this at a shared database.
/** The database is hosted, so answers take longer than the default wait. */
const expect=base.configure({timeout:20_000})
const email=process.env.CRM_LIVE_EMAIL,password=process.env.CRM_LIVE_PASSWORD
test.skip(!email||!password,'needs a live test workspace')
const headers={'x-requested-with':'voice-ai'}
/** Latin text stands uncompressed in the page streams jsPDF writes. */
const times=(text:string,part:string)=>text.split(part).length-1

/** Dropdowns close when the page scrolls, so the scroll comes first. */
async function pick(page:Page,label:RegExp,option:string){
 const button=page.getByRole('button',{name:label})
 await button.scrollIntoViewIfNeeded();await page.waitForTimeout(400);await button.click()
 await page.getByRole('option',{name:option}).click()
}
async function signIn(page:Page){
 await page.goto('/')
 const post=async(r:APIRequestContext,url:string,data:object)=>{const res=await r.post('/api/v1'+url,{data,headers});expect(res.ok(),url).toBe(true);return res.json()}
 await post(page.request,'/auth/login',{email,password})
 const unit=await post(page.request,'/business-units',{industry:'interiors',name:Math.random().toString(36).slice(2,8)+' catalogue test'}) as {id:string}
 const me=await (await page.request.get('/api/v1/me')).json() as {org:{id:string}}
 await page.evaluate(([org,id])=>localStorage.setItem('cal-ria-live-unit:'+org,id),[me.org.id,unit.id])
 return unit.id
}
async function files(page:Page,save:(name:string)=>string){
 const get=async(name:string,file:string)=>{
  await page.getByRole('button',{name:'Download',exact:true}).click()
  const download=page.waitForEvent('download')
  await page.getByRole('button',{name,exact:true}).click()
  const path=save(file);await (await download).saveAs(path);return path
 }
 const path=await get('PDF','quote.pdf'),pdf=readFileSync(path).toString('latin1')
 // Designs embed fonts and space out headings, so words are read from the extracted text.
 const text=(await extractText(await getDocumentProxy(new Uint8Array(readFileSync(path))),{mergePages:true})).text.replace(/\s+/g,'').toLowerCase()
 const zip=unzipSync(readFileSync(await get('Word (.docx)','quote.docx')))
 const part=(re:RegExp)=>Object.keys(zip).filter(n=>re.test(n)).map(n=>strFromU8(zip[n])).join('')
 return {pdf,text,body:part(/^word\/document\.xml$/),header:part(/^word\/header\d*\.xml$/),footer:part(/^word\/footer\d*\.xml$/)}
}

test('supplier lists to a branded quotation',async({page},info)=>{
 test.setTimeout(150_000)
 page.setDefaultTimeout(15_000)
 const errors:string[]=[]
 page.on('pageerror',e=>errors.push(e.message))
 const shot=(name:string)=>process.env.CRM_QUOTE_SCREENSHOTS?page.waitForTimeout(700).then(()=>page.screenshot({path:info.outputPath(name+'.png')})):undefined
 await signIn(page)
 await page.goto('/#quotes/catalogues');await page.reload()
 const head='Product,Thickness,Size,Unit,MRP,Dealer Price\n',many=Array.from({length:45},(_,i)=>`Sample Item ${i+1},,,Nos,${100+i},${80+i}\n`).join('')
 await page.getByLabel('Price list files').setInputFiles([
  {name:'Alderwood Price List Dec 2026.csv',mimeType:'text/csv',buffer:Buffer.from(`${head}BWP Plywood,18 mm,8x4,Sheet,5200,4100\nMR Plywood,18 mm,8x4,Sheet,3600,2900\n${many}`)},
  {name:'Birchline.csv',mimeType:'text/csv',buffer:Buffer.from(`${head}BWP Plywood,18 mm,8x4,Sheet,5600,4500\nBWP Plywood,12 mm,8x4,Sheet,on request,-\n`)},
 ])
 await expect(page.getByLabel('Brand for Alderwood Price List Dec 2026.csv')).toHaveValue('Alderwood')
 await page.getByRole('button',{name:'Upload 2 lists'}).click()
 for(const brand of ['Alderwood','Birchline']){
  await page.getByRole('button',{name:`Open ${brand} Price list version 1`}).click()
  if(brand==='Birchline'){
   await expect(page.getByRole('button',{name:/^Approve/})).toBeDisabled()
   await page.getByRole('switch',{name:'Only rows to check'}).click({force:true})
   await expect(page.getByText('No price',{exact:true})).toBeVisible()
   await shot('1-review')
   await page.getByRole('button',{name:'Leave out 1 unclear rows'}).click()
  }
  await page.getByRole('button',{name:/^Approve \d+ prices/}).click()
  await expect(page.getByText('In use').first()).toBeVisible()
  await page.getByRole('button',{name:'All price lists'}).click()
 }
 await shot('2-lists')

 await page.goto('/#quotes/setup')
 await page.getByLabel('Business name').fill('Sample Ply Traders')
 await page.getByRole('textbox',{name:'Address'}).first().fill('12 Example Road, Hyderabad')
 await page.getByLabel('Phone',{exact:true}).first().fill('040 0000 0000')
 await page.getByRole('textbox',{name:'Email'}).fill('sales@example.test')
 await page.getByRole('textbox',{name:'GSTIN'}).fill('36AAAAA0000A1Z5')
 const logo=await page.evaluate(()=>{const c=document.createElement('canvas');c.width=600;c.height=400;const x=c.getContext('2d')!;x.fillStyle='#0b6b57';x.beginPath();x.moveTo(300,20);x.lineTo(560,300);x.lineTo(40,300);x.fill();x.font='bold 80px sans-serif';x.fillText('SAMPLE',140,385);return c.toDataURL('image/png').split(',')[1]})
 await page.locator('input[type=file]').first().setInputFiles({name:'logo.png',mimeType:'image/png',buffer:Buffer.from(logo,'base64')})
 await expect(page.getByRole('button',{name:'Remove logo'})).toBeVisible()
 await page.getByRole('switch',{name:'Print a watermark'}).click({force:true})
 await expect(page.locator('.paper-watermark')).toBeVisible()
 await expect(page.getByRole('group',{name:'Page footer'})).toContainText('040 0000 0000')
 await shot('3-brand')
 await page.getByRole('button',{name:'Save setup'}).click()
 await expect(page.getByRole('heading',{name:'Quotations',exact:true})).toBeVisible()

 await page.goto('/#quotes/new')
 await page.getByLabel('Quote instructions').fill('10 sheets of Alderwood 18mm BWP ply 8x4 and 5 sheets of 18mm bwp plywood 8x4')
 await page.getByRole('button',{name:'Generate quotation'}).click()
 // The draft asks for what the request left out before it opens the editor.
 await expect(page.getByRole('heading',{name:'A few details are missing.'})).toBeVisible({timeout:30_000})
 await page.getByRole('button',{name:'Fill the rest in the editor'}).click()
 await page.getByLabel('Customer name').fill('Test Customer')
 // The open line gets a brand from the picker; its empty row goes.
 await fromMenu(page.getByRole('button',{name:'Actions for item 2',exact:true}),page.getByRole('button',{name:'Remove item'}))
 await page.getByRole('button',{name:'Add from price list'}).click()
 await page.getByRole('dialog').getByLabel('Search').fill('birchline 18mm')
 await page.getByRole('button',{name:/^Birchline BWP Plywood 18 mm 8x4/}).click()
 await expect(page.getByLabel('Item 2 rate')).toHaveValue('5600')
 await page.getByRole('tab',{name:'Details'}).click()
 await pick(page,/Customer type/,'Wholesale')
 await expect(page.getByLabel('Item 2 rate')).toHaveValue('4500')
 await expect(page.getByLabel('Item 1 rate')).toHaveValue('4100')
 await page.getByLabel('Item 1 rate').fill('4000')
 await page.getByText('Where the prices come from').click()
 await expect(page.getByText('instead of the list price')).toContainText('4,100')
 await expect(page.getByText('Birchline Price list, version 1, page 1, row 1')).toBeVisible()
 // Enough rows for a second page. Long terms fill the rest.
 for(let i=0;i<12;i++)await fromMenu(page.getByRole('button',{name:'Actions for item 2',exact:true}),page.getByRole('button',{name:'Duplicate item'}))
 await page.getByRole('textbox',{name:'Terms and conditions'}).fill(Array.from({length:30},(_,i)=>`${i+1}. Sample term for the second page.`).join('\n'))
 const tax=page.getByLabel(/^Item \d+ tax$/)
 for(let i=0;i<await tax.count();i++)await tax.nth(i).fill('18')
 await shot('4-editor')
 await page.getByRole('button',{name:'Save draft'}).click()
 await expect(page.getByRole('button',{name:'Download',exact:true})).toBeVisible()
 await shot('5-saved')
 const branded=await files(page,name=>info.outputPath(name))
 const pages=times(branded.pdf,'/Type /Page\n')
 expect(pages).toBeGreaterThan(1)
 expect(times(branded.pdf,'040 0000 0000')).toBe(pages)
 expect(times(branded.pdf,'/Subtype /Image')).toBeGreaterThan(1)
 for(const text of ['040 0000 0000','sales@example.test','12 Example Road'])expect(branded.footer).toContain(text)
 expect(branded.header).toContain('behindDoc="1"')
 for(const text of ['Sample Ply Traders','Birchline BWP Plywood 18 mm 8x4','Test Customer'])expect(branded.body).toContain(text)
 expect(errors).toEqual([])
})

test('no logo, footer or watermark prints none',async({page},info)=>{
 page.setDefaultTimeout(15_000)
 test.setTimeout(60_000)
 await signIn(page)
 await page.goto('/#quotes/setup');await page.reload()
 await page.getByLabel('Business name').fill('Plain Traders')
 await page.getByLabel('Phone',{exact:true}).first().fill('040 0000 0000')
 await pick(page,/Footer style/,'No page footer')
 await expect(page.getByRole('group',{name:'Page footer'})).toHaveCount(0)
 await page.getByRole('button',{name:'Save setup'}).click()
 await expect(page.getByRole('heading',{name:'Quotations',exact:true})).toBeVisible()
 await page.goto('/#quotes/manual')
 await page.getByLabel('Customer name').fill('Test Customer')
 await page.getByLabel('Item 1 description').fill('Hinge')
 await page.getByRole('button',{name:'Save draft'}).click()
 const plain=await files(page,name=>info.outputPath(name))
 expect(plain.text).toContain('plaintraders')
 expect(plain.text).not.toContain('04000000000')
 expect(times(plain.pdf,'/Subtype /Image')).toBe(0)
 expect(plain.header+plain.footer).not.toMatch(/behindDoc|040 0000/)
})
