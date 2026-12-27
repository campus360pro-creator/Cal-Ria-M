export type Person = { id: string; name: string; email?: string; phone?: string; company?: string; owner?: string; source?: string; stage?: string; value?: number; created?: string };
export type LocalRecord = { id: string; title: string; [key: string]: string };
export type OpsData = Record<string, LocalRecord[]>;

export const channels = ["WhatsApp", "Email", "Website chat", "SMS", "Phone"];
export const day = (offset = 0) => { const date = new Date(); date.setDate(date.getDate() + offset); return dateKey(date); };
export const timeLabel = (value: Date) => new Intl.DateTimeFormat("en-IN", { hour: "numeric", minute: "2-digit" }).format(value);
export const dateKey = (date: Date) => [date.getFullYear(), String(date.getMonth() + 1).padStart(2, "0"), String(date.getDate()).padStart(2, "0")].join("-");

export const record = (id: string, title: string, values: Record<string, string> = {}): LocalRecord => ({ id, title, ...values });

const offerings: Record<string, [string, string, string]> = {
  general: ["Discovery consultation", "Standard engagement", "Extended support"],
  real: ["Cedar Heights · 2 BHK", "Cedar Heights · 3 BHK", "Channel partner consultation"],
  education: ["Foundation programme", "Professional diploma", "Admissions counselling"],
  auto: ["City touring edition", "Hybrid crossover", "Annual service plan"],
  interiors: ["Site measurement", "Full-home renovation", "Kitchen design consultation"],
  services: ["Discovery workshop", "Systems integration", "Managed support"],
  health: ["OPD consultation", "Health check-up package", "Follow-up visit"],
  loans: ["Eligibility check", "Loan processing", "Document pickup"],
  retail: ["Everyday supply bundle", "Commercial supply kit", "Installation service"],
  travel: ["Coorg weekend retreat", "Kerala family itinerary", "Travel consultation"],
  recruitment: ["Product designer", "Account manager", "Hiring consultation"],
  custom: ["Discovery consultation", "Standard offering", "Extended service"]
};

/** A company takes the owner of its earliest lead, so converting a lead never hands its company to someone else. */
const companyOwner = (people: Person[], company: string) => people.filter(person => person.company === company).sort((a, b) => (a.created || "").localeCompare(b.created || ""))[0]?.owner;

const SAMPLE_ID = /^(habitat|studio|academy|clinic|hq|lending)-(\d+)$/;
const NOBODY: Person = { id: "", name: "" };

/**
 * The records sample history may be attached to: the built-in sample leads, each always in the same place, so a new or
 * imported lead never inherits another lead's tasks, messages or bookings. Real estate keeps its earlier behaviour.
 */
export function samplePeople<T extends { id: string }>(people: T[], industry: string): (T | undefined)[] {
  if (industry === "real") return people;
  const slots: (T | undefined)[] = [];
  for (const person of people) {
    const match = SAMPLE_ID.exec(person.id);
    if (match) slots[Number(match[2])] = person;
  }
  return slots;
}

export function seedOperations(people: Person[], owners: string[], industry: string): OpsData {
  const linked = samplePeople(people, industry);
  const [first, second, third] = linked;
  const everyone = industry === "real" ? people.slice(0, 12) : people;
  const companyNames = [...new Set(people.map(person => person.company).filter((item): item is string => !!item))];
  const [intro, core, support] = offerings[industry] || offerings.general;
  return {
    contacts: everyone.map(person => record("contact-" + person.id, person.name, { leadId: person.id, email: person.email || "", phone: person.phone || "", company: person.company || "", owner: person.owner || owners[0], relation: "Primary contact" })),
    companies: (industry === "real" ? companyNames.slice(0, 10) : companyNames).map((name, index) => record("company-" + (industry === "real" ? index : name), name, { sector: ["Services", "Retail", "Technology"][index % 3], owner: companyOwner(people, name) || owners[0], city: ["Hyderabad", "Bengaluru", "Pune"][index % 3], status: "Active" })),
    tasks: [
      record("task-a", "Confirm next appointment", { owner: owners[0], status: "Open", date: day(), kind: "Appointment", priority: "High", customer: first?.id || "", reminder: "30 minutes before", recurrence: "Once" }),
      record("task-b", "Share revised estimate", { owner: owners[1] || owners[0], status: "Open", date: day(2), kind: "Follow-up", priority: "Normal", customer: second?.id || "", reminder: "On due date", recurrence: "Once" }),
      ...(industry === "real" ? [record("task-d-overdue", "Follow up on Cedar Heights shortlist", { owner: owners[2] || owners[0], status: "Open", date: day(-1), kind: "Follow-up", priority: "High", customer: third?.id || "", reminder: "On due date", recurrence: "Once" })] : []),
      record("task-c", "Review new enquiries", { owner: owners[0], status: "Done", date: day(-1), kind: "Task", priority: "Normal", customer: third?.id || "", reminder: "On due date", recurrence: "Weekly" })
    ],
    catalog: [
      record("item-a", intro, { category: "Service", amount: "7500", status: "Available", attributes: "60-minute consultation" }),
      record("item-b", core, { category: "Package", amount: "85000", status: "Available", attributes: "Includes onboarding and account review" }),
      record("item-c", support, { category: "Service", amount: "24000", status: "Limited", attributes: "Quarterly support package" })
    ],
    quotes: [record("quote-a", core + " proposal", { customer: first?.id || "", status: "Draft", date: day(14), discount: "5", tax: "18", lines: JSON.stringify([{ title: core, rate: 85000, quantity: 1 }, { title: intro, rate: 7500, quantity: 2 }]) })],
    bookings: [record("booking-a", core + " reservation", { customer: first?.id || "", status: "Confirmed", date: day(7), amount: "85000", notes: "Deposit at confirmation, balance at delivery.", schedule: JSON.stringify([{ title: "Confirmation deposit", date: day(-2), amount: 25000 }, { title: "Remaining balance", date: day(7), amount: 60000 }]) })],
    payments: [record("payment-a", "Confirmation deposit", { booking: "booking-a", date: day(-2), amount: "25000", method: "Bank transfer", status: "Paid" })],
    marketing: [
      record("campaign-a", "Search discovery campaign", { source: "Google Ads", status: "Active", date: day(-5), amount: "29000", leads: "35", qualified: "13", conversions: "5" }),
      record("campaign-b", "Local business outreach", { source: "Meta Ads", status: "Active", date: day(-12), amount: "18000", leads: "28", qualified: "8", conversions: "3" }),
      record("campaign-c", "Partner referral programme", { source: "Referral", status: "Completed", date: day(-36), amount: "7500", leads: "16", qualified: "9", conversions: "4" })
    ],
    inbox: Array.from(linked.slice(0, 7), person => person || NOBODY).map((person, index) => ({ person, index })).filter(({ person }) => person.id).map(({ person, index }) => record("inbox-" + person.id, person.name, {
      customer: person.id, channel: channels[index % channels.length], status: index === 3 ? "Resolved" : "Open", unread: index < 3 ? "yes" : "no",
      owner: owners[index % owners.length], tags: index < 2 ? "Follow-up" : "", date: day(-index),
      messages: JSON.stringify([{ id: "initial", kind: "customer", text: ["Hi, can you share the next available appointment? Afternoons work best for me.", "Could you send an itemised estimate before we schedule the next discussion?", "Hello, I’d like to know more about your services.", "Thanks for confirming. I’ve received the details."][index % 4], time: timeLabel(new Date(Date.now() - (index + 1) * 45 * 60000)) }])
    })),
    integrations: []
  };
}
