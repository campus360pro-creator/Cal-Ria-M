import {expect,test,type Page} from '@playwright/test'

// Signed-in behaviour, with the API answered by the test so it needs no backend.
const ORG='01940000-0000-7000-8000-00000000000a',UNIT='01940000-0000-7000-8000-00000000000b'
const session={user:{id:ORG,name:'Meera Test',email:'meera@example.test',emailVerified:true},org:{id:ORG,name:'Test Org',slug:'test-org',timezone:'Asia/Kolkata'},role:{id:ORG,name:'Owner'},permissions:{},businessUnits:'all',workspaces:[]}
const unit={id:UNIT,name:'Test Lending',industry:{key:'loans',name:'Loans'},segment:null,status:'active',isDefault:true}

async function api(page:Page,me:number){
 await page.route('**/api/v1/**',route=>{
  const path=new URL(route.request().url()).pathname.replace('/api/v1','')
  if(path==='/me')return me===200?route.fulfill({json:session}):route.fulfill({status:me,json:{error:{code:'internal',message:'Down.'}}})
  if(path==='/business-units')return route.fulfill({json:{items:[unit],nextCursor:null}})
  return route.fulfill({json:{items:[],nextCursor:null}})
 })
}

test('a signed-in browser is told about an outage instead of being shown sample data',async({page})=>{
 await api(page,500)
 await page.addInitScript(()=>localStorage.setItem('cal-ria-signed-in','1'))
 await page.goto('/')
 await expect(page.getByText('Your workspace can’t be reached right now.')).toBeVisible({timeout:20000})
 await expect(page.getByRole('heading',{name:'Overview'})).toHaveCount(0)
})

test('a signed-in workspace shows none of the sample records',async({page})=>{
 await api(page,200)
 await page.goto('/')
 await expect(page.getByText(/(morning|afternoon|evening), Meera/)).toBeVisible()
 await expect(page.getByText(/Ananya Rao|Rahul Desai|Aarav/)).toHaveCount(0)
})
