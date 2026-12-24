import type {PriceItem} from './contracts'

/**
 * Every word typed must be in the name. A number also finds the items sold at exactly that price; those come first.
 */
export function searchPrices(items:PriceItem[],query:string):PriceItem[]{
 const words=query.toLowerCase().split(/\s+/).filter(Boolean)
 if(!words.length)return items
 const typed=query.replace(/₹|rs\.?|inr|,/gi,'').trim(),price=/^\d+(\.\d+)?$/.test(typed)?Number(typed):null
 const priced=price===null?[]:items.filter(p=>p.rate===price)
 const named=items.filter(p=>!priced.includes(p)&&words.every(w=>p.name.toLowerCase().includes(w)))
 return [...priced,...named]
}
