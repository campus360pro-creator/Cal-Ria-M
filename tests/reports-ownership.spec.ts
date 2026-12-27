import {expect,test,type Page} from '@playwright/test'
import {seedOperations} from '../src/operations-data'
import {leadFigures} from '../src/report-figures'

test('a company takes its own lead\'s owner, whoever that is',()=>{
 const owners=['Aarav Mehta','Priya Sharma','Kabir Singh']
 for(const owner of owners){
  const {contacts,companies}=seedOperations([{id:'1',name:'Lead',company:'Acme',owner,created:'2026-01-02'}],owners,'general')
  expect([contacts[0].owner,companies[0].owner]).toEqual([owner,owner])
 }
 // Two leads of one company: the earlier one decides, whatever order they are listed in.
 const {companies}=seedOperations([{id:'2',name:'B',company:'Acme',owner:'Kabir Singh',created:'2026-03-01'},{id:'1',name:'A',company:'Acme',owner:'Priya Sharma',created:'2026-01-01'}],owners,'general')
 expect(companies.map(c=>c.owner)).toEqual(['Priya Sharma'])
})

test('figures count lead records',()=>{
 const stages=['New lead','Contacted','Qualified','Proposal','Won']
 const leads=['New lead','Qualified','Proposal','Won','Contacted'].map((stage,i)=>({id:String(i),stage}))
 expect(leadFigures(leads,stages,new Set())).toEqual({leads:5,qualified:3,conversions:1})
 expect(leadFigures(leads,stages,new Set(['0']))).toEqual({leads:5,qualified:4,conversions:1})
 expect(leadFigures([{stage:'Lost'},{stage:'Deal Closed'}],['Qualified','Deal Closed','Lost'],new Set())).toEqual({leads:2,qualified:1,conversions:1})
 expect(leadFigures([],stages,new Set())).toEqual({leads:0,qualified:0,conversions:0})
})

const stored='cal-ria-workspaces-v1'
/** Adds a user-created demo workspace holding one lead, and opens it. */
async function oneLeadWorkspace(page:Page){
 await page.goto('/')
 await page.getByRole('button',{name:'Change business type'}).click()
 await page.getByRole('button',{name:/^Sales/}).click()
 await expect.poll(()=>page.evaluate(k=>localStorage.getItem(k),stored)).toBeTruthy()
 await page.evaluate(k=>{
  const saved=JSON.parse(localStorage.getItem(k)!),{state}=saved,from=state.db[state.workspaceId]
  const now=new Date(),created=[now.getFullYear(),String(now.getMonth()+1).padStart(2,'0'),String(now.getDate()).padStart(2,'0')].join('-')
  const lead={...from.leads[0],id:'qa-1',name:'QA Lead',company:'QA Traders',owner:'Priya Sharma',stage:'Won',source:'Referral',created}
  state.workspaces.push({id:'qa',name:'QA',org:'QA',industry:'general'})
  state.db.qa={...from,leads:[lead],extra:{}};state.workspaceId='qa'
  localStorage.setItem(k,JSON.stringify(saved))
 },stored)
 await page.reload()
}
const funnel=(page:Page,name:string)=>page.locator('.op-report',{hasText:'Lead funnel'}).locator('.op-bar-row',{hasText:name}).locator('strong')

test('the report and company list follow the workspace\'s own records',async({page})=>{
 await oneLeadWorkspace(page)
 await page.waitForLoadState('networkidle')
 await page.goto('/#analytics')
 await expect(page.getByRole('heading',{name:'Analytics',level:1})).toBeVisible({timeout:30000})
 for(const name of ['Leads','Qualified','Conversions'])await expect(funnel(page,name)).toHaveText('1',{timeout:30000})
 await expect(page.getByText('Sample data:')).toHaveCount(0)
 await page.goto('/#companies')
 await expect(page.getByRole('row',{name:/QA Traders/})).toContainText('Priya Sharma')
 await page.goto('/#marketing')
 await expect(page.getByText('Search discovery campaign')).toHaveCount(0)
 // Back to a built-in workspace: its sample figures are labelled and the QA lead does not follow.
 await page.evaluate(k=>{const saved=JSON.parse(localStorage.getItem(k)!);saved.state.workspaceId=saved.state.workspaces[0].id;localStorage.setItem(k,JSON.stringify(saved))},stored)
 await page.reload()
 await page.waitForLoadState('networkidle')
 await page.goto('/#analytics')
 await expect(page.getByRole('heading',{name:'Analytics',level:1})).toBeVisible()
 await expect(page.getByText('Sample data:')).toBeVisible()
 await expect(funnel(page,'Leads')).not.toHaveText('63')
})
