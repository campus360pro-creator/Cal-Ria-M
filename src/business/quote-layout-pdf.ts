import type {jsPDF as PDF} from 'jspdf'
import {documentImage,watermarkImage,type ExportDocument} from './quote-files'
import {footerLines,headerLines,itemsTotal,totalRows,WATERMARK_AT,wordingBlocks} from './quote-identity'
import {amountInWords,calculate,lineAmounts} from './quote-pricing'
import type {DesignKey} from './quote-themes'
import type {QuoteLine} from './contracts'

/** The five template designs as PDF pages, following quote-layouts.tsx. The built-in PDF fonts have no rupee sign. */
const number=new Intl.NumberFormat('en-IN',{maximumFractionDigits:3})
const money=(amount:number)=>(amount<0?'- ':'')+'Rs. '+new Intl.NumberFormat('en-IN',{maximumFractionDigits:2,minimumFractionDigits:Number.isInteger(amount)?0:2}).format(Math.abs(amount))
const date=(value:Date)=>new Intl.DateTimeFormat('en-IN',{day:'numeric',month:'short',year:'numeric'}).format(value)

type Style={ink:string;accent:string;head:string;headInk:string;line:string;font:'helvetica'|'times';top:number;bottom:number}
const STYLES:Record<DesignKey,Style>={
 starlight:{ink:'#2b3350',accent:'#33425a',head:'#5a4b5e',headInk:'#ffffff',line:'#d8d5da',font:'times',top:14,bottom:12},
 greenfield:{ink:'#26292f',accent:'#35804a',head:'#35804a',headInk:'#ffffff',line:'#ffffff',font:'helvetica',top:14,bottom:12},
 teal:{ink:'#1f2a2a',accent:'#1b4440',head:'#1b4440',headInk:'#ffffff',line:'#7d9693',font:'helvetica',top:14,bottom:12},
 redcorner:{ink:'#111111',accent:'#f40000',head:'#ffffff',headInk:'#111111',line:'#222222',font:'helvetica',top:26,bottom:26},
 orange:{ink:'#17181c',accent:'#e0651c',head:'#fdbb55',headInk:'#17181c',line:'#d9d9de',font:'helvetica',top:14,bottom:22},
}
const COLUMNS:Record<DesignKey,string[]>={
 starlight:['DESCRIPTION','QUANTITY','PRICE','TOTAL'],greenfield:['Description','Quantity','Price','Total'],
 teal:['SERVICE','DESCRIPTION','PRICE'],redcorner:['Qty','Description','Price','Amount'],orange:['SERVICE','DESCRIPTION','PRICE'],
}

export async function exportDesignPDF(input:ExportDocument,design:DesignKey){
 const chosen=input.draft.template.textScale
 let pdf=await buildDesignPDF(input,design,chosen??1)
 for(const scale of chosen?[]:[0.9,0.8,0.75]){
  if(pdf.getNumberOfPages()===1)break
  pdf=await buildDesignPDF(input,design,scale)
 }
 pdf.save(input.number+'.pdf')
}

async function buildDesignPDF({draft,pkg,brand,number:quoteNumber}:ExportDocument,design:DesignKey,scale:number){
 const [{jsPDF},{autoTable}]=await Promise.all([import('jspdf'),import('jspdf-autotable')])
 const t=draft.template,totals=calculate(draft,pkg),rows=totalRows(draft,pkg)
  // The built-in faces: a serif choice is Times, any other is Helvetica.
 const face=t.font?t.font==='times'||t.font==='georgia'?'times':'helvetica':undefined
 const s={...STYLES[design],...(face&&{font:face as Style['font']})}
 const pdf:PDF=new jsPDF({format:t.paper.toLowerCase(),unit:'mm'})
 const W=pdf.internal.pageSize.getWidth(),H=pdf.internal.pageSize.getHeight(),M=t.margin||16,width=W-2*M,right=W-M
 const name=t.businessName||t.logoName||brand,header=headerLines(t),footer=footerLines(t).join('   |   ')
 const footerHeight=footer?12:0,bottom=s.bottom+footerHeight
 const [logo,mark]=await Promise.all([documentImage(t.logoData),watermarkImage(t)])
 const option=draft.packages.length>1?' - '+pkg.name:''
 const today=date(new Date()),valid=draft.validUntil?date(new Date(draft.validUntil+'T12:00:00')):'-'
 const customerId=draft.leadId?draft.leadId.slice(-6).toUpperCase():''

 function text(value:string,x:number,y:number,{size=10,bold=false,italic=false,color=s.ink,align='left' as 'left'|'center'|'right',font=s.font as string,spacing=0}={}){
  pdf.setFont(face??font,bold?(italic?'bolditalic':'bold'):italic?'italic':'normal');pdf.setFontSize(size*scale);pdf.setTextColor(color)
  pdf.text(value,x,y,{align,charSpace:spacing})
 }
 const fill=(color:string,x:number,y:number,w:number,h:number)=>{pdf.setFillColor(color);pdf.rect(x,y,w,h,'F')}
 const rule=(y:number,thickness=0.3,color=s.ink,x=M,w=width)=>fill(color,x,y,w,thickness)

 /** Everything that is on every page: the design's shapes, the watermark, then the page footer. */
 function decorate(){
  if(design==='redcorner'){
   pdf.setFillColor('#f40000');pdf.triangle(0,0,W*0.62,0,0,20,'F');pdf.triangle(W,H,W*0.38,H,W,H-18,'F')
   pdf.setFillColor('#333333');pdf.triangle(W,0,W*0.66,0,W,26,'F');pdf.triangle(0,H,W*0.44,H,0,H-24,'F')
  }
  if(design==='orange'){
   pdf.setFillColor('#fdbb55');pdf.roundedRect(W*0.66,H-18,W*0.34+10,28,9,9,'F')
   pdf.setFillColor('#e0651c');pdf.roundedRect(W*0.24,H-8,W*0.76+10,18,8,8,'F')
  }
  if(mark&&t.watermark){
   const w=W*t.watermark.scale/100,h=w*mark.height/mark.width
   pdf.addImage(mark.data,'PNG',(W-w)/2,H*WATERMARK_AT[t.watermark.position]-h/2,w,h,'watermark','FAST')
  }
  if(footer){
   const band=t.footerStyle==='band',top=H-footerHeight
   if(band)fill(s.accent,0,top,W,footerHeight);else rule(top,0.3,s.accent)
   text(footer,W/2,top+7.5,{size:8,color:band?'#ffffff':s.ink,align:'center'})
  }
 }

 let y=M
 function page(){pdf.addPage();decorate();y=s.top}
 const need=(height:number)=>{if(y+height>H-bottom)page()}
 /** Wrapped text from the cursor, moving it down. */
 function write(value:string,{size=10,bold=false,color=s.ink,x=M,w=width,align='left' as 'left'|'center'|'right',font=s.font as string,gap=1.5}={}){
  pdf.setFont(face??font,bold?'bold':'normal');pdf.setFontSize(size)
  for(const line of pdf.splitTextToSize(value,w) as string[]){
   need(size*scale*0.45)
   y+=size*scale*0.36
   text(line,align==='center'?x+w/2:align==='right'?x+w:x,y,{size,bold,color,align,font})
   y+=size*scale*0.11
  }
  y+=gap
 }
 /** The logo in proportion inside a box; returns the size it took. */
 function placeLogo(x:number,top:number,maxW:number,maxH:number,align:'left'|'center'='left'){
  if(!logo)return {w:0,h:0}
  const ratio=Math.min(maxW/logo.width,maxH/logo.height),w=logo.width*ratio,h=logo.height*ratio
  pdf.addImage(logo.data,'PNG',align==='center'?x-w/2:x,top,w,h)
  return {w,h}
 }
 /** The customer's name and details in a column; returns where it ended. */
 function customer(x:number,top:number,w:number,size=12){
  y=top
  write(draft.customer||'-',{size,bold:true,x,w,gap:0.8})
  if(draft.customerDetails)write(draft.customerDetails,{size:9,x,w,gap:0})
  return y
 }

 function headerStarlight(){
  fill('#3a495f',0,0,W,46)
  pdf.setFillColor('#f7f4e9')
  for(const [x,dy,r] of [[14,8,0.4],[58,5,0.6],[96,14,0.35],[138,6,0.45],[176,32,0.55],[196,11,0.35],[44,40,0.35],[120,38,0.3]])pdf.circle(x*W/210,dy,r,'F')
  const x=M+placeLogo(M,12,24,22).w+(logo?5:0),[first,...others]=name.toUpperCase().split(' ')
  text(first,x,24,{size:34,color:'#f7f4e9'})
  fill('#c9c8c2',x,28,right-x-24,0.25)
  text(others.join(' '),x,36,{size:11,color:'#f7f4e9',spacing:1.6})
  const cx=right-9,cy=26
  pdf.setFillColor('#f7f4e9')
  pdf.triangle(cx-1.8,cy,cx+1.8,cy,cx,cy-13,'F');pdf.triangle(cx-1.8,cy,cx+1.8,cy,cx,cy+13,'F')
  pdf.triangle(cx,cy-1.8,cx,cy+1.8,cx-9,cy,'F');pdf.triangle(cx,cy-1.8,cx,cy+1.8,cx+9,cy,'F')
  y=58
  text(`${t.header.toUpperCase()} #${quoteNumber}${option}`,M,y,{size:20})
  y+=10
  const pill=(label:string,value:string,x:number)=>{
   text(label,x,y,{size:9,bold:true,font:'helvetica'})
   const start=x+pdf.getTextWidth(label)+2
   pdf.setFont('helvetica','normal');pdf.setFontSize(9);pdf.setFillColor('#eeeef1');pdf.roundedRect(start,y-4,pdf.getTextWidth(value)+6,5.6,2.8,2.8,'F')
   text(value,start+3,y,{size:9,font:'helvetica'})
  }
  pill('Date:',today,M);pill('Valid Until:',valid,M+width*0.34)
  if(customerId)pill('Customer ID:',customerId,M+width*0.7)
  y+=5;rule(y,0.25,'#8d93a5');y+=8
  text('Customer Details',M,y,{size:14});y+=2
  customer(M,y,width)
  y+=2;rule(y,0.25,'#8d93a5');y+=8
  text('Project Description',M,y,{size:14});y+=2
  write(draft.title,{size:10,bold:true,font:'helvetica',gap:0.5})
  if(draft.requirements)write(draft.requirements,{size:9,font:'helvetica'})
 }
 function headerGreenfield(){
  const size=placeLogo(M+22,M-4,44,18,'center')
  y=M-4+size.h+1
  write(name.toUpperCase(),{size:10,bold:true,color:s.accent,w:56,align:'center',gap:0})
  const leftEnd=y
  header.forEach((line,i)=>text(line.toUpperCase(),right,M+i*4.6,{size:8.5,color:s.accent,align:'right'}))
  y=Math.max(leftEnd,M+header.length*4.6)+10
  text(t.header.toUpperCase(),W/2,y,{size:24,bold:true,color:s.accent,align:'center'})
  y+=11
  const top=y
  const facts=[['Quotation No:',' #'+quoteNumber+option],['Date:',' '+today],['Valid Until:',' '+valid],...(customerId?[['Customer ID:',' '+customerId]]:[])]
  facts.forEach(([label,value],i)=>{
   text(label,M,top+4+i*5,{size:9.5,bold:true})
   text(value,M+pdf.getTextWidth(label),top+4+i*5,{size:9.5})
  })
  const end=customer(M+width*0.55,top,width*0.45,11)
  y=Math.max(end,top+facts.length*5)+5
  rule(y,0.9,s.accent);y+=6
  const start=y
  text('PROJECT DESCRIPTION',M,y+3.4,{size:9,bold:true})
  write(draft.title,{size:10,bold:true,x:M+width*0.33,w:width*0.67,gap:0.5})
  if(draft.requirements)write(draft.requirements,{size:9,x:M+width*0.33,w:width*0.67})
  y=Math.max(y,start+6)+4
 }
 function headerTeal(){
  const size=placeLogo(M,M-6,34,14)
  const nameY=M-6+(size.h?size.h+5:8)
  pdf.setFont('helvetica','bold');pdf.setFontSize(15)
  const lines=pdf.splitTextToSize(name.toUpperCase(),width*0.52) as string[]
  lines.forEach((line,i)=>text(line,M,nameY+i*6.4,{size:15,bold:true,color:s.accent}))
  const nameEnd=nameY+(lines.length-1)*6.4+2.5
  rule(nameEnd,0.5,s.accent,M,width*0.52)
  pdf.setFont('helvetica','bold');pdf.setFontSize(18)
  const badge=pdf.getTextWidth(t.header.toUpperCase())+14
  pdf.setFillColor(s.accent);pdf.roundedRect(right-badge,M-7,badge,17,4,4,'F')
  text(t.header.toUpperCase(),right-badge/2,M+4,{size:18,bold:true,color:'#ffffff',align:'center'})
  y=Math.max(nameEnd,M+10)+7
  text('Quotation No:',right,y,{size:11,bold:true,color:s.accent,align:'right'})
  ;[quoteNumber+option,today,'Valid until '+valid].forEach((line,i)=>text(line,right,y+5+i*4.6,{size:9.5,color:s.accent,align:'right'}))
  y+=14
  text('Prepared For:',M,y,{size:10,bold:true});y+=2
  write((draft.customer||'-').toUpperCase(),{size:20,bold:true,gap:0.8})
  if(draft.customerDetails)write(draft.customerDetails,{size:9})
  y+=2
  fill('#eee6dc',M,y,width,13)
  text('SERVICE DETAILS',M+4,y+9,{size:17,bold:true,color:s.accent})
  y+=16
  write(draft.title,{size:10,bold:true,gap:0.5})
  if(draft.requirements)write(draft.requirements,{size:9})
 }
 function headerRedcorner(){
  y=34
  text(t.header,W/2,y,{size:26,align:'center'})
  y+=13
  const top=y
  text('BILL TO :',M,top,{size:8.5,bold:true})
  const end=customer(M,top+1,width*0.55)
  text('VALID UNTIL :',right,top,{size:8.5,bold:true,align:'right'})
  text(valid,right,top+6,{size:10,align:'right'})
  text(quoteNumber+option,right,top+13,{size:13,align:'right'})
  text(today,right,top+18.5,{size:8.5,align:'right'})
  y=Math.max(end,top+20)+4
  write(draft.title,{size:10,bold:true,gap:0.5})
  if(draft.requirements)write(draft.requirements,{size:9})
 }
 function headerOrange(){
  const title=t.header.toUpperCase()
  pdf.setFont('helvetica','bold');pdf.setFontSize(28)
  const end=Math.min(W*0.68,pdf.getTextWidth(title)+M+8)
  pdf.setFillColor('#fdbb55');pdf.roundedRect(-12,13,end+19,24,12,12,'F')
  pdf.setFillColor('#e0651c');pdf.roundedRect(-12,13,end+13,24,12,12,'F')
  text(title,M,29.5,{size:28,bold:true,color:'#ffffff'})
  const size=placeLogo(right-30,9,30,16)
  pdf.setFont('helvetica','bold');pdf.setFontSize(10)
  ;(pdf.splitTextToSize(name,right-end-12) as string[]).slice(0,2).forEach((line,i)=>text(line,right,(size.h?30:23)+i*4.6,{size:10,bold:true,align:'right'}))
  y=44;rule(y,0.3);y+=7
  const top=y
  text('PREPARED FOR',M,top,{size:11,bold:true,color:s.accent})
  const left=customer(M,top+1,width*0.5,11)
  text(quoteNumber+option,M+width*0.58,top+1,{size:12,bold:true});text(today.toUpperCase(),M+width*0.58,top+7,{size:12,bold:true})
  y=Math.max(left,top+9)+3;rule(y,0.3);y+=8
  const bar=y
  text('SERVICE',M+3,y+3.5,{size:11,bold:true,color:s.accent})
  y+=5
  write(draft.title,{size:10,x:M+3,w:width-3,gap:0.5})
  fill(s.accent,M,bar,0.9,y-bar)
  if(draft.requirements)write(draft.requirements,{size:9})
  y+=2
 }

 const size=(l:QuoteLine)=>!!l.length&&!!l.width
 const quantity=(l:QuoteLine)=>size(l)?`${number.format(l.quantity)} x ${l.length} x ${l.width} = ${number.format(l.quantity*l.length!*l.width!)} ${l.unit}`:`${number.format(l.quantity)} ${l.unit}`
 const rate=(l:QuoteLine)=>l.rate===null?'To confirm':money(l.rate)
 const amount=(l:QuoteLine)=>{
  const a=lineAmounts(l)
  return [l.rate===null?'-':money(a.amount),l.discount?`${l.discount}% off (- ${money(a.discount)})`:'',t.showTax?l.tax===null?'GST to confirm':`+ GST ${l.tax}%`:''].filter(Boolean).join('\n')
 }
 const about=(l:QuoteLine)=>[l.hsn?'HSN '+l.hsn:'',l.optional?'Optional (not in the total)':''].filter(Boolean)
 const cells=(l:QuoteLine):string[]=>{
  const description=[l.description,l.specification,...about(l)].filter(Boolean).join('\n')
  if(design==='teal'||design==='orange')return [[l.description,...about(l)].join('\n'),[l.specification,`${quantity(l)} x ${rate(l)}`].filter(Boolean).join('\n'),amount(l)]
  if(design==='redcorner')return [quantity(l),description,rate(l),amount(l)]
  return [description,quantity(l),rate(l),amount(l)]
 }

 decorate()
 ;({starlight:headerStarlight,greenfield:headerGreenfield,teal:headerTeal,redcorner:headerRedcorner,orange:headerOrange})[design]()

 const columns=COLUMNS[design],last=columns.length-1
 const service=design==='teal'||design==='orange'
 const textColumn=design==='redcorner'?1:0
 // Column widths as measured on the template images.
 const widths=({starlight:[0.61,0.15,0.11,0.13],greenfield:[0.44,0.14,0.21,0.21],teal:[0.28,0.39,0.33],redcorner:[0.12,0.39,0.24,0.25],orange:[0.33,0.35,0.32]})[design]
 const columnStyles=Object.fromEntries(columns.map((_,i)=>[i,{cellWidth:width*widths[i],halign:(service?design==='teal'&&i===last:i!==textColumn)?'center' as const:'left' as const}]))
 const lines=pkg.lines.flatMap((l,i)=>[
  ...(l.section&&l.section!==pkg.lines[i-1]?.section?[[{content:l.section,colSpan:columns.length,styles:{fontStyle:'bold' as const,halign:'left' as const}}]]:[]),
  cells(l),
 ])
 const foot=[[{content:'Total',colSpan:columns.length-1},money(itemsTotal(pkg))]]
 const boxed=design!=='greenfield'
 autoTable(pdf,{
  head:[columns],body:lines,foot,startY:y+1,margin:{top:s.top,left:M,right:M,bottom},showHead:'everyPage',showFoot:'lastPage',theme:'grid',
  styles:{font:face??'helvetica',fontSize:9*scale,textColor:s.ink,lineColor:s.line,lineWidth:boxed?0.25:0.8,cellPadding:(design==='greenfield'?3.5:2.8)*scale,valign:'middle',overflow:'linebreak',fillColor:design==='greenfield'?'#f3f4f4':false},
  headStyles:{fillColor:design==='redcorner'?false:s.head,textColor:s.headInk,fontStyle:'bold',halign:design==='greenfield'||design==='teal'?'center':'left',lineColor:boxed?s.line:'#ffffff'},
  footStyles:{fillColor:false,textColor:s.ink,fontStyle:'normal'},columnStyles,
  didParseCell:cell=>{if(cell.section==='foot')cell.cell.styles.fontStyle='bold'},
  didDrawPage:data=>{if(data.pageNumber>1)decorate()},
 })
 y=(pdf as PDF&{lastAutoTable:{finalY:number}}).lastAutoTable.finalY+5

 /** Discounts and GST below the table at the left, then the final total. */
 function writeTotals(){
  const list=[...rows.map(r=>[r.label,money(r.amount)]),['Final total',money(totals.total)],...(draft.advance?[['Advance',money(totals.advance)],['Balance',money(totals.due)]]:[])]
  need(list.length*6+6)
  const boxW=width*0.48,x=M,end=M+boxW
  list.forEach(([label,value],i)=>{
   const total=i===rows.length,h=(design==='redcorner'?7.5:total?8.5:5.4)*scale
   const label2=design==='starlight'?label.toUpperCase():label
   if(design==='redcorner'){pdf.setDrawColor('#222222');pdf.setLineWidth(0.35);pdf.rect(x,y,boxW,h);pdf.line(end-boxW*0.38,y,end-boxW*0.38,y+h)}
   const filled=total&&(design==='greenfield'||design==='teal')
   if(filled)fill(s.accent,end-boxW*0.38,y,boxW*0.38,h)
   text(label2,x+(design==='redcorner'?3:0),y+h*0.68,{size:total?design==='starlight'?15:11:9,bold:total||design==='greenfield'||design==='redcorner',font:'helvetica'})
   text(value,end-2,y+h*0.68,{size:total?design==='starlight'?15:11:9,bold:total||design==='redcorner',align:'right',color:filled?'#ffffff':s.ink,font:'helvetica'})
   y+=h
  })
  y+=3
 }
 writeTotals()
 write('Amount in words: '+amountInWords(totals.total),{size:8.5,color:'#5b6378',gap:4})
 if(design==='orange'){need(16);write('VALID UNTIL',{size:11,bold:true,color:s.accent,gap:0.5});write(valid.toUpperCase(),{size:11,bold:true,gap:4})}

 const blocks=[...wordingBlocks(draft,pkg),...(t.bankDetails?[['Send payment to',t.bankDetails] as [string,string]]:[])]
 if(design==='greenfield'){
  need(8);rule(y,0.9,s.accent);y+=6
  for(const [title,value] of blocks){
   need(10);const top=y,pageBefore=pdf.getNumberOfPages()
   write(title.toUpperCase(),{size:9,bold:true,w:width*0.3,gap:0});const titleEnd=y
   if(pageBefore===pdf.getNumberOfPages())y=top
   write(value,{size:9,x:M+width*0.33,w:width*0.67,gap:3});y=Math.max(y,titleEnd+3)
  }
  need(34);write('PLEASE CONFIRM YOUR ACCEPTANCE OF THIS QUOTE',{size:9.5,bold:true,x:M+width*0.33,w:width*0.67})
  y+=14
  rule(y,0.25,s.ink,M+width*0.33,width*0.38);rule(y,0.25,s.ink,M+width*0.76,width*0.24)
  text('Signature over printed name',M+width*0.52,y+4.5,{size:9,align:'center'});text('Date signed',M+width*0.88,y+4.5,{size:9,align:'center'})
  y+=9
  if(t.signature)write(t.signature,{size:8.5,x:M+width*0.33,w:width*0.67})
 }else if(design==='teal'){
  need(34);rule(y,0.5,s.accent);y+=5
  const top=y,pageBefore=pdf.getNumberOfPages()
  for(const [title,value] of blocks){write(title.toUpperCase(),{size:10.5,bold:true,w:width*0.52,gap:0.5});write(value,{size:9,w:width*0.52,gap:3})}
  const end=y,at=pageBefore===pdf.getNumberOfPages()?top:s.top,x=M+width*0.6
  text('Prepared By:',x,at+4,{size:10});rule(at+17,0.5,s.accent,x,width*0.4)
  text(t.signature,x,at+22,{size:11,bold:true});text(name,x,at+27,{size:9})
  fill(s.line,M+width*0.56,at,0.3,Math.max(end-at,28))
  y=Math.max(end,at+29)+2;need(4);rule(y,0.5,s.accent);y+=5
 }else{
  for(const [title,value] of blocks){need(12);write(title,{size:10,bold:true,gap:0.5});write(value,{size:9,gap:3})}
 }
 if(design==='redcorner'){
  need(20);y+=4
  const logoSize=placeLogo(M,y,18,14)
  text(name,M+(logoSize.w?logoSize.w+4:0),y+9,{size:12})
  text('Thank You',right,y+9,{size:22,italic:true,font:'times',align:'right'})
  if(t.signature)text(t.signature,right,y+15,{size:8.5,align:'right'})
  y+=19
 }
 if(design==='orange'){
  need(12)
  pdf.setFont('helvetica','bold');pdf.setFontSize(11)
  pdf.setFillColor(s.accent);pdf.roundedRect(M,y,pdf.getTextWidth('THANK YOU FOR YOUR BUSINESS')+8,8,1.5,1.5,'F')
  text('THANK YOU FOR YOUR BUSINESS',M+4,y+5.6,{size:11,bold:true,color:'#ffffff'})
  y+=12
 }
 if((design==='starlight'||design==='orange')&&t.signature)write(t.signature,{size:9,font:'helvetica'})
 if(design!=='greenfield'&&header.length)write(header.join('  |  '),{size:8.5,color:'#535c72',w:design==='orange'?width*0.6:width,align:design==='orange'?'left':'center'})
 if(t.footer)write(t.footer,{size:8.5,color:'#535c72',w:design==='orange'?width*0.6:width,align:design==='orange'?'left':'center'})
 return pdf
}
