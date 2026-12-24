import {documentImage,type ExportDocument} from './quote-files'
import {itemsTotal,totalRows,wordingBlocks} from './quote-identity'
import {calculate,lineAmounts} from './quote-pricing'
import {zip} from './quote-zip'

/** The quotation as an Excel workbook: business name and logo, then the same tables as the Simple theme. */
type Cell=string|number|null
/** Indexes into cellXfs below. */
const TITLE=1,HEAD=2,TEXT=3,MONEY=4,SHADE=5,SHADE_MONEY=6,BOLD=7,BOLD_MONEY=8

const escape=(value:string)=>value.replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f]/g,'').replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;').replace(/"/g,'&quot;')
const column=(index:number)=>String.fromCharCode(65+index)
const argb=(color:string,share:number)=>'FF'+[1,3,5].map(i=>Math.round(255-(255-parseInt(color.slice(i,i+2),16))*share).toString(16).padStart(2,'0')).join('').toUpperCase()
const XML='<?xml version="1.0" encoding="UTF-8" standalone="yes"?>'
const MAIN='http://schemas.openxmlformats.org/spreadsheetml/2006/main',REL='http://schemas.openxmlformats.org/officeDocument/2006/relationships',PACKAGE='http://schemas.openxmlformats.org/package/2006/relationships'
const relationships=(items:[string,string][])=>`${XML}<Relationships xmlns="${PACKAGE}">${items.map(([type,target],i)=>`<Relationship Id="rId${i+1}" Type="${REL}/${type}" Target="${target}"/>`).join('')}</Relationships>`

function styles(color:string){
 const fill=(share:number)=>`<fill><patternFill patternType="solid"><fgColor rgb="${argb(color,share)}"/></patternFill></fill>`
 const xf=(font:number,fillId:number,numFmt:number,align:string,border=1)=>`<xf numFmtId="${numFmt}" fontId="${font}" fillId="${fillId}" borderId="${border}" xfId="0" applyAlignment="1"><alignment horizontal="${align}" vertical="center" wrapText="1"/></xf>`
 const side=(name:string)=>`<${name} style="thin"/>`
 return `${XML}<styleSheet xmlns="${MAIN}"><numFmts count="1"><numFmt numFmtId="164" formatCode="#,##,##0.00"/></numFmts>`+
  '<fonts count="3"><font><sz val="11"/><name val="Calibri"/></font><font><b/><sz val="16"/><name val="Calibri"/></font><font><b/><sz val="11"/><name val="Calibri"/></font></fonts>'+
  `<fills count="5"><fill><patternFill patternType="none"/></fill><fill><patternFill patternType="gray125"/></fill>${fill(0.24)}${fill(0.34)}${fill(0.1)}</fills>`+
  `<borders count="2"><border/><border>${side('left')}${side('right')}${side('top')}${side('bottom')}</border></borders>`+
  '<cellStyleXfs count="1"><xf/></cellStyleXfs><cellXfs count="9"><xf/>'+
  xf(1,2,0,'center')+xf(2,3,0,'center')+xf(0,0,0,'center')+xf(0,0,164,'right')+xf(0,4,0,'center')+xf(0,4,164,'right')+xf(2,0,0,'left')+xf(2,0,164,'right')+
  '</cellXfs></styleSheet>'
}

/** The rows of the sheet, and which of them are one cell across the whole width. */
function sheetRows({draft,pkg,brand,number}:ExportDocument){
 const t=draft.template,totals=calculate(draft,pkg)
 const discounted=pkg.lines.some(l=>l.discount>0)
 const headings=['Name','Description','Qty','Unit',...(t.showTax?['GST %']:[]),'Price',...(discounted?['Discount %']:[]),'Amount']
 const width=headings.length,rows:{cells:Cell[];style:number[];wide?:boolean;height?:number}[]=[]
 const add=(cells:Cell[],style:number|number[],extra:{wide?:boolean;height?:number}={})=>rows.push({cells,style:Array.isArray(style)?style:cells.map(()=>style),...extra})
 const wide=(value:string,style:number,height?:number)=>add([value,...Array<Cell>(width-1).fill(null)],style,{wide:true,height})
 wide(t.businessName||t.logoName||brand,TITLE,48)
 if(t.businessContact||t.phone)wide([t.businessContact,t.phone].filter(Boolean).join('    '),HEAD)
 wide(`${t.header} ${number} · ${new Intl.DateTimeFormat('en-IN',{dateStyle:'medium'}).format(new Date())}${draft.customer?' · '+draft.customer:''}`,TEXT)
 add(headings,HEAD)
 let shaded=false
 pkg.lines.forEach((l,i)=>{
  if(l.section&&l.section!==pkg.lines[i-1]?.section)wide(l.section,HEAD)
  shaded=!shaded
  const text=shaded?SHADE:TEXT,money=shaded?SHADE_MONEY:MONEY
  const counted=l.length&&l.width?l.quantity*l.length*l.width:l.quantity
  const cells:Cell[]=[l.description+(l.optional?' (optional, not in the total)':''),l.specification,Number(counted.toFixed(3)),l.unit,...(t.showTax?[l.tax??'To confirm']:[]),l.rate??'To confirm',...(discounted?[l.discount]:[]),l.rate===null?'':lineAmounts(l).amount]
  add(cells,cells.map((_,c)=>c===width-1||headings[c]==='Price'?money:text))
 })
 const total=(label:string,value:number)=>add([label,...Array<Cell>(width-2).fill(null),value],[...Array<number>(width-1).fill(BOLD),BOLD_MONEY],{wide:true})
 if(!draft.wording?.list){
  total('Total',itemsTotal(pkg))
  for(const row of totalRows(draft,pkg))total(row.label,row.amount)
  total('Final total',totals.total)
 }
 // The Simple theme is the tables alone; the other themes carry their wording too.
 for(const [label,value] of [...wordingBlocks(draft,pkg),...(t.bankDetails?[['Bank details',t.bankDetails] as [string,string]]:[])]){
  wide(label,BOLD)
  wide(value,0,Math.min(200,15*Math.max(value.split('\n').length,Math.ceil(value.length/90))))
 }
 return {rows,width,headings}
}

export async function exportExcel(input:ExportDocument){
 const {rows,width,headings}=sheetRows(input),t=input.draft.template
 const logo=await documentImage(t.logoData)
 const merges:string[]=[]
 const data=rows.map((row,r)=>{
  // A total's label runs over every column but the last; other wide rows run over all of them.
  if(row.wide)merges.push(`A${r+1}:${column(typeof row.cells[width-1]==='number'?width-2:width-1)}${r+1}`)
  const cells=row.cells.map((value,c)=>{
   const at=`${column(c)}${r+1}`,style=`r="${at}" s="${row.style[c]??0}"`
   if(value===null||value==='')return `<c ${style}/>`
   return typeof value==='number'?`<c ${style}><v>${value}</v></c>`:`<c ${style} t="inlineStr"><is><t xml:space="preserve">${escape(value)}</t></is></c>`
  }).join('')
  return `<row r="${r+1}"${row.height?` ht="${row.height}" customHeight="1"`:''}>${cells}</row>`
 }).join('')
 const widths=headings.map(h=>({Name:32,Description:36,Amount:16,Price:14} as Record<string,number>)[h]??11)
 const sheet=`${XML}<worksheet xmlns="${MAIN}" xmlns:r="${REL}"><sheetPr><pageSetUpPr fitToPage="1"/></sheetPr><cols>${widths.map((w,i)=>`<col min="${i+1}" max="${i+1}" width="${w}" customWidth="1"/>`).join('')}</cols><sheetData>${data}</sheetData><mergeCells count="${merges.length}">${merges.map(ref=>`<mergeCell ref="${ref}"/>`).join('')}</mergeCells><pageMargins left="0.4" right="0.4" top="0.5" bottom="0.5" header="0.2" footer="0.2"/><pageSetup paperSize="${t.paper==='Letter'?1:9}" orientation="portrait" fitToWidth="1" fitToHeight="0"/>${logo?'<drawing r:id="rId1"/>':''}</worksheet>`
 const type=(part:string,kind:string)=>`<Override PartName="/${part}" ContentType="application/vnd.openxmlformats-officedocument.${kind}+xml"/>`
 const files:Record<string,string|Uint8Array>={
  '[Content_Types].xml':`${XML}<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Default Extension="png" ContentType="image/png"/>${type('xl/workbook.xml','spreadsheetml.sheet.main')}${type('xl/worksheets/sheet1.xml','spreadsheetml.worksheet')}${type('xl/styles.xml','spreadsheetml.styles')}${logo?type('xl/drawings/drawing1.xml','drawing'):''}</Types>`,
  '_rels/.rels':relationships([['officeDocument','xl/workbook.xml']]),
  'xl/workbook.xml':`${XML}<workbook xmlns="${MAIN}" xmlns:r="${REL}"><sheets><sheet name="Quotation" sheetId="1" r:id="rId1"/></sheets></workbook>`,
  'xl/_rels/workbook.xml.rels':relationships([['worksheet','worksheets/sheet1.xml'],['styles','styles.xml']]),
  'xl/styles.xml':styles(t.color),
  'xl/worksheets/sheet1.xml':sheet,
 }
 if(logo){
  // Sizes in the drawing are in EMU: 9525 to a pixel. The logo sits in the title row.
  const ratio=Math.min(120/logo.width,56/logo.height),cx=Math.round(logo.width*ratio*9525),cy=Math.round(logo.height*ratio*9525)
  files['xl/worksheets/_rels/sheet1.xml.rels']=relationships([['drawing','../drawings/drawing1.xml']])
  files['xl/drawings/_rels/drawing1.xml.rels']=relationships([['image','../media/logo.png']])
  files['xl/drawings/drawing1.xml']=`${XML}<xdr:wsDr xmlns:xdr="http://schemas.openxmlformats.org/drawingml/2006/spreadsheetDrawing" xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main" xmlns:r="${REL}"><xdr:oneCellAnchor><xdr:from><xdr:col>0</xdr:col><xdr:colOff>57150</xdr:colOff><xdr:row>0</xdr:row><xdr:rowOff>38100</xdr:rowOff></xdr:from><xdr:ext cx="${cx}" cy="${cy}"/><xdr:pic><xdr:nvPicPr><xdr:cNvPr id="1" name="Logo"/><xdr:cNvPicPr/></xdr:nvPicPr><xdr:blipFill><a:blip r:embed="rId1"/><a:stretch><a:fillRect/></a:stretch></xdr:blipFill><xdr:spPr><a:prstGeom prst="rect"><a:avLst/></a:prstGeom></xdr:spPr></xdr:pic><xdr:clientData/></xdr:oneCellAnchor></xdr:wsDr>`
  files['xl/media/logo.png']=Uint8Array.from(atob(logo.data.split(',')[1]),char=>char.charCodeAt(0))
 }
 const url=URL.createObjectURL(new Blob([zip(files)],{type:'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'}))
 const link=document.createElement('a')
 link.href=url
 link.download=input.number+'.xlsx'
 link.click()
 window.setTimeout(()=>URL.revokeObjectURL(url),10000)
}
