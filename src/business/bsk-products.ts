/** A product whose long description is printed with a Blend quotation. Each business saves its own on the server: none is written into the website. */
export interface OfferProduct {
 /** A regular expression for the typed line, in lower case. */
 match:string;title:string;details:string;materials?:string;unit:string;section:string
}
/** "185/120 sqmm 3.5 core cable" or "95 sqmm termination". */
export function cableProduct(text:string):OfferProduct|undefined{
 const size=text.match(/(\d+(?:\.\d+)?(?:\/\d+)?)\s*sqmm/)?.[1]
 if(!size)return
 const core=text.match(/(\d+(?:\.\d+)?)\s*(?:core|c\b)/)?.[1]??(Number(size.split('/')[0])>=25?'3.5':'4')
 const ends=/terminat|gland|lug/.test(text),copper=/copper|\bcu\b/.test(text)
 return {match:'sqmm',title:`${size}sqmm ${core}core ${copper?'copper':'aluminum'} armored cable`,details:'',unit:ends?'Nos':'Mts',section:ends?'Cable Terminations':'Cables'}
}
