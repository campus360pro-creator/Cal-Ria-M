import type {jsPDF as PDF} from 'jspdf'
import {documentImage,watermarkImage,type ExportDocument} from './quote-files'
import {itemsTotal,totalRows,WATERMARK_AT,wordingBlocks} from './quote-identity'
import {amountInWords,calculate,lineAmounts} from './quote-pricing'
import type {QuoteLine} from './contracts'
import type {DesignKey} from './quote-themes'
import {exportBskPDF} from './bsk-offer-pdf'
import {wordOf} from './quote-wording'

/** The Simple and Prestige themes as PDF pages, following quote-layouts.tsx. The built-in fonts have no rupee sign. */
const plain=new Intl.NumberFormat('en-IN',{maximumFractionDigits:3})
const money=(amount:number)=>(amount<0?'- ':'')+'Rs. '+new Intl.NumberFormat('en-IN',{maximumFractionDigits:2,minimumFractionDigits:Number.isInteger(amount)?0:2}).format(Math.abs(amount))
const date=(value:Date)=>new Intl.DateTimeFormat('en-GB',{day:'2-digit',month:'2-digit',year:'numeric'}).format(value)
const printedOn=(draft:{date?:string})=>draft.date?new Date(draft.date+'T12:00:00'):new Date()
const quantity=(l:QuoteLine)=>l.length&&l.width?`${plain.format(l.quantity)} x ${l.length} x ${l.width} = ${plain.format(l.quantity*l.length*l.width)} ${l.unit}`:`${plain.format(l.quantity)} ${l.unit}`
const rate=(l:QuoteLine)=>l.rate===null?'':money(l.rate)
const amount=(l:QuoteLine)=>l.rate===null?'-':money(lineAmounts(l).amount)
const off=(l:QuoteLine)=>l.discount?`\n${l.discount}% off`:''
const about=(l:QuoteLine)=>[l.hsn?'HSN '+l.hsn:'',l.optional?'Optional (not in the total)':''].filter(Boolean).map(v=>'\n'+v).join('')

/** A colour mixed with white, `share` of the colour. */
function tint(color:string,share:number):[number,number,number]{
 const [r,g,b]=[1,3,5].map(i=>Math.round(255-(255-parseInt(color.slice(i,i+2),16))*share))
 return [r,g,b]
}

async function setup({draft}:ExportDocument){
 const [{jsPDF},{autoTable}]=await Promise.all([import('jspdf'),import('jspdf-autotable')])
 const t=draft.template
 const pdf:PDF=new jsPDF({format:t.paper.toLowerCase(),unit:'mm'})
 const W=pdf.internal.pageSize.getWidth(),H=pdf.internal.pageSize.getHeight()
 const [logo,mark]=await Promise.all([documentImage(t.logoData),watermarkImage(t)])
 const font=t.font==='times'||t.font==='georgia'?'times':'helvetica',scale=t.textScale??1
 function watermark(){
  if(!mark||!t.watermark)return
  const w=W*t.watermark.scale/100,h=w*mark.height/mark.width
  pdf.addImage(mark.data,'PNG',(W-w)/2,H*WATERMARK_AT[t.watermark.position]-h/2,w,h,'watermark','FAST')
 }
 function text(value:string,x:number,y:number,{size=10,bold=false,italic=false,color='#111111',align='left' as 'left'|'center'|'right',face=font as string}={}){
  pdf.setFont(face,bold?(italic?'bolditalic':'bold'):italic?'italic':'normal');pdf.setFontSize(size*scale);pdf.setTextColor(color)
  pdf.text(value,x,y,{align})
 }
 /** Logo in proportion inside a box; returns the width it took. */
 function placeLogo(x:number,y:number,maxW:number,maxH:number){
  if(!logo)return 0
  const ratio=Math.min(maxW/logo.width,maxH/logo.height),w=logo.width*ratio,h=logo.height*ratio
  pdf.addImage(logo.data,'PNG',x+(maxW-w)/2,y+(maxH-h)/2,w,h)
  return w
 }
 const end=()=>(pdf as PDF&{lastAutoTable:{finalY:number}}).lastAutoTable.finalY
 return {pdf,autoTable,W,H,font,scale,text,placeLogo,watermark,end,hasLogo:!!logo}
}

export async function exportSimplePDF(input:ExportDocument){
 const {draft,pkg,brand}=input,t=draft.template
 const {pdf,autoTable,W,font,scale,text,placeLogo,watermark,end,hasLogo}=await setup(input)
 const M=t.margin||16,width=W-2*M,totals=calculate(draft,pkg),name=(t.businessName||t.logoName||brand).toUpperCase()
 watermark()
 // The name band: logo at the left, name and date centred.
 pdf.setFillColor(...tint(t.color,0.24));pdf.setDrawColor('#111111');pdf.setLineWidth(0.3);pdf.rect(M,M,width,18,'FD')
 if(hasLogo)placeLogo(M+2,M+2,26,14)
 const inner=width-(hasLogo?60:8)
 const label=[name,wordOf(draft,'date',`(Dt ${date(printedOn(draft))})`)].filter(Boolean).join('  ')
 pdf.setFont(font,'bold');pdf.setFontSize(18*scale)
 const size=Math.min(18,18*inner/Math.max(pdf.getTextWidth(label),1))
 text(label,W/2,M+11.5,{size,bold:true,align:'center'})
 // The band under the name: address and phone.
 const contact=[t.businessContact,t.phone].filter(Boolean).join('    ').toUpperCase()
 let top=M+18
 if(contact){pdf.setFontSize(10*scale);pdf.setFillColor(...tint(t.color,0.34));pdf.rect(M,top,width,7,'FD');text(contact,W/2,top+4.8,{size:10,bold:true,align:'center'});top+=7}
 const list_=!!draft.wording?.list,counted=!list_&&pkg.lines.some(l=>l.quantity!==1||!!l.length),described=pkg.lines.some(l=>!!l.specification)
 const columns=[...(counted?['Qty']:[]),'Name',...(described?['Description']:[]),...(t.showTax?['GST']:[]),'Price',...(counted?['Amount']:[])]
 const body=pkg.lines.flatMap((l,i)=>[
  ...(l.section&&l.section!==pkg.lines[i-1]?.section?[[{content:l.section,colSpan:columns.length,styles:{fillColor:tint(t.color,0.24),fontStyle:'bold' as const}}]]:[]),
  [...(counted?[String(l.quantity)]:[]),l.description+about(l),...(described?[l.specification]:[]),...(t.showTax?[l.tax===null?'':l.tax+'%']:[]),rate(l)+(counted?'':off(l)),...(counted?[amount(l)+off(l)]:[])],
 ])
 const styles={font,fontSize:9.5*scale,textColor:'#111111',lineColor:'#111111',lineWidth:0.3,halign:'center' as const,valign:'middle' as const,fontStyle:'bold' as const,overflow:'linebreak' as const}
 autoTable(pdf,{
  head:[columns],body,foot:list_?undefined:[[{content:'Total',colSpan:columns.length-1},money(itemsTotal(pkg))]],startY:top+3,margin:{left:M,right:M,top:M,bottom:M},
  theme:'grid',showHead:'everyPage',showFoot:'lastPage',styles,headStyles:{fillColor:tint(t.color,0.34)},footStyles:{fillColor:false,textColor:'#111111'},
  alternateRowStyles:{fillColor:tint(t.color,0.1)},didDrawPage:data=>{if(data.pageNumber>1)watermark()},
 })
 const list=[...totalRows(draft,pkg).map(r=>[r.label,money(r.amount)]),['Final total',money(totals.total)],...(draft.advance?[['Advance',money(totals.advance)],['Balance',money(totals.due)]]:[])]
 // With no discount, GST or advance, the table's own total already says it.
 if(!list_&&list.length>1)autoTable(pdf,{body:list,startY:end()+4,margin:{left:M,right:M+width*0.44},theme:'grid',pageBreak:'avoid',styles:{...styles,halign:'left'},columnStyles:{1:{halign:'right'}}})
 // Only wording that was written for this quotation is printed under the totals.
 const wording=wordingBlocks(draft,pkg)
 if(wording.length)autoTable(pdf,{body:wording.flatMap(([label,value])=>[[{content:label,styles:{fontStyle:'bold' as const}}],[value]]),startY:end()+4,margin:{left:M,right:M},theme:'plain',styles:{font,fontSize:9*scale,textColor:'#111111',cellPadding:0.8}})
 pdf.save(input.number+'.pdf')
}

export async function exportPrestigePDF(input:ExportDocument){
 const {draft,pkg,brand,number}=input,t=draft.template
 const {pdf,autoTable,W,H,font,scale,text,placeLogo,watermark,end,hasLogo}=await setup(input)
 const M=14,width=W-2*M,right=W-M,navy='#0b2d39',gold='#c8993a',grey='#f3f5f7'
 const totals=calculate(draft,pkg),name=t.businessName||t.logoName||brand
 const box=(x:number,y:number,w:number,h:number,color:string,r=3)=>{pdf.setFillColor(color);pdf.roundedRect(x,y,w,h,r,r,'F')}
 const wrap=(value:string,w:number,size:number,bold=false)=>{pdf.setFont(font,bold?'bold':'normal');pdf.setFontSize(size*scale);return pdf.splitTextToSize(value,w) as string[]}
 watermark()
 // Letterhead: a navy block at the left, the title and number at the right.
 const split=W*0.58
 box(-10,-10,split+10,60,navy,12);pdf.setFillColor(navy);pdf.rect(0,0,split-12,50,'F')
 if(hasLogo){box(M,13,26,24,'#ffffff');placeLogo(M+2,15,22,20)}
 const left=hasLogo?M+31:M
 const title=wrap(name,split-left-6,17,true).slice(0,2)
 title.forEach((line,i)=>text(line,left,16+i*7,{size:17,bold:true,color:'#ffffff'}))
 let y=16+title.length*7
 for(const value of [t.phone,t.email,t.businessContact,t.taxId&&'GSTIN '+t.taxId].filter((v):v is string=>!!v)){
  pdf.setFillColor(gold);pdf.circle(left+1,y-1.2,0.8,'F')
  const line=wrap(value,split-left-8,8.5)[0]
  text(line,left+4,y,{size:8.5,color:'#ffffff'});y+=4.6
 }
 const metaX=split+8
 text(t.header.toUpperCase(),metaX,22,{size:24,bold:true,color:navy})
 pdf.setFillColor(gold);pdf.rect(metaX,25,right-metaX,1.2,'F')
 ;[['Quotation No.',wordOf(draft,'number',number+(draft.packages.length>1?' - '+pkg.name:''))],['Date',wordOf(draft,'date',date(printedOn(draft)))],['Valid until',draft.validUntil?date(new Date(draft.validUntil+'T12:00:00')):'']].filter(([,value])=>value).forEach(([label,value],i)=>{
  pdf.setFillColor(gold);pdf.circle(metaX+1,32+i*5.6-1.2,0.8,'F')
  text(label,metaX+4,32+i*5.6,{size:9,bold:true});text(value,right,32+i*5.6,{size:9,align:'right'})
 })
 // Bill to.
 const details=draft.customerDetails?wrap(draft.customerDetails,width*0.66-30,9):[]
 const cardH=Math.max(30,22+details.length*4.4)
 box(M,56,width*0.66,cardH,grey);box(M+4,56,32,8,navy,2)
 text('BILL TO',M+20,61.4,{size:9,bold:true,color:'#ffffff',align:'center'})
 pdf.setFillColor('#dfe6e9');pdf.circle(M+13,56+cardH/2+4,7,'F');pdf.setFillColor('#8aa0aa');pdf.circle(M+13,56+cardH/2+2,2.4,'F');pdf.ellipse(M+13,56+cardH/2+8,4,2.4,'F')
 text(wrap(draft.customer||'-',width*0.66-30,12,true)[0],M+25,71,{size:12,bold:true})
 details.forEach((line,i)=>text(line,M+25,77+i*4.4,{size:9}))
 y=56+cardH+7
 for(const line of wrap(draft.title,width,10,true)){text(line,M,y,{size:10,bold:true});y+=4.6}
 for(const line of draft.requirements?wrap(draft.requirements,width,9):[]){text(line,M,y,{size:9});y+=4.2}
 const body=pkg.lines.flatMap((l,i)=>[
  ...(l.section&&l.section!==pkg.lines[i-1]?.section?[[{content:l.section,colSpan:5,styles:{fontStyle:'bold' as const,halign:'left' as const,textColor:navy}}]]:[]),
  [String(i+1),[l.description,l.specification].filter(Boolean).join('\n')+about(l),rate(l),quantity(l),amount(l)+off(l)],
 ])
 autoTable(pdf,{
  head:[['#','ITEM DESCRIPTION','UNIT PRICE','QTY','TOTAL']],body,startY:y+1,margin:{left:M,right:M,top:16,bottom:16},theme:'plain',showHead:'everyPage',
  styles:{font,fontSize:9*scale,textColor:'#17242b',halign:'center',valign:'middle',cellPadding:3*scale,overflow:'linebreak'},
  headStyles:{fillColor:navy,textColor:'#ffffff',fontStyle:'bold'},alternateRowStyles:{fillColor:'#f6f7f8'},
  columnStyles:{0:{cellWidth:width*0.08},1:{cellWidth:width*0.44,halign:'left'},2:{cellWidth:width*0.18},3:{cellWidth:width*0.13},4:{cellWidth:width*0.17,fontStyle:'bold'}},
  didDrawPage:data=>{if(data.pageNumber>1)watermark()},
 })
 y=end()+5
 const need=(height:number)=>{if(y+height>H-24){pdf.addPage();watermark();y=16}}
 // Totals at the right, the grand total on a navy band.
 const list=[['Subtotal',money(itemsTotal(pkg))],...totalRows(draft,pkg).map(r=>[r.label,money(r.amount)])]
 const boxX=M+width*0.48,boxW=width*0.52
 need(list.length*6+20)
 box(boxX,y,boxW,list.length*6+4,grey)
 list.forEach(([label,value],i)=>{text(label,boxX+4,y+6+i*6,{size:9.5});text(value,right-4,y+6+i*6,{size:9.5,align:'right'})})
 y+=list.length*6+6
 box(boxX,y,boxW,11,navy,2)
 text('GRAND TOTAL (INR)',boxX+4,y+7.2,{size:10.5,bold:true,color:'#ffffff'});text(money(totals.total),right-4,y+7.2,{size:12,bold:true,color:'#ffffff',align:'right'})
 y+=16
 if(draft.advance){need(10);text(`Advance ${money(totals.advance)}   |   Balance ${money(totals.due)}`,right,y,{size:9,align:'right'});y+=6}
 for(const line of wordOf(draft,'amountWords','Amount in words: '+amountInWords(totals.total)).split('\n').filter(Boolean).flatMap(x=>wrap(x,width,8.5))){need(5);text(line,M,y,{size:8.5,color:'#5b6378'});y+=4.2}
 y+=3
 // Payment information and terms, side by side.
 const half=(width-6)/2,paying=!!t.bankDetails
 const pay=paying?wrap(t.bankDetails!,half-10,9):[]
 const terms=wordingBlocks(draft,pkg).flatMap(([label,value])=>[[label.toUpperCase(),true] as const,...wrap(value,(paying?half:width)-10,9).map(line=>[line,false] as const)])
 const cards=Math.max(pay.length,terms.length)*4.4+14
 if(pay.length||terms.length){
  // Long terms continue onto further pages instead of running off the card.
  if(cards<H-50)need(cards)
  if(pay.length){box(M,y,half,cards,grey);pdf.setFillColor(navy);pdf.rect(M,y+2,1.4,cards-4,'F');text('PAYMENT INFORMATION',M+5,y+7,{size:10,bold:true,color:navy});pay.forEach((line,i)=>text(line,M+5,y+13+i*4.4,{size:9}))}
  const x=paying?M+half+6:M,w=paying?half:width
  if(terms.length){
   if(cards<H-50){box(x,y,w,cards,grey);pdf.setFillColor(gold);pdf.rect(x+w-1.4,y+2,1.4,cards-4,'F')}
   let at=y+7
   for(const [line,heading] of terms){
    if(at>H-24){pdf.addPage();watermark();at=18}
    text(line,x+5,at,{size:heading?9.5:9,bold:heading,color:heading?navy:'#17242b'});at+=4.4
   }
  }
 }
 // The closing band at the foot of the last page.
 pdf.setFillColor(navy);pdf.rect(0,H-18,W,18,'F')
 text(wordOf(draft,'thanks','Thank you'),M,H-7,{size:18,italic:true,face:'times',color:gold});text(wordOf(draft,'thanksSub','for your business').toUpperCase(),M+38,H-7,{size:9,color:'#ffffff'})
 ;[t.phone,t.email].filter((v):v is string=>!!v).forEach((value,i)=>text(value,right,H-10+i*5,{size:9,color:'#ffffff',align:'right'}))
 pdf.save(input.number+'.pdf')
}

export async function exportDesignPDF(input:ExportDocument,design:DesignKey){
 if(design==='offer')return exportBskPDF(input)
 return design==='prestige'?exportPrestigePDF(input):exportSimplePDF(input)
}
