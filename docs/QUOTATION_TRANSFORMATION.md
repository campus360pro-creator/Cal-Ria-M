# Quotation experience

## Implementation checklist

- [x] Created local Git tag `checkpoint/quotation-experience-start` at the starting commit. Saved the pre-existing working-tree patch separately before editing.
- [x] Replaced the analytics-first home with a composer, compact indicators, recent quotations, workflow views and contextual actions. Reports are in More views.
- [x] Added lead and approved price-book search, manual entry, template selection, duplication, archive and restore, and restricted permanent draft deletion.
- [x] Added typed and pasted instructions alongside local file references and microphone recording. The replaceable simulated provider reads typed text only. No transcription, OCR or document parsing runs.
- [x] Added proposed changes with before and after totals, an explicit Apply action, undo and redo, browser-local recovery, and separate edit, template and review drawers.
- [x] Added integer-paise pricing with per-line rounding, discounts, configured taxes, additional lines, rounding, advance and balance, and amounts in words.
- [x] Preserved versioned quotations, role checks, approval, property context, reservation and operational handover.
- [x] Implemented local PDF and editable DOCX downloads and print. Delivery and customer response use explicitly identified demo flows and browser-local data.
- [x] Added business contact details, logo, document accent, signatory and footer controls. Workspace defaults apply to business branding and template choice.
- [ ] Connect actual speech, image, document, email, WhatsApp, e-signature, payment and view-tracking services when those integrations exist. External services are outside this frontend change.
- [x] Added optional owner-only approval thresholds and required explanations for below-cost pricing.
- [ ] Extend industry documents with dedicated SKU, recurring fee and structured milestone fields when those source data contracts support them. Existing pricing and free-text milestones remain available.
- [ ] Validate broad multilingual PDF rendering and byte-for-byte preview parity. Local downloads use separate Word and PDF layout engines.

## Verification

- Existing before screenshots are in [the previous editor screenshots](screenshots/business/quote-editor-desktop.png) and [quotation overview](screenshots/sales/quotations-overview.png).
- TypeScript and production build passed. ESLint reported five existing warnings and zero errors.
- Browser regression and export verification are tracked below as runs complete.
