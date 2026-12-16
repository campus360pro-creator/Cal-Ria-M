'use client'
import {useEffect,useState} from 'react'
import {Dropdown,DropdownTrigger,DropdownPopover,DropdownItem} from '@/components/base/dropdown/dropdown'
import {Button} from '@/components/base/buttons/button'
import {RiDownloadLine,RiPrinterLine} from '@remixicon/react'
import type {QuoteDraft,QuotePackage} from './contracts'
import {amountInWords,calculate} from './quote-pricing'

interface ExportDocument {draft:QuoteDraft;pkg:QuotePackage;brand:string;number:string}

function content({draft,pkg,brand,number}:ExportDocument){
 const totals=calculate(draft,pkg)
 const currency=new Intl.NumberFormat('en-IN',{minimumFractionDigits:2,maximumFractionDigits:2})
 const money=(value:number)=>'INR '+currency.format(value)
 const template=draft.template
 const name=template.businessName||(!template.logoData&&template.logoName)||brand
 return {
  name,title:draft.title||template.header,subtitle:[template.header,number,pkg.name].join(' / '),
  details:[
   template.businessContact,
   'Prepared for: '+draft.customer,
   'Valid through: '+draft.validUntil,
   draft.property&&[draft.property.projectName,'Unit '+draft.property.unitName,draft.property.area+' '+draft.property.measure,draft.property.configuration].filter(Boolean).join(' / '),
   draft.requirements
  ].filter((value):value is string=>!!value),
  headings:['Description','Quantity','Rate','Discount',...(template.showTax?['Tax']:[])],
  lines:pkg.lines.map(item=>[
   [item.description,item.specification,item.optional?'Optional (excluded)':''].filter(Boolean).join('\n'),
   item.quantity+' '+item.unit,item.rate===null?'Confirm rate':money(item.rate),item.discount+'%',
   ...(template.showTax?[item.tax===null?'Confirm tax':item.tax+'%']:[])
  ]),
  summary:[
   'Subtotal: '+money(totals.subtotal),
   'Discount: '+money(totals.discount),
   'Tax: '+money(totals.tax),
   ...(totals.rounding?['Rounding: '+money(totals.rounding)]:[]),
   'Total: '+money(totals.total),
   amountInWords(totals.total),
   ...(draft.advance?['Advance: '+money(totals.advance),'Balance: '+money(totals.due)]:[])
  ],
  closing:[draft.milestones,pkg.warranty,draft.terms,draft.notes,template.footer,template.signature].filter(Boolean),
 }
}

async function documentImage(source?:string){
 if(!source)return null
 try{
  const url=new URL(source,window.location.href)
  if(url.origin!==window.location.origin&&!/^data:image\/(png|jpeg|webp|gif|bmp);base64,/i.test(source))return null
  const image=new Image()
  image.src=url.href
  await image.decode()
  const ratio=Math.min(1,720/image.naturalWidth,480/image.naturalHeight)
  const canvas=document.createElement('canvas')
  canvas.width=Math.max(1,Math.round(image.naturalWidth*ratio))
  canvas.height=Math.max(1,Math.round(image.naturalHeight*ratio))
  const context=canvas.getContext('2d')
  if(!context)return null
  context.drawImage(image,0,0,canvas.width,canvas.height)
  return {data:canvas.toDataURL('image/png'),width:canvas.width,height:canvas.height}
 }catch{return null}
}

const preload=()=>{void import('jspdf');void import('jspdf-autotable');void import('docx')}

async function exportPDF(input:ExportDocument){
 const [{jsPDF},{autoTable}]=await Promise.all([import('jspdf'),import('jspdf-autotable')])
 const model=content(input)
 const {template}=input.draft
 const pdf=new jsPDF({format:template.paper.toLowerCase(),unit:'mm'})
 const margin=template.margin||16
 let y=margin
 const width=pdf.internal.pageSize.getWidth()-2*margin
 function paragraph(value:string,size=10){
  pdf.setFontSize(size)
  const step=size*0.46
  for(const line of pdf.splitTextToSize(value,width) as string[]){
   if(y+step>pdf.internal.pageSize.getHeight()-margin){pdf.addPage();y=margin}
   pdf.text(line,margin,y)
   y+=step
  }
  y+=2
 }
 const [logo,property]=await Promise.all([documentImage(template.logoData),documentImage(input.draft.property?.image)])
 if(logo){
  const logoHeight=Math.min(12,40*logo.height/logo.width),logoWidth=logoHeight*logo.width/logo.height
  pdf.addImage(logo.data,'PNG',template.logoPosition==='Right'?pdf.internal.pageSize.getWidth()-margin-logoWidth:margin,y,logoWidth,logoHeight)
  y+=logoHeight+5
 }
 paragraph(model.name,14)
 paragraph(model.title,18)
 paragraph(model.subtitle)
 model.details.forEach(value=>paragraph(value))
 if(property){
  const height=Math.min(60,width*property.height/property.width)
  if(y+height>pdf.internal.pageSize.getHeight()-margin){pdf.addPage();y=margin}
  pdf.addImage(property.data,'PNG',margin,y,height*property.width/property.height,height)
  y+=height+5
 }
 autoTable(pdf,{
  head:[model.headings],body:model.lines,startY:y,margin,showHead:'everyPage',
  styles:{font:template.typeface==='Serif'?'times':'helvetica',overflow:'linebreak',fontSize:9},
  headStyles:{fillColor:template.color},
 })
 y=((pdf as typeof pdf&{lastAutoTable:{finalY:number}}).lastAutoTable.finalY)+8
 model.summary.forEach(value=>paragraph(value))
 model.closing.forEach(value=>paragraph(value))
 pdf.save(input.number+'.pdf')
}

async function exportWord(input:ExportDocument){
 const {Document,Packer,Paragraph,TextRun,Table,TableCell,TableRow,WidthType,HeadingLevel,ImageRun,AlignmentType}=await import('docx')
 const model=content(input)
 const {template}=input.draft
 const paragraph=(text:string)=>new Paragraph({children:[new TextRun(text)],spacing:{after:100}})
 const heading=(text:string)=>new Paragraph({text,heading:HeadingLevel.TITLE})
 const row=(values:string[],tableHeader=false)=>new TableRow({tableHeader,children:values.map(text=>new TableCell({
  children:text.split('\n').map(value=>new Paragraph({children:[new TextRun({text:value,bold:tableHeader})]})),
 }))})
 const [logo,property]=await Promise.all([documentImage(template.logoData),documentImage(input.draft.property?.image)])
 function imageParagraph(image:NonNullable<typeof logo>,maxWidth:number,maxHeight:number,right=false){
  const ratio=Math.min(1,maxWidth/image.width,maxHeight/image.height)
  return new Paragraph({alignment:right?AlignmentType.RIGHT:AlignmentType.LEFT,children:[new ImageRun({
   type:'png',data:Uint8Array.from(atob(image.data.split(',')[1]),char=>char.charCodeAt(0)),
   transformation:{width:Math.round(image.width*ratio),height:Math.round(image.height*ratio)}
  })]})
 }
 const margin=Math.round((template.margin||16)*1440/25.4)
 const doc=new Document({
  styles:{default:{document:{run:{font:template.typeface==='Serif'?'Times New Roman':'Arial',size:22}}}},
  sections:[{properties:{page:{size:template.paper==='Letter'?{width:12240,height:15840}:{width:11906,height:16838},margin:{top:margin,bottom:margin,left:margin,right:margin}}},children:[
   ...(logo?[imageParagraph(logo,120,42,template.logoPosition==='Right')]:[]),paragraph(model.name),heading(model.title),paragraph(model.subtitle),
   ...model.details.map(paragraph),...(property?[imageParagraph(property,420,180)]:[]),new Table({width:{size:100,type:WidthType.PERCENTAGE},rows:[row(model.headings,true),...model.lines.map(values=>row(values))]}),
   ...model.summary.map(paragraph),...model.closing.map(paragraph)
  ]}]
 })
 const url=URL.createObjectURL(await Packer.toBlob(doc))
 const link=document.createElement('a')
 link.href=url
 link.download=input.number+'.docx'
 link.click()
 window.setTimeout(()=>URL.revokeObjectURL(url),10000)
}

export function QuoteExport({menu=false,...input}:ExportDocument&{menu?:boolean}){
 const [busy,setBusy]=useState(false),[error,setError]=useState(''),[open,setOpen]=useState(false)
 useEffect(()=>{const id=window.setTimeout(preload,1500);return ()=>window.clearTimeout(id)},[])
 async function download(build:(value:ExportDocument)=>Promise<void>){
  setBusy(true);setError('')
  try{await build(input)}catch{setError('The export could not be created. Try again or use Print.')}
  finally{setBusy(false)}
 }
 if(menu)return <div>
  <Dropdown isOpen={open} onOpenChange={setOpen}><DropdownTrigger className="button" isDisabled={busy}><RiDownloadLine size={16} aria-hidden/> Download</DropdownTrigger><DropdownPopover aria-label="Download quotation" variant="compact">
   <DropdownItem onSelect={()=>{setOpen(false);void download(exportPDF)}}>PDF</DropdownItem>
   <DropdownItem onSelect={()=>{setOpen(false);void download(exportWord)}}>Word (.docx)</DropdownItem>
   <DropdownItem onSelect={()=>{setOpen(false);window.print()}}>Print</DropdownItem>
  </DropdownPopover></Dropdown>
  {error&&<p role="alert" className="text-body-2-regular text-text-error-primary">{error}</p>}
 </div>
 return <div className="flex flex-wrap gap-2" aria-label="Document exports">
  <Button variant="secondary" leadingIcon={RiDownloadLine} disabled={busy} onClick={()=>void download(exportPDF)}>PDF</Button>
  <Button variant="secondary" leadingIcon={RiDownloadLine} disabled={busy} onClick={()=>void download(exportWord)}>Word (.docx)</Button>
  <Button variant="secondary" leadingIcon={RiPrinterLine} onClick={()=>window.print()}>Print</Button>
  {error&&<p role="alert" className="text-body-2-regular text-text-error-primary">{error}</p>}
 </div>
}
