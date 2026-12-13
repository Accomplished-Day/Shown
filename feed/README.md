# Shown — the state-pack rule feed

This folder IS the feed. Host it anywhere static and point the app's
"Rule feed address" (Settings, or the State packs screen) at the folder's
URL. The app fetches:

- `<feed>/manifest.json` — one entry per assembled state: pack file name,
  pack version, verified date, entry count, the change lists the verdict
  screen speaks (added / removed / deadline_changes), and the **SHA-256
  fingerprint of the pack file itself**.
- `<feed>/michigan.json`, `<feed>/indiana.json` — the packs, byte-for-byte
  the files the desk verified.
- `<feed>/california.json` — **feed-only (v1.2).** California is NOT
  bundled into the app binary; this file is the only place the pack lives.
  That absence is the point: the app's grab must fetch the real file.

## Two motions, one discipline (v1.2)

- **The pull** (states the phone already holds): a family presses PULL;
  the app compares, speaks the verdict in plain words ("There's new
  paperwork to file: …" / "A deadline has moved: …" / "No longer
  required: …" / "Just these." — plus "A new state pack is available: …"),
  and only then offers install as its own press.
- **The grab** (a state the phone does NOT hold — the owner's ruling,
  2026-11-11): selecting the state IS the press. One tap fetches the
  manifest (refreshed first if this phone's cached copy predates the
  session), fetches the pack, verifies its SHA-256 fingerprint against the
  manifest, installs it, and speaks the verdict ("A new state pack is
  available / installed: …"). No second step exists. A fingerprint
  mismatch — or no address, no signal, a 404 — refuses out loud, installs
  nothing, and leaves the state list exactly as it was.
- A pack is installed only after its bytes hash to the manifest's
  fingerprint. A mismatch is refused out loud, never silently retried.
- Installing swaps the pack for that state only. Cases keep the state they
  were created under, forever; a case's own rule check always compares
  against ITS state's feed entry.

## The built-in directory (v1.3)

Since v1.3 the app ships with the address book inside it
(`app/src/main/assets/www/directory.js`, generated from
`manifest-v2-draft.json` by `gen_assets.py`): all 50 states + DC, listed
as of the directory's publication date **2026-11-11**, each with the
published address its pack is fetched from — so selecting a state pulls
off the directory and no one ever types an address in the normal path.
Michigan and Indiana are bundled and work fully offline; California is
the first feed-only state the grab reaches this way; the other 48 stand
as *not yet assembled*, each with its place and address held. A hand-set
feed address in the app remains as the spare key and overrides the
directory's address if the feed's home ever changes.

The directory's published address — the address every shipped copy of
Shown 1.3 will reach for — is:

`https://raw.githubusercontent.com/arc09walt/shown-feed/main/feed`

That is: a GitHub repo named `shown-feed` under the owner's account,
this folder's contents at its root on the `main` branch (so
`manifest.json`, `michigan.json`, `indiana.json`, `california.json` sit
beside this README's hosted copy). **As of v1.3 that repo does not exist
yet** — creating it and pushing these files is the owner's hosting
press. The moment it exists, every shipped copy can grab California and
pull updates for real, with no app update; if the owner ever hosts
elsewhere instead, the spare-key field in the app is where the new
address goes.

## Intended first host

The owner's GitHub, as raw files (e.g. a `shown-feed` repo, or this folder
inside the Shown repo): the feed address would then look like

`https://raw.githubusercontent.com/<owner>/<repo>/main/feed`

**Publishing is the owner's press.** Nothing in this build uploads,
commits, or publishes anything. As of v1.2 the feed is NOT hosted anywhere
public; the pull and the grab are proven against these files served
locally (including a tampered-pack fixture that the grab refuses) and
against any address the owner sets. The moment the owner hosts these
files, every shipped copy of Shown can grab California for real.

## Regenerating

`python3 ../gen_assets.py` (from the project root) rebuilds the app assets
and this feed from the desk packs in `~/workspace/death-admin/sample/packs/`
and recomputes every fingerprint. When a pack changes: bump its
`pack_version`, set its `verified_date`, fill the manifest's change lists
in the generator, regenerate, and re-host the three files together.
