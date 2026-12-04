# langwatch/langwatch#10306: live proof of sign-up screening

A local haven stack built from the PR branch at `2a1b035039`, signing up through the passkey door in a headless browser.
Settings: `SIGN_UP_SCREENING=watch` for steps 1 to 3 and `off` for step 4; `SIGN_UP_DISPOSABLE_EMAILS=refuse` so a throwaway domain is a hard rule.
Every read prints ids and enums only: the address and name columns are left out. All addresses were made up for the test.

| Step | What happened | Before | After | Screenshot |
| ---- | ------------- | ------ | ----- | ---------- |
| 1 | An ordinary address signs up: recorded `allow` by `score`, linked to the new account, one fact | [00-before.txt](00-before.txt) | [01-after.txt](01-after.txt) | [01-ordinary-let-in.png](01-ordinary-let-in.png) |
| 2 | A random-looking address with a numbered suffix: recorded `refuse` by `score`, still let in | [01-after.txt](01-after.txt) | [02-after.txt](02-after.txt) | [02-random-address-let-in.png](02-random-address-let-in.png) |
| 3 | An invited address on a throwaway domain accepts its invite: the hard-rule `refuse` becomes `unsure`, under review, let in and joined | [02-after.txt](02-after.txt) | [03-after.txt](03-after.txt) | [03a-invite-landing.png](03a-invite-landing.png), [03b-invitee-joined.png](03b-invitee-joined.png) |
| 4 | Screening off: a fourth account is created and nothing new is recorded | [04-before.txt](04-before.txt) | [04-after.txt](04-after.txt) | [04-screening-off-let-in.png](04-screening-off-let-in.png) |
