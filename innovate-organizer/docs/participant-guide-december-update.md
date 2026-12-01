# Participant guide update — 1 December 2026

Updated the participant-facing guide at `/itinerary/` and `/ittinerary/`. The aliases remain byte-identical. The internal tracker retains its 28 November coordination snapshot and saved browser-local progress; this request does not replace that operational data.

## Source precedence

- Dress code: supplied Booklet Capacity Building Beasiswa Pertamina 2026, page 15. Day 1 smart casual and campus blazer; Fun Night casual nyaman; ASB activity T-shirt, comfortable trousers and closed shoes; Inaugurasi white shirt, campus blazer and Beasiswa Pertamina jacket. The booklet mentions smart casual for role play, but that session is absent from the revised day-two rundown; the guide explicitly states this instead of scheduling it.
- Day 2: supplied Rundown_ASB_3Des2026 (2).pdf, revision 1 December 2026. Participant assembly 04:45, departure 05:00; planting 08:15–09:45; return journey 11:00–12:30; afternoon at Convention Hall UTCC; evening Restaurant sharing session; return to Wisma by 20:45. Crew-only 04:00/04:30 briefing is excluded from the public participant agenda.
- Names and allocations: read-only download of spreadsheet `1Y0U8gib8iCzQGJQQn-tBw0Ze-Tx56Pq3`, modified 2026-12-01T12:20:57.142Z. The source is an Office workbook opened in Google Sheets, so native Sheets metadata is unsupported. The downloaded workbook has current `Rooming List` and `Bus List` tabs, alongside outdated `Plot Bus` and blank-name `Daftar Nama` tabs. Current named tabs are used. All 267 participant names match between the two current tabs using case/punctuation normalization; 73 occupied participant rooms, 142 female and 125 male participants. No fuzzy joins or guessed room assignments.
- Fleet: owner explicitly corrected the initial nine-Bigbird description to **eight Bigbird Bravo buses × 31 seats plus one non-Bigbird additional bus × 35 seats**. Manifest is 267 participants, 10 PF staff and six crew, totaling 283 passengers for 283 seats. Bus 9 has 34 participants plus one PF staff member; it is not a 31-seat Bravo. Existing confirmed LO assignments Bus 1–5 match the current Bus List; no additional LO names are invented for Bus 6–9.
- Bravo facilities verified against https://www.bluebirdgroup.com/product/charter-bus?lang=en on 1 December 2026. Gallery uses all seven supplied images, preserving full framing while encoding WebP for delivery. Seat plan is displayed with contain fitting, with full-size link. No Bravo facility or photo is attributed to Bus 9; no toilet/Wi-Fi claim is added for the regular Bravo.

## Implementation and data handling

`public/event-data/pertamina-2026-participants.json` is a dated, minimal participant allocation snapshot and per-bus aggregate counts. Public guide search is embedded from this snapshot, requires no spreadsheet credentials, and matches name, campus, room, Wisma, or bus. Search has a live result count and a real no-results state; on mobile each result shows room and bus side by side. Participant phone numbers, check-in/out timestamps, internal IDs and the original workbook are excluded from all published assets. Existing noindex directive is retained. This is a published snapshot, not automatic Sheet synchronization.

Styles are guide-scoped in `public/event-ui/participant-update.css`; existing footer/mobile/navigation fixes and all other routes remain intact. Existing lead intake Worker and D1 manifest are preserved.

## Validation

Node tests cover both route aliases, actual roster lookup, room and bus counts, complete name reconciliation, seat capacity by unit, confirmed contacts, source timing and dress-code changes. Existing lead and tracker tests remain in the suite. All 23 Node tests passed. Browser QA passed at 320px and 390px frame widths (305px/375px content viewport including desktop scrollbar gutters) and a 1348px desktop viewport, with no horizontal overflow. Browser QA covers mobile-width navigation, day-two schedule, roster name/bus/no-result search, side-by-side placements, gallery images and footer. Production package remains a server-backed Worker.
