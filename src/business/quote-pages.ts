import {useLayoutEffect,type RefObject} from 'react'

/** A4 is 297 mm high for 210 mm of width. */
const RATIO=297/210
const MARGIN=36
/** What is kept whole: a row or a paragraph never straddles two pages. */
const BLOCKS=['tbody>tr','tfoot>tr','p','h2','h3','li','dl>div','.bsk-to','.bsk-subject','.bsk-intro','.bsk-closing','.bsk-for','.bsk-thanks','.paper-document-section','.tpl-block','.tpl-billto','.tpl-thankyou','footer','.paper-tools'].join(',')

/** Puts space before whatever would cross the foot of a page, so the preview reads page after page. */
function paginate(paper:HTMLElement){
 // Taking the page gaps out makes the page shorter for a moment, which would pull the reader back up.
 const scrolled:[Element,number][]=[]
 for(let el=paper.parentElement;el;el=el.parentElement)if(el.scrollTop)scrolled.push([el,el.scrollTop])
 paper.style.minHeight=paper.offsetHeight+'px'
 paper.querySelectorAll('[data-page-gap]').forEach(gap=>gap.remove())
 paper.style.minHeight=''
 paper.querySelectorAll('[data-page-mark]').forEach(mark=>mark.remove())
 const width=paper.offsetWidth
 if(!width)return
 // The preview may be zoomed; positions are read in the page's own pixels.
 const scale=paper.getBoundingClientRect().width/width||1,height=width*RATIO
 paper.style.setProperty('--page-h',height+'px')
 paper.dataset.paged=''
 for(const block of paper.querySelectorAll<HTMLElement>(BLOCKS)){
  if(block.parentElement?.closest('[data-page-gap]')||block.hasAttribute('data-page-gap'))continue
  const box=block.getBoundingClientRect(),origin=paper.getBoundingClientRect().top
  const top=(box.top-origin)/scale,size=box.height/scale
  if(!size||size>height-2*MARGIN)continue
  const page=Math.floor(top/height)
  if(top+size<=(page+1)*height-MARGIN)continue
  const row=block.tagName==='TR'
  // A section's heading goes over to the next page with its first row.
  let first=block
  while(row&&first.previousElementSibling?.matches('.bsk-section,.bsk-group,.bsk-sub,.paper-group'))first=first.previousElementSibling as HTMLElement
  const space=(page+1)*height+MARGIN-(first.getBoundingClientRect().top-origin)/scale
  if(space<=0)continue
  const gap=document.createElement(row?'tr':block.tagName==='LI'?'li':'div')
  gap.setAttribute('data-page-gap','')
  if(row){
   const cell=gap.appendChild(document.createElement('td'))
   // Exactly the table's own columns: any more would add columns and squeeze the real ones.
   cell.colSpan=Math.max(...Array.from(block.closest('table')!.rows,r=>r.hasAttribute('data-page-gap')?0:Array.from(r.cells).reduce((n,c)=>n+c.colSpan,0)))
   cell.style.height=space+'px'
  }else{
   gap.style.height=space+'px'
   gap.style.listStyle='none'
   gap.style.flex='none'
  }
  first.before(gap)
 }
 const pages=Math.max(1,Math.ceil((paper.scrollHeight-2)/height))
 paper.style.minHeight=pages*height+'px'
 stamp(paper,pages,height)
 for(const [el,top] of scrolled)el.scrollTop=top
}

/** The watermark sits at the chosen height of every page, not of the whole document. */
function stamp(paper:HTMLElement,pages:number,height:number){
 const mark=paper.querySelector<HTMLElement>(':scope > .paper-watermark[data-at]')
 if(!mark)return
 const at=Number(mark.dataset.at)
 mark.style.top=at*height+'px'
 for(let page=1;page<pages;page++){
  const copy=mark.cloneNode() as HTMLElement
  copy.setAttribute('data-page-mark','')
  copy.removeAttribute('data-at')
  copy.style.top=(page+at)*height+'px'
  paper.append(copy)
 }
}

/** Lays the quotation inside `frame` out in pages, again after every change. */
export function usePages(frame:RefObject<HTMLElement|null>){
 useLayoutEffect(()=>{
  const paper=frame.current?.querySelector<HTMLElement>('.quote-paper')
  if(!paper)return
  const lay=()=>paginate(paper)
  lay()
  let width=paper.offsetWidth
  const resized=new ResizeObserver(()=>{if(paper.offsetWidth!==width){width=paper.offsetWidth;lay()}})
  resized.observe(paper)
  paper.addEventListener('load',lay,true)
  // Fonts and text fitting settle after the first layout.
  const later=window.setTimeout(lay,700)
  return ()=>{resized.disconnect();paper.removeEventListener('load',lay,true);window.clearTimeout(later)}
 })
}
