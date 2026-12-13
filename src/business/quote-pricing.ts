import type {Calculation,QuoteDraft,QuotePackage} from './contracts'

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

export function calculate(draft:QuoteDraft,pkg:QuotePackage):Calculation {
 let subtotal=0n,discount=0n,tax=0n
 const taxes=new Map<number,bigint>()
 const [overall,overallScale]=decimal(draft.discount)
 for(const line of pkg.lines.filter(item=>!item.optional)){
  const rate=line.tax??0
  const [quantity,quantityScale]=decimal(line.quantity)
  const [price,priceScale]=decimal(line.rate??0)
  const [taxRate,taxScale]=decimal(rate)
  const [itemDiscount,discountScale]=decimal(line.discount)
  const gross=rounded(quantity*price*100n,quantityScale*priceScale)
  const base=draft.taxInclusive?rounded(gross*100n*taxScale,100n*taxScale+taxRate):gross
  const discounted=rounded(base*(100n*discountScale-itemDiscount),100n*discountScale)
  const net=rounded(discounted*(100n*overallScale-overall),100n*overallScale)
  const part=rounded(net*taxRate,100n*taxScale)
  subtotal+=base
  discount+=base-net
  tax+=part
  taxes.set(rate,(taxes.get(rate)??0n)+part)
 }
 const raw=subtotal-discount+tax
 const total=draft.round?rounded(raw,100n)*100n:raw
 const [advance,advanceScale]=decimal(draft.advance)
 const advancePaise=rounded(advance*100n,advanceScale)
 const money=(paise:bigint)=>Number(paise)/100
 return {subtotal:money(subtotal),discount:money(discount),tax:money(tax),rounding:money(total-raw),total:money(total),advance:money(advancePaise),due:money(total-advancePaise),taxes:[...taxes].map(([rate,amount])=>({rate,amount:money(amount)}))}
}
