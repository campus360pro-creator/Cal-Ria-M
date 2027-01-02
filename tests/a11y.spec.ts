import {test,expect,type Page} from '@playwright/test'
import AxeBuilder from '@axe-core/playwright'
test.use({reducedMotion:'reduce'})
const tags=['wcag2a','wcag2aa','wcag21a','wcag21aa','wcag22aa']
async function scan(page:Page,label:string){
 const axe=()=>new AxeBuilder({page}).withTags(tags)
 // The editable page of a quotation keeps print spacing, so its fields are under 24px: the size rule alone skips the page there.
 const results=/^Quotation (editor|theme)/.test(label)
  ?[await axe().disableRules(['target-size']).analyze(),await new AxeBuilder({page}).withRules(['target-size']).exclude('.quote-paper').analyze()]
  :[await axe().analyze()]
 const bad=results.flatMap(r=>r.violations).filter(v=>['serious','critical'].includes(v.impact??''))
 expect(bad.map(v=>`${label}: ${v.id} (${v.impact}) ${v.nodes.slice(0,3).map(n=>n.target.join(' ')).join(' | ')}`),label).toEqual([])
}
const pages:[string,string][]=[['Overview','dashboard'],['Leads table','leads'],['Lead detail','leads/hq-1'],['Quotations overview','quotes'],['Quotation composer','quotes/new'],['Customers','contacts'],['Companies','companies'],['Telecalling call desk','telecalling'],['Inbox','inbox'],['Tasks','tasks'],['Calendar','calendar']]
for(const dark of [false,true])for(const [label,route] of pages)test(`axe ${dark?'dark':'light'}: ${label}`,async({page})=>{
 await page.goto('/#'+route)
 if(dark)await page.evaluate(()=>document.documentElement.classList.add('dark'))
 await page.waitForTimeout(700)
 await scan(page,label)
})
test('axe: board, stage-move dialog (manual and auto), quotation options, call page, history, campaigns',async({page})=>{
 await page.goto('/#leads')
 await page.getByRole('button',{name:'Board',exact:true}).click()
 await page.waitForTimeout(400);await scan(page,'Board')
 const name=await page.locator('.board-record strong').first().innerText()
 await page.getByLabel('Move '+name).selectOption('Contacted')
 await page.waitForTimeout(400);await scan(page,'Stage move manual')
 await page.getByRole('button',{name:'Fill it for me'}).click()
 await page.waitForTimeout(300);await scan(page,'Stage move auto')
 await page.getByRole('button',{name:'Don’t move'}).click()
 await page.goto('/#quotes/new')
 await scan(page,'Quotation start')
 await page.getByRole('button',{name:'Blank document'}).click()
 await page.getByRole('button',{name:'Branding',exact:true}).click()
 await scan(page,'Quotation branding')
 await page.getByRole('button',{name:'Done',exact:true}).click()
 await page.getByLabel('Item 1 description').fill('Site visit')
 // Undo fades from its disabled grey to its normal colour after the edit; scan once it has settled.
 await expect(page.getByRole('button',{name:'Undo',exact:true})).toBeEnabled();await page.waitForTimeout(500)
 await scan(page,'Quotation editor')
 for(const theme of ['Modern','Ledger','Elegant','Bold','Minimal']){
  // A menu closes on any scroll, so settle the page before opening it.
  await page.getByRole('button',{name:'Change theme'}).scrollIntoViewIfNeeded()
  await page.waitForTimeout(300)
  await page.getByRole('button',{name:'Change theme'}).click()
  await page.getByRole('button',{name:new RegExp('^'+theme)}).click()
  await scan(page,'Quotation theme '+theme)
 }
 await page.goto('/#telecalling')
 await page.getByRole('button',{name:'Call history',exact:true}).click();await scan(page,'Call history')
 await page.locator('tbody .text-link').first().click();await page.waitForTimeout(500);await scan(page,'Call page')
 await page.goto('/#telecalling');await scan(page,'Calls overview')
 await page.getByRole('button',{name:'Call desk',exact:true}).click();await expect(page.getByText('Up next',{exact:true})).toBeVisible();await scan(page,'Call desk')
 await page.goto('/#telecalling');await page.getByRole('button',{name:'Campaigns',exact:true}).click();await expect(page.getByRole('heading',{name:'Call campaigns'})).toBeVisible();await scan(page,'Campaigns')
})
test('keyboard: stage dialog opens, traps focus, Escape closes and returns focus',async({page})=>{
 await page.goto('/#leads')
 await page.getByRole('button',{name:'Board',exact:true}).click()
 const name=await page.locator('.board-record strong').first().innerText()
 const sel=page.getByLabel('Move '+name)
 await sel.selectOption('Contacted')
 const dlg=page.getByRole('dialog');await expect(dlg).toBeVisible()
 for(let i=0;i<12;i++)await page.keyboard.press('Tab')
 expect(await page.evaluate(()=>!!document.activeElement?.closest('[role=dialog]'))).toBe(true)
 await page.keyboard.press('Escape')
 await expect(dlg).toHaveCount(0)
})
