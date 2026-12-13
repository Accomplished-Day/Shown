# Data Safety — the answers this app honestly gives (Play Console form)

Filled from the app's actual behavior in v1. If the build changes, these answers
must be re-checked before any resubmission — a Data Safety answer that out-promises
the app is the listing's version of the design's hidden-paperwork failure.

## Data collection and sharing (console section)

**Does your app collect or share any of the required user data types?**
→ **No.** (With the single network exception disclosed below, honestly stated.)

Why "No" is true for v1:
- No accounts, no sign-in, no analytics, no advertising SDKs, no crash reporting,
  no third-party code of any kind. The APK's only permission is INTERNET.
- All case data (facts, queue state, letters, money log, people) is stored ONLY
  on the device, in the app's private storage (WebView localStorage + IndexedDB).
  It is never transmitted by the app. Export happens only when the owner presses
  export/share and chooses the destination themselves (Android share sheet /
  save dialog) — user-initiated transfer of their own file, not app collection.
- Photographs taken through the app are stored only on the device, hashed
  (SHA-256) on the device, and never uploaded.
- There is **no Social Security number field anywhere** — not collected, not stored,
  by design (Design Law 3).

**The one exception, stated plainly:** when the owner enters a rule-feed address
and personally presses CHECK FOR RULE UPDATES, the app fetches a rules manifest
from that address. That request carries no case data, no identifiers, and no
device information beyond what any HTTPS request inherently carries. In v1 no
feed is hosted yet, and the button says so on its verdict screen.

If Play's form requires naming this, the closest honest framing: "App activity /
other actions — a user-initiated rules-manifest fetch; not collected, not shared,
not used for tracking." Nothing is sold. Nothing is shared with third parties.

## Security practices (console section)
- **Data encrypted in transit:** Only the optional rules fetch uses the network;
  it uses HTTPS when the owner supplies an https address. (All other data never
  leaves the device.)
- **Data deletion:** Users can delete all data at any time — clear the app's
  storage or uninstall; no server copy exists to delete. Individual cases,
  people, and records are removable in-app.
- **Account creation:** None. No account exists.
- **Privacy policy URL:** REQUIRED by Play even for no-collection apps in practice —
  the owner must host a short policy page before submission (see checklist).
  Draft commitments it must match: no collection, on-device storage, no SSN,
  user-initiated sharing only, the emancipation promise (if the service closes,
  the app unlocks in full).

## Target audience / sensitive-category note (from the research, §4.3)
Apps holding sensitive personal information draw extra store scrutiny (Apple's
§5.1.1(ix) "legal entity, not an individual" rule is the Apple form; Google applies
parallel disclosure duties). The submission identity — owner decision, §9 Spot 8 of
the design of record — stands behind this listing. The app's actual data posture
(on-device, no collection) is the strongest available answer to every such question.
