"use client";

import {Drawer,DrawerHeader,DrawerBody} from '@/components/base/drawer/drawer'
import {SearchField} from '@/components/base/search-field/search-field'
import {Pagination} from '@/components/base/pagination/pagination'
import {Chip} from '@/components/base/badges/chip'
import {Avatar} from '@/components/base/avatar/avatar'
import { Dialog as WorkspaceDialog } from "./records";
import { useEffect, useRef, useState, type FormEvent, type ReactNode } from "react";
import { useFlip } from "./flip";
import {
  ArrowDownToLine, ArrowLeft, ArrowRight, Building2, CalendarDays, Check, ChevronDown,
  CircleCheck, Inbox, Mail, MessageCircle, Paperclip, Phone, Plus,
  Printer, Search, Send, Settings2, X
} from "lucide-react";
import { downloadCsv, money as rupees, owners as sharedOwners, templates, uid, useCRM, isSeedWorkspace } from "./crm";
import {leadFigures, qualifiedLeads} from "./report-figures";
import {isRuled} from "./domain-rules";
import {useBusiness} from "./business/model";
import {channels,day,dateKey,timeLabel,record,seedOperations,type LocalRecord,type OpsData,type Person} from "./operations-data";
import "./modules.css";
import { navigate } from "./business/ui";
import { downloadFromApi } from "./api/shell";
import { LIVE_SORTS, LIVE_STATUSES, useBookingChoices, useLiveOps, useLiveRow, useLiveRows, useLiveTaskRange, useTaskWorkload, type LiveOps } from "./api/ops";
import { useLiveLeads } from "./api/leads";
import { useLiveAnalytics } from "./api/insights";
import { useUnitMembers } from "./api/members";
import { useLive } from "./api/session";
import { LIVE_PERIODS, LiveAnalyticsView, analyticsRows } from "./analytics-live";
import { ApiError } from "./api/client";
import { contactErrors, type ContactErrors } from "./validation/contact";
import { FieldError, invalidProps } from "./validation/field-error";

/** The example campaigns that ship with the demo. Their spend and results are never the workspace's own. */
const isSampleCampaign = (row: LocalRecord) => /^campaign-[abc]$/.test(row.id);
const LIVE_PAGES = ["contacts", "companies", "tasks", "calendar", "catalog", "bookings", "payments"];
const errorText = (e: unknown) => e instanceof ApiError ? e.display : e instanceof Error ? e.message : "Something went wrong. Try again.";

type Field = { key: string; label: string; kind?: "date" | "number" | "email" | "textarea"; choices?: string[]; required?: boolean };


const labels: Record<string, string> = {
  contacts: "Customers", companies: "Customers", tasks: "Tasks", calendar: "Calendar", catalog: "Products & services",
  quotes: "Quotations", bookings: "Bookings", payments: "Payments", marketing: "Marketing", analytics: "Analytics", inbox: "Inbox"
};
const descriptions: Record<string, string> = {
  contacts: "People you sell to, and the companies they belong to.",
  companies: "People you sell to, and the companies they belong to.",
  tasks: "Plan follow-ups and keep commitments visible.",
  calendar: "Review appointments and follow-ups on one calendar.",
  catalog: "Manage what your team sells and delivers.",
  quotes: "Prepare offers, track their status and print a local preview.",
  bookings: "Track confirmations, payment schedules and outstanding balances.",
  payments: "Review payment history and generate simulated receipts.",
  marketing: "Compare lead sources, expenditure and campaign outcomes.",
  analytics: "Explore workspace activity, pipeline conversion and source attribution.",
  inbox: "Manage customer conversations across simulated channels."
};
const initials = (name: string) => name.split(/\s+/).filter(Boolean).map(part => part[0]).slice(0, 2).join("").toUpperCase();
const formatDay = (date: string) => date ? new Intl.DateTimeFormat("en-IN", { day: "numeric", month: "short", year: "numeric" }).format(new Date(date + "T12:00:00")) : "—";
const prop = (key: string, label: string, choices?: string[]): Field => ({ key, label, choices });
const required = (key: string, label: string, kind?: Field["kind"]): Field => ({ key, label, kind, required: true });
type Line = { title: string; quantity: number; rate: number };
type Instalment = { title: string; date: string; amount: number };
type Message = { id: string; kind: "customer" | "reply" | "note"; text: string; time: string };
function readList<T>(value?: string): T[] {
  try { const parsed: unknown = JSON.parse(value || "[]"); return Array.isArray(parsed) ? parsed as T[] : []; } catch { return []; }
}
const quoteTotal = (row: LocalRecord) => {
  const subtotal = readList<Line>(row.lines).reduce((sum, line) => sum + line.quantity * line.rate, 0);
  const discount = subtotal * Number(row.discount || 0) / 100;
  const tax = (subtotal - discount) * Number(row.tax || 0) / 100;
  return { subtotal, discount, tax, total: subtotal - discount + tax };
};

function csv(name: string, rows: LocalRecord[]) {
  const columns = [...new Set(rows.flatMap(row => Object.keys(row)))];
  downloadCsv(name + ".csv", [columns, ...rows.map(row => columns.map(key => row[key] || ""))]);
}

function Dialog({ title, children, close }: { title: string; children: ReactNode; close: () => void }) {
  return <WorkspaceDialog title={title} onClose={close}><div className="op-dialog-body">{children}</div></WorkspaceDialog>;
}

function Status({ value }: { value: string }) {
  const kind = ["Available", "Active", "Confirmed", "Accepted", "Paid", "Done", "Resolved"].includes(value) ? "good" : ["Overdue", "Cancelled", "Declined"].includes(value) ? "warning" : "";
  return <Chip variant="subtle" color={kind==="good"?"lime":kind==="warning"?"rose":"neutral"}>{value || "—"}</Chip>;
}

function Empty({ children }: { children: ReactNode }) {
  return <div className="op-empty"><Inbox size={23}/><p>{children}</p></div>;
}

function fieldSetup(collection: string, owners: string[], data: OpsData): Field[] {
  const owner = prop("owner", "Owner", owners);
  const status = (choices: string[]) => prop("status", "Status", choices);
  const date = (label: string) => required("date", label, "date");
  const amount = (label: string) => required("amount", label, "number");
  switch (collection) {
    case "contacts": return [{ key: "email", label: "Email", kind: "email" }, prop("phone", "Phone"), prop("dnd", "Do not disturb", ["No", "Yes"]), prop("consent", "Consent to contact", ["Not asked", "Agreed", "Refused"]), prop("company", "Company", (data.companies || []).map(item => item.title)), owner, prop("relation", "Relationship"), { key: "notes", label: "Notes", kind: "textarea" }];
    case "companies": return [prop("sector", "Sector"), prop("city", "City"), owner, status(["Active", "Prospect", "Archived"]), prop("website", "Website"), { key: "notes", label: "Notes", kind: "textarea" }];
    case "tasks": return [prop("kind", "Type", ["Follow-up", "Appointment", "Task"]), date("Due date"), owner, prop("priority", "Priority", ["Normal", "High", "Low"]), status(["Open", "Done"]), prop("reminder", "Reminder", ["On due date", "30 minutes before", "1 day before", "None"]), prop("recurrence", "Recurrence", ["Once", "Daily", "Weekly", "Monthly"]), { key: "notes", label: "Notes", kind: "textarea" }];
    case "catalog": return [prop("category", "Category", ["Product", "Service", "Package"]), amount("Price (₹)"), status(["Available", "Limited", "Unavailable"]), { key: "attributes", label: "Custom attributes", kind: "textarea" }];
    case "quotes": return [status(["Draft", "Ready", "Accepted", "Declined"]), date("Valid until"), { key: "discount", label: "Discount (%)", kind: "number" }, { key: "tax", label: "Tax (%)", kind: "number" }];
    case "bookings": return [status(["Pending", "Confirmed", "Cancelled"]), date("Due date"), amount("Total (₹)"), { key: "notes", label: "Schedule / instalments", kind: "textarea" }];
    case "payments": return [date("Payment date"), amount("Amount (₹)"), prop("method", "Method", ["Bank transfer", "UPI", "Card", "Cash"]), status(["Paid", "Pending"]), prop("reference", "Reference")];
    case "marketing": return [prop("source", "Lead source", ["Google Ads", "Meta Ads", "Website form", "Referral", "WhatsApp", "External lead source"]), status(["Active", "Planned", "Completed"]), date("Start date"), amount("Spend (₹)"), required("leads", "Leads", "number"), required("qualified", "Qualified leads", "number"), required("conversions", "Conversions", "number")];
    default: return [];
  }
}

function Editor({ collection, row, title, owners, data, people, customFields, save, close }: {
  collection: string; row: LocalRecord; title: string; owners: string[]; data: OpsData; people: Person[]; customFields: Field[];
  save: (row: LocalRecord) => void; close: () => void;
}) {
  const [lines, setLines] = useState<Line[]>(readList(row.lines));
  const [schedule, setSchedule] = useState<Instalment[]>(readList(row.schedule));
  const [validation, setValidation] = useState("");
  const [invalid, setInvalid] = useState<ContactErrors>({});
  const fields = [...fieldSetup(collection, owners, data), ...(collection === "contacts" ? customFields : [])];
  const editLine = (index: number, part: Partial<Line>) => setLines(current => current.map((line, position) => position === index ? { ...line, ...part } : line));
  const editInstalment = (index: number, part: Partial<Instalment>) => setSchedule(current => current.map((item, position) => position === index ? { ...item, ...part } : item));
  const submit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const values = Object.fromEntries(new FormData(event.currentTarget)) as Record<string, string>;
    if (!values.title.trim()) { setValidation("Enter a record name."); return; }
    if (collection === "contacts") {
      values.email = values.email.trim();
      values.phone = values.phone.trim();
      const wrong = contactErrors(values);
      setInvalid(wrong);
      if (wrong.email || wrong.phone) { setValidation(""); return; }
    }
    if (collection === "quotes" && (!lines.length || lines.some(line => !line.title.trim() || line.quantity <= 0))) {
      setValidation("Add at least one complete line item."); return;
    }
    if (collection === "marketing" && (Number(values.qualified) > Number(values.leads) || Number(values.conversions) > Number(values.qualified))) {
      setValidation("Qualified leads must be within total leads, and conversions within qualified leads."); return;
    }
    if (collection === "bookings" && schedule.length && Math.round(schedule.reduce((total, item) => total + item.amount, 0) * 100) !== Math.round(Number(values.amount) * 100)) {
      setValidation("The instalments must add up to the booking total."); return;
    }
    if (collection === "payments" && values.status === "Paid") {
      const booking = data.bookings.find(item => item.id === values.booking);
      const paid = data.payments.filter(item => item.id !== row.id && item.booking === values.booking && item.status === "Paid").reduce((sum, item) => sum + Number(item.amount), 0);
      if (booking && Math.round((paid + Number(values.amount)) * 100) > Math.round(Number(booking.amount) * 100)) {
        setValidation("This payment exceeds the outstanding booking balance."); return;
      }
    }
    const changes: LocalRecord = { ...row, ...values, title: values.title.trim() };
    if (collection === "bookings") changes.schedule = JSON.stringify(schedule);
    if (collection === "quotes") changes.lines = JSON.stringify(lines);
    save(changes);
  };
  return <Dialog title={title} close={close}>
    <form className="op-editor" onSubmit={submit}>
      <div className="op-fields">
        <label className="op-wide">Name<input name="title" required defaultValue={row.title} autoFocus/></label>
        {["tasks", "quotes", "bookings", "contacts"].includes(collection) && <label>Related CRM record<select aria-label="Related CRM record" name={collection === "contacts" ? "leadId" : "customer"} defaultValue={row.customer || row.leadId || ""}><option value="">No related record</option>{people.map(person => <option key={person.id} value={person.id}>{person.name}</option>)}</select></label>}
        {collection === "payments" && <label>Booking<select aria-label="Booking" name="booking" defaultValue={row.booking || ""} required><option value="">Select booking</option>{data.bookings.map(item => <option key={item.id} value={item.id}>{item.title}</option>)}</select></label>}
        {fields.map(field => { const contactKey = collection === "contacts" && (field.key === "email" || field.key === "phone") ? field.key : undefined; const message = contactKey ? invalid[contactKey] : undefined; const errorId = `contact-${field.key}-error`; return <div key={field.key} className={field.kind === "textarea" ? "op-wide" : undefined}><label>{field.label}
          {field.choices?.length || field.key === "company" ? <select aria-label={field.label} name={field.key} required={field.required} defaultValue={row[field.key] || (field.key === "company" ? "" : field.choices?.[0])}>{field.key === "company" && <option value="">{field.choices?.length ? "No company" : "No company yet (add one on the Companies tab)"}</option>}{row[field.key] && !field.choices?.includes(row[field.key]) && <option>{row[field.key]}</option>}{field.choices?.map(choice => <option key={choice}>{choice}</option>)}</select>
            : field.kind === "textarea" ? <textarea name={field.key} defaultValue={row[field.key]} required={field.required}/>
              : <input name={field.key} type={contactKey === "phone" ? "tel" : contactKey ? "text" : field.kind || "text"} inputMode={contactKey === "email" ? "email" : undefined} {...invalidProps(errorId, message)} defaultValue={row[field.key] || (field.kind === "date" ? day() : undefined)} required={field.required} min={field.kind === "number" ? 0 : undefined} max={["tax", "discount"].includes(field.key) ? 100 : undefined} step={["amount", "tax", "discount"].includes(field.key) ? ".01" : undefined}/>}
        </label><FieldError id={errorId} message={message}/></div>; })}
      </div>
      {collection === "quotes" && <section className="op-quote-editor"><h3>Line items</h3>
        {lines.map((line, index) => <div className="op-line-edit" key={index}>
          <input aria-label={"Item " + (index + 1)} required value={line.title} onChange={event => editLine(index, { title: event.target.value })}/>
          <input aria-label={"Quantity " + (index + 1)} type="number" required min="1" value={line.quantity} onChange={event => editLine(index, { quantity: Number(event.target.value) })}/>
          <input aria-label={"Rate for item " + (index + 1)} type="number" required min="0" step=".01" value={line.rate} onChange={event => editLine(index, { rate: Number(event.target.value) })}/>
          <button className="op-icon" type="button" title="Remove item" onClick={() => setLines(current => current.filter((_, position) => position !== index))}><X size={15}/></button>
        </div>)}
        <select aria-label="Add catalogue item" value="" onChange={event => {
          const item = data.catalog.find(item => item.id === event.target.value);
          if (item) setLines(current => [...current, { title: item.title, rate: Number(item.amount), quantity: 1 }]);
        }}><option value="">Add from catalogue</option>{data.catalog.map(item => <option value={item.id} key={item.id}>{item.title} · {rupees(Number(item.amount))}</option>)}</select>
        <button type="button" className="op-button" onClick={() => setLines(current => [...current, { title: "", quantity: 1, rate: 0 }])}><Plus size={14}/> Add custom item</button>
      </section>}
      {collection === "bookings" && <section className="op-quote-editor"><h3>Payment schedule</h3>
        {schedule.map((item, index) => <div className="op-line-edit op-instalment" key={index}>
          <input aria-label={"Instalment " + (index + 1)} required value={item.title} onChange={event => editInstalment(index, { title: event.target.value })}/>
          <input aria-label={"Due date " + (index + 1)} type="date" required value={item.date} onChange={event => editInstalment(index, { date: event.target.value })}/>
          <input aria-label={"Instalment amount " + (index + 1)} type="number" required min="0" step=".01" value={item.amount} onChange={event => editInstalment(index, { amount: Number(event.target.value) })}/>
          <button className="op-icon" type="button" title="Remove instalment" onClick={() => setSchedule(current => current.filter((_, position) => position !== index))}><X size={15}/></button>
        </div>)}
        <button type="button" className="op-button" onClick={() => setSchedule(current => [...current, { title: "", date: day(), amount: 0 }])}><Plus size={14}/> Add instalment</button>
      </section>}
      {validation && <p role="alert" className="op-error">{validation}</p>}
      <div className="op-dialog-actions"><button type="button" className="op-button" onClick={close}>Cancel</button><button className="op-button op-primary" type="submit">Save record</button></div>
    </form>
  </Dialog>;
}

function Calendar({ rows, view, create, move, onRange }: { rows: LocalRecord[]; view: (row: LocalRecord) => void; create: (date: string) => void; move?: (id: string, date: string) => void; onRange?: (range: { from: string; to: string }) => void }) {
  const gridRef = useRef<HTMLDivElement>(null);
  const [over, setOver] = useState(""), [dragId, setDragId] = useState("");
  useFlip(gridRef, rows.map(r => r.id + r.date).join());
  const [month, setMonth] = useState(() => new Date(new Date().getFullYear(), new Date().getMonth(), 1));
  const shift = (offset: number) => setMonth(new Date(month.getFullYear(), month.getMonth() + offset, 1));
  const offset = (month.getDay() + 6) % 7;
  const count = new Date(month.getFullYear(), month.getMonth() + 1, 0).getDate();
  const cells = Math.ceil((offset + count) / 7) * 7;
  const from = dateKey(new Date(month.getFullYear(), month.getMonth(), 1 - offset)), to = dateKey(new Date(month.getFullYear(), month.getMonth(), cells - offset));
  // Live mode loads only the tasks of the visible grid (including the spill-over days of the neighbouring months).
  useEffect(() => { onRange?.({ from, to }); }, [from, to, onRange]);
  return <div className="op-panel op-calendar">
    <div className="op-calendar-bar"><h2>{new Intl.DateTimeFormat("en-IN", { month: "long", year: "numeric" }).format(month)}</h2><div className="op-actions">
      <button className="op-button" onClick={() => setMonth(new Date(new Date().getFullYear(), new Date().getMonth(), 1))}>Today</button>
      <button className="op-icon" title="Previous month" aria-label="Previous month" onClick={() => shift(-1)}><ArrowLeft size={15}/></button><button className="op-icon" title="Next month" aria-label="Next month" onClick={() => shift(1)}><ArrowRight size={15}/></button>
    </div></div>
    <div className="op-calendar-scroll"><div className="op-calendar-grid" ref={gridRef}>
      {["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"].map(name => <span key={name} className="op-weekday">{name}</span>)}
      {Array.from({ length: cells }, (_, index) => {
        const date = dateKey(new Date(month.getFullYear(), month.getMonth(), index - offset + 1));
        const inMonth = index >= offset && index < offset + count;
        return <div key={date} className={"op-day" + (inMonth ? "" : " outside") + (over === date ? " drop-active" : "")} onDragOver={move ? e => { e.preventDefault(); setOver(date); } : undefined} onDragLeave={e => { if (!(e.relatedTarget instanceof Node) || !e.currentTarget.contains(e.relatedTarget)) setOver(""); }} onDrop={move ? e => { e.preventDefault(); setOver(""); const id = e.dataTransfer.getData("text/plain"); if (id) move(id, date); } : undefined}>
          <button className={"op-day-number" + (date === day() ? " today" : "")} onClick={() => create(date)} title={"Create activity for " + formatDay(date)}>{Number(date.slice(-2))}</button>
          {rows.filter(row => row.date === date).map(row => <button key={row.id} data-flip={row.id} data-kind={String(row.kind ?? "")} className={"op-event" + (dragId === row.id ? " is-dragging" : "")} draggable={!!move} onDragStart={e => { e.dataTransfer.effectAllowed = "move"; e.dataTransfer.setData("text/plain", row.id); setDragId(row.id); }} onDragEnd={() => { setOver(""); setDragId(""); }} onClick={() => view(row)} title={row.title + (move ? " · drag to another day to reschedule" : "")}>{row.title}</button>)}
        </div>;
      })}
    </div></div>
  </div>;
}

const mayNot = (row: LocalRecord) => row.dnd === "Yes" || row.consent === "Refused";

function Detail({ collection, row, data, people, owners, customFields, close, edit, openLead, live }: {
  collection: string; row: LocalRecord; data: OpsData; people: Person[]; owners: string[]; customFields: Field[];
  close: () => void; edit?: () => void; openLead: (id: string) => void; live: boolean;
}) {
  const customer = people.find(person => person.id === (row.customer || row.leadId));
  const contacts = collection === "companies" ? (data.contacts || []).filter(contact => contact.company === row.title) : [];
  const opportunities = collection === "companies" ? people.filter(person => person.company === row.title) : [];
  const payments = collection === "bookings" ? (data.payments || []).filter(payment => payment.booking === row.id) : [];
  const paid = payments.filter(payment => payment.status === "Paid").reduce((sum, payment) => sum + Number(payment.amount), 0);
  const total = quoteTotal(row);
  const printable = collection === "quotes" || collection === "payments";
  // Signed in, a payment is a saved record: only a received one may be called a receipt.
  const received = live && row.status === "Paid";
  const title = collection !== "payments" ? row.title : !live ? "Simulated receipt" : received ? "Payment receipt" : "Payment record (not yet received)";
  const note = collection !== "payments" ? `Local preview · ${row.title}` : !live ? "Local preview · Simulated payment receipt" : received ? "Recorded by your team. This is not a bank or payment gateway confirmation." : "This payment is still pending. This is not a receipt.";
  const content=<>
    <div className="op-print-region">
      {printable && <p className="op-muted">{note}</p>}
      {customer && <button className="op-inline" onClick={() => { close(); openLead(customer.id); }}>{customer.name}<ArrowRight size={14}/></button>}
      {collection==="contacts"&&mayNot(row)&&<p className="business-warning" role="note">This person asked not to be contacted. Do not call or message them.</p>}
      {collection==="contacts"&&!mayNot(row)&&<button className="op-button" onClick={()=>{close();window.location.hash=customer?"telecalling/call-"+customer.id:"telecalling"}}><Phone size={14}/> {customer?"Simulate customer call":"Open calling workspace"}</button>}
      <dl className="op-detail-fields">{[...fieldSetup(collection, owners, data), ...(collection === "contacts" ? customFields : [])].map(field => <div key={field.key}><dt>{field.label}</dt><dd>{field.key === "date" ? formatDay(row.date) : field.key === "amount" ? rupees(Number(row.amount)) : row[field.key] || "—"}</dd></div>)}
      {collection === "payments" && <div><dt>Booking</dt><dd>{data.bookings.find(item => item.id === row.booking)?.title || "—"}</dd></div>}</dl>
      {collection === "quotes" && <>
        <div className="op-table-wrap"><table className="op-table"><thead><tr><th>Item</th><th>Qty</th><th>Rate</th><th>Total</th></tr></thead><tbody>
          {readList<Line>(row.lines).map((line, index) => <tr key={index}><td>{line.title}</td><td>{line.quantity}</td><td>{rupees(line.rate)}</td><td>{rupees(line.rate * line.quantity)}</td></tr>)}
        </tbody></table></div>
        <dl className="op-detail-fields"><div><dt>Subtotal</dt><dd>{rupees(total.subtotal)}</dd></div><div><dt>Discount</dt><dd>{rupees(total.discount)}</dd></div><div><dt>Tax</dt><dd>{rupees(total.tax)}</dd></div><div><dt>Total</dt><dd><strong>{rupees(total.total)}</strong></dd></div></dl>
      </>}
      {collection === "bookings" && <section>
        <h3>Payment schedule</h3>
        {readList<Instalment>(row.schedule).map((item, index) => <p key={index}>{item.title} · {formatDay(item.date)} · {rupees(item.amount)}</p>)}
        {!readList<Instalment>(row.schedule).length && <p className="op-muted">No instalments configured.</p>}
        <h3>Payment history</h3><p className="op-muted">Paid {rupees(paid)} · Outstanding {rupees(Math.max(0, Number(row.amount) - paid))}</p>
        {payments.map(payment => <p key={payment.id}>{payment.title} · {formatDay(payment.date)} · {rupees(Number(payment.amount))} · {payment.status}</p>)}
        {!payments.length && <p className="op-muted">No payments recorded.</p>}
      </section>}
      {collection === "companies" && <section><h3>Related contacts</h3>{contacts.map(person => <p key={person.id}>{person.title} · {person.relation || "Contact"}</p>)}{!contacts.length && <p className="op-muted">No related contacts.</p>}<h3>Pipeline records</h3>
        {opportunities.map(person => <button key={person.id} className="op-inline" onClick={() => { close(); openLead(person.id); }}>{person.name} · {person.stage}<ArrowRight size={14}/></button>)}
      </section>}
      {collection === "contacts" && row.leadId && <section><h3>Communication activity</h3>{!(data.inbox || []).some(item => item.customer === row.leadId) && <p className="op-muted">No conversations linked.</p>}{(data.inbox || []).filter(item => item.customer === row.leadId).flatMap(item => readList<Message>(item.messages).map(message => <p key={item.id + message.id}>{item.channel} · {message.text}</p>))}</section>}
    </div>
    <div className="op-dialog-actions">{printable && <button className="op-button" onClick={() => window.print()}><Printer size={15}/> {received && collection === "payments" ? "Print receipt" : "Print preview"}</button>}{edit && <button className="op-button op-primary" onClick={edit}>Edit record</button>}</div>
  </>;
  return printable?<Dialog title={title} close={close}>{content}</Dialog>:<Drawer isOpen size="lg" onOpenChange={open=>{if(!open)close()}} aria-label={title}><DrawerHeader title={title}/><DrawerBody>{content}</DrawerBody></Drawer>;
}

const channelIcons = [MessageCircle, Mail, Inbox, MessageCircle, Phone];
function ConversationInbox({ data, update, people, owners, notify, openLead, readOnly }: {
  data: OpsData; update: (collection: string, change: (rows: LocalRecord[]) => LocalRecord[]) => void;
  people: Person[]; owners: string[]; readOnly: boolean; notify: (message: string) => void; openLead: (id: string) => void;
}) {
  const [query, setQuery] = useState("");
  const [channel, setChannel] = useState("");
  const [status, setStatus] = useState("Open");
  const [selected, setSelected] = useState("");
  const [draft, setDraft] = useState("");
  const [note, setNote] = useState(false);
  const [attachment, setAttachment] = useState("");
  const [summary, setSummary] = useState(false);
  const [newId, setNewId] = useState("");
  const [newChannel, setNewChannel] = useState(channels[0]);
  const [creating, setCreating] = useState(false);
  const [mobileConversation, setMobileConversation] = useState(false);
  const filtered = data.inbox.filter(item => (!status || item.status === status) && (!channel || item.channel === channel) && item.title.toLowerCase().includes(query.trim().toLowerCase()));
  const active = data.inbox.find(item => item.id === selected) || filtered[0];
  const customer = people.find(person => person.id === active?.customer);
  const messages = readList<Message>(active?.messages);
  const change = (partial: Record<string, string>) => active && update("inbox", rows => rows.map(row => row.id === active.id ? { ...row, ...partial } : row));
  const activate = (row: LocalRecord) => {
    setSelected(row.id); setDraft(""); setAttachment(""); setSummary(false); setNote(false); setMobileConversation(true);
    if (!readOnly && row.unread === "yes") update("inbox", rows => rows.map(item => item.id === row.id ? { ...item, unread: "no" } : item));
  };
  const send = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (readOnly || (!draft.trim() && !attachment)) return;
    const time = timeLabel(new Date());
    change({ messages: JSON.stringify([...messages, { id: uid(), kind: note ? "note" : "reply", text: [draft.trim(), attachment && "Attachment: " + attachment].filter(Boolean).join("\n"), time }]), date: day(), unread: "no" });
    setDraft(""); setAttachment("");
    notify(note ? "Internal note saved." : "Simulated reply saved.");
  };
  return <>
    <div className={"op-inbox op-panel" + (mobileConversation ? " show-conversation" : "")}>
      <aside className="op-thread-list" aria-label="Conversations">
        <div className="op-thread-filters">
          <button className="op-button op-primary" disabled={readOnly} onClick={() => setCreating(true)}><Plus size={16}/> New conversation</button>
          <label className="op-search"><Search size={15}/><input aria-label="Search conversations" placeholder="Search conversations" value={query} onChange={event => { setQuery(event.target.value); setSelected(""); }}/></label>
          <div className="op-actions">
            <select aria-label="Conversation status" value={status} onChange={event => { setStatus(event.target.value); setSelected(""); }}><option value="">All statuses</option><option>Open</option><option>Resolved</option></select>
            <select aria-label="Channel" value={channel} onChange={event => { setChannel(event.target.value); setSelected(""); }}><option value="">All channels</option>{channels.map(item => <option key={item}>{item}</option>)}</select>
          </div>
        </div>
        {filtered.map(item => {
          const ChannelIcon = channelIcons[channels.indexOf(item.channel)] || Inbox;
          const last = readList<Message>(item.messages).at(-1);
          return <button key={item.id} className={"op-thread " + (item.id === active?.id ? "selected" : "")} onClick={() => activate(item)}><span className="op-avatar" aria-hidden="true">{initials(item.title)}</span><span><strong>{item.title}{item.unread === "yes" && <i className="op-unread" aria-label="Unread"/>}</strong><small>{last?.text || "Conversation created"}</small><span className="op-channel"><ChannelIcon size={12}/>{item.channel}</span></span></button>;
        })}
        {filtered.length === 0 && <Empty>No conversations match these filters.</Empty>}
      </aside>
      {active ? <>
        <section className="op-conversation">
          <div className="op-conversation-top"><button className="op-icon op-back" title="Back to conversations" onClick={() => setMobileConversation(false)}><ArrowLeft size={16}/></button><div><h2>{active.title}</h2><p>{active.channel} · Simulated channel</p></div><button className="op-button" disabled={readOnly} onClick={() => { change({ status: active.status === "Open" ? "Resolved" : "Open", unread: "no" }); setSelected(active.id); notify(active.status === "Open" ? "Conversation resolved." : "Conversation reopened."); }}><CircleCheck size={15}/>{active.status === "Open" ? "Resolve" : "Reopen"}</button></div>
          <div className="op-messages" aria-live="polite">
            <p className="op-timestamp">{formatDay(active.date)}</p>
            {!messages.length && <Empty>Start this simulated conversation with a reply or an internal note.</Empty>}
            {messages.map(message => <article key={message.id} className={"op-message " + message.kind}><strong>{message.kind === "customer" ? active.title : message.kind === "note" ? "Internal note" : "Workspace team"}</strong><p>{message.text}</p><small>{message.time}</small></article>)}
            {summary && <article className="op-summary"><strong>Conversation summary · Simulated</strong><p>{messages.filter(message => message.kind === "customer").map(message => message.text).join(" ") || "No customer messages yet."}</p><small>Source · visible customer messages</small></article>}
          </div>
          <form className="op-composer" onSubmit={send}>
            <div className="op-actions"><button type="button" aria-pressed={!note} className={"op-tab " + (!note ? "active" : "")} onClick={() => setNote(false)}>Reply</button><button type="button" aria-pressed={note} className={"op-tab " + (note ? "active" : "")} onClick={() => setNote(true)}>Internal note</button></div>
            <textarea aria-label={note ? "Internal note" : "Reply"} placeholder={note ? "Write an internal note…" : "Write a simulated reply…"} value={draft} onChange={event => setDraft(event.target.value)}/>
            <div className="op-composer-controls">
              <label className="op-icon op-attachment" title="Attach a local file"><Paperclip size={16}/><input type="file" aria-label="Attach a local file" onChange={event => setAttachment(event.target.files?.[0]?.name || "")}/></label>
              {!note && <select aria-label="Reply template" value="" onChange={event => setDraft(event.target.value)}><option value="">Templates</option><option value="Thank you for reaching out. I’ll check availability and respond shortly.">Availability follow-up</option><option value="Thank you for your enquiry. I’ll share an itemised estimate after confirming your requirements.">Share an estimate</option></select>}
              {!note && <button type="button" className="op-button" onClick={() => setDraft("Hi " + active.title.split(" ")[0] + ", thanks for reaching out. I’ll review your request and get back to you with the next available options.")}>Suggest reply</button>}
              <button className="op-button op-primary op-send" type="submit" disabled={readOnly || (!draft.trim() && !attachment)}><Send size={15}/>{note ? "Add note" : "Simulate reply"}</button>
            </div>
            {attachment && <p className="op-muted">{attachment} <button className="op-inline" type="button" onClick={() => setAttachment("")}>Remove</button></p>}
          </form>
        </section>
        <aside className="op-customer" aria-label="Customer details">
          <span className="op-avatar" aria-hidden="true">{initials(active.title)}</span><h3>{active.title}</h3>
          <p>{customer?.email || "No email recorded"}</p><p>{customer?.phone || "No phone recorded"}</p>
          {customer && <button className="op-inline" onClick={() => openLead(customer.id)}>Open CRM record <ArrowRight size={14}/></button>}
          <hr/><label>Assigned to<select aria-label="Assigned to" disabled={readOnly} value={active.owner} onChange={event => { change({ owner: event.target.value }); notify("Conversation assignment updated."); }}>{owners.map(owner => <option key={owner}>{owner}</option>)}</select></label>
          <label>Tags<input readOnly={readOnly} key={active.id + active.tags} defaultValue={active.tags} placeholder="Add tags, separated by commas" onBlur={event => { if (event.target.value !== active.tags) change({ tags: event.target.value }); }}/></label>
          <button className="op-button" onClick={() => setSummary(value => !value)}>{summary ? "Hide summary" : "Summarise conversation"}</button>
          <button className="op-button" disabled={readOnly} onClick={() => { update("tasks", rows => [...rows, record(uid(), "Follow up with " + active.title, { owner: active.owner, customer: active.customer, date: day(1), status: "Open", kind: "Follow-up", priority: "Normal", reminder: "On due date", recurrence: "Once" })]); notify("Follow-up added for tomorrow."); }}><CalendarDays size={15}/> Create follow-up</button>
        </aside>
      </> : <section className="op-conversation"><Empty>Select or start a conversation.</Empty></section>}
    </div>
    {creating && <Dialog title="New simulated conversation" close={() => setCreating(false)}><form className="op-editor" onSubmit={event => {
      event.preventDefault(); const person = people.find(item => item.id === newId); if (!person) return;
      const existing = data.inbox.find(item => item.customer === person.id && item.channel === newChannel);
      const item = existing || record(uid(), person.name, { customer: person.id, channel: newChannel, status: "Open", unread: "no", owner: person.owner || owners[0], tags: "", date: day(), messages: "[]" });
      if (!existing) update("inbox", rows => [item, ...rows]);
      setCreating(false); setStatus(item.status); setChannel(""); setQuery(""); activate(item);
    }}><label>Customer<select aria-label="Customer" required value={newId} onChange={event => setNewId(event.target.value)}><option value="">Select CRM record</option>{people.map(person => <option key={person.id} value={person.id}>{person.name}</option>)}</select></label>
      <label>Channel<select aria-label="Channel" value={newChannel} onChange={event => setNewChannel(event.target.value)}>{channels.map(item => <option key={item}>{item}</option>)}</select></label>
      <div className="op-dialog-actions"><button className="op-button op-primary">Open conversation</button></div>
    </form></Dialog>}
  </>;
}

function Analytics({ campaigns, people, conversations, figures }: { campaigns: LocalRecord[]; people: Person[]; conversations: LocalRecord[]; figures?: ReturnType<typeof leadFigures> }) {
  const [mode, setMode] = useState("Attribution");
  // Analytics passes the counts of the workspace's lead records; Marketing shows what each campaign reports.
  const reported = campaigns.reduce((sum, row) => ({
    amount: sum.amount + Number(row.amount), leads: sum.leads + Number(row.leads),
    qualified: sum.qualified + Number(row.qualified), conversions: sum.conversions + Number(row.conversions)
  }), { amount: 0, leads: 0, qualified: 0, conversions: 0 });
  const totals = figures ? { ...figures, amount: reported.amount } : reported;
  const grouped = (key: "stage" | "owner" | "source") => [...new Set(people.map(person => person[key] || "Unassigned"))].map(value => ({ name: value, value: people.filter(person => (person[key] || "Unassigned") === value).length }));
  const sources = figures ? grouped("source") : [...new Set(campaigns.map(row => row.source))].map(source => ({ name: source, value: campaigns.filter(row => row.source === source).reduce((sum, row) => sum + Number(row.leads), 0) }));
  const cost = (count: number) => totals.amount && count ? rupees(totals.amount / count) : "—";
  const metrics = [["Spend", rupees(totals.amount)], ["Cost per lead", cost(totals.leads)], ["Cost per qualified lead", cost(totals.qualified)], ["Cost per conversion", cost(totals.conversions)]];
  const funnel = [{ name: "Leads", value: totals.leads }, { name: "Qualified", value: totals.qualified }, { name: "Conversions", value: totals.conversions }];
  const series = mode === "Sales" ? grouped("stage") : mode === "Team" ? grouped("owner") : mode === "Communication" ? channels.map(channel => ({ name: channel, value: conversations.filter(item => item.channel === channel).length })) : sources;
  const peak = Math.max(1, ...series.map(item => item.value));
  const insight = [...sources].sort((a, b) => b.value - a.value)[0];
  return <div className="op-analytics">
    <div className="op-metrics op-panel">{metrics.map(([name, value]) => <div key={name}><p>{name}</p><strong>{value}</strong></div>)}</div>
    <div className="op-report-grid">
      <section className="op-panel op-report"><header><h2>Performance breakdown</h2><select aria-label="Report dimension" value={mode} onChange={event => setMode(event.target.value)}>{["Attribution", "Sales", "Team", "Communication"].map(item => <option key={item}>{item}</option>)}</select></header>
        {series.length ? series.map(item => <div className="op-bar-row" key={item.name}><span>{item.name}</span><div className="op-bar-track"><i style={{ width: 100 * item.value / peak + "%" }}/></div><strong>{item.value}</strong></div>) : <Empty>No activity for this selection.</Empty>}
        {mode === "Sales" && <p className="op-muted">Pipeline value {rupees(people.reduce((sum, person) => sum + (person.value || 0), 0))} · Lost {people.filter(person => /lost/i.test(person.stage || "")).length}</p>}
      </section>
      <section className="op-panel op-report"><header><h2>{figures ? "Lead funnel" : "Campaign funnel"}</h2></header>
        {funnel.map(item => <div className="op-bar-row" key={item.name}><span>{item.name}</span><div className="op-bar-track"><i style={{ width: totals.leads ? 100 * item.value / totals.leads + "%" : 0 }}/></div><strong>{item.value}</strong></div>)}
        <p className="op-muted">{totals.leads ? (100 * totals.conversions / totals.leads).toFixed(1) + "% of " + (figures ? "leads" : "attributed leads") + " converted." : figures ? "No leads in this period." : "No attributed leads in this period."}</p>
      </section>
    </div>
    {insight && <div className="op-insight op-panel"><strong>{figures ? "From your records" : "Simulated insight"}</strong><p>{figures ? `${insight.name} is the source of the most leads in this period (${insight.value}).` : `${insight.name} generated the most leads in this campaign period (${insight.value}). Review its cost per conversion before adjusting spend.`}</p></div>}
  </div>;
}

function IntegrationSetup({ rows, update, notify, readOnly }: { readOnly: boolean; rows: LocalRecord[]; update: (change: (rows: LocalRecord[]) => LocalRecord[]) => void; notify: (message: string) => void }) {
  const sources = ["Meta Ads", "Google Ads", "Website forms", "WhatsApp", "External lead sources"];
  const [editing, setEditing] = useState("");
  return <div className="op-panel op-integrations">
    {sources.map(source => <div key={source}><div><strong>{source}</strong><p className="op-muted">{rows.some(row => row.id === source) ? "Simulated configuration saved" : "Not connected"}</p></div><button className="op-button" disabled={readOnly} onClick={() => setEditing(source)}><Settings2 size={15}/> Configure</button></div>)}
    {editing && <Dialog title={"Configure " + editing} close={() => setEditing("")}><form className="op-editor" onSubmit={event => {
      event.preventDefault(); const form = new FormData(event.currentTarget);
      update(current => [...current.filter(row => row.id !== editing), record(editing, editing, { account: String(form.get("account")), notes: String(form.get("notes")) })]); setEditing(""); notify("Simulated configuration saved.");
    }}><p className="op-muted">Enter a demonstration label for an advertising account, form or source.</p>
      <label>Source label<input name="account" required defaultValue={rows.find(row => row.id === editing)?.account}/></label>
      <label>Attribution notes<textarea name="notes" defaultValue={rows.find(row => row.id === editing)?.notes}/></label>
      <div className="op-dialog-actions"><button className="op-button op-primary">Save configuration</button></div>
    </form></Dialog>}
  </div>;
}

const columns: Record<string, string[]> = {
  contacts: ["email", "company", "relation", "owner"], companies: ["sector", "city", "owner", "status"],
  tasks: ["kind", "date", "owner", "priority", "status"], catalog: ["category", "amount", "status"],
  quotes: ["customer", "date", "total", "status"], bookings: ["customer", "date", "amount", "balance", "status"],
  payments: ["booking", "date", "amount", "method", "status"], marketing: ["source", "amount", "leads", "qualified", "conversions", "status"]
};

function OperationalPage({ page, route, title, itemName, people, owners, data, update, openLead, notify, readOnly, customFields, live }: {
  page: string; route: string; title: string; itemName: string; people: Person[]; owners: string[]; data: OpsData; readOnly: boolean; customFields: Field[];
  /** Live mode: writes go to the API instead of the local store. */
  live?: LiveOps;
  update: (collection: string, change: (rows: LocalRecord[]) => LocalRecord[]) => void; openLead: (id: string) => void; notify: (message: string) => void;
}) {
  const collection = page === "calendar" ? "tasks" : page;
  const [query, setQuery] = useState("");
  const [filter, setFilter] = useState("");
  const [scope, setScope] = useState("All tasks");
  const [part, setPart] = useState(0);
  const [sort, setSort] = useState({ field: "title", ascending: true });
  const [editing, setEditing] = useState<LocalRecord|undefined>(()=>route.startsWith("new")&&!readOnly?record(uid(),"",{date:day(),kind:page==="calendar"?"Appointment":"Task",customer:route.startsWith("new-")?route.slice(4):""}):undefined);
  const [viewId, setViewId] = useState(() => data[collection]?.some(row => row.id === route) || (live && route && !route.startsWith("new") && route !== "overdue") ? route : "");
  const [deleteId, setDeleteId] = useState("");
  const [period, setPeriod] = useState("30");
  const [compare, setCompare] = useState(false);
  const [marketingTab, setMarketingTab] = useState("Campaigns");
  // Live mode: the API searches, filters, sorts and pages; the calendar loads its visible range; links open by id.
  const liveCollection = collection as keyof typeof LIVE_SORTS;
  const liveParams = live ? { ...live.listParams(liveCollection, { query, status: filter, scope, sort }), overdue: route === "overdue" ? "true" : undefined } : {};
  const livePage = useLiveRows(live && page !== "calendar" ? live : null, collection, liveParams, 10);
  const [range, setRange] = useState<{ from: string; to: string } | null>(null);
  const calendarRows = useLiveTaskRange(live && page === "calendar" ? live : null, range);
  const workload = useTaskWorkload(live && page === "tasks" ? live : null);
  const linked = useLiveRow(live ?? null, collection, viewId);
  const bookingChoices = useBookingChoices(live ?? null, collection === "payments");
  const rows = live ? (page === "calendar" ? calendarRows : livePage.rows) : data[collection] || [];
  const active = rows.find(row => row.id === viewId) ?? linked;
  const target = rows.find(row => row.id === deleteId);
  const isReport = page === "marketing" || page === "analytics";
  // Signed in, Analytics is computed by the API from the unit's records; Marketing stays local until campaigns are connected.
  const signedIn = Boolean(useLive());
  const liveReport = signedIn && page === "analytics";
  const report = useLiveAnalytics(liveReport, Number(period) || 30);
  const { workspace, data: records, b } = useBusiness();
  const ruled = isRuled(workspace.industry);
  const sample = isSeedWorkspace(workspace.id);
  const unitMembers = useUnitMembers();
  const isList = page !== "calendar" && page !== "analytics";
  const fields = fieldSetup(collection, owners, data);
  const columnNames = (columns[collection] || []).map(key => ({ key, label: fields.find(field => field.key === key)?.label || ({ customer: "Customer", booking: "Booking", total: "Total", balance: "Outstanding" })[key as "customer" | "booking" | "total" | "balance"] || key }));
  const campaigns = data.marketing.filter(row => !period || (row.date >= day(-Number(period)) && row.date <= day()));
  const previousCampaigns = period ? data.marketing.filter(row => row.date >= day(-2 * Number(period)) && row.date < day(-Number(period))) : [];
  const filters = live ? LIVE_STATUSES[liveCollection] ?? [] : [...new Set(rows.map(row => row.status).filter(Boolean))];
  const visible = live ? rows : rows.filter(row => (route!=="overdue"||row.status!=="Done"&&row.date<day()) && (!filter || row.status === filter) && (scope === "All tasks" || (scope === "Due today" ? row.status !== "Done" && row.date === day() : scope === "My tasks" ? row.owner === owners[0] : row.owner !== owners[0])) &&
    (page !== "marketing" || !period || campaigns.some(campaign => campaign.id === row.id)) &&
    (!query || Object.values(row).some(value => value?.toLowerCase().includes(query.trim().toLowerCase()))));
  const raw = (row: LocalRecord, key: string) => {
    if (key === "customer") return people.find(person => person.id === row.customer)?.name || "—";
    if (key === "booking") return (live ? bookingChoices : data.bookings).find(booking => booking.id === row.booking)?.title || "—";
    if (key === "total") return quoteTotal(row).total;
    if (key === "balance" && row.balance !== undefined) return Number(row.balance);
    if (key === "balance") return Math.max(0, Number(row.amount) - data.payments.filter(payment => payment.booking === row.id && payment.status === "Paid").reduce((sum, payment) => sum + Number(payment.amount), 0));
    if (key === "amount" || ["leads", "qualified", "conversions"].includes(key)) return Number(row[key]);
    return row[key] || "";
  };
  const sorted = live ? visible : [...visible].sort((a, b) => String(raw(a, sort.field)).localeCompare(String(raw(b, sort.field)), undefined, { numeric: true }) * (sort.ascending ? 1 : -1));
  const pageIndex = live ? 0 : Math.min(part, Math.max(0, Math.ceil(sorted.length / 10) - 1));
  const sortable = (key: string) => !live || key in (LIVE_SORTS[liveCollection] ?? {});
  // Company drawer: its people come from the API (contacts of that company), not from the current page.
  const companyPeople = useLiveRows(live && collection === "companies" && active ? live : null, "contacts", { accountId: active?.id }, 100);
  // Booking drawer: its payments come from the API. Payment form and receipt: the bookings to choose from.
  const bookingPayments = useLiveRows(live && collection === "bookings" && active ? live : null, "payments", { bookingId: active?.id }, 100);
  const detailData = live && collection === "companies" && active ? { ...data, contacts: companyPeople.rows.map(row => ({ ...row, company: active.title })) }
    : live && collection === "bookings" && active ? { ...data, payments: bookingPayments.rows }
    : live && collection === "payments" ? { ...data, bookings: bookingChoices } : data;
  const editorData = live && collection === "payments" ? { ...data, bookings: bookingChoices } : data;
  const inPeriod = (date?: string) => !period || (!!date && date.slice(0, 10) >= day(-Number(period)) && date.slice(0, 10) <= day());
  const periodLeads = people.filter(person => inPeriod(person.created));
  const figures = page === "analytics" ? { ...leadFigures(periodLeads, records.stages, new Set()), qualified: qualifiedLeads(periodLeads.map(person => ({ ...person, stage: person.stage || "" })), records.stages, b.qualifications, workspace.industry).length } : undefined;
  // Spend on the Analytics page is the workspace's own; example campaigns are shown apart from it.
  const sampleCampaigns = ruled ? campaigns.filter(isSampleCampaign) : [];
  const ownCampaigns = ruled && page === "analytics" ? campaigns.filter(row => !isSampleCampaign(row)) : campaigns;
  const previousLeads = period ? people.filter(person => { const date = (person.created || "").slice(0, 10); return date >= day(-2 * Number(period)) && date < day(-Number(period)); }) : [];
  const render = (row: LocalRecord, key: string) => {
    const value = raw(row, key);
    if (key === "status") return <Status value={String(value)}/>;
    if (key === "date") return formatDay(String(value));
    if (["amount", "total", "balance"].includes(key)) return rupees(Number(value));
    return String(value || (value === 0 ? "0" : "—"));
  };
  const save = (row: LocalRecord) => {
    if (live) { void live.save(liveCollection, row, !rows.some(item => item.id === row.id) && linked?.id !== row.id).then(() => { setEditing(undefined); notify(itemName + " saved."); }, e => notify(errorText(e))); return; }
    update(collection, current => current.some(item => item.id === row.id) ? current.map(item => item.id === row.id ? row : item) : [row, ...current]);
    if (collection === "companies") {
      const before = rows.find(item => item.id === row.id);
      if (before && before.title !== row.title) update("contacts", current => current.map(contact => contact.company === before.title ? { ...contact, company: row.title } : contact));
    }
    setEditing(undefined); notify(itemName + " saved.");
  };
  const remove = () => {
    if (!target) return;
    if (live) { void live.remove(liveCollection, target).then(() => { setDeleteId(""); notify(itemName + " deleted."); }, e => notify(errorText(e))); return; }
    if (collection === "bookings" && data.payments.some(payment => payment.booking === target.id)) { setDeleteId(""); notify("Remove the related payments before deleting this booking."); return; }
    update(collection, current => current.filter(row => row.id !== target.id)); setDeleteId(""); notify(itemName + " deleted.");
  };
  const create = (date = day()) => setEditing(record(uid(), "", { date }));
  return <section className="op-page">
    {(page === "contacts" || page === "companies") && <div className="segmented" role="group" aria-label="Customer type"><button aria-pressed={page === "contacts"} onClick={() => navigate("contacts")}>People</button><button aria-pressed={page === "companies"} onClick={() => navigate("companies")}>Companies</button></div>}
    <header className="op-title"><div><h1>{title}</h1><p>{live && page === "payments" ? "Record payments received from customers and print a receipt. Your team enters them; no money is collected here." : descriptions[page]}</p></div><div className="op-actions">
      {isReport && <select aria-label="Report period" value={period} onChange={event => { setPeriod(event.target.value); setPart(0); }}>{liveReport ? LIVE_PERIODS.map(([value, label]) => <option key={value} value={value}>{label}</option>) : <><option value="30">Last 30 days</option><option value="90">Last 90 days</option><option value="">All time</option></>}</select>}
      {(isList || page === "analytics") && <button className="op-button" onClick={() => { const request = live && page !== "analytics" ? live.exportRequest(liveCollection, { query, status: filter, scope, sort }, route === "overdue" ? "true" : undefined) : null; if (request) downloadFromApi(request.path, request.query); else if (liveReport) { if (report.data) downloadCsv("analytics.csv", analyticsRows(report.data, id => unitMembers?.nameOf(id) ?? "Unassigned")); } else if (figures) downloadCsv("analytics.csv", [["Measure", "Value"], ["Leads", String(figures.leads)], ["Qualified", String(figures.qualified)], ["Conversions", String(figures.conversions)]]); else csv(page, sorted); }} disabled={liveReport && !report.data}><ArrowDownToLine size={15}/> Export</button>}
      {page !== "analytics" && !readOnly && <button className="op-button op-primary" onClick={() => create()}><Plus size={16}/> New {itemName.toLowerCase()}</button>}
    </div></header>
    {page === "marketing" && <nav className="op-tabs" aria-label="Marketing views">{["Campaigns", "Integrations"].map(tab => <button key={tab} aria-pressed={marketingTab === tab} onClick={() => setMarketingTab(tab)} className={"op-tab " + (marketingTab === tab ? "active" : "")}>{tab}</button>)}</nav>}
    {isReport && marketingTab !== "Integrations" && <>
      {!liveReport && (sample || campaigns.some(row => row.id.startsWith("campaign-"))) && <p className="business-warning" role="note">Sample data: this demo includes example {page === "analytics" ? "records and campaign spend" : "campaigns"}, not real results.</p>}
      {period && <label className="op-comparison"><input type="checkbox" checked={compare} onChange={event => setCompare(event.target.checked)}/> Compare with prior period</label>}
      {liveReport ? (report.data ? <LiveAnalyticsView data={report.data} compare={compare}/> : report.isError ? <Empty>Analytics could not be loaded. Try again in a moment.</Empty> : <Empty>Loading analytics…</Empty>) : <Analytics figures={figures} campaigns={ownCampaigns} people={periodLeads} conversations={data.inbox.filter(conversation => inPeriod(conversation.date))}/>}
      {!liveReport && page === "analytics" && sampleCampaigns.length > 0 && <section className="op-panel op-insight" aria-label="Sample campaign data"><strong>Sample campaign data, not your results</strong><p>{rupees(sampleCampaigns.reduce((sum, row) => sum + Number(row.amount), 0))} example spend for {sampleCampaigns.reduce((sum, row) => sum + Number(row.leads), 0)} example leads. It is not included in the figures above.</p></section>}
      {compare && period && !liveReport && <div className="op-panel op-insight"><strong>Previous {period} days</strong><p>{figures ? previousLeads.length : previousCampaigns.reduce((sum, row) => sum + Number(row.leads), 0)} leads · {rupees(previousCampaigns.filter(row => !ruled || page !== "analytics" || !isSampleCampaign(row)).reduce((sum, row) => sum + Number(row.amount), 0))} spend{ruled && page === "marketing" && previousCampaigns.some(isSampleCampaign) ? " (includes sample data)" : ""}</p></div>}
    </>}
    {page === "marketing" && marketingTab === "Integrations" && <IntegrationSetup readOnly={readOnly} rows={data.integrations} update={change => update("integrations", change)} notify={notify}/>}
    {page === "calendar" && <Calendar rows={rows} onRange={live ? setRange : undefined} view={row => setViewId(row.id)} create={date => { if (!readOnly) create(date); }} move={readOnly ? undefined : (id, date) => { const row = rows.find(r => r.id === id); if (!row || row.date === date) return; if (live) { void live.move(row, date).then(() => notify(`${row.title || itemName} moved to ${formatDay(date)}`), e => notify(errorText(e))); return; } update(collection, list => list.map(r => r.id === id ? { ...r, date } : r)); notify(`${row.title || itemName} moved to ${formatDay(date)}`); }}/>}
    {isList && marketingTab !== "Integrations" && <div className="op-panel">
      {page === "tasks" && workload.length > 0 && <ul className="op-workload" aria-label="Workload by owner" style={{ display: "flex", flexWrap: "wrap", gap: 8, listStyle: "none", margin: "0 0 12px", padding: 0 }}>{workload.map(item => <li key={item.ownerUserId ?? "none"} className="op-muted"><strong>{item.name}</strong>: {item.open} open{item.overdue ? `, ${item.overdue} overdue` : ""}{item.dueToday ? `, ${item.dueToday} due today` : ""}</li>)}</ul>}
      <div className="op-toolbar"><SearchField shape="rounded" aria-label={"Search " + title.toLowerCase()} placeholder={"Search " + title.toLowerCase()} value={query} onChange={value=>{setQuery(value);setPart(0);}}/>
      {page === "tasks" && <select aria-label="Task scope" value={scope} onChange={event => { setScope(event.target.value); setPart(0); }}><option>All tasks</option><option>My tasks</option><option>Team tasks</option><option>Due today</option></select>}
      {filters.length > 0 && <select aria-label="Filter by status" value={filter} onChange={event => { setFilter(event.target.value); setPart(0); }}><option value="">All statuses</option>{filters.map(value => <option key={value}>{value}</option>)}</select>}
      <span className="op-muted">{live ? `Page ${livePage.page}${livePage.fetching ? " · loading…" : ""}` : `${sorted.length} ${sorted.length === 1 ? "record" : "records"}`}</span></div>
      {sorted.length ? <div className="op-table-wrap"><table className="op-table">
        <thead><tr>{[{ key: "title", label: "Name" }, ...columnNames].map(column => <th key={column.key} aria-sort={sort.field === column.key ? sort.ascending ? "ascending" : "descending" : "none"}><button disabled={!sortable(column.key)} onClick={() => setSort(current => ({ field: column.key, ascending: current.field === column.key ? !current.ascending : true }))}>{column.label} {sort.field === column.key && <ChevronDown size={12} className={sort.ascending ? "op-ascending" : ""}/>}</button></th>)}<th>Actions</th></tr></thead>
        <tbody>{sorted.slice(pageIndex * 10, pageIndex * 10 + 10).map(row => <tr key={row.id}>
          <td><button className="op-record-link" onClick={() => setViewId(row.id)}>{collection === "contacts" && <Avatar size="sm" color="blue" initials={initials(row.title)} aria-hidden="true"/>}{collection === "companies" && <Building2 size={15}/>} {row.title}</button>{ruled && collection === "marketing" && isSampleCampaign(row) && <Chip variant="subtle" color="neutral">Sample</Chip>}</td>
          {columnNames.map(column => <td key={column.key}>{render(row, column.key)}</td>)}
          <td><div className="op-actions">{collection === "tasks" && row.status !== "Done" && !readOnly && <button className="op-icon" title={"Complete " + row.title} onClick={() => {
            if (live) { void live.complete(row).then(() => notify("Task completed."), e => notify(errorText(e))); return; }
            update(collection, current => {
              const next = current.map(item => item.id === row.id ? { ...item, status: "Done" } : item);
              if (!["Daily", "Weekly", "Monthly"].includes(row.recurrence)) return next;
              const due = new Date(row.date + "T12:00:00");
              if (row.recurrence === "Monthly") due.setMonth(due.getMonth() + 1);
              else due.setDate(due.getDate() + (row.recurrence === "Weekly" ? 7 : 1));
              return [...next, { ...row, id: uid(), date: dateKey(due) }];
            }); notify("Task completed.");
          }}><Check size={15}/></button>}
          {!readOnly && <button className="op-button op-small" onClick={() => setEditing(row)}>Edit</button>}{!readOnly && <button className="op-icon" title={"Delete " + row.title} onClick={() => setDeleteId(row.id)}><X size={15}/></button>}</div></td>
        </tr>)}</tbody></table></div> : <Empty>{query || filter ? "No records match these filters." : "No records yet. Create one to get started."}</Empty>}
      {live && (livePage.hasPrev || livePage.hasNext) && <div className="op-pagination op-actions"><button className="op-button" disabled={!livePage.hasPrev} onClick={livePage.prev}><ArrowLeft size={14}/> Previous</button><span className="op-muted">Page {livePage.page}</span><button className="op-button" disabled={!livePage.hasNext} onClick={livePage.next}>Next <ArrowRight size={14}/></button></div>}
      {!live && sorted.length > 10 && <div className="op-pagination"><Pagination page={pageIndex+1} totalPages={Math.ceil(sorted.length/10)} onChange={next=>setPart(next-1)}/></div>}
    </div>}
    {active && !editing && <Detail collection={collection} row={active} data={detailData} people={people} owners={owners} customFields={customFields} close={() => setViewId("")} edit={readOnly ? undefined : () => setEditing(active)} openLead={openLead} live={Boolean(live)}/>}
    {editing && <Editor collection={collection} row={editing} title={(rows.some(row => row.id === editing.id) ? "Edit " : "New ") + itemName.toLowerCase()} data={editorData} people={people} owners={owners} customFields={customFields} save={save} close={() => setEditing(undefined)}/>}
    {target && <Dialog title={"Delete " + itemName.toLowerCase()} close={() => setDeleteId("")}><p>Delete “{target.title}” from this workspace?</p><div className="op-dialog-actions"><button className="op-button" onClick={() => setDeleteId("")}>Cancel</button><button className="op-button op-danger" onClick={remove}>Delete record</button></div></Dialog>}
  </section>;
}

export function Modules({ page, route="", openLead }: { page: string; route?: string; openLead: (id: string) => void }) {
  const { workspaceId, workspaces, db, role, patch, notify } = useCRM();
  // Hooks run before the early return below. Live mode covers Customers and Tasks/Calendar; other pages stay demo.
  const liveOps = useLiveOps(), liveLeads = useLiveLeads();
  const workspace = workspaces.find(item => item.id === workspaceId);
  const source = db[workspaceId];
  if (!workspace || !source || !labels[page]) return null;
  const industry = workspace.industry;
  const template = templates[industry] || templates.general;
  const live = liveOps && liveLeads && LIVE_PAGES.includes(page) ? liveOps : undefined;
  const people = live && liveLeads ? liveLeads.leads : source.leads;
  const owners = live ? live.owners : [...new Set([...sharedOwners, ...people.map(person => person.owner).filter(Boolean), "Unassigned"])];
  const seeded = seedOperations(live ? [] : people, owners, industry);
  // Example campaigns belong to the built-in demo only, never to a signed-in or newly created workspace.
  const standard = isSeedWorkspace(workspaceId) ? seeded : { ...seeded, marketing: [] };
  // Live: list rows are fetched by the page itself; here only the company choices for the People editor.
  const stored = source.extra.ops as OpsData | undefined;
  // Once customers have been edited they are saved, so leads added afterwards are joined to the saved list here.
  // What the user deleted or renamed stays that way.
  const removed = new Set((source.extra.removedCustomers as string[] | undefined) ?? []);
  const contacts = stored?.contacts && industry !== "real" ? [...stored.contacts, ...standard.contacts.filter(row => !removed.has(row.leadId) && !stored.contacts.some(item => item.leadId === row.leadId))] : stored?.contacts;
  const companies = stored?.companies && industry !== "real" ? [...stored.companies, ...standard.companies.filter(row => !removed.has(row.title) && !stored.companies.some(item => item.title === row.title))] : stored?.companies;
  const data: OpsData = live ? { ...standard, contacts: [], companies: live.companyNames.map(name => record(name, name)), tasks: [] } : { ...standard, ...stored, ...(contacts && { contacts }), ...(companies && { companies }) };
  // Template custom fields have no API yet, so they are not offered for live records.
  const customFields = live ? [] : source.fields.map(field => ({
    key: "custom:" + field.id, label: field.label, choices: field.options, required: field.required,
    kind: field.type === "number" || field.type === "date" ? field.type : undefined
  }));
  const readOnly = role === "Viewer";
  const update = (collection: string, change: (rows: LocalRecord[]) => LocalRecord[]) => {
    if (readOnly) return;
    patch(current => {
      const other = (current.extra.ops as OpsData | undefined) || {};
      const before = (collection === "contacts" || collection === "companies" ? data[collection] : other[collection] || standard[collection]) || [];
      const after = change(before);
      const key = (row: LocalRecord) => collection === "contacts" ? row.leadId : row.title;
      const kept = new Set(after.map(key));
      const gone = collection === "contacts" || collection === "companies" ? before.map(key).filter(value => value && !kept.has(value)) : [];
      return { ...current, extra: { ...current.extra, ...(gone.length && { removedCustomers: [...((current.extra.removedCustomers as string[] | undefined) ?? []), ...gone] }), ops: { ...other, [collection]: after } } };
    });
  };
  const aliases = (source.extra.settings as { navAliases?: Record<string, string> } | undefined)?.navAliases;
  const title = aliases?.[page] || (page === "catalog" ? template.catalog : page === "bookings" ? template.booking : labels[page]);
  const bookingNames: Record<string, string> = { Admissions: "Admission", Reservations: "Reservation", Projects: "Project", "Project bookings": "Project booking", Contracts: "Contract", Appointments: "Appointment", Placements: "Placement", Orders: "Order" };
  const itemNames: Record<string, string> = { contacts: "Contact", companies: "Company", tasks: "Task", catalog: "Catalogue item", quotes: "Quotation", bookings: bookingNames[template.booking] || "Booking", payments: "Payment", marketing: "Campaign" };
  const appointmentNames: Record<string, string> = { "Site visits": "Site visit", "Test drives": "Test drive", "Discovery meetings": "Discovery meeting", Interviews: "Interview", Consultations: "Consultation" };
  const itemName = page === "calendar" ? appointmentNames[template.appointment] || "Appointment" : itemNames[page] || "Record";
  if (page === "inbox") return <section className="op-page" key={workspaceId}>
    <header className="op-title"><div><h1>{title}</h1><p>{descriptions.inbox}</p></div><Status value="Simulation"/></header>
    <ConversationInbox data={data} update={update} people={people} owners={owners} notify={notify} openLead={openLead} readOnly={readOnly}/>
  </section>;
  return <OperationalPage key={workspaceId + page + industry + (live ? "live" : "")} page={page} route={route} title={title} itemName={itemName} people={people} owners={owners} data={data} update={update} openLead={openLead} notify={notify} customFields={customFields} readOnly={readOnly} live={live}/>;
}
