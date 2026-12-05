# langwatch/langwatch#10306: proof v2 (head 0852726f1d)

One local haven stack from `feat/signup-screening` at 0852726f1df1f854f545ff6b4a859ee9679c150d, IS_SAAS=1 (so a
subscription makes an organisation paid), llmsim answering the decision model, outboundsim catching #new-signups.
Phases: `SIGN_UP_SCREENING=watch` (steps 1-3), `enforce` (steps 4-7), `off` (step 8); `SIGN_UP_SCREENING_MODEL=watch`.
Sign-ups go through the email door with a passkey in a headless browser. Every address is made up. The `.txt`
reads are ids and enums only: an account label stands in for each address.

| File | What it shows |
| ---- | ------------- |
| 01..03-*-a-before / -b-after | each sign-up: address confirmed, then let in (welcome, organisation named) |
| 04-slack-cards.png | the three #new-signups cards: green allow, amber under review, red would refuse |
| r-watch.png, r-watch.txt, 00-watch-before.txt, 03-watch-after.txt, 02-llmsim-calls.txt | ids-only reads for steps 1-3; one model call (for the unsure one) |
| 05-unsure-enforce-* | a second unsure sign-up made under enforce, used for steps 4-5 |
| 06*, 07*, 08* | API key, provider key (validate and save) and webhook test refused with the review message |
| r-held.png, r-held.txt, 09-* | every held door, including the new ones: AI trace search, MCP approval, voice session |
| cards-enforce.png | step 4's amber card and step 7's one card |
| 10a-c | Ops users: Under review, the Accept dialog, Accepted |
| 11a, 11b, 11c, 11d, r-accepted.*, 12-* | the same actions after Accept |
| 13-*, 14-*, r-s6s7.* | paying member: screened on the existing door, not held, no card; two parallel first requests: one screening |
| 15-*, 16-*, r-off.* | screening off: a new account and a key, nothing recorded |
