# Arrival search and leader-only contacts

The owner revised the previous contact request: remove all participant phone numbers, retain group leader contacts, show the leader name and WhatsApp number directly with a participant result, and reveal group members only via Lihat detail. The inline lookup must remain in place; an automatically opening search popup is additional.

Participant records no longer contain phone fields. Only the 24 populated Group List leader phones remain in the event roster. No member-only phone numbers are present in the group members. Operational LO and business contact sections remain unchanged. Historical Git versions are not rewritten.

A native dialog opens once on document mount with focus on the name input. It closes via its labeled close button, Escape, or a click outside the dialog. Search results appear after two characters and show the same room, dated buses, round table and ASB allocation as the inline lookup. Participant results contain leader details directly, with no scroll-to-directory action. Group members are collapsed in native details elements labeled Lihat detail kelompok. The main ASB directory uses the same leader-first presentation. Missing Tim 18 leader contact and missing Chiara ASB allocation remain unfilled. Both itinerary aliases remain identical.

Validation: all 29 tests passed. Mobile browser QA at 320px/390px verified automatic opening and input focus, no initial result dump, direct leader contact after name search, 20 members behind Lihat detail, details resetting on a new name, Escape and close/reopen actions, and the original inline search still working. Dialog content has no horizontal overflow at 320px.
