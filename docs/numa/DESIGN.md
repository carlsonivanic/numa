# Numa design

Read-out: a calm money app for people who are not accountants. Feels like a first-party iOS/macOS app. Dials: variance 4/10, motion 3/10, density 5/10.

## Brand
- Name: Numa. Wordmark lowercase-n shape: two stems of equal height joined by one arch (money in = money out, a balanced book). The mark is the same "n": two rounded bars + arch, one stem in secondary colour. App icon: mark in white + apricot on primary.
- Voice: short, exact, friendly. Verb first.

## Colour (tokens in `web/src/index.css`, no raw hex elsewhere)
| Token | Value | Use |
|---|---|---|
| primary "Lagoon" | `#0B5F6B` | one main action per screen, active nav, "in" series |
| primary-soft | `#E3F0F1` | selected row, icon tile |
| secondary "Apricot" | `#F0A35E` | "out" series, brand accent. Never text on white |
| secondary-ink | `#93500F` | text version of apricot |
| background | `#F4F5F4` | app background |
| surface | `#FFFFFF` | groups |
| subtle | `#ECEEED` | pressed, segmented track, search field |
| ink / muted | `#15211F` / `#5C6B68` | text |
| line | `#DDE2E0` | hairlines |
| good `#1E7A4C`, warn `#8A5A00`, bad `#B4322A` + `-soft` | | state only, small |
Charts use stronger steps of the two brand hues (the brand values fail the validator as marks): `chart-in` `#00869E`, `chart-out` `#CC7418`, late-age ramp `#DE9A55` `#BE7427` `#97551A` `#6C3A0E` (not due = `chart-in`). A single series uses primary.
Reason: teal against apricot reads for colour-blind users where green against red does not. Check chart colours with the `dataviz` skill validator.

## Type
One family, self-hosted: Hanken Grotesk Variable (`@fontsource-variable/hanken-grotesk`). Tabular figures for all money. Body 15, caption 13, label 12, row title 15/500, section title 16/600, page title 26/650, hero amount 40/650 (mobile 34) with tight tracking. Inputs 16 px on mobile. "Rp" is smaller and muted next to hero amounts.

## Layout
- Desktop: sidebar 224 px (collapsible to icons with tooltip), content max 1120 px, page padding 24. List + right side panel (420 px) for detail, so the user does not lose the list. Mobile: the side panel becomes a bottom sheet or a pushed page.
- Inset groups: white, radius 14, no border, very soft shadow, hairline separators inset to the text start. No box inside a box. No card grid of equal stat tiles; Home has one hero (cash chart) and supporting lists.
- Controls 40 px, main action 44 px, in-row 32 px, touch target 44 px on mobile.
- Filters: inside the search field (filter icon opens a popover/sheet). No rows of pills. Tabs = segmented control or underlined text tabs. Status = dot + word.
- No subtitle under every title. No eyebrow labels in capitals. No emoji. No gradients. Blur only on the mobile header and tab bar.
- Icons: Phosphor (`@phosphor-icons/react`), regular weight, fill weight for the active nav item. One family only.

## Motion (Emil Kowalski rules)
Press scale .97 at 120 ms. Popovers scale from trigger, ease-out <= 200 ms. Sheets spring/`cubic-bezier(.32,.72,0,1)` 320 ms, draggable (vaul). No animation on keyboard actions (Cmd+K). Chart line draws once on first load only. `prefers-reduced-motion` = fades only.

## Charts
Recharts through shadcn `chart`. One axis, light horizontal grid, no legend when one series, hover/touch crosshair with value in the header area, area fill 8% primary. Amount labels short (`12,4 jt`, `1,2 M`). Every chart has a text summary for screen readers and a real empty state.

## Reference (look at these, do not copy)
`docs/numa/ref/`: account-detail-monarch, balance-chart-ranges-origin (Explore, account detail); home-mercury-books, cards-xero (Home, Insights); transactions-mercury (Activity); invoicing-mercury, invoice-sidepanel-midday, invoice-doc-bonsai (Sales); aging-stripe (Owed to you); mobile-home-* and mobile-chart-wealthfront (mobile Home); mobile-invoices-revolut, mobile-new-invoice-jobber (mobile Sales).
