import {expect,test} from '@playwright/test'
import {calculate,lineAmounts,priceFor,repriced} from '../src/business/quote-pricing'
import {offerFigures} from '../src/business/bsk-offer'
import type {PriceItem,QuoteDraft,QuoteLine} from '../src/business/contracts'

const line=(patch:Partial<QuoteLine>):QuoteLine=>({id:'l',description:'x',specification:'',quantity:1,unit:'nos',rate:0,discount:0,tax:0,optional:false,priceSource:'',...patch})
const draft=(patch:Partial<QuoteDraft>)=>({discount:0,taxInclusive:false,round:false,advance:0,packages:[],...patch}) as unknown as QuoteDraft
const pkg=(...lines:QuoteLine[])=>({id:'p',name:'Standard',warranty:'',lines})

// The same vectors as cal-ria-m-backend/packages/domain/src/quotes/quote-pricing.test.ts: both sides must agree to the paisa.
const vectors:[string,Partial<QuoteLine>,Partial<QuoteDraft>,number][]=[
 ['58 sheets of 8 × 4 at ₹200 per sq ft',{quantity:58,length:8,width:4,rate:200},{},37_120_000],
 ['line and overall discount, then tax',{quantity:10,rate:5200,discount:5,tax:18},{discount:2},5_712_616],
 ['tax included in the rate',{quantity:3,rate:118,tax:18},{taxInclusive:true},35_400],
 ['category discount between item and overall',{quantity:10,rate:1000,discount:10,tax:18},{categoryDiscount:{key:'wholesale',name:'Wholesale',percent:15},discount:5},857_565],
 ['no category discount on a fixed category price',{quantity:1,rate:100,fixedPrice:true},{categoryDiscount:{key:'wholesale',name:'Wholesale',percent:15}},10_000],
 ['rounding to the rupee',{quantity:1,rate:99.99,tax:18},{round:true},11_800],
 ['a rate with fractions of a paisa',{quantity:1000,rate:42.375},{},4_237_500],
 ['an optional line is excluded',{quantity:5,rate:100,optional:true},{},0],
 ['one side of a size does not count',{quantity:2,length:8,rate:100},{},20_000],
]
for(const [name,l,d,paise] of vectors)test('total: '+name,()=>{
 expect(Math.round(calculate(draft(d),pkg(line(l))).total*100)).toBe(paise)
})

test('shows the discounted value per item and splits item and overall discount',()=>{
 const l=line({quantity:10,rate:5200,discount:5,tax:18})
 expect(lineAmounts(l)).toEqual({gross:52000,discount:2600,amount:49400})
 expect(calculate(draft({discount:2}),pkg(l))).toMatchObject({subtotal:52000,itemDiscount:2600,overallDiscount:988,discount:3588})
})

test('a customer type gets its fixed price or its discount, and typed rates stay',()=>{
 const types=[{key:'retail',name:'Retail',discountPercent:0},{key:'trade',name:'Designer',discountPercent:8},{key:'wholesale',name:'Wholesale',discountPercent:3}]
 const ply={id:'ply',name:'Ply',unit:'sheet',rate:5200,tierRates:{wholesale:4700}} as unknown as PriceItem
 expect(priceFor(ply,types,'trade')).toMatchObject({rate:5200,discount:8})
 expect(priceFor(ply,types,'trade',true)).toMatchObject({rate:5200,discount:0})
 expect(priceFor(ply,types,'wholesale')).toMatchObject({rate:4700,discount:0})
 const before=draft({packages:[pkg(line({priceItemId:'ply',rate:5200,priceSource:'Price list · Retail'}),line({priceItemId:'ply',rate:5000,priceSource:'Manual entry'}))]})
 const after=repriced(before,[ply],types,'wholesale')
 expect(after.packages[0].lines.map(l=>l.rate)).toEqual([4700,5000])
 // The category percentage is taken once, from the quotation, and not on the fixed category price.
 expect(after.categoryDiscount).toEqual({key:'wholesale',name:'Wholesale',percent:3})
 expect(calculate(after,after.packages[0])).toMatchObject({itemDiscount:0,categoryDiscount:150})
})

test('the Blend theme bills boards by the sheet, like every other theme',()=>{
 const board=line({quantity:13,length:8,width:4,rate:66}),laminate=line({id:'m',quantity:7,rate:1580})
 const f=offerFigures(draft({}),pkg(board,laminate))
 expect([f.supply,f.erection,f.total]).toEqual([38516,0,38516])
 const split=offerFigures(draft({}),pkg({...board,erectionRate:6}))
 expect([split.supply,split.erection,split.total]).toEqual([24960,2496,27456])
})
