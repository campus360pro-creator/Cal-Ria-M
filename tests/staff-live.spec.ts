import {readdirSync,readFileSync} from 'node:fs'
import {join} from 'node:path'
import {expect,test,type Page} from '@playwright/test'

// Invitation, deactivation and password reset against a running backend that writes its email to CRM_MAIL_DIR
// (SMTP not set). CRM_PROD_URL: the app built with NEXT_PUBLIC_DEMO=off, and the API's WEB_ORIGIN.
const production=process.env.CRM_PROD_URL,mail=process.env.CRM_MAIL_DIR
test.skip(!production||!mail,'needs CRM_PROD_URL and CRM_MAIL_DIR')
test.use({baseURL:production,ignoreHTTPSErrors:true})
const headers={'x-requested-with':'voice-ai'}
const PASSWORD='a long test passphrase',NEXT='a different long passphrase'
const unique=(label:string)=>`${label}-${Date.now()}-${Math.random().toString(36).slice(2,7)}@example.test`

async function link(to:string,action:'invite'|'reset'|'verify'){
 let url=''
 await expect.poll(()=>{
  for(const name of readdirSync(mail!).sort()){
   const text=readFileSync(join(mail!,name),'utf8')
   const found=text.startsWith(`To: ${to}\n`)&&new RegExp(`https?://\\S+/account/${action}#\\S+`).exec(text)
   if(found)url=found[0]
  }
  return url
 }).not.toBe('')
 return url
}
const signIn=async(page:Page,email:string,password:string)=>{
 await page.goto('/')
 await page.getByLabel('Work email').fill(email)
 await page.getByLabel('Password',{exact:true}).fill(password)
 await page.getByRole('button',{name:'Sign in',exact:true}).click()
}

test('a company invites a colleague, who joins, is deactivated, and resets a password',async({page,browser})=>{
 test.setTimeout(120_000)
 const errors:string[]=[]
 const watch=(p:Page)=>p.on('pageerror',e=>errors.push(e.message))
 watch(page)
 const owner=unique('owner'),staff=unique('staff')
 expect((await page.request.post('/api/v1/auth/signup',{headers,data:{name:'Olive Owner',email:owner,password:PASSWORD}})).status()).toBe(201)
 expect((await page.request.post('/api/v1/orgs',{headers,data:{name:'Invite Test Co',industry:'general'}})).ok()).toBe(true)

 // The owner's own address, from the sign-up email.
 const ownPage=await page.context().newPage();watch(ownPage)
 await ownPage.goto(await link(owner,'verify'))
 await ownPage.getByRole('button',{name:'Confirm my email'}).click()
 await expect(ownPage.getByText('Your email address is confirmed.')).toBeVisible()
 await ownPage.close()

 const members=async()=>{await page.goto('/#admin');await page.reload();await page.getByRole('button',{name:'Members',exact:true}).click()}
 await members()
 await page.getByLabel('Email',{exact:true}).fill(staff)
 await page.getByRole('button',{name:'Send invitation',exact:true}).click()
 await expect(page.getByText(`Invitation emailed to ${staff}`).first()).toBeVisible()
 await page.getByLabel('Email',{exact:true}).fill(staff)
 await page.getByRole('button',{name:'Send invitation',exact:true}).click()
 await expect(page.getByText('already has a pending invitation').first()).toBeVisible()
 await expect(page.getByRole('cell',{name:'Pending'})).toBeVisible()

 const other=await browser.newContext({baseURL:production,ignoreHTTPSErrors:true})
 const joined=await other.newPage();watch(joined)
 await joined.goto(await link(staff,'invite'))
 await expect(joined.getByText('Invite Test Co')).toBeVisible()
 await joined.getByLabel('Full name').fill('Sam Staff')
 await joined.getByLabel('Choose a password').fill(PASSWORD)
 await joined.getByLabel('Confirm password').fill('something else entirely')
 await joined.getByRole('button',{name:'Create account and join'}).click()
 await expect(joined.getByText('The two passwords must match.')).toBeVisible()
 await joined.getByLabel('Confirm password').fill(PASSWORD)
 await joined.getByRole('button',{name:'Create account and join'}).click()
 await expect.poll(async()=>(await joined.request.get('/api/v1/me')).status()).toBe(200)
 expect((await (await joined.request.get('/api/v1/me')).json()).role.key).toBe('executive')
 expect((await joined.request.get('/api/v1/members')).status()).toBe(403)

 await members()
 await expect(page.getByText('No pending invitations.')).toBeVisible()
 const row=page.getByRole('row',{name:new RegExp(staff)})
 await row.getByRole('button',{name:'Deactivate'}).click()
 await expect(row.getByText('Deactivated')).toBeVisible()
 expect((await joined.request.get('/api/v1/business-units')).ok()).toBe(false)
 await row.getByRole('button',{name:'Reactivate'}).click()
 await expect(row.getByText('Active',{exact:true})).toBeVisible()

 const fresh=await browser.newContext({baseURL:production,ignoreHTTPSErrors:true})
 const forgot=await fresh.newPage();watch(forgot)
 await forgot.goto('/')
 await forgot.getByRole('button',{name:'Forgot password?'}).click()
 await forgot.getByLabel('Work email').fill(staff)
 await forgot.getByRole('button',{name:'Send recovery link'}).click()
 await expect(forgot.getByText('a link to set a new password is on its way')).toBeVisible()
 const reset=await link(staff,'reset')
 await forgot.goto(reset)
 await forgot.getByLabel('New password').fill(NEXT)
 await forgot.getByLabel('Confirm password').fill(NEXT)
 await forgot.getByRole('button',{name:'Save new password'}).click()
 await expect(forgot.getByText('Your password is changed.')).toBeVisible()
 expect((await joined.request.get('/api/v1/me')).status()).toBe(401)
 await forgot.reload()
 await forgot.getByLabel('New password').fill(PASSWORD)
 await forgot.getByLabel('Confirm password').fill(PASSWORD)
 await forgot.getByRole('button',{name:'Save new password'}).click()
 await expect(forgot.getByText('invalid or has expired')).toBeVisible()
 await signIn(forgot,staff,NEXT)
 await expect.poll(async()=>(await forgot.request.get('/api/v1/me')).status()).toBe(200)
 await other.close();await fresh.close()
 expect(errors).toEqual([])
})
