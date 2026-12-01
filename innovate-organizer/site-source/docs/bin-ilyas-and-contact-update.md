# Bin Ilyas photo and contact name correction

The owner confirms Bin Ilyas is the big-bus operator for 4 December, not Bus 9 on 3 December. A separate day-three fleet card now shows the supplied Bin Ilyas photo for the Wisma UT to Grha Pertamina Inaugurasi journey. The image was already embedded in the original uploaded Panduan Peserta HTML (asset UUID ad53ad43-b090-4703-a58a-a78ceedf9a5d) and remains hosted locally at public/ittinerary/assets/15a32da0a62a6da7.jpg, SHA-256 15a32da0a62a6da77ccb148fe4e6f6cd198010192a6906c545822dab7406e8b6. No external substitute or generated bus image is used. Its short caption says Foto referensi armada; no specific unit, registration plate, facilities or departure time is asserted.

The transport heading now covers the whole journey; the 3 December fleet retains its own date/location label and all nine bus allocations. Mobile uses one column for the day-three fleet photo card, with the full frame visible.

The owner corrected Nava's full name to Nava Olivia Rahmah. This is applied in both guide aliases, tracker panitia and kontak, the canonical LO JSON and coordination JSON, preserving phone, aliases and roles. Historical uploaded files and historical documentation are not rewritten.

Validation: all 23 Node regression tests and the production Worker build pass. Browser QA at a 320px frame (305px content viewport) confirms the supplied bus photo loads in one column with its full frame visible, no horizontal overflow, and the corrected contact name.
