import {test,expect,type Page} from '@playwright/test'
import {contactErrors,EMAIL_ERROR,isValidEmail,isValidPhone,PHONE_ERROR} from '../src/validation/contact'

// The same phone cases are pinned in cal-ria-m-backend/packages/contracts/src/contracts.test.ts.
const goodPhones=['9876543210','+91 98765 43210','98765-43210','+91-9876543210','6000000000','+919876543210','+1 415 555 0100']
const badPhones=['987654321','98765432101','98765abc10','5876543210','+91 5876543210','91 9876543210','+91 +91 9876543210','+91+919876543210','++919876543210','+91 91 9876543210','09876543210','(+91) 9876543210','98765.43210','+91 98765 4321','call me']

test.describe('rules',()=>{
 test('phone numbers',()=>{
  for(const phone of goodPhones)expect(isValidPhone(phone),phone).toBe(true)
  for(const phone of badPhones)expect(isValidPhone(phone),phone).toBe(false)
 })
 test('email addresses from any provider',()=>{
  for(const email of ['a@gmail.com','a.b@outlook.com','a@yahoo.co.in','sales@acme-business.in','team+crm@sub.custom.domain'])expect(isValidEmail(email),email).toBe(true)
  for(const email of ['plain','a@b','@gmail.com','a@','a b@gmail.com','a@@gmail.com','a@gmail..com'])expect(isValidEmail(email),email).toBe(false)
 })
 test('blank optional values pass, filled ones are checked',()=>{
  expect(contactErrors({})).toEqual({})
  expect(contactErrors({phone:'  ',email:''})).toEqual({})
  expect(contactErrors({phone:'123',email:'nope'})).toEqual({phone:PHONE_ERROR,email:EMAIL_ERROR})
 })
})

async function openWorkspace(page:Page,type:RegExp){
 await page.goto('/')
 await page.getByRole('button',{name:'Change business type'}).click()
 await page.getByRole('button',{name:type}).click()
}
/** Text kept by the demo store: a rejected submission must leave no trace in it. */
const stored=(page:Page)=>page.evaluate(()=>localStorage.getItem('cal-ria-workspaces-v1')??'')

for(const form of [{type:/^Admissions/,record:'student enquiry'},{type:/^Hospital/,record:'patient enquiry'}]){
 test(`new ${form.record}: invalid details are not saved, blank optional ones are`,async({page})=>{
  await openWorkspace(page,form.type)
  await page.goto('/#leads')
  const open=async(name:string)=>{
   await page.getByRole('button',{name:new RegExp(`^New ${form.record}$`,'i')}).first().click()
   const dialog=page.getByRole('dialog')
   await dialog.getByLabel('Name',{exact:true}).fill(name)
   return dialog
  }
  const dialog=await open('Invalid Person')
  await dialog.getByLabel('Email').fill('not-an-email')
  await dialog.getByLabel('Phone').fill('12345')
  await dialog.getByRole('button',{name:'Create record'}).click()
  await expect(dialog.getByText(EMAIL_ERROR)).toBeVisible()
  await expect(dialog.getByText(PHONE_ERROR)).toBeVisible()
  await expect(dialog.getByLabel('Phone')).toHaveAttribute('aria-invalid','true')
  expect(await stored(page)).not.toContain('Invalid Person')
  await dialog.getByLabel('Email').fill('')
  await dialog.getByLabel('Phone').fill('')
  await dialog.getByRole('button',{name:'Create record'}).click()
  await expect(page.getByRole('heading',{name:'Invalid Person',exact:true})).toBeVisible()
 })
}

test('customers form (configured fields): invalid details are not saved',async({page})=>{
 await openWorkspace(page,/^Sales & services/)
 await page.goto('/#contacts')
 await page.locator('button.op-primary',{hasText:'New'}).click()
 const dialog=page.getByRole('dialog')
 await dialog.getByLabel('Name',{exact:true}).fill('Checked Customer')
 await dialog.getByLabel('Email').fill('broken@')
 await dialog.getByLabel('Phone').fill('5876543210')
 await dialog.getByRole('button',{name:'Save record'}).click()
 await expect(dialog.getByText(EMAIL_ERROR)).toBeVisible()
 await expect(dialog.getByText(PHONE_ERROR)).toBeVisible()
 expect(await stored(page)).not.toContain('Checked Customer')
 await dialog.getByLabel('Email').fill('owner@custom-business.in')
 await dialog.getByLabel('Phone').fill('98765-43210')
 await dialog.getByRole('button',{name:'Save record'}).click()
 await expect(dialog).toBeHidden()
 expect(await stored(page)).toContain('Checked Customer')
})

test('real estate capture: letters in a phone number are refused',async({page})=>{
 await openWorkspace(page,/^Real estate/)
 await page.getByRole('button',{name:'New enquiry',exact:true}).click()
 const dialog=page.getByRole('dialog',{name:'Capture property lead'})
 await dialog.getByLabel('Customer name').fill('Capture Check')
 await dialog.getByLabel('Phone').fill('98765abc43210')
 await dialog.getByLabel('Email').fill('x@y')
 await dialog.getByRole('button',{name:'Check duplicate and capture'}).click()
 await expect(dialog.getByText(PHONE_ERROR)).toBeVisible()
 await expect(dialog.getByText(EMAIL_ERROR)).toBeVisible()
 expect(await stored(page)).not.toContain('Capture Check')
})

test('CSV import skips rows with an invalid phone or email',async({page})=>{
 await openWorkspace(page,/^Sales & services/)
 await page.goto('/#leads')
 await page.getByRole('button',{name:'Import'}).click()
 await page.getByLabel('CSV file').setInputFiles({name:'rows.csv',mimeType:'text/csv',buffer:Buffer.from('Name,Company,Email,Phone\nGood Row,A,good@company.in,+91 98765 43210\nBad Phone,B,b@company.in,123\nBad Email,C,nope,9876543211\n')})
 await page.getByRole('dialog').getByRole('button',{name:/^Import/}).click()
 await expect(page.getByText(/2 with an invalid email or phone skipped/)).toBeVisible()
 const data=await stored(page)
 expect(data).toContain('Good Row')
 expect(data).not.toContain('Bad Phone')
 expect(data).not.toContain('Bad Email')
})
