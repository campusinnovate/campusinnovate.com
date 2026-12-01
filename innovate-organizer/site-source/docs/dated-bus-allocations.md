# Separate participant bus allocations, 3 and 4 December

The owner requested both lists in the itinerary: nine units on 3 December to KHDTK and five units on 4 December to Grha Pertamina. The updated Office workbook at Drive ID 1Y0U8gib8iCzQGJQQn-tBw0Ze-Tx56Pq3 (modified 2026-12-01T14:41:26.162Z) now has `Bus List KHDTK` and `Bus List Grha`. Those explicit destination tabs resolve the reference to five units; no 5 December event is added.

Both tabs were read-only downloads and joined to the existing room list by case/punctuation-normalized exact participant name. Each manifest has the same 267 participants, zero missing/duplicate joins. No fuzzy matching is used and no private participant phone/ID fields are exported.

- KHDTK, 3 December: 9 buses, 283 passengers including 267 participants, 10 PF staff and six crew. Eight Bigbird Bravo buses have 31 seats, Bus 9 has 35 seats. Existing allocation is retained from the current KHDTK tab.
- Grha, 4 December: 5 Bin Ilyas big buses, 59 passengers per bus, 295 total: 267 participants, 23 PF staff and five crew. Participant counts per bus: 54, 54, 53, 53, 53. LO assignments are Nava, Faiza, Patir, Dicky and Fadhil from the respective rows. Those counts include staff; they are not described as 295 awardees.

The guide shows both date sections with independent statistics and bus cards. The existing original Bin Ilyas reference photo stays with 4 December and Bigbird imagery stays with 3 December. Named room-search results show the room plus both dated bus assignments simultaneously, with the two bus columns side by side on phones. A date selector limits bus-number searches to KHDTK, Grha or either. For example Nabila Dewi Puspitasari is Bus 6 on 3 December and Bus 4 on 4 December, room 2101 in Wisma 2. The data is a published snapshot, not live Sheet synchronization.

`pertamina-2026-participants.json` retains `bus` for the KHDTK allocation and adds `busGrha` for the 4 December allocation, plus `busesGrha`, named source tabs and date metadata. Both HTML route aliases stay byte-identical. The internal tracker's older preparation snapshot and browser-local edits are not replaced by this participant-facing request.

Regression coverage exercises day-specific bus searches including Bus 9 on a day with only five buses, name lookup showing two different buses, complete participant coverage and per-bus capacity/count reconciliation.

Browser verification: tested both spellings in 320px and 390px frames. Both dates remain visible, the Nabila lookup shows Bus 6 / Bus 4, Bus 9 matches 34 participants on 3 December and zero on 4 December. No horizontal overflow at 305px content width. All 24 automated tests passed.
