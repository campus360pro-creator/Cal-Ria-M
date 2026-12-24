/** Saved product data of the Blend theme. The list is kept out of the public repository; add your own entries: the long description and the description of materials that are printed with each product. */
export interface BskProduct {
 match:RegExp;title:string;details:string;materials?:string;unit:string;section:string
 /** For products whose description depends on a rating written with the name. */
 sized?:(name:string)=>{title:string;details:string;materials:string}|undefined
}

export const BSK_PRODUCTS:BskProduct[]=[]

/** "185/120 sqmm 3.5 core cable" or "95 sqmm termination". */
export function cableProduct(text:string):BskProduct|undefined{
 const size=text.match(/(\d+(?:\.\d+)?(?:\/\d+)?)\s*sqmm/)?.[1]
 if(!size)return
 const core=text.match(/(\d+(?:\.\d+)?)\s*(?:core|c\b)/)?.[1]??(Number(size.split('/')[0])>=25?'3.5':'4')
 const ends=/terminat|gland|lug/.test(text),copper=/copper|\bcu\b/.test(text)
 return {match:/sqmm/,title:`${size}sqmm ${core}core ${copper?'copper':'aluminum'} armored cable`,details:'',unit:ends?'Nos':'Mts',section:ends?'Cable Terminations':'Cables'}
}
