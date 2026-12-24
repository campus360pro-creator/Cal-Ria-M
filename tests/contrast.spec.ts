import {expect,test} from '@playwright/test'

// Text contrast on every main screen, both themes. axe reports text over translucent panels as "could not tell", so the
// colours behind the text are blended here. Gradients are skipped, as are disabled controls and the printed document.
test.use({reducedMotion:'reduce',viewport:{width:1440,height:1000}})
const pages=['dashboard','leads','leads/hq-1','quotes','quotes/new','contacts','companies','telecalling','inbox','tasks','calendar','deals','qualification','voice','settings','admin','security-controls','automation','reports']

for(const theme of ['light','dark'])test(`text is readable: ${theme}`,async({page})=>{
 test.setTimeout(90_000)
 const failures:string[]=[]
 for(const route of pages){
  await page.goto('/#'+route)
  await expect(page.locator('main h1,main h2').first()).toBeVisible()
  await page.evaluate(t=>{document.documentElement.dataset.theme=t;document.documentElement.classList.toggle('dark',t==='dark')},theme)
  await page.waitForTimeout(400)
  failures.push(...(await page.evaluate(()=>{
   type Colour=[number,number,number,number]
   const canvas=document.createElement('canvas');canvas.width=canvas.height=1
   const ink=canvas.getContext('2d',{willReadFrequently:true})!
   const read=(value:string):Colour=>{ink.clearRect(0,0,1,1);ink.fillStyle=value;ink.fillRect(0,0,1,1);const [r,g,b,a]=ink.getImageData(0,0,1,1).data;return [r,g,b,a/255]}
   const blend=(top:Colour,under:Colour):Colour=>{const mix=(i:number)=>top[i]*top[3]+under[i]*(1-top[3]);return [mix(0),mix(1),mix(2),1]}
   const light=(colour:Colour)=>{const [r,g,b]=colour.slice(0,3).map(v=>v/255).map(v=>v<=.04045?v/12.92:((v+.055)/1.055)**2.4);return .2126*r+.7152*g+.0722*b}
   const ground:Colour=document.documentElement.classList.contains('dark')?[18,18,18,1]:[255,255,255,1],found:string[]=[]
   const texts=document.createTreeWalker(document.body,NodeFilter.SHOW_TEXT)
   while(texts.nextNode()){
    const el=texts.currentNode.parentElement,text=texts.currentNode.textContent?.trim()
    // The active top tab sits on a separate moving pill, not on its own background.
    if(!el||!text||el.closest('[disabled],[aria-disabled=true],.quote-paper,.quote-thumb,.lq-tab[aria-current=page],script,style,option')||!el.checkVisibility({opacityProperty:true,visibilityProperty:true}))continue
    const box=el.getBoundingClientRect();if(box.width<4||box.height<4)continue
    const layers:Colour[]=[];let opacity=1,gradient=false
    for(let node:Element|null=el;node;node=node.parentElement){
     const style=getComputedStyle(node);opacity*=Number(style.opacity)
     if(style.backgroundImage.includes('gradient')){gradient=true;break}
     const colour=read(style.backgroundColor);if(colour[3]>0)layers.push(colour);if(colour[3]>.999)break
    }
    if(gradient)continue
    const behind=layers.reverse().reduce((under,layer)=>blend(layer,under),ground),style=getComputedStyle(el),raw=read(style.color)
    const front=blend([raw[0],raw[1],raw[2],raw[3]*opacity],behind),[hi,lo]=[light(front),light(behind)].sort((a,b)=>b-a)
    const ratio=(hi+.05)/(lo+.05),size=parseFloat(style.fontSize),large=size>=24||(size>=18.66&&Number(style.fontWeight)>=700)
    if(ratio<(large?3:4.5)-.05)found.push(`"${text.slice(0,30)}" ${ratio.toFixed(2)}`)
   }
   return found
  })).map(f=>`${route}: ${f}`))
 }
 expect(failures).toEqual([])
})
