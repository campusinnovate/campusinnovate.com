# Prominent participant search

The participant lookup (#kamar) is now the first content section after the event intro and before the rundown in both itinerary aliases. Warm yellow shading, a gold input border, and a highlighted first navigation link distinguish it from the other sections.

The primary name field appears before optional native expandable date/table filters, results, statistics, and the full table directory link. On mobile, the intro uses a compact title and hides the redundant descriptive paragraph so the search field is visible without scrolling. All existing participant records, matching behavior, room/bus allocations, contact data, and anchors remain unchanged.

Validation: all 26 existing tests pass. Browser QA at 320px and 390px confirms the search is on the initial screen: input bottom 587px at 667px viewport height with zero scroll. No horizontal overflow at 305px content width. Both optional filters work, Chiara returns table 19 / Bus 7 / Bus 4 without a room, and M Sulthon returns table 5.
