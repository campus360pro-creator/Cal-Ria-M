# Quotation experience

## Implementation checklist

- [x] Created local Git tag `checkpoint/quotation-experience-start` at the starting commit. The redesign remains as local working-tree changes.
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

- Captured the quotation home [before](screenshots/quotation-transformation/home-before.png) and [after](screenshots/quotation-transformation/home-after.png), and the editor [before](screenshots/quotation-transformation/editor-before.png) and [after](screenshots/quotation-transformation/editor-after.png), plus the [mobile preview](screenshots/quotation-transformation/mobile-after.png).
- TypeScript and production build passed. ESLint reported five existing warnings and zero errors.
- Chrome exercised real-estate intake through the cost sheet, approval, demo acceptance and reservation, plus the interiors and events quotation-to-handover paths.
- Focused Chrome checks passed for prompt-to-draft pricing, undo and redo, reload recovery, duplication, archive and restore, manual editing at 390 px, read-only permissions, and automated accessibility checks on the composer and its drawers.
- Downloaded and checked the PDF and editable Word files. The Word package passed its ZIP integrity check and extracted text matched the quotation. A long 50-line quotation generated a two-page A4 PDF.
- The interaction reference was [Portant’s AI quote generator](https://www.portant.co/ai-quote-generator/).
