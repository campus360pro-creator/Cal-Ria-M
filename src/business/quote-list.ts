/**
 * Reads a typed, pasted or photographed item list into quotation lines, without AI, so the same list
 * always gives the same quotation. Understands "qty name rate [amount]", "name qty rate [amount]" and
 * price lists ("name  description  rate"). Boards are priced per square foot and billed by the sheet.
 */
import {uid} from '../crm'
import type {QuoteDraft,QuoteLine} from './contracts'
import {blankLine} from './model'

export type ListLine={name:string;spec:string;quantity:number|null;unit:string;rate:number|null;sheet:[number,number]|null;section?:string}
export type ItemList={customer:string;lines:ListLine[];rateList:boolean}

const BOARD=/ply|hdxmr|hdhmr|hdf\b|mdf|mfc|chip ?board|birch|block ?board|pine|marine|prime|ecore|finger ?joint|hardwood|red core|flexi|veneer|pvc board|alternate/i
const NOT_BOARD=/screw|nail|fevicol|adhesive|tape|gatti|channel|fitting|hinge|edge|handle|lock|\blam(inate)?\b/i
const UNIT=/^(sheets?|nos?\.?|pcs?\.?|pieces?|kgs?|sets?|box(es)?|rolls?|ltrs?|sq\.? ?ft|rft|bags?|pairs?)\s+(of\s+)?/i
const TAIL=/(?:^|\s+|\s*[@=]\s*)(?:(?:rs\.?|₹)\s*)?(\d[\d,]*(?:\.\d+)?)(?:\s*\/-)?$/i
const figure=(text:string)=>Number(text.replace(/,/g,''))
const near=(a:number,b:number)=>Math.abs(a-b)<=Math.max(1,b*0.002)

/** Takes up to `most` numbers off the end of a line. */
function numbersAtEnd(text:string,most:number):[string,number[]]{
 const found:number[]=[]
 let rest=text.trim()
 for(let m=rest.match(TAIL);m&&found.length<most;m=rest.match(TAIL)){
  found.unshift(figure(m[1]))
  rest=rest.slice(0,m.index).trim()
 }
 return [rest.replace(/[\s\-:@=]+$/,''),found]
}

function sheetOf(name:string,rate:number|null):[number,number]|null{
 if(!(BOARD.test(name)||/^\s*\d+(\.\d+)?\s*mm\s*$/i.test(name))||NOT_BOARD.test(name)||rate===null||rate>=1000)return null
 const size=name.match(/\b([4-9])\s*(?:ft)?\s*[*x×]\s*([2-5])\b/i)
 return size?[Number(size[1]),Number(size[2])]:[8,4]
}

function readLine(text:string):ListLine|null{
 const head=text.match(/^(\d+(?:\.\d+)?)\s*(?:x\s|×|-\s)?\s+(?!(?:mm|kg|ltrs?|litres?|ft|inch|no)\b)(.*)$/i)
 let quantity=head?Number(head[1]):null,unit='',body=head?head[2]:text
 const lead=body.match(UNIT)
 if(head&&lead){unit=lead[1];body=body.slice(lead[0].length)}
 const said=!head&&body.match(/\b(\d+(?:\.\d+)?)\s*(sheets?|nos?|pcs?|pieces?|kgs?|sets?|boxes|rolls?|bags?)\b/i)
 if(said){quantity=Number(said[1]);unit=said[2];body=body.replace(said[0],' ')}
 const [rest,nums]=numbersAtEnd(body,quantity===null?3:2)
 let name=rest,rate:number|null=null,sheet:[number,number]|null=null
 /** The amount at the end says how the line is billed: by piece or by the sheet's area. */
 const billed=(q:number,r:number,amount:number)=>{
  if(near(q*r,amount))return true
  const size=([[8,4],[7,4],[6,4],[8,3]] as [number,number][]).find(([l,w])=>near(q*r*l*w,amount))
  if(size)sheet=size
  return !!size
 }
 if(quantity!==null){
  if(nums.length===2&&billed(quantity,nums[0],nums[1]))rate=nums[0]
  else if(nums.length===2){name=`${rest} ${nums[0]}`;rate=nums[1];sheet=sheetOf(name,rate)}
  else{rate=nums[0]??null;sheet=sheetOf(name,rate)}
 }else if(nums.length===3&&billed(nums[0],nums[1],nums[2])){quantity=nums[0];rate=nums[1]}
 else if(nums.length>=2){quantity=nums[nums.length-2];rate=nums[nums.length-1];sheet=sheetOf(name,rate)}
 else if(nums.length===1)rate=nums[0]
 else return null
 const [first,...others]=name.trim().split(/\s{2,}/)
 if(!first||!/[a-z]/i.test(first))return null
 return {name:first,spec:others.join(' '),quantity,unit,rate,sheet}
}

/** Null when the text is a sentence or a brief rather than a list, so that it goes to the assistant. */
export function parseList(input:string):ItemList|null{
 let customer='',seen=0,section=''
 const lines:ListLine[]=[]
 for(const raw of input.split('\n')){
  const text=raw.replace(/\s*[|\t]\s*/g,'   ').replace(/^\s*(?:\d+[.)]\s+|[•*]\s*)/,'').trim()
  if(!text||/^[\d\s,./-]+$/.test(text)||/^(grand\s+)?total\b/i.test(text)||/^(s\.?\s?no|qty|quantity|name|description|item|rate|pricing)\b[^\d]*$/i.test(text))continue
  const to=text.match(/^(?:to|customer|client)\s*[:\-]\s*(.+)$/i)
  if(to){customer=to[1].trim();continue}
  // A heading is printed only when it is typed: "Kitchen:".
  const heading=text.match(/^([a-z][a-z &/-]{1,60}):$/i)
  if(heading){section=heading[1].trim();continue}
  seen++
  const line=readLine(text)
  if(line)lines.push({...line,section})
 }
 const rateList=lines.every(l=>l.quantity===null)
 return lines.length<(rateList?3:2)||lines.length<seen*0.7?null:{customer,lines,rateList}
}

export function applyList(draft:QuoteDraft,list:ItemList,taxSaid:boolean,validUntil:string):QuoteDraft{
 const lines:QuoteLine[]=list.lines.map(l=>({...blankLine(),id:uid(),description:l.name,specification:l.spec,quantity:l.quantity??1,
  unit:l.sheet&&!list.rateList?'sq ft':l.unit,rate:l.rate,section:l.section||undefined,...(l.sheet&&!list.rateList&&{length:l.sheet[0],width:l.sheet[1]}),tax:taxSaid?18:0}))
 return {...draft,title:'',customer:list.customer||draft.customer,requirements:'',terms:'',notes:'',milestones:'',discount:0,categoryDiscount:undefined,
  taxInclusive:false,round:false,advance:0,validUntil,template:{...draft.template,showTax:taxSaid},
  wording:{...draft.wording,list:list.rateList?'1':''},packages:[{...draft.packages[0],warranty:'',lines}]}
}
