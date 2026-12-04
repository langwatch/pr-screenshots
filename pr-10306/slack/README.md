# pr-10306 / slack: the #new-signups card and the Ops colour tag (ADR-219 slice 2)

A local haven stack from `feat/signup-screening`, `SIGN_UP_SCREENING=watch`, with outboundsim capturing
the `SLACK_CHANNEL_SIGNUPS` webhook. Every address and name is made up; database reads hold ids and
enums only. Cards are rendered from the captured webhook bodies.

| File | What it shows |
| ---- | ------------- |
| `slack-three-colours.png`, `slack-records.json` | one card per verdict: green allow, amber under review, red would refuse; Accept and Switch off on the last two |
| `users-before.png` | the Ops users list: a colour tag per account and "Under review" |
| `accept-dialog.png`, `accept-after.png` | the card's Accept link opens the confirm dialog; the tag then reads Accepted |
| `switch-off-dialog.png`, `switch-off-done.png` | the card's Switch off link opens the suspension with the account filled in |
| `slack-outage-retries.json` | the webhook answering 503 three times: the sign-up went through, the card retried and posted once |
| `slack-digest.png`, `slack-flood.json` | 14 refusals in about a minute: 10 own cards, the other 4 in one digest at the 15-minute tick |
| `db-reads.txt` | `SignUpAttempt` (announcement, review) and the accepted and switched-off facts, ids only |
