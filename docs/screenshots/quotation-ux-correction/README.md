# Quotation UX browser review

| Screen | Before | Desktop | Laptop | Tablet | Mobile |
| --- | --- | --- | --- | --- | --- |
| Register | [Before](before-register.png) | [1440 × 900](1440-register.png) | [1280 × 800](1280-register.png) | [820 × 1024](820-register.png) | [390 × 844](390-register.png) |
| Creation entry | [Before](before-entry.png) | [Desktop](1440-entry.png) | [Laptop](1280-entry.png) | [Tablet](820-entry.png) | [Mobile](390-entry.png) |
| Assistant | | [Desktop](1440-assistant.png) | [Laptop](1280-assistant.png) | [Tablet](820-assistant.png) | [Mobile](390-assistant.png) |
| Document editor | | [Desktop](1440-document.png) | [Laptop](1280-document.png) | [Tablet](820-document.png) | [Mobile](390-document.png) |
| Line-item editing | | [Desktop](1440-line-items.png) | [Laptop](1280-line-items.png) | [Tablet](820-line-items.png) | [Mobile](390-line-items.png) |
| Template picker | | [Desktop](1440-templates.png) | [Laptop](1280-templates.png) | [Tablet](820-templates.png) | [Mobile](390-templates.png) |
| Final review | | [Desktop](1440-review.png) | [Laptop](1280-review.png) | [Tablet](820-review.png) | [Mobile](390-review.png) |
| Saved quotation | [Before](before-viewer.png) | [Desktop](1440-viewer.png) | [Laptop](1280-viewer.png) | [Tablet](820-viewer.png) | [Mobile](390-viewer.png) |

The [Cedar Heights property cost sheet](1440-property-cost-sheet.png) shows the project's inventory image, selected unit, configuration, area, and base price. The [fitted view](1440-property-fit-page.png) shows the page scaled to the canvas. The application displays the inventory area as recorded, without inventing carpet or saleable area.

Contextual editors: [title](1440-edit-title.png), [customer](1440-edit-customer.png), [validity](1440-edit-validity.png), [payment schedule](1440-edit-payment.png), [terms](1440-edit-terms.png), and [settings](1440-edit-settings.png). The saved quotation viewer opens [activity and versions](1440-activity.png) separately.

The first capture pass exposed three issues. The register required horizontal scrolling to see status and amount on mobile, the composer fell below the editor edge on shorter screens, and secondary controls relied too heavily on the accent surface. The second pass stacked the essential row information on mobile, constrained the editor's scroll regions, and neutralised secondary actions.

The starting commit is tagged `checkpoint/quotation-visual-correction`.
