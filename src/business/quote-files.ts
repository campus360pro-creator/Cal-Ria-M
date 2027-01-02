import {amountInWords,calculate,lineAmounts} from './quote-pricing'
import {dmy} from '../crm'
import {day} from '../operations-data'
import {designOf,onAccent} from './quote-themes'
import {wordOf} from './quote-wording'
import {exportDesignPDF} from './quote-layout-pdf'
import {footerLines,headerLines,itemsTotal,printedTerms,totalRows,WATERMARK_AT} from './quote-identity'
import type {QuoteDraft,QuotePackage,QuoteTheme} from './contracts'

export interface ExportDocument {draft:QuoteDraft;pkg:QuotePackage;brand:string;number:string}

function content({draft,pkg,brand,number}:ExportDocument){
 const totals=calculate(draft,pkg)
 const currency=new Intl.NumberFormat('en-IN',{minimumFractionDigits:2,maximumFractionDigits:2})
 const money=(value:number)=>'INR '+currency.format(value)
 const discounted=pkg.lines.some(item=>item.discount>0)
 const template=draft.template
 const name=template.businessName||(!template.logoData&&template.logoName)||brand
 return {
  name,title:draft.title||template.header,subtitle:[template.header,number,pkg.name].join(' / '),
  details:[
   ...headerLines(template),
   draft.customer&&wordOf(draft,'preparedFor','Prepared for')+': '+draft.customer,
   draft.customerDetails,
   wordOf(draft,'dateLabel','Date')+': '+dmy(draft.date??day()),
   draft.validUntil&&wordOf(draft,'validThrough','Valid through')+': '+dmy(draft.validUntil),
   draft.property&&[draft.property.projectName,'Unit '+draft.property.unitName,draft.property.area+' '+draft.property.measure,draft.property.configuration].filter(Boolean).join(' / '),
   draft.requirements
  ].filter((value):value is string=>!!value),
  headings:['Description','Quantity','Rate',...(discounted?['Discount']:[]),...(template.showTax?['GST']:[]),'Amount'],
  /** A string is a heading over the items after it. */
  lines:pkg.lines.flatMap((item,index):(string|string[])[]=>{
   const amounts=lineAmounts(item),sized=!!item.length&&!!item.width
   return [...(item.section&&item.section!==pkg.lines[index-1]?.section?[item.section]:[]),[
    [item.description,item.specification,item.hsn&&'HSN '+item.hsn,item.optional?'Optional (not in the total)':''].filter(Boolean).join('\n'),
    sized?`${item.quantity} x ${item.length} x ${item.width}\n= ${Number((item.quantity*item.length!*item.width!).toFixed(3))} ${item.unit}`:item.quantity+' '+item.unit,
    item.rate===null?'':currency.format(item.rate),
    ...(discounted?[item.discount?`${item.discount}%\n-${currency.format(amounts.discount)}`:'-']:[]),
    ...(template.showTax?[item.tax===null?'':item.tax+'%']:[]),
    item.rate===null?'-':currency.format(amounts.amount),
   ]]
  }),
  summary:[
   ['Items total',money(itemsTotal(pkg))],
   ...totalRows(draft,pkg).map(row=>[row.label,(row.amount<0?'- ':'')+money(Math.abs(row.amount))]),
  ],
  total:['Final total',money(totals.total)],
  after:[
   ...(totals.discount?[['You save',money(totals.discount)]]:[]),
   ...(draft.advance?[['Advance',money(totals.advance)],['Balance',money(totals.due)]]:[]),
  ],
  words:amountInWords(totals.total),
  closing:[['Payment schedule',draft.milestones],['Warranty',pkg.warranty],['Terms and conditions',printedTerms(draft)],['Tax and conditions',template.taxConditions],['Exclusive terms',template.exclusiveTerms],['Notes',draft.notes],['Bank details',template.bankDetails]].filter((row):row is [string,string]=>!!row[1]),
  footer:[template.footer,template.signature].filter(Boolean),
  pageFooter:footerLines(template).join('   |   '),
 }
}

/** A PNG of the image, at most `side` pixels wide. Below full opacity it is already pale, so every program shows it the same. */
export async function documentImage(source?:string,opacity=1,side=720){
 if(!source)return null
 try{
  const url=new URL(source,window.location.href)
  if(url.origin!==window.location.origin&&!/^data:image\/(png|jpeg|webp|gif|bmp);base64,/i.test(source))return null
  const image=new Image()
  image.src=url.href
  await image.decode()
  const ratio=Math.min(1,side/image.naturalWidth,side/1.5/image.naturalHeight)
  const canvas=document.createElement('canvas')
  canvas.width=Math.max(1,Math.round(image.naturalWidth*ratio))
  canvas.height=Math.max(1,Math.round(image.naturalHeight*ratio))
  const context=canvas.getContext('2d')
  if(!context)return null
  context.globalAlpha=opacity
  context.drawImage(image,0,0,canvas.width,canvas.height)
  return {data:canvas.toDataURL('image/png'),width:canvas.width,height:canvas.height}
 }catch{return null}
}

const pngBytes=(image:{data:string})=>Uint8Array.from(atob(image.data.split(',')[1]),char=>char.charCodeAt(0))

type Look={band:boolean;centred:boolean;grid:boolean;plain:boolean;filledTotal:boolean}
/** What each on-screen theme (app/quote-themes.css) becomes in a downloaded file. */
const LOOKS:Record<QuoteTheme,Look>={
 // Word keeps each design's colour and heading style; the PDF reproduces the full layout.
 offer:{band:false,centred:true,grid:true,plain:true,filledTotal:false},
 simple:{band:true,centred:true,grid:true,plain:false,filledTotal:false},
 prestige:{band:true,centred:false,grid:false,plain:false,filledTotal:true},
 classic:{band:false,centred:false,grid:false,plain:false,filledTotal:false},
 modern:{band:true,centred:false,grid:false,plain:false,filledTotal:false},
 ledger:{band:false,centred:false,grid:true,plain:false,filledTotal:false},
 elegant:{band:false,centred:true,grid:false,plain:true,filledTotal:false},
 bold:{band:true,centred:false,grid:false,plain:false,filledTotal:true},
 minimal:{band:false,centred:false,grid:false,plain:true,filledTotal:false},
}
const DESIGN_COLOURS:Record<string,string>={prestige:'#0b2d39',offer:'#0070c0'}
const WATERMARK_SIDE=1200
export const watermarkImage=({watermark:w,watermarkData}:QuoteDraft['template'])=>w?documentImage(watermarkData,w.opacity/100,WATERMARK_SIDE):null
const INK='#25283b',LINE='#cdd3e0'

export async function exportPDF(input:ExportDocument){
 const design=designOf(input.draft.template.theme)
 if(design)return exportDesignPDF(input,design)
 const [{jsPDF},{autoTable}]=await Promise.all([import('jspdf'),import('jspdf-autotable')])
 const model=content(input),{template}=input.draft
 const look=LOOKS[template.theme??'classic']??LOOKS.simple,accent=template.theme==='minimal'?INK:template.color,font=template.typeface==='Serif'?'times':'helvetica'
 const pdf=new jsPDF({format:template.paper.toLowerCase(),unit:'mm'})
 const margin=template.margin||16,pageWidth=pdf.internal.pageSize.getWidth(),pageHeight=pdf.internal.pageSize.getHeight(),width=pageWidth-2*margin
 pdf.setFont(font,'normal')
 pdf.setFontSize(8.5)
 const footer=model.pageFooter?pdf.splitTextToSize(model.pageFooter,width) as string[]:[],footerHeight=footer.length?footer.length*4+8:0
 /** Content ends above the page footer. */
 const bottom=Math.max(margin,footerHeight+6)
 const mark=await watermarkImage(template)
 /** The watermark, then the page footer, before anything else is written on a page. */
 function decorate(){
  const text=pdf.getTextColor(),fill=pdf.getFillColor(),size=pdf.getFontSize(),face=pdf.getFont()
  if(mark&&template.watermark){
   const w=pageWidth*template.watermark.scale/100,h=w*mark.height/mark.width
   pdf.addImage(mark.data,'PNG',(pageWidth-w)/2,pageHeight*WATERMARK_AT[template.watermark.position]-h/2,w,h,'watermark','FAST')
  }
  if(footer.length){
   const band=template.footerStyle==='band',top=pageHeight-footerHeight
   pdf.setFillColor(accent)
   if(band)pdf.rect(0,top,pageWidth,footerHeight,'F')
   else pdf.rect(margin,top,width,0.3,'F')
   pdf.setTextColor(band?onAccent(accent):INK)
   pdf.setFont(font,'normal')
   pdf.setFontSize(8.5)
   footer.forEach((line,i)=>pdf.text(line,pageWidth/2,top+7+i*4,{align:'center'}))
  }
  pdf.setTextColor(text);pdf.setFillColor(fill);pdf.setFontSize(size);pdf.setFont(face.fontName,face.fontStyle)
 }
 pdf.internal.events.subscribe('addPage',decorate)
 decorate()
 let y=margin
 pdf.setTextColor(INK)
 function paragraph(value:string,size=10,style:'normal'|'bold'='normal',centred=false){
  pdf.setFont(font,style)
  pdf.setFontSize(size)
  const step=size*0.46
  for(const line of pdf.splitTextToSize(value,width) as string[]){
   if(y+step>pageHeight-bottom){pdf.addPage();y=margin}
   pdf.text(line,centred?pageWidth/2:margin,y,centred?{align:'center'}:undefined)
   y+=step
  }
  y+=2
 }
 const [logo,property]=await Promise.all([documentImage(template.logoData),documentImage(input.draft.property?.image)])
 if(look.band){
  pdf.setFillColor(accent)
  pdf.rect(0,0,pageWidth,34,'F')
  pdf.setTextColor(onAccent(accent))
  y=15
 }else if(!look.centred&&!look.plain){pdf.setFillColor(accent);pdf.rect(margin,y-6,width,1.2,'F')}
 if(logo){
  const logoHeight=Math.min(12,40*logo.height/logo.width),logoWidth=logoHeight*logo.width/logo.height
  const x=look.centred?(pageWidth-logoWidth)/2:look.band||template.logoPosition==='Right'?pageWidth-margin-logoWidth:margin
  pdf.addImage(logo.data,'PNG',x,look.band?11:y,logoWidth,logoHeight)
  if(!look.band)y+=logoHeight+6
 }
 paragraph(model.name,look.band?17:14,'bold',look.centred)
 paragraph(model.subtitle,10,'normal',look.centred)
 if(look.band){pdf.setTextColor(INK);y=44}
 paragraph(model.title,template.theme==='bold'?22:17,'bold',look.centred)
 model.details.forEach(value=>paragraph(value,10,'normal',look.centred))
 if(property){
  const height=Math.min(60,width*property.height/property.width)
  if(y+height>pageHeight-bottom){pdf.addPage();y=margin}
  pdf.addImage(property.data,'PNG',margin,y,height*property.width/property.height,height)
  y+=height+5
 }
 const last=model.headings.length-1
 autoTable(pdf,{
  head:[model.headings],startY:y,margin:{top:margin,left:margin,right:margin,bottom},showHead:'everyPage',theme:look.grid?'grid':'plain',
  body:model.lines.map(row=>typeof row==='string'?[{content:row,colSpan:model.headings.length,styles:{fontStyle:'bold' as const,textColor:look.plain?INK:accent}}]:row),
  styles:{font,overflow:'linebreak',fontSize:9,textColor:INK,lineColor:LINE,lineWidth:look.grid?0.2:{bottom:0.1}},
  headStyles:look.plain?{textColor:INK,lineColor:INK,lineWidth:{bottom:0.4}}:{fillColor:accent,textColor:onAccent(accent)},
  columnStyles:{0:{cellWidth:width*0.36},[last]:{halign:'right'}},
  didParseCell:cell=>{if(cell.section==='head'&&cell.column.index===last)cell.cell.styles.halign='right'},
 })
 const tableEnd=()=>(pdf as typeof pdf&{lastAutoTable:{finalY:number}}).lastAutoTable.finalY
 autoTable(pdf,{
  startY:tableEnd()+4,margin:{top:margin,left:margin,right:margin+width*0.45,bottom},theme:look.grid?'grid':'plain',pageBreak:'avoid',
  body:[...model.summary,model.total,...model.after],
  styles:{font,fontSize:9.5,textColor:INK,lineColor:LINE,cellPadding:1.6},columnStyles:{1:{halign:'right'}},
  didParseCell:cell=>{
   if(cell.row.index!==model.summary.length)return
   Object.assign(cell.cell.styles,{fontStyle:'bold',fontSize:11.5,...(look.filledTotal?{fillColor:accent,textColor:onAccent(accent)}:{lineColor:INK,lineWidth:{top:0.4}})})
  },
 })
 y=tableEnd()+8
 paragraph('Amount in words: '+model.words)
 for(const [title,text] of model.closing){paragraph(title,10.5,'bold');paragraph(text,9.5)}
 y+=3
 model.footer.forEach(value=>paragraph(value,9.5,'normal',look.centred))
 pdf.save(input.number+'.pdf')
}

export async function exportWord(input:ExportDocument){
 const {Document,Packer,Paragraph,TextRun,Table,TableCell,TableRow,WidthType,HeadingLevel,ImageRun,AlignmentType,BorderStyle,ShadingType,Header,Footer,HorizontalPositionRelativeFrom,HorizontalPositionAlign,VerticalPositionRelativeFrom}=await import('docx')
 const model=content(input),{template}=input.draft
 const look=LOOKS[template.theme??'classic']??LOOKS.simple,accent=template.theme==='minimal'?INK:DESIGN_COLOURS[designOf(template.theme)??'']??template.color
 const hex=(color:string)=>color.slice(1)
 type Align=(typeof AlignmentType)[keyof typeof AlignmentType]
 const align:Align=look.centred?AlignmentType.CENTER:AlignmentType.LEFT
 const paragraph=(text:string,bold=false,alignment:Align=AlignmentType.LEFT)=>new Paragraph({alignment,children:text.split('\n').map((line,i)=>new TextRun({text:line,bold,break:i?1:0})),spacing:{after:100}})
 const none={style:BorderStyle.NONE,size:0,color:'auto'},line={style:BorderStyle.SINGLE,size:4,color:hex(LINE)}
 const borders=look.grid?{top:line,bottom:line,left:line,right:line}:{top:none,bottom:line,left:none,right:none}
 /** One table cell; `fill` paints it in the accent colour with readable text. */
 const cell=(text:string,options:{bold?:boolean;fill?:boolean;right?:boolean;span?:number;color?:string}={})=>new TableCell({
  borders,columnSpan:options.span,shading:options.fill?{type:ShadingType.CLEAR,fill:hex(accent),color:'auto'}:undefined,margins:{top:60,bottom:60,left:90,right:90},
  children:text.split('\n').map(value=>new Paragraph({alignment:options.right?AlignmentType.RIGHT:AlignmentType.LEFT,children:[new TextRun({text:value,bold:options.bold,size:19,color:hex(options.fill?onAccent(accent):options.color??INK)})]})),
 })
 const last=model.headings.length-1
 const items=new Table({width:{size:100,type:WidthType.PERCENTAGE},rows:[
  new TableRow({tableHeader:true,children:model.headings.map((text,i)=>cell(text,{bold:true,fill:!look.plain,right:i===last}))}),
  ...model.lines.map(row=>new TableRow({cantSplit:true,children:typeof row==='string'?[cell(row,{bold:true,span:model.headings.length,color:look.plain?INK:accent})]:row.map((text,i)=>cell(text,{right:i===last}))})),
 ]})
 const totals=new Table({width:{size:55,type:WidthType.PERCENTAGE},alignment:AlignmentType.LEFT,rows:[...model.summary,model.total,...model.after].map((row,i)=>{
  const total=i===model.summary.length
  return new TableRow({cantSplit:true,children:row.map((text,j)=>cell(text,{bold:total,fill:total&&look.filledTotal,right:j===1}))})
 })})
 const [logo,property]=await Promise.all([documentImage(template.logoData),documentImage(input.draft.property?.image)])
 function imageParagraph(image:NonNullable<typeof logo>,maxWidth:number,maxHeight:number,alignment:Align=AlignmentType.LEFT){
  const ratio=Math.min(1,maxWidth/image.width,maxHeight/image.height)
  return new Paragraph({alignment,children:[new ImageRun({
   type:'png',data:pngBytes(image),
   transformation:{width:Math.round(image.width*ratio),height:Math.round(image.height*ratio)}
  })]})
 }
 const margin=Math.round((template.margin||16)*1440/25.4)
 const page=template.paper==='Letter'?{width:12240,height:15840}:{width:11906,height:16838}
 const mark=await watermarkImage(template)
 function watermark(image:NonNullable<typeof mark>,w:NonNullable<typeof template.watermark>){
  // Pixels are 1/96 inch, page sizes 1/1440, offsets 1/914400.
  const width=Math.round(page.width/15*w.scale/100),height=Math.round(width*image.height/image.width)
  return new ImageRun({type:'png',data:pngBytes(image),transformation:{width,height},altText:{name:'Watermark',title:'Watermark',description:'Watermark'},floating:{
   behindDocument:true,horizontalPosition:{relative:HorizontalPositionRelativeFrom.PAGE,align:HorizontalPositionAlign.CENTER},
   verticalPosition:{relative:VerticalPositionRelativeFrom.PAGE,offset:Math.round(page.height*635*WATERMARK_AT[w.position]-height*9525/2)}}})
 }
 const band=template.footerStyle==='band'
 const footerText=new Paragraph({alignment:AlignmentType.CENTER,spacing:{before:120,after:120},children:[new TextRun({text:model.pageFooter,size:17,color:hex(band?onAccent(accent):INK)})]})
 const footerCell=new TableCell({verticalAlign:'center',shading:band?{type:ShadingType.CLEAR,fill:hex(accent),color:'auto'}:undefined,borders:{top:band?none:{style:BorderStyle.SINGLE,size:6,color:hex(accent)},bottom:none,left:none,right:none},margins:{left:margin,right:margin},children:[footerText]})
 const footerTable=new Table({width:{size:band?page.width:page.width-2*margin,type:WidthType.DXA},columnWidths:[band?page.width:page.width-2*margin],indent:band?{size:-margin,type:WidthType.DXA}:undefined,rows:[new TableRow({children:[footerCell]})]})
 const doc=new Document({
  styles:{default:{document:{run:{font:template.typeface==='Serif'?'Times New Roman':'Arial',size:22}}}},
  sections:[{properties:{page:{size:page,margin:{top:margin,bottom:margin,left:margin,right:margin,footer:band?0:300}}},
   headers:mark&&template.watermark?{default:new Header({children:[new Paragraph({children:[watermark(mark,template.watermark)]})]})}:undefined,
   footers:model.pageFooter?{default:new Footer({children:[footerTable]})}:undefined,children:[
   ...(logo?[imageParagraph(logo,120,42,look.centred?AlignmentType.CENTER:template.logoPosition==='Right'?AlignmentType.RIGHT:AlignmentType.LEFT)]:[]),
   ...(look.band?[new Table({width:{size:100,type:WidthType.PERCENTAGE},rows:[new TableRow({children:[cell(model.name+'\n'+model.subtitle,{bold:true,fill:true})]})]})]:[paragraph(model.name,true,align),paragraph(model.subtitle,false,align)]),
   new Paragraph({alignment:align,heading:HeadingLevel.TITLE,children:[new TextRun(model.title)]}),
   ...model.details.map(text=>paragraph(text,false,align)),...(property?[imageParagraph(property,420,180)]:[]),
   items,paragraph(''),totals,paragraph('Amount in words: '+model.words),
   ...model.closing.flatMap(([title,text])=>[paragraph(title,true),paragraph(text)]),...model.footer.map(text=>paragraph(text,false,align))
  ]}]
 })
 const url=URL.createObjectURL(await Packer.toBlob(doc))
 const link=document.createElement('a')
 link.href=url
 link.download=input.number+'.docx'
 link.click()
 window.setTimeout(()=>URL.revokeObjectURL(url),10000)
}
