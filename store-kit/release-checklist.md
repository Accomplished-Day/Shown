# Release checklist — the owner's presses (Play Console)

House rule: console work is owner-actuated. The desk prepares everything up to the
press; every press below is Walter's, on his own Google account (Songwright is his
Play developer name of record). Nothing here has been submitted or uploaded by the desk.

## Before the console
- [ ] **Name ruling.** "Shown" is a working name until the owner rules (§9 Spot 3).
      If it changes: retitle the APK label + this kit (desk does it), re-verify.
- [ ] **Price point ruling.** Inside the ruled $10–$30 band, one time, per app,
      automation only (§9 Spot 1). The exact number is the owner's.
- [ ] **Submission identity.** Play Console account = Songwright (owner's existing
      developer identity). §9 Spot 8 (entity posture for a sensitive-data app)
      is recorded in the design of record; the owner's call stands behind the listing.
- [ ] **Privacy policy hosted.** A public URL with the short policy (commitments in
      data-safety.md). Play requires the URL on the listing.
- [ ] **APK in hand:** `shown-1.0.apk` (versionCode 1, versionName 1.0, package
      com.songwright.shown), signed with the project keystore — keep the
      keystore and its password backed up off this machine.
      Every future update must be signed with that same key.
- [ ] **Install it on your own phone first** and run one real pass through it
      (the owner's eye is the final verification, per house law).

## In Play Console (owner's presses, in order)
1. [ ] Create app → name from listing-copy.md → default language English (US) →
       App (not Game) → Free (the app download is free; the automation unlock is
       the one-time in-app product below).
2. [ ] Store listing: paste title, short description, full description from
       `listing-copy.md` verbatim (do not let the console session paraphrase the
       legal lines).
3. [ ] Graphics: upload `icon-512.png`; feature graphic + phone screenshots per
       `assets-note.md`.
4. [ ] Monetization → In-app products → create ONE product for the automation
       unlock: one-time purchase (NOT a subscription — "we don't do rentals on
       death"), priced at the ruled point. Suggested product ID:
       `shown.automation.unlock`. (The v1 phone build is unlocked in full for the
       owner; wiring the console product into the app's gate is a listing-stage
       task the desk does when the owner calls it — until then, do not submit a
       build whose copy promises a gate the binary doesn't have, and do not
       promise in copy that the automation is already paywalled. The knowledge
       is free in every build, per Law 15.)
5. [ ] Data Safety form: answer from `data-safety.md` exactly.
6. [ ] Content rating questionnaire: per listing-copy.md notes (nothing to declare).
7. [ ] Target audience: adults (18+). Not designed for children.
8. [ ] Privacy policy URL (from the pre-console step).
9. [ ] App access: no sign-in exists — declare "all functionality available
       without special access."
10. [ ] Release → Production (or a closed test track first, owner's call) →
        upload `shown-1.0.apk` (Play will ask for an AAB eventually if policy
        requires for new apps: if Console demands an Android App Bundle, tell the
        desk — the same source builds one via the Gradle path on a normal machine;
        do not improvise a converter) → release notes from listing-copy.md →
        review the summary page line by line → **the final press is yours.**

## After it is live
- [ ] First real $ check: buy the unlock on a second device/account and confirm
  the permanence (per-app, one time, survives reinstall with the same account).
- [ ] Watch the first reviews for the two named product risks: (a) copy that reads
  as a promise the design forbids, (b) support messages with nowhere ruled to go
  (§9 Spot 6 — support posture is still an owner ruling owed).
- [ ] Rule updates: when a hosted rules feed exists, its manifest is the only
  thing the CHECK button needs. Nothing about the store listing changes.
