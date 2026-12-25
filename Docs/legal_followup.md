# Incident plan, backups and licence register

From the legal audit of 25 December 2026 (priority 3). Empty fields are for the owner. This is a working plan, not legal advice; a lawyer should check it.

## 1. When something goes wrong (data leak, break-in, lost files)

| Role | Name and phone |
|---|---|
| Decides and signs reports | _owner to fill_ |
| Fixes the system | _owner to fill_ |
| Lawyer | _owner to fill_ |
| Tells clients | _owner to fill_ |

1. **Write down the time you noticed.** The CERT-In clock starts then.
2. **Stop the leak, keep the proof.** Take the server off the internet; do not delete or reinstall it. Copy the logs and the database first.
3. **Change the secrets:** `SESSION_SECRET` (signs everyone out), database password, AI, mail and Google keys. Do not change `FILE_ENCRYPTION_KEY`: files saved with it could no longer be opened.
4. **Find out what was touched:** the case history (`tax_notice_events`), activity history (kept 365 days) and server logs.
5. **Within 6 hours: report to CERT-In** (India) if the incident is on its list. Use the form and address on https://www.cert-in.org.in. Do not wait for full facts.
6. **Tell the affected professionals** what happened, which data and what to do. They must tell their own clients. The lawyer decides on further notices (DPDP Act duties from May 2027; other countries if their clients are affected).
7. **Afterwards:** write the cause, the fix and the date here.

Server logs must be kept 180 days (CERT-In). Docker does not do this by itself: send them to a log service or a disk with rotation. _Not set up yet._

Practise once with a made-up incident. Date practised: _________

## 2. Backups

Back up every day, keep 30 days, keep one copy on another machine. Stop uploads or accept that the newest file may be missing. Run in the project folder:

```bash
docker compose exec -T postgres pg_dump -U helm -Fc helm > helm-$(date +%F).dump
docker compose exec -T api tar -C /repo/apps/api/data/files -cf - . > helm-files-$(date +%F).tar
```

Keep `FILE_ENCRYPTION_KEY` in a password manager, apart from the backups. Without it the files cannot be opened. The database copy is not encrypted, so keep it on an encrypted disk.

Test a restore every three months, on another machine:

```bash
createdb helm_test && pg_restore -d helm_test --no-owner helm-DATE.dump
```

Deleted accounts stay in old backups until those are 30 days old. Say so if a person asks.

| Restore tested on | By | Result |
|---|---|---|
| | | |

## 3. Licence register: check before you switch on or ship

| Item | State now | Needed before use |
|---|---|---|
| Phone calls, SMS, WhatsApp | off until provider keys are set | lawyer clears calling hours, consent, do-not-call and TRAI sender rules. Keep the keys empty until then |
| Orpheus voice model (`canopylabs/orpheus-v1-english`) | example setting only | written answer from the provider that commercial use is allowed, or choose another voice |
| Local search models | downloaded when used | save each model card and licence; training data of some models has non-commercial parts, so ask the lawyer |
| MPL and LGPL parts (`web-push`, `sharp-libvips`, `@livekit/av` FFmpeg) | fine for a hosted service | if you hand out images or installers: include the licence texts and an offer of their source code |
| KDE desktop image (GPL parts, `agent-desktop`) | separate, optional container | do not hand it out until its licences are listed |
| Capybara mascot and app icons | the file's embedded record says it was made with an OpenAI tool | fill in who made it, when and with which prompt. Copyright in AI pictures is uncertain; have a designer redraw it if it becomes the brand |
| Map tiles | off (`MAP_TILE_URL` empty) | a paid tile provider; keep its credit line visible |
| Old real-estate pages (`apps/web/src/real-estate`) | marked "not used", not in the build | delete them, or replace the sample listings and photos |
