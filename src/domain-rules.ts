/**
 * What a record needs before it can reach its domain's final stage. Real estate and the other business types are not
 * listed, so they behave as before. See docs/QUALIFIED_AND_STAGE_RULES.md for the choices made here.
 */
type Rule = {final: string; stages?: string[]; qualification?: true; paidFee?: true; acceptedQuote?: true; approval?: true}

const RULES: Record<string, Rule> = {
 general: {final: 'Won', qualification: true},
 loans: {final: 'Disbursed', stages: ['Eligibility check', 'Documents pending', 'Sent to lender', 'Sanctioned']},
 education: {final: 'Admitted', paidFee: true},
 health: {final: 'Treatment started', stages: ['Visited'], approval: true},
 interiors: {final: 'Signed', stages: ['Proposal'], acceptedQuote: true},
 // Booking and Deal Closed follow the property booking, not a hand move. The stages after them are Lost and On Hold.
 real: {final: 'Deal Closed'},
}

export type RuledLead = {id: string; stage: string; reached?: string[]; approval?: {by: string; date: string}; activity: {text: string}[]}
export type Evidence = {qualification?: string; paidFee: boolean; acceptedQuote: boolean; approvedNow: boolean; booked?: boolean; closed?: boolean}

export const isRuled = (industry: string) => industry in RULES
export const needsApproval = (industry: string) => Boolean(RULES[industry]?.approval)

/** The domain's closing stage. A renamed one falls back to the last stage of the pipeline. */
export function finalStage(industry: string, stages: string[]) {
 const name = RULES[industry]?.final
 return name && stages.includes(name) ? name : stages.at(-1)
}

/** Stages this record has been through. Sample records are taken to have passed the stages before their current one. */
export function reachedStages(lead: RuledLead, stages: string[]) {
 const reached = new Set([...(lead.reached ?? []), lead.stage])
 for (const {text} of lead.activity) {
  const move = /^Moved from (.+?) to (.+?)\. Outcome:/.exec(text)
  if (move) { reached.add(move[1]); reached.add(move[2]) }
 }
 const sample = /^(studio|academy|clinic|hq|lending)-\d+$/.test(lead.id)
 // Only the sample record's original history: once it has been moved, what was recorded is what counts.
 if (sample && !lead.reached) stages.slice(0, stages.indexOf(lead.stage) + 1).forEach(stage => reached.add(stage))
 return reached
}

/** Plain-language list of what is still missing before `target`. Empty means the move is allowed. */
export function missingFor(industry: string, lead: RuledLead, target: string, stages: string[], evidence: Evidence): string[] {
 const rule = RULES[industry]
 if (!rule || target === lead.stage) return []
 if (industry === 'real') {
  if (target === 'Booking' && !evidence.booked) return ['Confirm a property booking for this record first (Deals, then Bookings).']
  if (target === 'Deal Closed' && !evidence.closed) return ['Close the property booking after full payment (Deals, then Bookings).']
  return []
 }
 if (target !== finalStage(industry, stages)) return []
 const reached = reachedStages(lead, stages), missing: string[] = []
 for (const stage of rule.stages ?? []) if (stages.includes(stage) && !reached.has(stage)) missing.push(`Move the record to “${stage}” first.`)
 if (rule.qualification && evidence.qualification !== 'Qualified') missing.push('Save the qualification as “Qualified” (answer the questions under “What they need” on the record).')
 if (rule.paidFee && !evidence.paidFee) missing.push('Verify the fee: the full fee on this record’s admission must be recorded as “Paid” (Admissions, then Payments).')
 if (rule.acceptedQuote && !evidence.acceptedQuote) missing.push('Customer acceptance: this record needs a quotation the customer has accepted.')
 if (rule.approval && !lead.approval && !evidence.approvedNow) missing.push('Approval: an Owner or Admin must approve the start of treatment.')
 return missing
}
