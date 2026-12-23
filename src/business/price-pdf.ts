/** Reads priced items out of a document's own text: PDF tables, CSV and plain lines. No AI and no invented numbers. */
export interface FoundPrice {name:string;category:string;unit:string;cost:number;rate:number;tax:number}

type Piece={str:string;x:number;y:number;w:number;h:number}
export type Cell={text:string;x:number;end:number}
const HEADINGS:[key:string,match:RegExp][]=[
 ['serial',/^(s\.?\s*(no|n)\.?|sl\.?\s*no\.?|sr\.?\s*no\.?|#|no\.)$/i],['cost',/cost|purchase|buying/i],['tax',/^(gst|tax|vat)\b/i],['unit',/^(unit|uom|per)\b/i],
 ['category',/^(category|group|type)\b/i],['rate',/rate|price|mrp|amount/i],['name',/name|item|description|product|particular|material/i],
]
const keyOf=(text:string)=>HEADINGS.find(([,match])=>match.test(text.trim()))?.[0]
/** A price as printed: ₹1,380.00, Rs 95/-, 18%. Empty when the cell is not a number. */
const numberIn=(cell:string)=>{const n=cell.replace(/₹|rs\.?|inr|,|%|\/-/gi,'').trim();return n&&/^\d+(\.\d+)?$/.test(n)?Number(n):NaN}

/** The heading row of a table: separate short cells, one naming the item and another the price. */
const headingsOf=(line:Cell[])=>{
 const heads=line.map(c=>({...c,key:c.text.length<=40?keyOf(c.text):undefined}))
 return heads.some(h=>h.key==='name')&&heads.some(h=>h.key==='rate')?heads:null
}
type Heads=NonNullable<ReturnType<typeof headingsOf>>
const middle=(c:{x:number;end:number})=>(c.x+c.end)/2

function fieldsIn(line:Cell[],heads:Heads|null){
 const found:Record<string,string>={}
 if(heads){
  // A row number is not data. With a cell for every other column, the order says which is which.
  const serial=heads.some(h=>h.key==='serial'),cells=serial&&/^\d+[.)]?$/.test(line[0]?.text??'')?line.slice(1):line
  const columns=heads.filter(h=>h.key!=='serial')
  cells.forEach((cell,i)=>{
   const head=cells.length===columns.length?columns[i]:columns.reduce((best,h)=>Math.abs(middle(h)-middle(cell))<Math.abs(middle(best)-middle(cell))?h:best)
   if(head.key)found[head.key]=found[head.key]?found[head.key]+' '+cell.text:cell.text
  })
  return found
 }
 // No headings: the last number is the price, a short word is the unit and the rest is the name.
 const numbers=line.filter(c=>!Number.isNaN(numberIn(c.text))),words=line.filter(c=>Number.isNaN(numberIn(c.text)))
 if(!numbers.length||!words.length)return found
 found.rate=numbers.at(-1)!.text
 found.unit=words.length>1&&words.at(-1)!.text.length<=8?words.pop()!.text:''
 found.name=words.map(c=>c.text).join(' ')
 return found
}

export function pricesIn(lines:Cell[][]):FoundPrice[]{
 let heads:Heads|null=null
 const seen=new Set<string>(),items:FoundPrice[]=[]
 const tabular=lines.some(line=>headingsOf(line))
 for(const line of lines){
  const next=headingsOf(line)
  if(next){heads=next;continue}
  if(tabular&&!heads)continue
  const found=fieldsIn(line,heads)
  const name=(found.name??'').trim().slice(0,200),rate=numberIn(found.rate??''),unit=((found.unit??'').trim()||'unit').slice(0,30)
  const key=name.toLowerCase()+'|'+unit.toLowerCase()
  if(!name||!(rate>0)||seen.has(key)||/^(sub ?total|total|grand total|gst|tax|discount)\b/i.test(name))continue
  seen.add(key)
  items.push({name,category:found.category?.trim()||'Product',unit,cost:numberIn(found.cost??'')||0,rate,tax:Math.min(100,numberIn(found.tax??'')||0)})
 }
 return items
}

/** Lines of plain text as cells: comma, tab, bar or a run of spaces separates columns. */
export const linesOfText=(text:string):Cell[][]=>text.split(/\r?\n/).map(line=>{
 const quoted=line.includes('"')&&line.includes(',')
 const parts=quoted?[...line.matchAll(/("(?:[^"]|"")*"|[^,]*)(?:,|$)/g)].map(m=>m[1].replace(/^"|"$/g,'').replaceAll('""','"')):line.split(/\t|\||,(?!\d{2,3}\b)|\s{2,}| @ | - (?=(?:₹|rs\.?|inr)?\s*[\d,]+)/i)
 return parts.map((t,i)=>({text:t.trim(),x:i*100,end:i*100+50})).filter(c=>c.text)
}).filter(line=>line.length)

/** Text pieces on one line become cells; a gap wider than the letters are tall starts the next cell. */
function cellsOf(pieces:Piece[]):Cell[]{
 const cells:Cell[]=[]
 for(const p of pieces.sort((a,b)=>a.x-b.x)){
  const last=cells.at(-1)
  if(last&&p.x-last.end<p.h*0.9){last.text+=(p.x-last.end>p.h*0.15?' ':'')+p.str;last.end=p.x+p.w}
  else cells.push({text:p.str,x:p.x,end:p.x+p.w})
 }
 return cells.map(c=>({...c,text:c.text.trim()})).filter(c=>c.text)
}

const openPdf=async(file:File)=>{
 const {getDocumentProxy}=await import('unpdf')
 return getDocumentProxy(new Uint8Array(await file.arrayBuffer())).catch(()=>{throw Error('This PDF could not be opened.')})
}

/** The lines of a PDF's text, page after page. Empty for a scan, which has only pictures. */
export async function pdfLines(file:File):Promise<Cell[][]>{
 const pdf=await openPdf(file),lines:Cell[][]=[]
 for(let n=1;n<=Math.min(pdf.numPages,60);n++){
  const {items}=await (await pdf.getPage(n)).getTextContent()
  const pieces=(items as {str?:string;transform:number[];width:number;height:number}[]).filter(i=>i.str?.trim()).map(i=>({str:i.str!,x:i.transform[4],y:i.transform[5],w:i.width,h:i.height||10}))
  const rows:Piece[][]=[]
  for(const p of pieces.sort((a,b)=>b.y-a.y)){
   const row=rows.at(-1)
   if(row&&Math.abs(row[0].y-p.y)<p.h*0.6)row.push(p);else rows.push([p])
  }
  lines.push(...rows.map(cellsOf))
 }
 return lines
}

/** Pictures of a scanned PDF's pages, so they can be read like photos. */
export async function pdfPagePhotos(file:File,most=10):Promise<File[]>{
 const pdf=await openPdf(file),photos:File[]=[]
 for(let n=1;n<=Math.min(pdf.numPages,most);n++){
  const page=await pdf.getPage(n),view=page.getViewport({scale:2})
  const canvas=document.createElement('canvas')
  canvas.width=view.width;canvas.height=view.height
  await page.render({canvas,canvasContext:canvas.getContext('2d')!,viewport:view}).promise
  const blob=await new Promise<Blob|null>(done=>canvas.toBlob(done,'image/jpeg',0.85))
  if(blob)photos.push(new File([blob],`${file.name} page ${n}.jpg`,{type:'image/jpeg'}))
 }
 return photos
}
