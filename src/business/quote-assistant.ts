import type {PriceItem, QuoteDraft, QuoteLine, QuoteTemplate} from './contracts'
import {blankLine, isUsablePrice} from './model'

export interface QuoteAssistantRequest {
 draft: QuoteDraft
 packageIndex: number
 instructions: string
 prices: readonly PriceItem[]
 templates: readonly QuoteTemplate[]
}

export interface QuoteProposal {
 draft: QuoteDraft
 changes: string[]
}

export interface QuoteAssistantProvider {
 propose(request: QuoteAssistantRequest): Promise<QuoteProposal>
}

function approvedLine(text: string, prices: readonly PriceItem[]): QuoteLine {
 const quantity = text.match(/^(\d+(?:\.\d+)?)\s*(?:[×x]\s+|([a-z]+) of\s+)(.+)$/i)
 const scope = quantity?.[3] ?? text
 const priceInput = scope.match(/^(.*?)\s+at\s+(?:INR|₹|Rs\.?)\s*([\d,]+(?:\.\d{1,2})?)(?:\s+each)?(?:,?\s+(?:GST|tax)\s+(\d+(?:\.\d+)?)%)?$/i)
 const description = (priceInput?.[1] ?? scope).trim()
 const usable = prices.filter(isUsablePrice), wanted = description.toLowerCase()
 const exact = usable.filter(price => price.name.toLowerCase() === wanted)
 // Without an exact name, one approved item that contains what was asked is it; several are left for the member.
 const candidates = exact.length ? exact : wanted.length > 5 ? usable.filter(price => price.name.toLowerCase().includes(wanted)) : []
 const price = candidates.length === 1 ? candidates[0] : undefined
 const line = {...blankLine(), description, quantity:Number(quantity?.[1] ?? 1),unit:quantity?.[2]??'unit'}
 if(priceInput)return {...line,rate:Number(priceInput[2].replaceAll(',','')),tax:priceInput[3]?Number(priceInput[3]):null,priceSource:'Provided in instructions'}
 return price ? {...line,unit:price.unit,rate:price.rate,tax:price.tax,cost:price.cost,priceSource:price.source+' · v'+price.version} : line
}

export const simulatedQuoteAssistant: QuoteAssistantProvider = {
 async propose({draft, packageIndex, instructions, prices, templates}) {
  const next = structuredClone(draft)
  const pkg = next.packages[packageIndex]
  const changes: string[] = []
  const notes = instructions.split(/[\n;]/).map(text => text.trim()).filter(Boolean)
  if (!notes.length) throw Error('Type or paste the details you want to quote.')
  for (const note of notes) {
   const discount = note.match(/^(?:apply )?(\d+(?:\.\d+)?)% (?:overall )?discount$/i)
   const quantity = note.match(/^change (?:item )?(\d+) quantity to (\d+(?:\.\d+)?)$/i)
   const validity = note.match(/^(?:valid until|change validity to) (\d{4}-\d{2}-\d{2})$/i)
   const terms = note.match(/^payment terms:\s*(.+)$/i)
   const removal = note.match(/^remove (?:optional )?item (\d+)$/i)
   const customer = note.match(/^(?:customer|client|prepared for):\s*(.+)$/i)
   const title = note.match(/^title:\s*(.+)$/i)
   const template = note.match(/^(?:change template to|use template)\s+(.+)$/i)
   if(customer){
    if(next.leadId&&next.customer.toLowerCase()!==customer[1].toLowerCase())throw Error('Select the correct CRM customer before changing the name.')
    if(next.title==='Quotation'||next.title==='Quotation for '+next.customer)next.title='Quotation for '+customer[1]
    next.customer=customer[1]
    changes.push('Customer: '+next.customer)
   } else if(title){
    next.title=title[1]
    changes.push('Title: '+next.title)
   } else if(template){
    const selected=templates.find(item=>item.name.toLowerCase()===template[1].toLowerCase())
    if(!selected)throw Error('Use the exact template name from the template gallery.')
    if(next.terms===next.template.terms)next.terms=selected.terms
    next.template=selected
    changes.push('Template: '+selected.name)
   } else if (discount) {
    next.discount = Number(discount[1])
    if (next.discount > 100) throw Error('Enter a discount between 0% and 100%.')
    changes.push('Overall discount: '+next.discount+'%')
   } else if (quantity) {
    const line = pkg.lines[Number(quantity[1])-1]
    if (!line || Number(quantity[2]) <= 0) throw Error('Choose an existing item and a quantity above zero.')
    line.quantity = Number(quantity[2])
    changes.push(line.description+' quantity: '+line.quantity)
   } else if (validity) {
    const date = new Date(validity[1]+'T00:00Z')
    if (!Number.isFinite(date.getTime()) || date.toISOString().slice(0,10)!==validity[1]) throw Error('Enter a valid date as YYYY-MM-DD.')
    next.validUntil = validity[1]
    changes.push('Valid through '+next.validUntil)
   } else if (terms) {
    next.milestones = terms[1]
    changes.push('Payment terms: '+terms[1])
   } else if (removal) {
    const index = Number(removal[1])-1
    if (!pkg.lines[index] || pkg.lines.length===1) throw Error('Choose an existing item and leave at least one line.')
    changes.push('Remove '+pkg.lines[index].description)
    pkg.lines.splice(index,1)
   } else {
    const description = note.replace(/^(?:please )?(?:(?:i|we) )?(?:need|want|require|add|include|quote(?: for)?)\s+/i,'')
    const line = approvedLine(description,prices)
    pkg.lines = [...pkg.lines.filter(item=>item.description.trim()||item.rate!==null),line]
    changes.push('Add '+line.description+(line.rate===null?' · confirm rate and tax':line.tax===null?' · confirm tax':' · '+line.priceSource))
   }
  }
  return {draft:next,changes}
 }
}
