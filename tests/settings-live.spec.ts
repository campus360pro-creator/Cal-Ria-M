import {expect,test,type Page} from '@playwright/test'

// A new account from sign-up to its own settings, against a running backend. Creates its own workspace each time.
// CRM_PROD_URL: the same app built with NEXT_PUBLIC_DEMO=off, as customers get it.
test.skip(!process.env.CRM_LIVE_EMAIL,'needs a running backend')
const production=process.env.CRM_PROD_URL
/** The API refuses cookie requests without it (cross-site protection), as src/api/client.ts sends. */
const headers={'x-requested-with':'voice-ai'}
const PASSWORD='a long test passphrase',NEXT='a different long passphrase'

async function account(page:Page){
 const email=`settings-${Date.now()}-${Math.random().toString(36).slice(2,7)}@example.test`
 const signup=await page.request.post('/api/v1/auth/signup',{headers,data:{name:'Kavya Test',email,password:PASSWORD}})
 expect(signup.status()).toBe(201)
 return email
}

test('business details, audit log and password of a signed-in workspace',async({page})=>{
 const email=await account(page)
 const created=await page.request.post('/api/v1/orgs',{headers,data:{name:'Settings Test',industry:'general'}})
 expect(created.ok(),await created.text()).toBe(true)
 const workspace=()=>page.getByRole('button',{name:'Workspace',exact:true}).click()
 await page.goto('/#settings');await workspace()
 await page.getByLabel('Display name').fill('Kavya Homes')
 await page.getByLabel('Time zone').selectOption('Asia/Dubai')
 await page.getByRole('button',{name:'Save details'}).click()
 await expect(page.getByText('Business details saved').first()).toBeVisible()
 await page.reload();await workspace()
 await expect(page.getByLabel('Display name')).toHaveValue('Kavya Homes')
 await expect(page.getByLabel('Time zone')).toHaveValue('Asia/Dubai')
 for(const name of ['Industry','Data model','Communications'])await expect(page.getByRole('button',{name,exact:true})).toHaveCount(0)

 await page.getByRole('button',{name:'Password',exact:true}).click()
 const change=async(current:string,next:string,confirm=next)=>{
  await page.getByLabel('Current password').fill(current)
  await page.getByLabel('New password',{exact:true}).fill(next)
  await page.getByLabel('Confirm new password').fill(confirm)
  await page.getByRole('button',{name:'Change password'}).click()
 }
 await change(PASSWORD,NEXT,'something else entirely')
 await expect(page.getByText('The two new passwords must match.')).toBeVisible()
 await change('not my password',NEXT)
 await expect(page.getByText('The current password is not right.')).toBeVisible()
 await change(PASSWORD,NEXT)
 await expect(page.getByText('Password changed. Other devices are signed out.').first()).toBeVisible()
 await page.reload();await workspace()
 await expect(page.getByLabel('Display name')).toHaveValue('Kavya Homes')
 expect((await page.request.post('/api/v1/auth/login',{headers,data:{email,password:PASSWORD}})).status()).toBe(401)

 await page.goto('/#admin')
 await page.getByRole('button',{name:'Audit log',exact:true}).click()
 await expect(page.getByRole('cell',{name:/password change/i})).toBeVisible()
 await expect(page.getByRole('cell',{name:'Kavya Test'}).first()).toBeVisible()
})

test.describe('a production build',()=>{
 test.skip(!production,'needs CRM_PROD_URL')
 // A stack on this computer serves its own certificate.
 test.use({baseURL:production,ignoreHTTPSErrors:true})

 test('shows sign-in, never sample data, and leads a new account to its workspace',async({page})=>{
  await page.goto('/')
  await expect(page.getByRole('button',{name:/^Sign in$/})).toBeVisible()
  await expect(page.getByText(/demo|Aarav|Ananya/i)).toHaveCount(0)
  await account(page)
  await page.reload()
  await page.getByLabel('Business name').fill('Production Test')
  await expect(page.getByLabel(/Company type|Brand display name|Invite/)).toHaveCount(0)
  await page.getByRole('button',{name:'Create workspace'}).click()
  await expect(page.getByText(/(morning|afternoon|evening), Kavya/)).toBeVisible({timeout:20_000})
  await expect(page.getByText(/Aarav|Ananya Rao|Rahul Desai/)).toHaveCount(0)
  await expect(page.getByRole('button',{name:'Open Copilot'})).toHaveCount(0)
  // Screens with no API behind them are not offered, not even by address.
  for(const id of ['inbox','reports','automation','commercial','estate/visits']){
   await page.goto(`/#${id}`)
   await expect(page.locator('main')).not.toContainText(/Aarav|Ananya Rao|Rahul Desai/)
  }
 })
})
