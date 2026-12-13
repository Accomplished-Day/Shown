# Shown — the paperwork after a death 

An offline Android app (WebView) that holds everything a Michigan family must do
after a death: the complete catalog of forms, letters, calls and tasks; a dated
queue computed from the family's own facts and dates; letters generated from facts
entered once; a sealed authority file; the people list from the photographed
address book; a money log and certificate tracker; a printable case binder; and a
press-triggered rule-update check. No account, no server, no SSN field anywhere.

- **Package:** com.songwright.shown · **Version:** 1.4 (versionCode 5) · minSdk 26, targetSdk 34
- **Build (this desk):** `./build-apk.sh` — the official build-tools pipeline
  (aapt2 → javac → d8 → zipalign → apksigner), because the Gradle daemon does not
  survive the build VM. The Gradle files are included and are the normal path on a
  normal machine. Output: `build/shown.apk`.
- **Signing:** sign with your own keystore (not included). `build-apk.sh` reads
  `SHOWN_KEYSTORE` and `SHOWN_KS_PASS` from the environment.
- **Data:** on the phone only. Case data in WebView localStorage; sealed
  photographs in IndexedDB (`shown-photos`). The Michigan catalog is a pluggable
  pack asset (`app/src/main/assets/www/pack-michigan.json` + `.js` wrapper) — the
  engine (`engine.js`) never changes when a pack does (the "mimic" socket).
- **Checks:** `node tests/queue-check.js` — the app's JS engine against the proven
  sample (38-item queue, spine dates, 17-item week view).
- **Store kit:** `store-kit/` — listing copy, Data Safety answers, graphics note,
  and the owner's release checklist.
- **Honest staging:** no machine OCR (photo + assisted
  transcription), no background notifications (on-open due surface + .ics export),
  no hosted rule feed yet (the check is honest about what it compared against),
  no till in the binary (the owner's copy is fully unlocked).
