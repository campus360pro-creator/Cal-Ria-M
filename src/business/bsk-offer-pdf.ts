import type {jsPDF as PDF} from 'jspdf'
import type {CellDef,RowInput} from 'jspdf-autotable'
import {documentImage,watermarkImage,type ExportDocument} from './quote-files'
import {amountAt,BSK,materialRows,offerDate,offerFigures,plain,sizeText,STRIPES,supplyRate,termLines,words} from './bsk-offer'
import {headerLines,WATERMARK_AT} from './quote-identity'
import {wordOf} from './quote-wording'

const BLUE='#0070c0',ORANGE='#c55a11'
const GREY:[number,number,number]=[208,208,208],LIGHT:[number,number,number]=[218,233,248],YELLOW:[number,number,number]=[240,238,180],SALMON:[number,number,number]=[244,198,168],PEACH:[number,number,number]=[251,227,214]

/** The Blend theme as A4 pages (points). */
export async function exportBskPDF({draft,pkg,brand,number}:ExportDocument){
 const t=draft.template,business=t.businessName||brand
 const [{jsPDF},{autoTable},logo]=await Promise.all([import('jspdf'),import('jspdf-autotable'),documentImage(t.logoData)])
 const pdf:PDF=new jsPDF({format:'a4',unit:'pt'})
 const W=pdf.internal.pageSize.getWidth(),H=pdf.internal.pageSize.getHeight(),TOP=112,BOTTOM=48,LEFT=72,RIGHT=72
 const f=offerFigures(draft,pkg),materials=materialRows(pkg),body=W-LEFT-RIGHT
 const word=(k:keyof typeof BSK)=>wordOf(draft,k,BSK[k])
 const stamp=await watermarkImage(t)
 const decorated=new Set<number>()
 /** The business's letterhead, drawn once on each page before anything is written over it. */
 function decorate(){
  const page=pdf.getCurrentPageInfo().pageNumber
  if(decorated.has(page))return
  decorated.add(page)
  if(stamp&&t.watermark){const w=W*t.watermark.scale/100,h=w*stamp.height/stamp.width;pdf.addImage(stamp.data,'PNG',(W-w)/2,H*WATERMARK_AT[t.watermark.position]-h/2,w,h,'watermark','FAST')}
  STRIPES.forEach((c,i)=>{pdf.setFillColor(c);pdf.rect(20,10+i*3.4,W-40,2.6,'F')})
  if(logo){const k=Math.min(110/logo.width,62/logo.height);pdf.addImage(logo.data,'PNG',24,28,logo.width*k,logo.height*k,'logo','FAST')}
  pdf.setFont('helvetica','bold');pdf.setFontSize(14);pdf.setTextColor('#0070c0');pdf.text(business.toUpperCase(),W-24,38,{align:'right'})
  pdf.setFont('helvetica','normal');pdf.setFontSize(8.5);pdf.setTextColor('#333333')
  headerLines(t).flatMap(l=>l.split('\n')).slice(0,5).forEach((line,i)=>pdf.text(line,W-24,50+i*10,{align:'right'}))
  pdf.setDrawColor('#666666');pdf.setLineWidth(0.8);pdf.line(24,100,W-24,100)
 }
 let y=TOP
 function font(size:number,bold=false,color='#000000'){pdf.setFont('helvetica',bold?'bold':'normal');pdf.setFontSize(size);pdf.setTextColor(color)}
 function need(height:number){if(y+height>H-BOTTOM){pdf.addPage();decorate();y=TOP}}
 function write(value:string,{size=11,bold=false,color='#000000',x=LEFT,w=body,indent=0,align='left' as 'left'|'center'|'right',underline=false,gap=0}={}){
  // Deleted or empty wording takes no space.
  if(!value)return
  font(size,bold,color)
  const lines=(value.split('\n').flatMap(part=>pdf.splitTextToSize(part,w-indent) as string[]))
  lines.forEach((line,i)=>{
   need(size*1.2)
   font(size,bold,color)
   const at=align==='center'?W/2:align==='right'?x+w:x+(i===0?indent:0)
   pdf.text(line,at,y+size*0.85,{align})
   if(underline){const width=pdf.getTextWidth(line),from=align==='center'?at-width/2:align==='right'?at-width:at;pdf.setDrawColor(color);pdf.setLineWidth(0.8);pdf.line(from,y+size*0.85+1.6,from+width,y+size*0.85+1.6)}
   y+=size*1.2
  })
  y+=gap
 }
 decorate()
 y=TOP
 write(word('heading'),{size:17,color:BLUE,align:'center',gap:18})
 write(wordOf(draft,'date','Date: '+offerDate(draft.date)),{bold:true,align:'right',gap:number==='Draft'?10:2})
 if(number!=='Draft')write('Quotation no: '+number,{bold:true,align:'right',gap:10})
 if(draft.customer||draft.customerDetails)write([word('to'),draft.customer,draft.customerDetails??''].filter(Boolean).join('\n'),{gap:14})
 if(draft.title)write([word('subjectLabel'),draft.title].filter(Boolean).join(' '),{bold:true,align:'center',underline:true,gap:13})
 write(word('salutation'))
 const [first,...rest]=word('intro').split('\n')
 write(first,{indent:40});write(rest.join('\n'),{gap:10})

 const margin=f.split?{left:36,right:27}:{left:72,right:72}
 const table=(options:Parameters<typeof autoTable>[1])=>{
  autoTable(pdf,{startY:y,theme:'grid',margin:{top:TOP,bottom:BOTTOM,...margin},rowPageBreak:'avoid',showHead:'everyPage',
   styles:{font:'helvetica',fontSize:10.5,textColor:'#000000',lineColor:'#000000',lineWidth:0.6,cellPadding:{top:1.5,bottom:1.5,left:5,right:5},fillColor:false as never,valign:'top'},
   headStyles:{fillColor:GREY,textColor:'#000000',fontStyle:'bold'},willDrawPage:decorate,...options})
  y=(pdf as PDF&{lastAutoTable:{finalY:number}}).lastAutoTable.finalY
 }
 const columns=f.split?9:6
 const widths=f.split?[0.054,0.252,0.08,0.066,0.1,0.119,0.103,0.113,0.113]:f.items.some(sizeText)?[0.065,0.38,0.09,0.178,0.151,0.136]:[0.065,0.46,0.09,0.098,0.151,0.136]
 const width=W-margin.left-margin.right
 const columnStyles=Object.fromEntries(widths.map((w,i)=>[i,{cellWidth:width*w,halign:i>3?'right' as const:'left' as const}]))
 const head:RowInput[]=f.split?[
  [...['Sr.\nNo.','Description','Units','Qty.'].map(content=>({content,rowSpan:2})),{content:'Supply',colSpan:2,styles:{halign:'center'}},{content:'Erection',colSpan:2,styles:{halign:'center'}},{content:'Total',rowSpan:2,styles:{halign:'center'}}],
  ['Rate','Amount','Rate','Amount'].map(content=>({content,styles:{halign:'center' as const}})),
 ]:[['Sr.\nNo.','Description','Units','Qty.',{content:'Rate',styles:{halign:'center'}},{content:'Amount',styles:{halign:'center'}}]]
 const rows:RowInput[]=[]
 /** A bold name over its description in one cell: drawn by hand, the cell only reserving the space. */
 const described=new Map<number,{title:string;details:string}>()
 const inner=width*widths[1]-10
 for(const {line:l,no,heading} of f.rows){
  if(heading)rows.push([{content:heading,colSpan:columns,styles:{halign:'center',fontStyle:'bold',fillColor:LIGHT}}])
  font(10.5,true);const title=pdf.splitTextToSize(l.description,inner) as string[]
  font(10.5);const details=l.specification?pdf.splitTextToSize(l.specification,inner) as string[]:[]
  described.set(rows.length,{title:title.join('\n'),details:details.join('\n')})
  const supply=supplyRate(l),erection=l.erectionRate??0
  rows.push([no,{content:[...title,...details].map(()=>' ').join('\n')},l.unit,[plain.format(l.quantity),sizeText(l).replace(' =','\n=')].filter(Boolean).join(' '),plain.format(supply),plain.format(amountAt(l,supply)),
   ...(f.split?[plain.format(erection),plain.format(amountAt(l,erection)),plain.format(amountAt(l,l.rate))]:[])])
 }
 const bold=(content:string,extra:object={}):CellDef=>({content,styles:{fontStyle:'bold',halign:'right',...extra}})
 const total=(label:string,value:number,strong=true,color='#000000'):RowInput=>[{content:label,colSpan:columns-1,styles:{halign:'right',fontStyle:strong?'bold':'normal'}},{content:plain.format(value),styles:{halign:'right',fontStyle:strong?'bold':'normal',textColor:color}}]
 if(f.split)rows.push([{content:'',colSpan:4},bold('Supply Total'),bold(plain.format(f.supply),{fontStyle:'normal'}),bold('Erection\nTotal'),bold(plain.format(f.erection),{fontStyle:'normal'}),bold(plain.format(f.supply+f.erection),{fontStyle:'normal'})])
 // A discount or GST is shown line by line above the net total.
 if(f.split&&!f.net)rows.push([{content:'Total',colSpan:8,styles:{halign:'right',fontStyle:'bold',textColor:BLUE}},bold(plain.format(f.total),{textColor:BLUE})])
 else{
  rows.push(total('Total',f.supply+f.erection,true,BLUE))
  for(const [label,value] of f.after)rows.push(total(label,value,!label.startsWith('GST')))
  if(f.net)rows.push(total('Net Total',f.total))
 }
 rows.push([{content:'In Words:',colSpan:2,styles:{fontStyle:'bold'}},{content:words(f.total),colSpan:columns-2,styles:{fontSize:f.split?10.5:9.8}}])
 table({head,body:rows,columnStyles,didDrawCell:data=>{
  const item=data.section==='body'&&data.column.index===1?described.get(data.row.index):undefined
  if(!item)return
  font(10.5,true);pdf.text(item.title,data.cell.x+5,data.cell.y+10.5,{lineHeightFactor:1.15})
  if(item.details){font(10.5);pdf.text(item.details,data.cell.x+5,data.cell.y+10.5+item.title.split('\n').length*10.5*1.15,{lineHeightFactor:1.15})}
 }})

 y+=16
 need(60)
 if(draft.terms)write(word('termsTitle'),{size:8.5,gap:1})
 for(const line of termLines(draft.terms)){
  font(8.5)
  const lines=pdf.splitTextToSize(line,body-36) as string[]
  lines.forEach((text,i)=>{
   need(10.5);font(8.5)
   if(i===0)pdf.circle(LEFT+22,y+4.4,1.6,'F')
   let x=LEFT+36
   for(const [j,part] of text.split(/((?:Panels|Cables) Part:)/).entries()){
    if(!part)continue
    font(8.5,j%2===1,j%2?ORANGE:'#000000');pdf.text(part,x,y+7.3);x+=pdf.getTextWidth(part)
   }
   y+=10.5
  })
 }

 if(materials.rows.length){
  y+=18;need(90)
  write(word('materialsTitle'),{bold:true,align:'center',underline:true,gap:8})
  const cells=materials.model?4:3
  const shares=materials.model?[0.076,0.369,0.217,0.187,0.151]:[0.08,0.62,0.15,0.15]
  const list:RowInput[]=[]
  let n=0
  for(const r of materials.rows){
   if(r.kind!=='row')n=0
   if(r.kind==='group'){
    const fill=materials.model?YELLOW:LIGHT
    list.push([{content:r.cells[0],colSpan:cells+1,styles:{halign:'center',fontStyle:'bold',fillColor:fill,lineWidth:{top:0.6,left:0.6,right:0.6,bottom:0}}}])
    if(r.cells[1])list.push([{content:r.cells[1],colSpan:cells+1,styles:{halign:'center',fontSize:9.5,fillColor:fill,lineWidth:{bottom:0.6,left:0.6,right:0.6,top:0}}}])
   }else if(r.kind==='sub'){
    const fill=materials.model?LIGHT:SALMON
    if(r.cells[1]===''&&r.cells[2])list.push(['',{content:r.cells[0],colSpan:cells-2},'',r.cells[2]].map(c=>typeof c==='string'?{content:c,styles:{fillColor:fill}}:{...c,styles:{fillColor:fill}}).filter((c,i)=>!(i===2&&cells<3)))
    else list.push([{content:r.cells[0],colSpan:cells+1,styles:{halign:'center',fontStyle:'bold',fillColor:fill}}])
   }else{
    const [item,...rest]=r.cells,values:(string|CellDef)[]=materials.model&&rest.length<3?['',...rest]:rest
    const star=item.startsWith('* ')
    if(materials.model)values[0]={content:String(values[0]),styles:{fillColor:PEACH}}
    list.push([star?'*':String(++n),item.replace(/^\* /,''),...values].map(c=>star?{content:typeof c==='string'?c:String(c.content),styles:{fillColor:LIGHT}}:c))
   }
  }
  const inset={left:72,right:72},w=W-144
  table({margin:{top:TOP,bottom:BOTTOM,...inset},head:[['S.no','Item',...(materials.model?['Model']:[]),'Make','Qty (Nos.)']],body:list,headStyles:{fillColor:LIGHT,textColor:'#000000',fontStyle:'bold'},
   styles:{font:'helvetica',fontSize:10,textColor:'#000000',lineColor:'#000000',lineWidth:0.6,cellPadding:{top:1,bottom:1,left:5,right:5},fillColor:false as never},
   columnStyles:Object.fromEntries(shares.map((s,i)=>[i,{cellWidth:w*s}]))})
 }
 y+=24
 if(word('closing')){need(150);write(word('closing'),{indent:38,gap:70})}
 need(80)
 write([word('signoff'),wordOf(draft,'company',business)].filter(Boolean).join('\n'),{bold:true,align:'right',gap:20})
 write(word('thanks'),{bold:true,align:'center',underline:true})
 pdf.save(number+'.pdf')
}
