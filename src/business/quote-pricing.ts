import type {Calculation,CustomerType,PriceItem,QuoteDraft,QuoteLine,QuotePackage} from './contracts'

// The backend recalculates every saved quotation (cal-ria-m-backend packages/domain/src/quotes/quote-pricing.ts).
// Both must agree to the paisa: tests/quote-pricing.spec.ts repeats the backend's test vectors.

function decimal(value:number):[bigint,bigint] {
 if(!Number.isFinite(value))return [0n,1n]
 const [mantissa,exponent='0']=String(value).split('e')
 const [whole,fraction='']=mantissa.split('.')
 const scale=fraction.length-Number(exponent)
 const digits=BigInt(whole+fraction)
 return scale>=0?[digits,10n**BigInt(scale)]:[digits*10n**BigInt(-scale),1n]
}

function rounded(numerator:bigint,denominator:bigint):bigint {
 if(denominator<=0n)return 0n
 if(numerator<0n)return -rounded(-numerator,denominator)
 return (numerator*2n+denominator)/(denominator*2n)
}

function words(n:number):string {
 const small=['zero','one','two','three','four','five','six','seven','eight','nine','ten','eleven','twelve','thirteen','fourteen','fifteen','sixteen','seventeen','eighteen','nineteen']
 const tens=['','','twenty','thirty','forty','fifty','sixty','seventy','eighty','ninety']
 if(n<20)return small[n]
 if(n<100)return tens[Math.floor(n/10)]+(n%10?' '+words(n%10):'')
 const groups:[[number,string],[number,string],[number,string],[number,string]]=[[10000000,'crore'],[100000,'lakh'],[1000,'thousand'],[100,'hundred']]
 for(const [base,label] of groups)if(n>=base)return words(Math.floor(n/base))+' '+label+(n%base?' '+words(n%base):'')
 return ''
}

export function amountInWords(amount:number) {
 const [value,scale]=decimal(amount)
 const paise=rounded(value*100n,scale)
 const magnitude=paise<0n?-paise:paise
 const rupees=Number(magnitude/100n),remainder=Number(magnitude%100n)
 if(!Number.isSafeInteger(rupees))return ''
 return (paise<0n?'Minus ':'')+words(rupees)+' rupees'+(remainder?' and '+words(remainder)+' paise':'')+' only'
}

/** `amount` less a percentage, in whole paise. */
function less(amount:bigint,percent:number):bigint {
 const [value,scale]=decimal(percent)
 return rounded(amount*(100n*scale-value),100n*scale)
}

/** Quantity × length × width × rate, in paise. One side alone does not make a size. */
function grossPaise(line:QuoteLine):bigint {
 const sides=line.length&&line.width?[line.length,line.width]:[]
 const parts=[line.quantity,...sides,line.rate??0].map(decimal)
 return rounded(parts.reduce((n,p)=>n*p[0],100n),parts.reduce((d,p)=>d*p[1],1n))
}

/** What the item row shows, at the rate as entered: before discount, discount, and after discount. */
export function lineAmounts(line:QuoteLine){
 const gross=grossPaise(line),net=less(gross,line.discount)
 return {gross:Number(gross)/100,discount:Number(gross-net)/100,amount:Number(net)/100}
}

export function calculate(draft:QuoteDraft,pkg:QuotePackage):Calculation {
 let subtotal=0n,itemDiscount=0n,categoryDiscount=0n,overallDiscount=0n,tax=0n
 const taxes=new Map<number,bigint>()
 for(const line of pkg.lines.filter(item=>!item.optional)){
  const rate=line.tax??0
  const [taxRate,taxScale]=decimal(rate)
  const gross=grossPaise(line)
  const base=draft.taxInclusive?rounded(gross*100n*taxScale,100n*taxScale+taxRate):gross
  // Item, then customer category (not on a fixed category price), then the overall discount.
  const discounted=less(base,line.discount)
  const categorised=line.fixedPrice?discounted:less(discounted,draft.categoryDiscount?.percent??0)
  const net=less(categorised,draft.discount)
  const part=rounded(net*taxRate,100n*taxScale)
  subtotal+=base
  itemDiscount+=base-discounted
  categoryDiscount+=discounted-categorised
  overallDiscount+=categorised-net
  tax+=part
  taxes.set(rate,(taxes.get(rate)??0n)+part)
 }
 const discount=itemDiscount+categoryDiscount+overallDiscount
 const raw=subtotal-discount+tax
 const total=draft.round?rounded(raw,100n)*100n:raw
 const [advance,advanceScale]=decimal(draft.advance)
 const advancePaise=rounded(advance*100n,advanceScale)
 const money=(paise:bigint)=>Number(paise)/100
 return {subtotal:money(subtotal),discount:money(discount),itemDiscount:money(itemDiscount),categoryDiscount:money(categoryDiscount),overallDiscount:money(overallDiscount),tax:money(tax),rounding:money(total-raw),total:money(total),advance:money(advancePaise),due:money(total-advancePaise),taxes:[...taxes].map(([rate,amount])=>({rate,amount:money(amount)}))}
}

/**
 * Price of an item for a customer type: its fixed price, or the standard price. On a quotation that carries a category
 * discount the type's percentage is not put on the line as well. Same rule as the backend's `priceFor`.
 */
export function priceFor(item:PriceItem,types:CustomerType[],key?:string,categorised=false):Pick<QuoteLine,'rate'|'discount'|'priceSource'|'fixedPrice'> {
 const type=types.find(t=>t.key===key)??types[0]
 const fixed=type&&item.tierRates?.[type.key]
 return {rate:fixed??item.rate,discount:fixed===undefined&&!categorised?type?.discountPercent??0:0,priceSource:['Price list',type?.name].filter(Boolean).join(' · '),fixedPrice:fixed===undefined?undefined:true}
}

/** The configured discount of a customer type, as a quotation carries it. */
export function categoryDiscountOf(types:CustomerType[],key?:string):QuoteDraft['categoryDiscount']{
 const type=types.find(t=>t.key===key)??types[0]
 return type&&{key:type.key,name:type.name,percent:type.discountPercent}
}

/** The draft for another kind of customer: lines that came from the price list get that customer's price; typed prices stay. */
export function repriced(draft:QuoteDraft,prices:PriceItem[],types:CustomerType[],key:string):QuoteDraft {
 const byId=new Map(prices.map(p=>[p.id,p]))
 return {...draft,customerType:key,categoryDiscount:categoryDiscountOf(types,key),packages:draft.packages.map(pkg=>({...pkg,lines:pkg.lines.map(line=>{
  const item=line.priceItemId&&line.priceSource.startsWith('Price list')?byId.get(line.priceItemId):undefined
  return item?{...line,...priceFor(item,types,key,true)}:line
 })}))}
}
