import {expect,test} from '@playwright/test'
import {parseList,priceLine} from '../src/business/quote-list'
import type {UsablePrice} from '../src/api/quotations'

const rows=(text:string)=>parseList(text)!.lines.map(l=>[l.name,l.quantity,l.unit])

// What the reader returned for a real handwritten list, with only its wrong digits corrected.
const HANDWRITTEN=`- off
16 mm Plywood = 70 No
12 mm Plywood = 32 No
18 mm Pine Black Board = 15 No
In Side Laminato = 150 No
Fevicol Maxine = 150 Kg
ABRO Tap = 30 Bandlo
Hitex = 12 Kg
PVC Gutti 35x10 = 10 No
Cutoff Blade 4" = 10 No
Glander Paper 36 No = 5 Bandlo
Joint Pin 1/2" = 1 Kg
AiroLite Normal = 1/2 Kg
PTA Scroup -
75 x 5 = 4 Box
75 x 4 = 1 Box
60 x 5 = 1 Box
60 x 4 = 2 Box
50 x 4 = 1 Box
40 x 4 = 2 Box
30 x 4 = 1 Box
16 x 4 = 2 Box
Hills
2" 14 No = 2 Kg
1 1/2" 14 No = 5 Kg
1 1/4" 14 No = 5 Kg
1" 14 No = 2 Kg
1" 17 No = 1 Kg (H+L)
3/4" 19 No = 1 Kg (H+L)`

test('a handwritten "name = quantity unit" list keeps every item, size and quantity',()=>{
 expect(rows(HANDWRITTEN)).toEqual([
  ['16 mm Plywood',70,'No'],['12 mm Plywood',32,'No'],['18 mm Pine Black Board',15,'No'],['In Side Laminato',150,'No'],['Fevicol Maxine',150,'Kg'],
  ['ABRO Tap',30,'bundle'],['Hitex',12,'Kg'],['PVC Gutti 35x10',10,'No'],['Cutoff Blade 4"',10,'No'],['Glander Paper 36 No',5,'bundle'],['Joint Pin 1/2"',1,'Kg'],['AiroLite Normal',0.5,'Kg'],
  ['PTA Scroup 75 x 5',4,'Box'],['PTA Scroup 75 x 4',1,'Box'],['PTA Scroup 60 x 5',1,'Box'],['PTA Scroup 60 x 4',2,'Box'],['PTA Scroup 50 x 4',1,'Box'],['PTA Scroup 40 x 4',2,'Box'],['PTA Scroup 30 x 4',1,'Box'],['PTA Scroup 16 x 4',2,'Box'],
  ['Hills 2" 14 No',2,'Kg'],['Hills 1 1/2" 14 No',5,'Kg'],['Hills 1 1/4" 14 No',5,'Kg'],['Hills 1" 14 No',2,'Kg'],['Hills 1" 17 No (H+L)',1,'Kg'],['Hills 3/4" 19 No (H+L)',1,'Kg'],
 ])
})

test('a note with rates and amounts bills boards by the sheet',()=>{
 const {lines}=parseList('13 16mm MFC Board @66 27456\n2 4mm HDXMR @ 19 1216\n6 9mm MFC Board@44 8448\n7 05SM Laminate @1580 11060\n2 04SM Laminate @ 1580 3160\n2 07SM Laminate @ 1580 3160\n54500')!
 expect(lines.map(l=>[l.quantity,l.name,l.rate,l.sheet])).toEqual([[13,'16mm MFC Board',66,[8,4]],[2,'4mm HDXMR',19,[8,4]],[6,'9mm MFC Board',44,[8,4]],[7,'05SM Laminate',1580,null],[2,'04SM Laminate',1580,null],[2,'07SM Laminate',1580,null]])
 expect(lines.reduce((sum,l)=>sum+l.quantity!*l.rate!*(l.sheet?32:1),0)).toBe(54500)
})

test('a rate that does not agree with the written amount is left for the member',()=>{
 const {lines}=parseList('13 16mm MFC Board @66 27456\n2 4mm HDXMR @19 1216\n6 9mm MFC Board @144 8448')!
 expect(lines[2]).toMatchObject({name:'9mm MFC Board',quantity:6,rate:null,unread:true})
})

test('typed lists read as before, and "=" before money is still a price',()=>{
 expect(rows('70 18MM PLY 72\n32 12MM PLY 56')).toEqual([['18MM PLY',70,''],['12MM PLY',32,'']])
 expect(parseList('18mm ply = 72\n12mm ply = 56\n9mm ply = 44')).toMatchObject({rateList:true,lines:[{rate:72},{rate:56},{rate:44}]})
 expect(parseList('Kitchen:\n2 Hinges 90\n4 Handles 120')!.lines.map(l=>[l.section,l.name])).toEqual([['Kitchen','Hinges'],['Kitchen','Handles']])
 expect(parseList('Interior work for a 3 BHK flat\nThe customer wants a modular kitchen by March')).toBeNull()
})

test('a line that cannot be read stays on the quotation, without a quantity or rate',()=>{
 const {lines}=parseList('16 mm Plywood = 70 No\n12 mm Plywood = 32 No\nFevicol = 5 Kg\nHettich 110 deg soft close')!
 expect(lines.at(-1)).toMatchObject({name:'Hettich 110 deg soft close',quantity:0,rate:null,unread:true})
})

const price=(title:string,rupees:number,unit='no',size:Partial<UsablePrice>={})=>({title,ratePaise:rupees*100,unit,length:null,width:null,...size}) as UsablePrice
const priced=(text:string,found:UsablePrice[])=>{const [line]=parseList(text+'\n2 Other 5')!.lines;return [priceLine(line,found),line.rate,line.sheet]}
test('a price is used only for the same product and size',()=>{
 const nails=[price('Nails 1 1/4" 14 No',190),price('Nails 1" 14 No',200)]
 expect(priced('Nails 1" 14 No = 2 Kg',nails)).toEqual([true,200,null])
 expect(priced('Nails 3" 14 No = 2 Kg',nails)).toEqual([false,null,null])
 expect(priced('AiroLite Normal = 1/2 Kg',[price('12 mm Plywood',1792)])).toEqual([false,null,null])
 expect(priced('In Side Laminato = 150 No',[price('Inside Laminate',465)])).toEqual([true,465,null])
})
test('a board priced per square foot is billed by the sheet',()=>{
 expect(priced('16 mm Plywood = 70 No',[price('16 mm Plywood',72,'sq ft')])).toEqual([true,72,[8,4]])
 expect(priced('16 mm Plywood = 70 No',[price('16 mm Plywood',72,'sq ft',{length:7,width:4})])).toEqual([true,72,[7,4]])
 expect(priced('16 mm Plywood = 70 No',[price('16 mm Plywood',2304,'sheet')])).toEqual([true,2304,null])
 expect(priced('100 sq ft 16 mm Plywood',[price('16 mm Plywood',72,'sq ft',{length:8,width:4})])).toEqual([true,72,null])
})
