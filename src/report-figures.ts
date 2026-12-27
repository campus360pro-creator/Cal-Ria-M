/** Leads, qualified leads and conversions counted from the workspace's own lead records. */
export function leadFigures(leads: { id?: string; stage?: string }[], stages: string[], qualifiedIds: Set<string>, rejectedIds: Set<string> = new Set()) {
  const counted = countLeads(leads, stages, qualifiedIds, rejectedIds)
  return { leads: counted.leads, qualified: counted.qualified, conversions: counted.conversions }
}
function countLeads(leads: { id?: string; stage?: string }[], stages: string[], qualifiedIds: Set<string>, rejectedIds: Set<string> = new Set()) {
  // Real estate lists Lost and On Hold after its winning stage; other business types end on it.
  const won = stages.includes('Deal Closed') ? 'Deal Closed' : stages.at(-1)
  const from = stages.indexOf('Qualified'), to = won ? stages.indexOf(won) : -1
  const conversions = leads.filter(lead => lead.stage === won)
  const qualified = leads.filter(lead => {
    const at = stages.indexOf(lead.stage || '')
    return lead.stage === won || qualifiedIds.has(lead.id || '') || (!rejectedIds.has(lead.id || '') && from >= 0 && at >= from && at <= to)
  })
  return { leads: leads.length, qualified: qualified.length, conversions: conversions.length, ids: new Set(qualified.map(lead => lead.id || '')) }
}

/**
 * The one definition of "qualified" (docs/QUALIFIED_AND_STAGE_RULES.md): the record is at the final stage, or its saved
 * qualification says Qualified, or it has no saved qualification and is at or past a stage named "Qualified".
 */
export function qualifiedLeads<T extends { id: string; stage: string }>(leads: T[], stages: string[], qualifications: { leadId: string; status: string }[], industry: string) {
  const yes = new Set(qualifications.filter(item => item.status === 'Qualified').map(item => item.leadId))
  // Real estate keeps its earlier rule, where a saved non-qualified result does not override the stage.
  const no = new Set(industry === 'real' ? [] : qualifications.filter(item => item.status !== 'Qualified').map(item => item.leadId))
  const { ids } = countLeads(leads, stages, yes, no)
  return leads.filter(lead => ids.has(lead.id))
}
