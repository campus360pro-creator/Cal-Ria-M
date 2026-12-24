/** Leads, qualified leads and conversions counted from the workspace's own lead records. */
export function leadFigures(leads: { id?: string; stage?: string }[], stages: string[], qualifiedIds: Set<string>) {
  // Real estate lists Lost and On Hold after its winning stage; other business types end on it.
  const won = stages.includes('Deal Closed') ? 'Deal Closed' : stages.at(-1)
  const from = stages.indexOf('Qualified'), to = won ? stages.indexOf(won) : -1
  const conversions = leads.filter(lead => lead.stage === won)
  const qualified = leads.filter(lead => {
    const at = stages.indexOf(lead.stage || '')
    return lead.stage === won || qualifiedIds.has(lead.id || '') || (from >= 0 && at >= from && at <= to)
  })
  return { leads: leads.length, qualified: qualified.length, conversions: conversions.length }
}
