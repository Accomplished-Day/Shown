/* Shown — the paperwork after a death, v1.3.
 * Offline WebView app. All data lives on this phone: case data in localStorage,
 * sealed photographs in IndexedDB. No account, no server, no SSN field anywhere.
 * v1.1: the mimic goes live — one engine, a pluggable pack per state
 * (Michigan + Indiana bundled), a state selector for new cases, every case
 * bound to its state forever, and rule packs pulled from a feed the owner
 * points at, fingerprint-checked before install, installed only by a press.
 * v1.2: the auto-grab — selecting an unheld state IS the press.
 * v1.3: the built-in state directory — every state (50 + DC) listed from
 * first launch with the published address its pack is fetched from, so
 * selecting a state pulls off the directory and nobody goes web hunting.
 * A hand-set feed address remains, as the spare key, and overrides it.
 */
"use strict";
const E = window.ShownEngine;

/* ---------------- SHA-256 (sync, over raw bytes) ----------------
 * The seal for raw photographs (Design Law 11): computed at intake, stored in
 * the case, so any copy can later be proven byte-true or exposed as altered. */
function sha256Hex(bytes) {
  const K = [0x428a2f98,0x71374491,0xb5c0fbcf,0xe9b5dba5,0x3956c25b,0x59f111f1,0x923f82a4,0xab1c5ed5,0xd807aa98,0x12835b01,0x243185be,0x550c7dc3,0x72be5d74,0x80deb1fe,0x9bdc06a7,0xc19bf174,0xe49b69c1,0xefbe4786,0x0fc19dc6,0x240ca1cc,0x2de92c6f,0x4a7484aa,0x5cb0a9dc,0x76f988da,0x983e5152,0xa831c66d,0xb00327c8,0xbf597fc7,0xc6e00bf3,0xd5a79147,0x06ca6351,0x14292967,0x27b70a85,0x2e1b2138,0x4d2c6dfc,0x53380d13,0x650a7354,0x766a0abb,0x81c2c92e,0x92722c85,0xa2bfe8a1,0xa81a664b,0xc24b8b70,0xc76c51a3,0xd192e819,0xd6990624,0xf40e3585,0x106aa070,0x19a4c116,0x1e376c08,0x2748774c,0x34b0bcb5,0x391c0cb3,0x4ed8aa4a,0x5b9cca4f,0x682e6ff3,0x748f82ee,0x78a5636f,0x84c87814,0x8cc70208,0x90befffa,0xa4506ceb,0xbef9a3f7,0xc67178f2];
  let h0=0x6a09e667,h1=0xbb67ae85,h2=0x3c6ef372,h3=0xa54ff53a,h4=0x510e527f,h5=0x9b05688c,h6=0x1f83d9ab,h7=0x5be0cd19;
  const l = bytes.length;
  const withPad = (((l + 8) >> 6) + 1) << 6;
  const m = new Uint8Array(withPad);
  m.set(bytes); m[l] = 0x80;
  const dv = new DataView(m.buffer);
  dv.setUint32(withPad - 4, l * 8 >>> 0); dv.setUint32(withPad - 8, Math.floor(l / 0x20000000));
  const w = new Uint32Array(64);
  const rr = (x, n) => (x >>> n) | (x << (32 - n));
  for (let b = 0; b < withPad; b += 64) {
    for (let t = 0; t < 16; t++) w[t] = dv.getUint32(b + t * 4);
    for (let t = 16; t < 64; t++) {
      const s0 = rr(w[t-15],7) ^ rr(w[t-15],18) ^ (w[t-15] >>> 3);
      const s1 = rr(w[t-2],17) ^ rr(w[t-2],19) ^ (w[t-2] >>> 10);
      w[t] = (w[t-16] + s0 + w[t-7] + s1) | 0;
    }
    let a=h0,b2=h1,c=h2,d=h3,e=h4,f=h5,g=h6,h=h7;
    for (let t = 0; t < 64; t++) {
      const S1 = rr(e,6) ^ rr(e,11) ^ rr(e,25);
      const ch = (e & f) ^ (~e & g);
      const t1 = (h + S1 + ch + K[t] + w[t]) | 0;
      const S0 = rr(a,2) ^ rr(a,13) ^ rr(a,22);
      const mj = (a & b2) ^ (a & c) ^ (b2 & c);
      const t2 = (S0 + mj) | 0;
      h=g; g=f; f=e; e=(d+t1)|0; d=c; c=b2; b2=a; a=(t1+t2)|0;
    }
    h0=(h0+a)|0; h1=(h1+b2)|0; h2=(h2+c)|0; h3=(h3+d)|0; h4=(h4+e)|0; h5=(h5+f)|0; h6=(h6+g)|0; h7=(h7+h)|0;
  }
  return [h0,h1,h2,h3,h4,h5,h6,h7].map(x => ("0000000" + (x >>> 0).toString(16)).slice(-8)).join("");
}
function dataUrlBytes(dataUrl) {
  const b64 = dataUrl.split(",")[1] || "";
  const bin = atob(b64);
  const out = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
  return out;
}

/* ---------------- IndexedDB photo vault ---------------- */
const PhotoStore = {
  db: null,
  open() {
    return new Promise((res, rej) => {
      if (this.db) return res(this.db);
      const rq = indexedDB.open("shown-photos", 1);
      rq.onupgradeneeded = () => rq.result.createObjectStore("photos", { keyPath: "id" });
      rq.onsuccess = () => { this.db = rq.result; res(this.db); };
      rq.onerror = () => rej(rq.error);
    });
  },
  async put(rec) {
    const db = await this.open();
    return new Promise((res, rej) => {
      const tx = db.transaction("photos", "readwrite");
      tx.objectStore("photos").put(rec);
      tx.oncomplete = res; tx.onerror = () => rej(tx.error);
    });
  },
  async get(id) {
    const db = await this.open();
    return new Promise((res, rej) => {
      const rq = db.transaction("photos").objectStore("photos").get(id);
      rq.onsuccess = () => res(rq.result || null); rq.onerror = () => rej(rq.error);
    });
  }
};

/* ---------------- State ---------------- */
const LS_KEY = "shown.v1";
let S = loadState();
function loadState() {
  try {
    const raw = localStorage.getItem(LS_KEY);
    if (raw) { const s = JSON.parse(raw); if (s && s.v === 1) return s; }
  } catch (e) {}
  return { v: 1, currentCaseId: null, settings: { feedBaseUrl: "", activeState: null, packOverrides: {}, feedManifestCache: null }, cases: [] };
}
function save() { localStorage.setItem(LS_KEY, JSON.stringify(S)); }
function uid(p) { return (p || "id") + "-" + Date.now().toString(36) + "-" + Math.random().toString(36).slice(2, 8); }
function todayISO() { return E.fmt(new Date()); }
function esc(s) { return String(s == null ? "" : s).replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c])); }
function getCase(id) { return S.cases.find(c => c.id === (id || S.currentCaseId)) || null; }
function toast(msg) {
  const t = document.getElementById("toast");
  t.textContent = msg; t.style.display = "block";
  clearTimeout(toast._h); toast._h = setTimeout(() => t.style.display = "none", 3400);
}

/* Fact keys the engine reasons over (the pack schema). Labels with a
 * state-specific shape are overridden per state below. */
const BOOL_FACTS = [
  ["has_surviving_spouse", "There is a surviving spouse"],
  ["decedent_received_ssa", "They were receiving Social Security benefits"],
  ["had_job", "They had a job"],
  ["had_pension", "They had a pension"],
  ["owned_home", "They owned a home"],
  ["has_mortgage", "The home has a mortgage"],
  ["home_passes_outside_probate", "The home passes outside probate (joint title / Lady Bird / trust)"],
  ["had_vehicle", "They had a vehicle"],
  ["vehicle_joint_full_rights", "The vehicle title is joint, “Full Rights to Survivor”"],
  ["had_bank_account", "They had bank account(s)"],
  ["had_credit_card", "They had credit card(s)"],
  ["had_life_insurance", "They had life insurance"],
  ["had_phone_plan", "They had a phone plan"],
  ["had_utilities", "Utilities are in their name"],
  ["had_subscriptions", "They had subscriptions / recurring services"],
  ["had_digital_accounts", "They had email / online / cloud accounts"],
  ["had_passport", "They had a passport"],
  ["was_veteran", "They were a veteran"],
  ["on_medicare", "They were on Medicare or Medicaid"],
  ["had_state_id", "They had a Michigan licence or state ID"],
  ["has_minor_children", "They left children under eighteen"],
  ["family_cannot_afford_burial", "The family cannot afford the burial costs"],
  ["had_prepaid_funeral", "They had a prepaid funeral contract"],
  ["death_resulted_from_crime", "The death resulted from a crime"],
  ["estate_within_small_estate_limit", "Estate is within Michigan's small-estate limit (worksheet in the catalog)"],
  ["opens_probate", "Probate will be opened"],
  ["has_letters", "Letters of Authority have been issued"],
  ["estate_income_over_600", "The estate will have $600 or more of income"],
  ["gross_estate_over_estate_tax_threshold", "The estate is over the federal estate-tax threshold ($15M, 2026)"],
  ["has_out_of_state_property", "They owned property in another state"],
  /* California-specific facts (v1.2) — inert for other states' packs. */
  ["ca_real_property_within_13200_limit", "All California real property is within the §13200 small-value limit"],
  ["ca_primary_residence_within_13151_limit", "The home was their primary residence, within the §13151 petition limit"],
  ["ca_estate_within_set_aside_limit", "The estate's net value is within the small-estate set-aside limit"],
  ["ca_has_tod_deed", "The home carries a revocable transfer on death (TOD) deed"],
  ["ca_home_inherited_by_child", "A child (or qualifying grandchild) is inheriting the family home"]
];
const STATE_FACT_LABELS = {
  Michigan: {
    estate_within_small_estate_limit: "Estate is within Michigan's small-estate limit ($53,000 for 2026 deaths — worksheet in the catalog)"
  },
  Indiana: {
    had_state_id: "They had an Indiana licence or state ID (BMV)",
    vehicle_joint_full_rights: "The vehicle title names a survivor — joint owners, or a transfer-on-death beneficiary",
    home_passes_outside_probate: "The home passes outside probate (joint title / transfer-on-death deed / trust)",
    has_letters: "Letters (Testamentary or of Administration) have been issued",
    estate_within_small_estate_limit: "Estate is within Indiana's small-estate limit ($100,000 — worksheet in the catalog)"
  },
  California: {
    has_surviving_spouse: "There is a surviving spouse or registered domestic partner",
    had_state_id: "They had a California licence or state ID (DMV)",
    on_medicare: "They were on Medicare or Medi-Cal",
    vehicle_joint_full_rights: "The vehicle names a survivor — joint title with right of survivorship, or a transfer-on-death beneficiary registered with the DMV",
    home_passes_outside_probate: "The home passes outside probate (joint tenancy / community property with right of survivorship / trust / TOD deed)",
    has_letters: "Letters Testamentary or Letters of Administration have been issued",
    estate_within_small_estate_limit: "Estate is within California's §13100 small-estate limit ($208,850 gross for deaths on or after April 1, 2025 — worksheet in the catalog)",
    ca_real_property_within_13200_limit: "All California real property in the estate is worth $69,625 or less in total (§13200 affidavit — deaths on or after April 1, 2025)",
    ca_primary_residence_within_13151_limit: "Their primary residence is worth $750,000 or less (§13151 petition — deaths on or after April 1, 2025)",
    ca_estate_within_set_aside_limit: "The estate's net value is $107,900 or less (small-estate set-aside — deaths on or after April 1, 2025)",
    ca_has_tod_deed: "The home carries a recorded revocable transfer on death deed (it only counts if it was recorded within 60 days of being notarized)",
    ca_home_inherited_by_child: "A child (or qualifying grandchild) is inheriting the family home (Proposition 19)"
  }
};
function factLabel(c, key, fallback) {
  const per = STATE_FACT_LABELS[c.state || "Michigan"];
  return (per && per[key]) || fallback;
}
const COUNT_FACTS = [
  ["bank_account_count", "How many bank accounts"],
  ["credit_card_count", "How many credit cards"],
  ["life_insurance_policy_count", "How many life insurance policies"]
];
function blankCase(kind) {
  const trig = {};
  BOOL_FACTS.forEach(([k]) => trig[k] = false);
  COUNT_FACTS.forEach(([k]) => trig[k] = 1);
  /* CASE BINDING: the case takes the currently selected state and the pack
   * version in force at this moment, and keeps both for its whole life. */
  const st = defaultState();
  return {
    id: uid("case"), kind: kind, title: "", createdAt: todayISO(),
    state: st, packVersionCreated: packForState(st).pack_meta.pack_version,
    facts: {
      decedent_name: "", decedent_dob: "", decedent_address: "", county: "",
      dod: "", appointment_date: "", publication_date: "",
      pr_name: "", pr_relationship: "", pr_address: "", pr_phone: "", pr_email: "",
      pr_how: "notyet", pr_court: "", pr_case_no: "", court_address: "", court_phone: "",
      spouse_name: "", employer_name: "", notes: ""
    },
    trig: trig, localFigures: {},
    done: {}, sent: [], people: [], authority: [], money: [],
    certs: { ordered: 0, received: 0, holders: [] },
    rulesLastChecked: null, rulesVerdict: null
  };
}
function caseFactsForEngine(c) {
  const facts = {};
  Object.assign(facts, c.trig);
  return { facts: facts, bank_account_count: c.trig.bank_account_count || 1,
           date_of_death: c.facts.dod || null, appointment_date: c.facts.appointment_date || null,
           publication_date: c.facts.publication_date || null };
}
function queueOf(c) { return E.buildQueue(packFor(c), caseFactsForEngine(c)); }

/* ---------------- Native bridge (with browser fallbacks for testing) ------- */
const Bridge = {
  has: () => !!window.ShownBridge,
  shareText(title, text) {
    if (this.has()) { window.ShownBridge.shareText(title, text); return; }
    if (navigator.share) { navigator.share({ title, text }).catch(() => {}); return; }
    if (navigator.clipboard) navigator.clipboard.writeText(text).then(() => toast("Copied — ready to paste."));
  },
  shareFile(name, mime, text) {
    if (this.has()) { window.ShownBridge.shareFile(name, mime, text); return; }
    const a = document.createElement("a");
    a.href = URL.createObjectURL(new Blob([text], { type: mime }));
    a.download = name; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 4000);
  },
  saveFile(name, mime, text) {
    if (this.has() && window.ShownBridge.saveFile) { window.ShownBridge.saveFile(name, mime, text); return; }
    this.shareFile(name, mime, text);
  },
  printPage() {
    if (this.has()) { window.ShownBridge.printPage(); return; }
    window.print();
  }
};
/* Photo picking: native picker when in the app; file input in a browser.
 * v1 intake is photo + assisted transcription: the photo is kept whole and
 * sealed; the person types/confirms the fields beside it. No machine reading
 * is claimed anywhere (see BUILD-REPORT). */
let _photoCb = null;
function pickPhoto(cb) {
  _photoCb = cb;
  if (Bridge.has()) { window.ShownBridge.pickImage(); return; }
  const inp = document.getElementById("fileFallback");
  inp.value = ""; inp.click();
}
window.onPickedImage = function (json) {
  let data = null;
  try { data = json ? JSON.parse(json) : null; } catch (e) {}
  if (_photoCb) { const cb = _photoCb; _photoCb = null; cb(data); }
};
document.addEventListener("DOMContentLoaded", () => {
  document.getElementById("fileFallback").addEventListener("change", ev => {
    const f = ev.target.files[0];
    if (!f || !_photoCb) return;
    const r = new FileReader();
    r.onload = () => { const cb = _photoCb; _photoCb = null; cb({ dataUrl: r.result }); };
    r.readAsDataURL(f);
  });
});
async function sealPhoto(dataUrl) {
  const bytes = dataUrlBytes(dataUrl);
  const sha = sha256Hex(bytes);
  const id = uid("photo");
  await PhotoStore.put({ id, dataUrl, sha256: sha, takenAt: new Date().toISOString() });
  return { photoId: id, sha256: sha, takenAt: new Date().toISOString() };
}

/* ---------------- Filer standing (Design Law 10) ----------------
 * Every task is labelled: REPRESENTATIVE ONLY (a legal filing only the named
 * person's stamp can close) or ANY FAMILY MEMBER (notifications, gathering). */
const REP_ONLY_KINDS = { form: true, certificate: true };
function filerOf(entry) {
  const w = (entry.who_files || "").toLowerCase();
  if (REP_ONLY_KINDS[entry.kind]) return "rep";
  if (/personal representative|executor|affiant|court|spouse or personal/.test(w) && entry.kind !== "letter") return "rep";
  if (entry.kind === "letter" || entry.kind === "call") return "any";
  return "any";
}
function filerTag(entry) {
  return filerOf(entry) === "rep"
    ? '<span class="tag rep">REPRESENTATIVE ONLY</span>'
    : '<span class="tag any">ANY FAMILY MEMBER</span>';
}

/* ---------------- Letters (Design Laws 1–3) ----------------
 * Templates for the pack's letter family. Facts entered once are auto-pasted.
 * There is NO Social Security number in any fact or template: where a company
 * will demand it, the letter carries the marked blank to write by hand. */
function L(v) { return v && String(v).trim() ? esc(v) : '<span class="blank">&nbsp;</span>'; }
function letterHead(c) {
  const f = c.facts;
  return L(f.pr_name) + "\n" + L(f.pr_address) + "\n" + L(f.pr_phone) +
    "\n\n" + new Date().toLocaleDateString("en-US", { year: "numeric", month: "long", day: "numeric" }) +
    "\n\nRe: " + L(f.decedent_name) + ", deceased " + L(f.dod) + "\n";
}
function letterSign(c) {
  const f = c.facts;
  return "\n\nSincerely,\n" + L(f.pr_name) + "\n" + L(f.pr_relationship || "Family member") +
    (f.pr_case_no ? "\nCourt case no. " + L(f.pr_case_no) : "");
}
const SSN_BLANK = "\nSocial Security number: ______________________  (write by hand — never stored in this app)";
const LETTER_TEMPLATES = {
  credit_bureau_notice: c => letterHead(c) +
    "To the Credit Bureau — Deceased Notification Department:\n\nPlease place a “deceased — do not issue credit” notation on the credit file of the person named above, who died on the date shown. I am notifying you to protect their file from identity theft.\n\nLegal name: " + L(c.facts.decedent_name) + "\nDate of birth: " + L(c.facts.decedent_dob) + "\nDate of death: " + L(c.facts.dod) + "\nLast address: " + L(c.facts.decedent_address) + SSN_BLANK +
    "\n\nA copy of the death certificate is enclosed (a copy — never the original). Please confirm in writing when the notation is in place.\n" + letterSign(c),
  pension_notify: c => letterHead(c) +
    "To the Pension Administrator:\n\nPlease record the death of the pension participant named above and tell me, in writing, what survivor or beneficiary options and payments now apply, what forms you need from me, and any deadlines I should know about.\n" + letterSign(c),
  bank_notify_close: c => letterHead(c) +
    "To the Bank — Estate Services:\n\nPlease record the death of your account holder named above. I understand sole-name accounts are handled under your estate process; please tell me in writing what you need from me (Letters of Authority, certified death certificate) and the status of each account.\n\nEssential automatic payments have been moved before this notice, as your process requires.\n" + letterSign(c),
  credit_card_notify: c => letterHead(c) +
    "To the Card Issuer:\n\nPlease record the death of the cardholder named above, close the account to new charges, and send a final statement and written confirmation to the address above.\n" + letterSign(c),
  life_insurance_claim: c => letterHead(c) +
    "To the Life Insurance Company — Claims Department:\n\nI am writing to open a death claim for the policyholder named above. Please send the claim forms and tell me in writing everything you need to process the claim.\n\nPolicy number: " + '<span class="blank">&nbsp;</span>' + "\n" + letterSign(c),
  home_insurance_notify: c => letterHead(c) +
    "To the Homeowner's Insurance Company:\n\nPlease record the death of the policyholder named above for the property at " + L(c.facts.decedent_address) + ". Please tell me in writing how coverage continues, whether the house will be vacant or occupied, and anything that changes because of that — in particular any time limit on coverage for a vacant house.\n" + letterSign(c),
  auto_insurance_notify: c => letterHead(c) +
    "To the Auto Insurance Company:\n\nPlease record the death of the policyholder named above and tell me in writing how the vehicle coverage continues while the title is transferred, and what proof you need from me.\n" + letterSign(c),
  mortgage_servicer_notify: c => letterHead(c) +
    "To the Mortgage Servicer:\n\nPlease record the death of the borrower named above for the property at " + L(c.facts.decedent_address) + ", and recognise me as successor in interest for communications about the loan. Payments will continue while the estate is settled. Please send written confirmation and tell me what documents you need.\n" + letterSign(c),
  utilities_transfer_close: c => letterHead(c) +
    "To the Utility Company:\n\nPlease record the death of the account holder named above for service at " + L(c.facts.decedent_address) + ". Please transfer the service into the name shown at the top of this letter (do not simply close it — the house must stay heated and secure), or confirm in writing how you handle this.\n" + letterSign(c)
};
const CALL_SCRIPTS = {
  _default: [
    "Say who you are and whose death you are calling about.",
    "Give the date of death. Have the death certificate and your Letters nearby.",
    "Ask: what exactly do you need from me, and in what form?",
    "Ask: is there any deadline I should write down?",
    "Before you hang up, write down: the name of the person you spoke with, the date and time, and any reference number they gave you."
  ],
  ssa_death_report: [
    "Social Security takes this by phone or in person only — never online. Number: 1-800-772-1213.",
    "Confirm whether the funeral home already reported the death. If not, report it now.",
    "Ask whether any payment for the month of death must be returned, and how.",
    "Write down the name of the person you spoke with, the date, and any reference number."
  ],
  ssa_255_lump_sum: [
    "This is the $255 lump-sum death payment. It must be applied for within 2 years of the death, or it is gone for good.",
    "Number: 1-800-772-1213. The funeral home does not file this for you.",
    "Ask what proof they need and where the application goes.",
    "Write down the name of the person you spoke with, the date, and any reference number."
  ],
  ssa_survivor_benefits: [
    "Survivor benefits are separate from the $255 and much larger. Some pay only from the application date, so call promptly.",
    "Number: 1-800-772-1213.",
    "Ask what the surviving spouse (and any children under eighteen) can claim, and what to bring to the appointment.",
    "Write down the name of the person you spoke with, the date, and any reference number."
  ]
};
function entryById(id, c) { return packFor(c).entries.find(e => e.id === id); }
/* Provenance (owner's rule): every rule wears a tappable tag to the page it
 * came from. Only a genuine official page earns "Official source"; a
 * secondary page is labeled "Guidance source"; no reached URL yet means the
 * tag says so — a URL is never guessed. The verified date rides beside it. */
function sourceTagHTML(e, verifiedDate) {
  if (e.source_url) {
    const label = e.source_kind === "guidance" ? "Guidance source ↗" : "Official source ↗";
    return `<div style="margin-top:6px"><a class="tag ok" href="${esc(e.source_url)}" target="_blank" rel="noopener">${label}</a> <span class="tag">verified ${esc(verifiedDate || "")}</span></div>`;
  }
  const short = (e.source_note || "the pack's research notes").split(";")[0].split(" — ")[0].slice(0, 72);
  return `<div style="margin-top:6px"><span class="tag">Source: ${esc(short)} — link being verified</span> <span class="tag">verified ${esc(verifiedDate || "")}</span></div>`;
}

/* ---------------- Packs: the mimic socket (Law 18), v1.3 ----------------
 * One engine, a pack per state. Two packs are bundled in this build
 * (Michigan, Indiana). A state can also be HELD because the auto-grab
 * fetched it from the rule feed, fingerprint-verified, and installed it as
 * a per-state override — California is the first such state: it is NOT in
 * this binary at all. Every other state is shown for exactly what it is:
 * ON THE FEED (the built-in directory, or the last feed manifest this
 * phone saw, carries it assembled) or NOT YET ASSEMBLED — honest absence,
 * never a fake entry.
 * THE DIRECTORY (v1.3, the owner's ruling): the app ships with the address
 * book inside — all 50 states + DC, listed as of the directory's
 * publication date, each with the published address its pack is fetched
 * from. Selecting a state pulls off the directory: no typed address
 * anywhere in the normal path, and the v1.2 dead end ("no rule feed
 * address is set") cannot occur for a directory state. A hand-set feed
 * address in Settings is the spare key — if the feed's home ever changes,
 * it overrides the directory's address.
 * CASE BINDING (the integrity rule): every case binds its state, and the
 * pack version it was created under, at creation — and keeps them. The
 * selector sets the default for NEW cases only; changing it never
 * re-rules an open case. A case's own CHECK FOR RULE UPDATES compares
 * against ITS state's feed entry. */
const BUNDLED_PACKS = {
  Michigan: { pack: window.PACK_MI, manifest: (window.MANIFESTS || {}).Michigan },
  Indiana: { pack: window.PACK_IN, manifest: (window.MANIFESTS || {}).Indiana }
};
const ASSEMBLED_STATES = Object.keys(BUNDLED_PACKS);
const DIRECTORY = window.STATE_DIRECTORY || null;
const DIRECTORY_DATE = DIRECTORY ? DIRECTORY.publication_date : "2026-11-11";
const DIRECTORY_FEED_BASE = DIRECTORY ? DIRECTORY.feed_base : "";
function directoryEntry(state) { return (DIRECTORY && DIRECTORY.states[state]) || null; }
const FALLBACK_STATES = ["Alabama", "Alaska", "Arizona", "Arkansas", "California", "Colorado",
  "Connecticut", "Delaware", "District of Columbia", "Florida", "Georgia", "Hawaii", "Idaho",
  "Illinois", "Indiana", "Iowa", "Kansas", "Kentucky", "Louisiana", "Maine", "Maryland",
  "Massachusetts", "Michigan", "Minnesota", "Mississippi", "Missouri", "Montana", "Nebraska",
  "Nevada", "New Hampshire", "New Jersey", "New Mexico", "New York", "North Carolina",
  "North Dakota", "Ohio", "Oklahoma", "Oregon", "Pennsylvania", "Rhode Island",
  "South Carolina", "South Dakota", "Tennessee", "Texas", "Utah", "Vermont", "Virginia",
  "Washington", "West Virginia", "Wisconsin", "Wyoming"];
const ALL_STATES = DIRECTORY ? Object.keys(DIRECTORY.states) : FALLBACK_STATES.slice();
/* Settings migration from v1.0 (one Michigan override; a full-URL feed field). */
S.settings = S.settings || {};
if (S.settings.packOverride && !S.settings.packOverrides) {
  const st = (S.settings.packOverride.pack_meta && S.settings.packOverride.pack_meta.state) || "Michigan";
  S.settings.packOverrides = {}; S.settings.packOverrides[st] = S.settings.packOverride;
}
delete S.settings.packOverride;
S.settings.packOverrides = S.settings.packOverrides || {};
if (S.settings.activeState === undefined) S.settings.activeState = null;
if (S.settings.feedBaseUrl === undefined) S.settings.feedBaseUrl = "";
if (S.settings.feedManifestCache === undefined) S.settings.feedManifestCache = null;
/* The pack this phone actually holds for a state, or null: a grabbed /
 * pulled override first, then a bundled pack. */
function heldPack(state) {
  const ov = S.settings.packOverrides[state];
  if (ov && ov.pack && ov.pack.entries) return ov.pack;
  if (ov && ov.entries) return ov;
  const b = BUNDLED_PACKS[state];
  return b ? b.pack : null;
}
function isHeld(state) { return !!heldPack(state); }
function heldStates() { return ALL_STATES.filter(st => isHeld(st)); }
function packForState(state) { return heldPack(state) || BUNDLED_PACKS.Michigan.pack; }
function manifestForState(state) {
  const b = BUNDLED_PACKS[state];
  if (b && b.manifest) return b.manifest;
  const fe = feedEntry(state);
  if (fe) return { pack_state: state, pack_version: fe.pack_version, verified_date: fe.verified_date,
    added: fe.added || [], removed: fe.removed || [], deadline_changes: fe.deadline_changes || [],
    note: "From the rule feed manifest this phone last fetched." };
  const p = heldPack(state);
  if (p) return { pack_state: state, pack_version: p.pack_meta.pack_version, verified_date: p.pack_meta.verified_date,
    added: [], removed: [], deadline_changes: [], note: "From the pack held on this phone." };
  return { pack_state: state, pack_version: "—", verified_date: "—", added: [], removed: [], deadline_changes: [] };
}
/* What the feed says about a state (or null): the last feed manifest this
 * phone fetched wins; until it has fetched one, the built-in directory
 * speaks for the states it carries as assembled — that is how California
 * is ON THE FEED from the very first launch, before any address exists
 * anywhere on the phone. */
function feedEntry(state) {
  const c = S.settings.feedManifestCache;
  const fe = (c && c.manifest && c.manifest.states && c.manifest.states[state]) || null;
  if (fe && fe.pack_version) return fe;
  const de = directoryEntry(state);
  if (de && de.status === "assembled" && de.pack_version)
    return { file: de.file, pack_version: de.pack_version, verified_date: de.verified_date,
             sha256: de.sha256, entries: de.entries, added: [], removed: [], deadline_changes: [] };
  return fe;
}
function feedStates() { return ALL_STATES.filter(st => !isHeld(st) && !!feedEntry(st)); }
/* Three honest states of being: held / on the feed / not yet assembled. */
function stateStatus(state) {
  if (isHeld(state)) return "held";
  if (feedEntry(state)) return "feed";
  return "none";
}
function notAssembledStates() { return ALL_STATES.filter(st => stateStatus(st) === "none"); }
function defaultState() { return S.settings.activeState || "Michigan"; }
function packFor(c) { return packForState(c ? (c.state || "Michigan") : defaultState()); }
function manifestFor(c) { return manifestForState(c ? (c.state || "Michigan") : defaultState()); }
function stateSlug(state) { return state.toLowerCase().replace(/\s+/g, "-"); }
/* Normalize cases: v1.0 cases predate state binding — they are Michigan cases. */
S.cases.forEach(c => {
  if (!c.state) c.state = "Michigan";
  if (!c.packVersionCreated) c.packVersionCreated = packForState(c.state).pack_meta.pack_version;
  if (!c.localFigures) c.localFigures = {};
  c.facts.court_address = c.facts.court_address || "";
  c.facts.court_phone = c.facts.court_phone || "";
});

/* ---------------- Shared rendering helpers ---------------- */
const app = () => document.getElementById("app");
function dueState(r, c) {
  if (!r.date) return null;
  const t = todayISO();
  if (c.done[r.entry.id]) return null;
  if (r.verb === "due" && r.date < t) return "overdue";
  const soon = E.fmt(E.addDays(E.parseDate(t), 14));
  if (r.date <= soon) return "soon";
  return null;
}
function dateLine(r) {
  if (r.date) return (r.verb === "opens" ? "Opens " : "Due ") + r.date;
  if (r.verb) return r.verb;
  if (r.entry.prompt) return "No fixed date — do now";
  return "No fixed date";
}
function itemHTML(r, c, showCase) {
  const e = r.entry, st = dueState(r, c), dn = c.done[e.id];
  const dl = dateLine(r);
  return `<div class="item ${dn ? "done" : ""}">
    <div class="nm">${esc(e.name)}${r.repeat > 1 ? ` <span class="tag">× ${r.repeat}</span>` : ""}</div>
    <div class="meta"><span class="${st === "overdue" ? "overdue" : st === "soon" ? "due" : ""}">${esc(dl)}</span>
      · ${esc(e.deadline_rule.plain || "")}</div>
    <div style="margin-top:6px">${filerTag(e)}<span class="tag">${esc(e.kind)}</span><span class="tag">${esc(e.issuer)}</span></div>
    ${e.county_variable ? `<div class="meta" style="margin-top:6px">${(c.localFigures && c.localFigures[e.id]) ? "Your county's figure: " + esc(c.localFigures[e.id]) : "This charge is set by your county — open the card to record the local figure."}</div>` : ""}
    ${sourceTagHTML(e, packFor(c).pack_meta.verified_date)}
    ${e.guard ? `<div class="meta" style="margin-top:6px">⚠ ${esc(e.guard)}</div>` : ""}
    ${dn ? `<div class="meta done-line">Filed by ${esc(dn.by)} · ${esc(dn.date)}</div>` : ""}
    <div class="row" style="margin-top:10px">
      <a class="btn small" href="#/case/${c.id}/entry/${e.id}">Open</a>
      ${dn ? `<button class="btn small ghost" data-act="undone" data-id="${e.id}">Not done</button>`
           : `<button class="btn small primary" data-act="done" data-id="${e.id}">Mark filed / done</button>`}
    </div></div>`;
}
function caseTabs(c, on) {
  const tabs = [["home", "Case"], ["queue", "Queue"], ["catalog", "Catalog"], ["letters", "Letters"],
                ["people", "People"], ["authority", "Authority"], ["money", "Money"], ["resources", "Support"], ["settings", "Rules & Binder"]];
  return `<nav class="tabs">${tabs.map(([k, label]) =>
    `<a href="#/case/${c.id}/${k === "home" ? "" : k}" class="${on === k ? "on" : ""}">${label}</a>`).join("")}</nav>`;
}
function authorityStatus(a) {
  if (!a.photos || !a.photos.length)
    return { ok: false, label: "DENIED", reason: "No photograph recorded. If the picture is missing, it is denied — photograph the whole page, stamp in frame." };
  const cur = a.photos[a.photos.length - 1];
  if (cur.seal === "no")
    return { ok: false, label: "DENIED", reason: "The official stamp is not in the picture. Retake the whole page, with the stamp in frame." };
  if (cur.seal === "unclear")
    return { ok: false, label: "DENIED", reason: "The stamp could not be confirmed in the picture. Retake the whole page in angled light so the seal reads." };
  return { ok: true, label: "RECORDED", reason: "" };
}
function whosInCharge(c) {
  const grant = c.authority.find(a => a.tag === "GRANTS" && authorityStatus(a).ok);
  if (grant) return { text: grant.named || c.facts.pr_name, how: "holds the authority on record (" + grant.type + ")" };
  const denied = c.authority.find(a => a.tag === "GRANTS");
  if (denied) return { text: denied.named || c.facts.pr_name || "—", how: "a " + denied.type + " record stands in the authority file, but it is DENIED until its photograph — whole page, stamp in frame — is recorded (Authority tab)" };
  const nom = c.authority.find(a => a.tag === "NOMINATES");
  if (nom) return { text: (nom.named || "—"), how: "named in the will — a nomination. The court makes the appointment." };
  if (c.facts.pr_name) return { text: c.facts.pr_name, how: "named on the facts sheet — no authority paper recorded yet" };
  return { text: "No one recorded yet", how: "No authority paper recorded yet. The queue carries the court step that creates it." };
}

/* ---------------- Views ---------------- */
/* ================= THE FRONT DOOR (v1.1, owner's art direction) ==========
 * The app opens on a title page; the knowledge stands in front, free, before
 * any case exists (Law 19: All Knowledge Is Free). Three tabs of it:
 * the hidden rules, the timetables, and who gets what first — all computed
 * from the ACTIVE DEFAULT state's pack, never hand-maintained copies. */
function frontTabs(active) {
  const t = (id, label) => `<a href="#/${id}" class="${active === id ? "on" : ""}">${label}</a>`;
  return `<div class="tabs">${t("rules", "Rules We Wish We'd Known")}${t("timetables", "Timetables")}${t("ladder", "Who Gets What First")}${t("cases", "Your Cases")}</div>`;
}
function renderTitle() {
  app().innerHTML = `
  <div class="card" style="text-align:center;padding:38px 22px">
    <div style="font-size:52px;letter-spacing:.14em;color:var(--accent);font-weight:bold">SHOWN</div>
    <div class="muted" style="margin-top:2px">from Songwright</div>
    <hr class="divider">
    <p style="font-size:18px;line-height:1.55">Our deepest condolences on your loss. This is a season when many prey on what families don't know — the unknown rules and regulations of after death. We are here to shine a light on everything we wished we'd known at our first passing. There is a great deal nobody knows to handle — or how. So we made this.</p>
  </div>
  ${frontTabs("")}
  <div class="card"><h2>Begin</h2>
  <p class="muted">The three tabs above are the knowledge standing in front — free to read with no case, no account, and no signal. When you are ready, a case holds one family's whole paperwork: every form, letter and deadline for ${esc(defaultState())} (the state can be changed, and every case keeps its own), derived from the facts you enter once.</p>
  <a class="btn primary block" href="#/cases">Your cases</a>
  <a class="btn block" href="#/states">State packs — ${esc(heldStates().join(" & "))} on this phone${feedStates().length ? "; " + esc(feedStates().join(", ")) + " waiting on the feed" : ""}</a></div>`;
}
function anchorLabel(rule) {
  return { days_after_death: "counted from the death", months_after_death: "counted from the death",
    days_after_appointment: "counted from the representative's appointment",
    months_after_appointment: "counted from the representative's appointment",
    months_after_publication: "counted from the first published notice to creditors",
    fixed_annual: "the same calendar date every year" }[rule.type] || "";
}
function filerLabel(e) {
  if (e.kind === "form" || e.kind === "certificate") return "The legal representative only";
  if (e.kind === "letter" || e.kind === "call") return "Any family member";
  return "The family / the representative";
}
function renderRules() {
  const st = defaultState(), pack = packForState(st);
  const hidden = pack.entries.filter(e => e.hidden_rule);
  app().innerHTML = `${frontTabs("rules")}
  <div class="card"><h2>Rules We Wish We'd Known — ${esc(st)}</h2>
  <p class="muted">The rules that ambush families: the ones nobody mentions at the funeral home, each with what it costs to learn late. Gathered for ${esc(st)} (and the federal rules that ride with every state) from the ${esc(st)} pack, verified ${esc(pack.pack_meta.verified_date)}. Reading them costs nothing and needs no case — that is the house rule: nobody sits in the dark not knowing the door exists.</p></div>
  ${hidden.map(e => `<div class="card"><h3 style="margin-top:0">${esc(e.name)}</h3>
    <p>${esc(e.what_for)}</p>
    ${e.guard ? `<p class="meta">⚠ ${esc(e.guard)}</p>` : ""}
    ${e.triggers && (e.triggers.any || e.triggers.all) ? `<p class="meta muted">It applies when: ${esc([...(e.triggers.all || []), ...(e.triggers.any || [])].map(k => factLabel({ state: st }, k, k)).join("; "))}</p>` : ""}
    <p class="faint">Source: ${esc(e.source_note)}</p>${sourceTagHTML(e, pack.pack_meta.verified_date)}</div>`).join("")}
  <p class="faint" style="padding:0 4px">The full ${esc(st)} catalog — every form, letter and task, not just the hidden ones — lives inside a case, where the facts rule out what does not apply.</p>`;
}
function renderTimetables() {
  const st = defaultState(), pack = packForState(st);
  const rows = pack.entries.filter(e => e.deadline_rule && e.deadline_rule.type && e.deadline_rule.type !== "none");
  app().innerHTML = `${frontTabs("timetables")}
  <div class="card"><h2>Timetables — ${esc(st)}</h2>
  <p class="muted">Every clock in the ${esc(st)} pack, in one table — computed from the pack's own deadline rules, so it can never drift from what a case derives. Inside a case, each of these wears the family's real dates.</p>
  <div style="overflow-x:auto"><table style="border-collapse:collapse;width:100%;font-size:15px">
  <tr><th style="text-align:left;padding:6px;border-bottom:1px solid var(--line)">The filing</th><th style="text-align:left;padding:6px;border-bottom:1px solid var(--line)">Due, or the window</th><th style="text-align:left;padding:6px;border-bottom:1px solid var(--line)">Counted from</th><th style="text-align:left;padding:6px;border-bottom:1px solid var(--line)">Who files it</th></tr>
  ${rows.map(e => `<tr><td style="padding:6px;border-bottom:1px solid var(--line)">${esc(e.name)}${sourceTagHTML(e, pack.pack_meta.verified_date)}</td><td style="padding:6px;border-bottom:1px solid var(--line)">${esc(e.deadline_rule.plain || "")}</td><td style="padding:6px;border-bottom:1px solid var(--line)">${esc(anchorLabel(e.deadline_rule))}</td><td style="padding:6px;border-bottom:1px solid var(--line)">${esc(filerLabel(e))}</td></tr>`).join("")}
  </table></div></div>`;
}
/* The payment ladders — quoted from the statutes themselves (verified
 * 2026-11-11 against the statutory text). A rung the sources could not
 * support would be printed as a gap, never invented; both ladders here are
 * complete in their sources. */
const LADDERS = {
  Michigan: {
    statute: "Michigan Compiled Laws § 700.3805 (EPIC)",
    url: "https://legislature.mi.gov/Home/RenderDoc?objectName=mcl-700-3805",
    rungs: [
      ["Costs and expenses of administration", "Court fees, the representative's and any attorney's compensation, the cost of running the estate itself."],
      ["Reasonable funeral and burial expenses", "What the funeral and burial reasonably cost."],
      ["Homestead allowance", "The statutory allowance that keeps a roof over the surviving spouse or minor children."],
      ["Family allowance", "Support for the spouse and dependents while the estate is being administered."],
      ["Exempt property", "The household property the statute sets aside for the family, ahead of creditors."],
      ["Debts and taxes with priority under federal law", "Federal tax debts — and Medicaid estate-recovery claims, which the statute names expressly."],
      ["Last-illness medical and hospital expenses", "Reasonable and necessary medical and hospital expenses of the final illness, including the people who attended the person."],
      ["Debts and taxes with priority under Michigan law", "State-preference debts and taxes."],
      ["All other claims", "Credit cards, personal loans, ordinary bills — everything with no statutory preference, sharing alike."],
      ["What is left: the heirs", "Only when every rung above is satisfied does the remainder pass — under the will, or under Michigan's intestacy order if there is no will."]
    ]
  },
  Indiana: {
    statute: "Indiana Code § 29-1-14-9",
    url: "https://iga.in.gov/laws/2025/ic/titles/29#29-1-14-9",
    rungUrls: { 2: "https://iga.in.gov/laws/2025/ic/titles/29#29-1-4-1" },
    rungs: [
      ["Costs and expenses of administration", "Court costs, filing fees, bond, and the representative's and attorney's compensation. (Funeral costs are deliberately NOT in this rung — Indiana gives them their own.)"],
      ["Funeral expenses, a tombstone, and disposition of the body", "Reasonable funeral expenses, the marker, and the cost of laying the person to rest. If the person received public assistance, a statutory cap limits what this rung can claim ahead of the assistance recovery."],
      ["The survivor's allowance (IC 29-1-4-1)", "The $25,000 allowance for the surviving spouse — or, if there is no spouse, the children under eighteen, equally."],
      ["Debts and taxes with preference under federal law", "Federal tax debts and other federal-preference claims."],
      ["Last-sickness medical expenses", "Reasonable and necessary medical expenses of the final sickness, including the people who attended the person."],
      ["Debts and taxes with preference under Indiana law", "State and local preference debts and taxes."],
      ["All other claims", "Credit cards, personal loans, ordinary bills — everything with no statutory preference, sharing alike."],
      ["What is left: the heirs", "Only when every rung above is satisfied does the remainder pass — under the will, or under Indiana's intestacy order (IC 29-1-2) if there is no will."]
    ]
  },
  California: {
    statute: "California Probate Code § 11420",
    url: "https://leginfo.legislature.ca.gov/faces/codes_displaySection.xhtml?sectionNum=11420.&lawCode=PROB",
    rungs: [
      ["Expenses of administration", "Court fees, the representative's and any attorney's compensation, the cost of running the estate itself. (Against property that secures a debt, only administration expenses reasonably related to that property take this priority over the secured obligation.)"],
      ["Obligations secured by a mortgage, deed of trust, or other lien", "Secured debts, in the order of their own priority, paid so far as the property that secures them reaches. Any part left unsatisfied after the property is applied drops down to the general-debts rung."],
      ["Funeral expenses", "What the funeral and burial reasonably cost."],
      ["Expenses of last illness", "The medical and hospital expenses of the final illness."],
      ["Family allowance", "Support the court allows the surviving spouse and minor children while the estate is being administered."],
      ["Wage claims", "Wages owed to the people the decedent employed."],
      ["General debts", "Everything else — credit cards, personal loans, ordinary bills, and judgments not secured by a lien."],
      ["What is left: the heirs", "Only when every rung above is satisfied does the remainder pass — under the will, or under California's intestacy order (Prob. Code § 6401–6402) if there is no will. Standing above the ladder itself: debts owed to the United States or to California that carry a preference under federal or state law take the preference those laws require."]
    ]
  }
};
function renderLadder() {
  const st = defaultState(), L = LADDERS[st];
  if (!L) {
    app().innerHTML = `${frontTabs("ladder")}
    <div class="card"><h2>Who Gets What First — ${esc(st)}</h2>
    <p class="muted">This state's payment order has not been verified from its statute yet, so it is not printed. That is an honest gap, not a guess: an invented rung order could make a representative personally liable, and this page would rather be empty than wrong.</p></div>`;
    return;
  }
  app().innerHTML = `${frontTabs("ladder")}
  <div class="card"><h2>Who Gets What First — ${esc(st)}</h2>
  <p class="muted">When an estate cannot pay everyone in full, ${esc(st)} law — not the loudest collector, not whoever asks first — sets the order. This is that order, from ${esc(L.statute)}. A representative who pays a lower rung while a higher one stands unpaid can owe the difference personally: that is why this page stands in front, free.</p>
  <div style="margin:4px 0 10px"><a class="tag ok" href="${esc(L.url)}" target="_blank" rel="noopener">Official source ↗</a> <span class="tag">verified 2026-11-11</span></div>
  ${L.rungs.map((r, i) => `<div class="item"><div class="nm">${i + 1}. ${esc(r[0])}</div><div class="meta">${esc(r[1])}</div>${L.rungUrls && L.rungUrls[i] ? `<div style="margin-top:6px"><a class="tag ok" href="${esc(L.rungUrls[i])}" target="_blank" rel="noopener">Official source ↗</a> <span class="tag">verified 2026-11-11</span></div>` : ""}</div>`).join("")}
  <p class="muted">Within any one rung, no claim is preferred over another of the same class — if the money runs out mid-rung, that rung shares proportionally. Secured debts (a mortgage, a car loan) stand apart from this ladder: they are answered from the property that secures them.</p>
  <p class="faint">Source: ${esc(L.statute)}, text verified 2026-11-11. The ladder is the order for an estate that cannot pay in full; an estate that can pay everyone simply pays everyone.</p></div>`;
}
function stateSelectorHTML(heading) {
  const cur = defaultState();
  const addrLine = st => {
    const de = directoryEntry(st);
    return de ? `<div class="hash" style="margin-top:6px">Its pack's address: ${esc(de.feed_url)}</div>` : "";
  };
  const rows = heldStates().map(st => {
    const p = packForState(st), m = manifestForState(st);
    const pulled = !!(S.settings.packOverrides[st]);
    const bundled = !!BUNDLED_PACKS[st];
    return `<div class="item"><div class="nm">${esc(st)} <span class="tag ok">HELD — on this phone</span>${st === cur ? '<span class="tag ok">DEFAULT FOR NEW CASES</span>' : ""}</div>
      <div class="meta">${esc(st)} pack v${esc(p.pack_meta.pack_version)} · verified ${esc(p.pack_meta.verified_date || m.verified_date)} · ${p.entries.length} forms, letters and tasks${bundled ? (pulled ? " · pulled update installed over the bundled pack" : " · as bundled") : " · grabbed from the rule feed"}</div>
      ${addrLine(st)}
      ${st === cur ? "" : `<div class="row" style="margin-top:10px"><button class="btn small" data-act="setstate" data-state="${esc(st)}">Make ${esc(st)} the default</button></div>`}
      </div>`;
  }).join("");
  const feedRows = feedStates().map(st => {
    const fe = feedEntry(st);
    return `<div class="item"><div class="nm">${esc(st)} <span class="tag">ON THE FEED — not on this phone yet</span></div>
      <div class="meta">The rule feed carries ${esc(st)} pack v${esc(fe.pack_version)} · verified ${esc(fe.verified_date || "—")} · ${esc(fe.entries || "")} forms, letters and tasks. Tapping below fetches it now from the address in the built-in directory, checks its fingerprint (SHA-256) against the feed's manifest, and installs it — the tap is the whole instruction.</div>
      ${addrLine(st)}
      <div class="row" style="margin-top:10px"><button class="btn small primary" data-act="grabstate" data-state="${esc(st)}">Get ${esc(st)} — fetch and install it now</button></div>
      </div>`;
  }).join("");
  const naRows = notAssembledStates().map(st => {
    return `<div class="item"><div class="nm">${esc(st)} <span class="tag">NOT YET ASSEMBLED</span></div>
      <div class="meta">Shown's ${esc(st)} rules have not been assembled yet — no placeholder pack, no borrowed rules from a neighbour. Its place in the directory is held, with the address its pack will be fetched from the day it is assembled and published. Selecting it asks the feed whether that day has come.</div>
      ${addrLine(st)}
      <div class="row" style="margin-top:10px"><button class="btn small" data-act="dirselect" data-state="${esc(st)}">Select ${esc(st)} — ask the feed</button></div>
      </div>`;
  }).join("");
  const cache = S.settings.feedManifestCache;
  return `<div class="card"><h2>${heading || "Which state's rules?"}</h2>
    <p class="muted">One engine; a pack of rules per state. The state chosen here is the default for <strong>new</strong> cases. A case keeps its own state for its whole life — changing this never re-rules a case that is already open.</p>
    <p class="muted">Every state is in the built-in directory below, with the address its pack is fetched from — the list is complete as of the directory's publication, ${esc(DIRECTORY_DATE)}, so nobody has to go hunting for an address. Selecting a state is the whole instruction: a held state becomes the default, a feed state is fetched and installed, and a state not yet assembled is asked after.</p>
    ${rows}
    ${feedRows}
    ${naRows}
    ${cache ? `<p class="faint">Feed list last fetched ${esc((cache.fetchedAt || "").slice(0, 10))} from ${esc(feedBase())}. A state the feed gains later shows its new standing here after the next pull or selection refreshes the list.</p>`
            : `<p class="faint">Until this phone first reaches the feed, the standings above are the built-in directory's, published ${esc(DIRECTORY_DATE)}. The first pull or selection refreshes them against the feed itself.</p>`}
    <a class="btn block" href="#/states">State packs, the pull &amp; the grab</a></div>`;
}
function renderCases() {
  const cards = S.cases.map(c => {
    const q = queueOf(c);
    const open = q.required.filter(r => !c.done[r.entry.id]);
    const over = q.required.filter(r => dueState(r, c) === "overdue").length;
    const wic = whosInCharge(c);
    return `<div class="card"><h2>${esc(c.title || (c.kind === "self" ? "My own case" : "A family member's case"))}</h2>
      <div class="muted">${c.kind === "self" ? "My own case — prepared by me, in calm weather." : "Family member's case"} · died ${esc(c.facts.dod || "—")}</div>
      <div style="margin-top:6px"><span class="tag">${esc(c.state || "Michigan")} case</span><span class="tag">${esc(c.state || "Michigan")} pack v${esc(packFor(c).pack_meta.pack_version)}</span></div>
      <div class="meta muted" style="margin-top:6px">In charge: ${esc(wic.text)} · ${open.length} things still to do${over ? ` · <span class="overdue">${over} overdue</span>` : ""}</div>
      <a class="btn primary block" href="#/case/${c.id}/">Open this case</a></div>`;
  }).join("");
  app().innerHTML = `${frontTabs("cases")}
    <div class="card"><h2>Your cases</h2>
    <p class="muted">Every form, letter and deadline for the family — found, named, and explained, on this phone, with no account and no signal needed. The knowledge here is free to anyone who opens the app. Always.</p></div>
    ${stateSelectorHTML(S.settings.activeState ? "Which state's rules?" : "First, which state's rules?")}
    ${cards || '<div class="card"><p class="muted">No cases yet. When a death comes — or before one does — a case holds the whole of the paperwork in one place.</p></div>'}
    <button class="btn primary block" data-act="newcase" data-kind="family">Start a case — a family member has died (${esc(defaultState())} rules)</button>
    <button class="btn block" data-act="newcase" data-kind="self">Prepare my own case</button>
    <div class="card"><h2>A quiet word</h2>
    <p class="muted">If you are in the first days: only the first screen of the queue matters today. The rest keeps. If you need a person rather than paperwork, the Support page holds the doors to human help — they are there if wanted, and never pushed.</p>
    <a class="btn block" href="#/resources">Support &amp; resources</a></div>`;
}
function renderCaseHome(c) {
  const q = queueOf(c);
  const t = todayISO();
  const due = q.required.filter(r => { const s = dueState(r, c); return s === "overdue" || s === "soon"; });
  const week = q.required.filter(r => !c.done[r.entry.id] && ((r.date && r.date <= E.fmt(E.addDays(E.parseDate(t), 14))) || (!r.date && r.entry.prompt)));
  const doneCount = q.required.filter(r => c.done[r.entry.id]).length;
  const wic = whosInCharge(c);
  app().innerHTML = `${caseTabs(c, "home")}
    <div class="card"><h2>${esc(c.title || "This case")}</h2>
      <div style="margin-bottom:6px"><span class="tag ok">A ${esc(c.state || "Michigan")} case</span><span class="tag">bound to ${esc(c.state || "Michigan")} pack v${esc(c.packVersionCreated || "")} at creation — kept for life</span></div>
      <div class="muted">${esc(c.facts.decedent_name || "")}${c.facts.dod ? " · died " + esc(c.facts.dod) : ""}${c.facts.county ? " · " + esc(c.facts.county) + " County, " + esc(c.state || "Michigan") : ""}</div>
      <div style="margin-top:8px"><span class="tag">In charge: ${esc(wic.text)}</span><div class="faint" style="margin-top:4px">${esc(wic.how)}</div></div>
      <div class="muted" style="margin-top:8px">${doneCount} of ${q.required.length} things filed or done.</div>
      <a class="btn block" href="#/case/${c.id}/facts">The facts sheet — names, dates, what they had</a></div>
    ${due.length ? `<div class="card"><h2>Due soon, or overdue</h2>${due.map(r => itemHTML(r, c)).join("")}</div>`
      : week.length ? "" : `<div class="calm">Nothing is due this week — the paperwork can rest, and so can you.</div>`}
    <div class="card"><h2>This week</h2>
    ${week.length ? week.slice(0, 8).map(r => itemHTML(r, c)).join("") : '<p class="muted">Nothing pressing in the next two weeks.</p>'}
    ${week.length > 8 ? `<a class="btn block" href="#/case/${c.id}/queue">See the whole queue (${week.length} this week)</a>` : `<a class="btn block" href="#/case/${c.id}/queue">Open the queue</a>`}
    </div>
    <div class="card"><h2>Rules on this phone</h2>
      <p class="muted">${esc(c.state || "Michigan")} pack v${esc(packFor(c).pack_meta.pack_version)} · verified ${esc(packFor(c).pack_meta.verified_date || manifestFor(c).verified_date)} · rules last checked ${esc(c.rulesLastChecked || "never")}</p>
      <a class="btn block" href="#/case/${c.id}/settings">Check for rule updates</a></div>`;
}
function renderFacts(c) {
  const f = c.facts;
  const tf = (key, label, type, ph) => `<label class="flabel">${label}</label><input data-fact="${key}" type="${type || "text"}" value="${esc(f[key] || "")}" placeholder="${ph || ""}">`;
  app().innerHTML = `${caseTabs(c, "home")}
  <form id="factsForm"><div class="card"><h2>The facts sheet</h2>
  <p class="muted">Entered once, here — then the app fills the letters and forms itself. There is no Social Security number field anywhere in this app, on purpose: where a company demands it, the paper carries a blank to write by hand.</p>
  <label class="flabel">Case title (what your family calls this)</label><input id="caseTitle" value="${esc(c.title || "")}" placeholder="e.g. Dad's case">
  ${c.kind === "self" ? '<p class="muted">This is your own case, prepared by you. Fill it as the person who knows your life best — because you are.</p>' : ""}
  <h3>The person who died</h3>
  ${tf("decedent_name", "Full legal name")}
  ${tf("decedent_dob", "Date of birth", "date")}
  ${tf("dod", "Date of death", "date")}
  ${tf("decedent_address", "Last home address")}
  ${tf("county", (c.state || "Michigan") + " county they lived in", "text", c.state === "Indiana" ? "e.g. Marion" : c.state === "California" ? "e.g. Los Angeles" : "e.g. Berrien")}
  <h3>The one in charge (the legal filler-outer)</h3>
  ${tf("pr_name", "Their full name")}
  ${tf("pr_relationship", "Relationship to the person who died", "text", "e.g. surviving spouse, daughter")}
  ${tf("pr_address", "Their mailing address")}
  ${tf("pr_phone", "Their phone")}
  ${tf("pr_email", "Their email")}
  <label class="flabel">How they hold the role</label>
  <select data-fact="pr_how">
    ${[["notyet", "Not established yet"], ["letters", "Court-appointed — Letters of Authority"], ["affiant", "Small-estate affidavit signer"], ["spouse", "Surviving spouse path"]].map(([v, l]) => `<option value="${v}" ${f.pr_how === v ? "selected" : ""}>${l}</option>`).join("")}
  </select>
  ${tf("pr_court", "Court (if appointed)")} ${tf("pr_case_no", "Court case number (if any)")}
  ${tf("court_address", "Your county probate court — address (the catalog's pointer entry explains finding it)")}
  ${tf("court_phone", "Your county probate court — phone")}
  <h3>Dates the queue runs on</h3>
  ${tf("appointment_date", "Date the representative was appointed", "date")}
  ${tf("publication_date", "Date the Notice to Creditors was published", "date")}
  <h3>Other names the letters need</h3>
  ${tf("spouse_name", "Surviving spouse's name")} ${tf("employer_name", "Employer (if they had a job)")}
  <label class="flabel">Notes — accounts as they are found, anything the family should not lose</label>
  <textarea data-fact="notes">${esc(f.notes || "")}</textarea>
  </div>
  <div class="card"><h2>What they had — the shape of the case</h2>
  <p class="muted">These answers decide which paperwork this family actually faces. The app works the rest out. If you are unsure, leave it off — you can change any of this later, and the queue will re-work itself.</p>
  ${BOOL_FACTS.map(([k, label]) => `<label class="check"><input type="checkbox" data-trig="${k}" ${c.trig[k] ? "checked" : ""}><span class="clabel">${esc(factLabel(c, k, label))}</span></label>`).join("")}
  ${COUNT_FACTS.map(([k, label]) => `<label class="flabel">${label}</label><input type="number" min="0" max="30" data-count="${k}" value="${c.trig[k] || 1}">`).join("")}
  </div>
  <button class="btn primary block" type="submit">Save the facts sheet</button></form>`;
  document.getElementById("factsForm").addEventListener("submit", ev => {
    ev.preventDefault();
    c.title = document.getElementById("caseTitle").value.trim();
    document.querySelectorAll("[data-fact]").forEach(i => c.facts[i.dataset.fact] = i.value);
    document.querySelectorAll("[data-trig]").forEach(i => c.trig[i.dataset.trig] = i.checked);
    document.querySelectorAll("[data-count]").forEach(i => c.trig[i.dataset.count] = Math.max(0, parseInt(i.value || "0", 10)));
    if (c.kind === "self" && !c.facts.decedent_name && c.facts.pr_name) c.facts.decedent_name = c.facts.pr_name;
    save(); toast("Saved. The queue has re-worked itself from these facts.");
    location.hash = "#/case/" + c.id + "/";
  });
}
function renderQueue(c) {
  const q = queueOf(c);
  const t = todayISO(), horizon = E.fmt(E.addDays(E.parseDate(t), 14));
  const isWeek = r => (r.date && r.date <= horizon) || (!r.date && r.entry.prompt);
  const week = q.required.filter(r => isWeek(r) && !c.done[r.entry.id]);
  const rest = q.required.filter(r => !isWeek(r) || c.done[r.entry.id]);
  app().innerHTML = `${caseTabs(c, "queue")}
  <div class="card"><h2>The queue</h2><p class="muted">${q.required.length} things this case needs, worked out from the facts sheet and the dates. One at a time is fine — the order below is the order that protects you.</p></div>
  <h3 style="margin:18px 4px 4px">This week</h3>
  ${week.length ? week.map(r => itemHTML(r, c)).join("") : '<div class="calm">Nothing is due this week — the paperwork can rest, and so can you.</div>'}
  <h3 style="margin:18px 4px 4px">Everything else, in date order</h3>
  ${rest.length ? rest.map(r => itemHTML(r, c)).join("") : '<p class="muted">Nothing further.</p>'}
  <div class="card"><h2>Not needed for this case</h2>
  <p class="muted">Nothing here is hidden — these are in the ${esc(c.state || "Michigan")} catalog, and this family's facts rule them out. The reason is shown for each.</p>
  ${q.notRequired.map(r => `<div class="item"><div class="nm">${esc(r.entry.name)}</div><div class="meta">Ruled out: ${esc(r.reasons.join("; ") || "its facts do not apply")}</div></div>`).join("")}
  </div>`;
}
function renderCatalog(c) {
  const pack = packFor(c);
  app().innerHTML = `${caseTabs(c, "catalog")}
  <div class="searchbar"><input id="catSearch" type="search" placeholder="Search all ${pack.entries.length} forms, letters and tasks in the ${esc(c.state || "Michigan")} catalog…"></div>
  <div id="catList"></div>`;
  const draw = () => {
    const q = (document.getElementById("catSearch").value || "").toLowerCase();
    const list = pack.entries.filter(e => !q || (e.name + " " + e.what_for + " " + e.issuer + " " + e.kind).toLowerCase().includes(q));
    document.getElementById("catList").innerHTML = list.map(e => `
      <div class="item"><div class="nm">${esc(e.name)}</div>
      <div class="meta">${esc(e.what_for)}</div>
      <div style="margin-top:6px">${filerTag(e)}<span class="tag">${esc(e.kind)}</span><span class="tag">${esc(e.issuer)}</span><span class="tag">${esc(e.deadline_rule.plain || "")}</span></div>
      <div class="row" style="margin-top:10px"><a class="btn small" href="#/case/${c.id}/entry/${e.id}">Open its card</a></div></div>`).join("")
      || '<p class="muted">Nothing in the catalog matches that.</p>';
  };
  document.getElementById("catSearch").addEventListener("input", draw);
  draw();
}
function renderEntry(c, entry) {
  const isLetter = entry.kind === "letter" && LETTER_TEMPLATES[entry.id];
  const isCall = entry.kind === "call";
  const script = CALL_SCRIPTS[entry.id] || CALL_SCRIPTS._default;
  app().innerHTML = `${caseTabs(c, "catalog")}
  <div class="card"><h2>${esc(entry.name)}</h2>
    <div>${filerTag(entry)}<span class="tag">${esc(entry.kind)}</span><span class="tag">${esc(entry.issuer)}</span></div>
    <h3>What it is for</h3><p>${esc(entry.what_for)}</p>
    <dl class="kv">
      <dt>Who files it</dt><dd>${esc(entry.who_files)}</dd>
      <dt>Where it goes</dt><dd>${esc(entry.where_filed)}</dd>
      <dt>Cost</dt><dd>${esc(entry.cost || "—")}</dd>
      <dt>Deadline</dt><dd>${esc(entry.deadline_rule.plain || "No fixed date")}</dd>
      <dt>Source</dt><dd class="small">${esc(entry.source_note)}${sourceTagHTML(entry, packFor(c).pack_meta.verified_date)}</dd>
    </dl>
    ${entry.county_variable ? `<hr class="divider"><h3>Your county's figure</h3>
    <p class="muted">This charge is set locally — ${esc(c.state || "Michigan")} has no single figure, so the pack prints none. When you learn your county's figure, enter it once here; the case remembers it and shows it wherever this item appears.</p>
    <div class="row"><input id="localFig" value="${esc((c.localFigures || {})[entry.id] || "")}" placeholder="e.g. $175 filing fee, per the clerk"><button class="btn small noflex" data-act="savefig" data-id="${entry.id}">Remember it</button></div>` : ""}
    ${entry.guard ? `<div class="denied" style="background:#241d12;border-color:#5c4d26;color:var(--ink)"><strong>Before you act:</strong> ${esc(entry.guard)}</div>` : ""}
    ${c.done[entry.id] ? `<p class="done-line">Filed by ${esc(c.done[entry.id].by)} · ${esc(c.done[entry.id].date)}</p>
      <button class="btn block" data-act="undone" data-id="${entry.id}">Mark as not done</button>`
    : `<button class="btn primary block" data-act="done" data-id="${entry.id}">Mark filed / done</button>`}
  </div>
  <div class="card"><h2>Help me fill this in</h2>
  ${isLetter ? `<p class="muted">The letter is written from your facts sheet — names, dates and addresses already in place. Check it, then copy, share or print it.</p>
    <a class="btn primary block" href="#/case/${c.id}/letter/${entry.id}">Write this letter</a>`
  : isCall ? `<p class="muted">This one is a phone call, not a form. Here is the shape of it:</p>
    <ol>${script.map(s => `<li style="margin:8px 0">${esc(s)}</li>`).join("")}</ol>
    <p class="muted">Have in front of you: the death certificate, your Letters if you have them, and a pen. What they will ask for that this app does not hold: the Social Security number — have it ready on paper.</p>`
  : `<p class="muted">This is completed on the official form or at the office named above — the app cannot type into another office's form. What it does do: keep the deadline in your queue, keep the facts it needs on your facts sheet (entered once, never retyped into anything here), and stand with you while you fill the official paper. Where it goes and what it costs are on the card above.</p>`}
  </div>`;
}

function renderLetters(c) {
  const q = queueOf(c);
  const letters = q.required.filter(r => r.entry.kind === "letter");
  app().innerHTML = `${caseTabs(c, "letters")}
  <div class="card"><h2>Letters this case needs</h2>
  <p class="muted">Written from the facts sheet — a name or address is typed once, on that sheet, and never again. If you would rather write them by hand, the catalog card for each one says exactly what it must contain; the app stands with you either way.</p></div>
  ${letters.map(r => `<div class="item"><div class="nm">${esc(r.entry.name)}</div>
    <div class="meta">${esc(r.entry.deadline_rule.plain || "")}</div>
    <div class="row" style="margin-top:10px"><a class="btn small primary" href="#/case/${c.id}/letter/${r.entry.id}">Write it</a></div></div>`).join("") || '<p class="muted">No letters are required by this case\'s facts.</p>'}
  <div class="card"><h2>Sent log</h2>
  ${c.sent.length ? c.sent.map(s => `<div class="item"><div class="nm">${esc((entryById(s.entryId, c) || {}).name || "Letter")}</div><div class="meta">To ${esc(s.to)} · ${esc(s.date)} · by ${esc(s.method)}</div></div>`).join("") : '<p class="muted">Nothing logged as sent yet. When a letter goes out, log it here — at month three, this page is the proof of who was told, and when.</p>'}
  </div>`;
}
function renderLetter(c, entry) {
  const text = LETTER_TEMPLATES[entry.id](c);
  app().innerHTML = `${caseTabs(c, "letters")}
  <div class="card"><h2>${esc(entry.name)}</h2>
  <p class="muted">Read it over before it goes. Anything the facts sheet doesn't hold yet shows as a blank line — fill the sheet, or write that part by hand on the printed letter. ${entry.id === "credit_bureau_notice" ? "Send it to ONE bureau; it notifies the other two — then check all three files in a few weeks." : ""}</p>
  <div class="letterpaper" id="letterText">${text}</div>
  <div class="row">
    <button class="btn primary" data-act="copyletter">Copy</button>
    <button class="btn" data-act="shareletter">Share</button>
    <button class="btn" data-act="printletter">Print</button>
  </div>
  <hr class="divider">
  <h3>Log it as sent</h3>
  <label class="flabel">Sent to</label><input id="sentTo" placeholder="e.g. TransUnion, P.O. Box 2000, Chester PA">
  <label class="flabel">How</label><select id="sentHow"><option>Mail — certified, return receipt</option><option>Mail</option><option>Hand-delivered</option><option>Email / portal upload</option></select>
  <button class="btn block" data-act="logsent" data-id="${entry.id}">Log as sent today</button>
  </div>`;
}
function renderPeople(c) {
  app().innerHTML = `${caseTabs(c, "people")}
  <div class="card"><h2>People</h2>
  <p class="muted">Who has to be told, and who has been. Photograph the address book — or the funeral guest book — page by page: the photograph is kept with each person as the evidence, and you type the name and number beside it, once. Nobody retypes them ever again.</p>
  <a class="btn primary block" href="#/case/${c.id}/person/new">Add a person — type, or photograph the book</a></div>
  ${c.people.map(p => `<div class="item"><div class="nm">${esc(p.name)}</div>
    <div class="meta">${esc(p.relation || "")}${p.phone ? " · " + esc(p.phone) : ""}${p.address ? "<br>" + esc(p.address) : ""}</div>
    <div style="margin-top:6px">${p.told ? `<span class="tag ok">TOLD · ${esc(p.toldDate || "")}</span>` : `<span class="tag">NOT TOLD YET</span>`}${p.photoId ? `<span class="tag">photo on file</span>` : ""}</div>
    <div class="row" style="margin-top:10px"><a class="btn small" href="#/case/${c.id}/person/${p.id}">Open</a>
    ${p.phone ? `<a class="btn small" href="tel:${esc(p.phone.replace(/[^0-9+]/g, ""))}">Call</a>` : ""}</div></div>`).join("") || '<p class="muted">No people yet.</p>'}`;
}
async function renderPersonForm(c, person) {
  const p = person || { id: "new", name: "", relation: "", address: "", phone: "", email: "", note: "", photoId: null, photoSha: "", told: false, toldDate: "" };
  let photoHTML = '<p class="faint">No photograph attached.</p>';
  if (p.photoId) {
    const rec = await PhotoStore.get(p.photoId);
    if (rec) photoHTML = `<img class="thumb" src="${rec.dataUrl}" alt="The page this entry was read from"><div class="hash">Sealed at intake · sha256 ${esc(p.photoSha || rec.sha256)}</div>`;
  }
  app().innerHTML = `${caseTabs(c, "people")}
  <form id="personForm"><div class="card"><h2>${person ? "A person" : "Add a person"}</h2>
  <div id="photoZone">${photoHTML}</div>
  <button type="button" class="btn block" data-act="attachphoto">Photograph the address-book page</button>
  <p class="faint">The photograph is kept whole and sealed — it is never cropped or tidied in this app. Type the entry from it below; your eye is the check, the photo is the evidence.</p>
  <label class="flabel">Name</label><input id="pName" value="${esc(p.name)}">
  <label class="flabel">Who they are (relation / friend / the guest book)</label><input id="pRel" value="${esc(p.relation || "")}">
  <label class="flabel">Address</label><textarea id="pAddr">${esc(p.address || "")}</textarea>
  <label class="flabel">Phone</label><input id="pPhone" type="tel" value="${esc(p.phone || "")}">
  <label class="flabel">Email</label><input id="pEmail" type="email" value="${esc(p.email || "")}">
  <label class="flabel">Note</label><input id="pNote" value="${esc(p.note || "")}">
  <label class="check"><input type="checkbox" id="pTold" ${p.told ? "checked" : ""}><span class="clabel">They have been told</span></label>
  <button class="btn primary block" type="submit">Save this person</button>
  ${person ? '<button class="btn block ghost" type="button" data-act="delperson" data-id="' + p.id + '">Remove this person</button>' : ""}
  </div></form>`;
  let pendingPhoto = null;
  document.querySelector('[data-act="attachphoto"]').addEventListener("click", () => {
    pickPhoto(async data => {
      if (!data || !data.dataUrl) { toast("No photograph came back."); return; }
      const sealed = await sealPhoto(data.dataUrl);
      pendingPhoto = sealed;
      document.getElementById("photoZone").innerHTML =
        `<img class="thumb" src="${data.dataUrl}" alt="The page you photographed"><div class="hash">Sealed · sha256 ${esc(sealed.sha256)}</div>`;
      toast("Photograph sealed to this entry. Type the name and number from it.");
    });
  });
  document.getElementById("personForm").addEventListener("submit", ev => {
    ev.preventDefault();
    const rec = {
      id: person ? p.id : uid("person"),
      name: document.getElementById("pName").value.trim(),
      relation: document.getElementById("pRel").value.trim(),
      address: document.getElementById("pAddr").value.trim(),
      phone: document.getElementById("pPhone").value.trim(),
      email: document.getElementById("pEmail").value.trim(),
      note: document.getElementById("pNote").value.trim(),
      photoId: pendingPhoto ? pendingPhoto.photoId : p.photoId,
      photoSha: pendingPhoto ? pendingPhoto.sha256 : (p.photoSha || ""),
      told: document.getElementById("pTold").checked,
      toldDate: document.getElementById("pTold").checked ? (p.toldDate || todayISO()) : ""
    };
    if (!rec.name) { toast("A name is needed — even just a first name from the book."); return; }
    if (person) { const i = c.people.findIndex(x => x.id === p.id); c.people[i] = rec; }
    else c.people.push(rec);
    save(); location.hash = "#/case/" + c.id + "/people";
  });
}
const AUTH_TYPES_BY_STATE = {
  Michigan: [
    ["Letters of Authority", "GRANTS"], ["Court order", "GRANTS"], ["Small-estate affidavit (PC 598)", "GRANTS"],
    ["Trust pages naming a successor trustee", "GRANTS"], ["The will", "NOMINATES"], ["Power of attorney", "EXPIRED AT DEATH"]
  ],
  Indiana: [
    ["Letters Testamentary / Letters of Administration", "GRANTS"], ["Court order", "GRANTS"],
    ["Small-estate affidavit (IC 29-1-8-1)", "GRANTS"],
    ["Trust pages naming a successor trustee", "GRANTS"], ["The will", "NOMINATES"], ["Power of attorney", "EXPIRED AT DEATH"]
  ],
  California: [
    ["Letters Testamentary / Letters of Administration", "GRANTS"], ["Court order", "GRANTS"],
    ["Spousal property order (DE-221)", "GRANTS"], ["Small-estate affidavit (§13101)", "GRANTS"],
    ["Trust pages naming a successor trustee", "GRANTS"], ["The will", "NOMINATES"], ["Power of attorney", "EXPIRED AT DEATH"]
  ]
};
function authTypes(c) { return AUTH_TYPES_BY_STATE[c.state || "Michigan"] || AUTH_TYPES_BY_STATE.Michigan; }
function renderAuthority(c) {
  const wic = whosInCharge(c);
  app().innerHTML = `${caseTabs(c, "authority")}
  <div class="card"><h2>The authority file</h2>
  <p class="muted">Every paper that says who is in charge lives here — photographed whole, stamp in frame, and sealed so no one can quietly alter it later. The app reads "who's in charge" from this file, not from anyone's say-so.</p>
  <p><span class="tag">In charge: ${esc(wic.text)}</span></p><p class="faint">${esc(wic.how)}</p>
  <a class="btn primary block" href="#/case/${c.id}/authority/new">Record an authority paper</a></div>
  ${c.authority.map(a => { const st = authorityStatus(a); const cur = a.photos[a.photos.length - 1];
    return `<div class="${st.ok ? "recorded" : "denied"}"><div class="nm big">${esc(a.type)}</div>
    <div class="meta" style="margin-top:4px">${esc(a.named || "")}${a.role ? " · " + esc(a.role) : ""}${a.issuedBy ? " · issued by " + esc(a.issuedBy) : ""}${a.date ? " · " + esc(a.date) : ""}</div>
    <div style="margin-top:6px"><span class="tag">${esc(a.tag)}</span><span class="tag ${st.ok ? "ok" : "bad"}">${st.label}</span><span class="tag">${a.certified === "certified" ? "certified copy" : "uncertified photocopy"}</span></div>
    ${st.ok ? "" : `<div style="margin-top:8px"><strong>What is missing:</strong> ${esc(st.reason)}</div>`}
    ${a.certified !== "certified" && st.ok ? '<div class="meta" style="margin-top:6px">This is an uncertified photocopy. Banks and courts can refuse it — the task of obtaining the certified copy stays open.</div>' : ""}
    ${cur ? `<div class="hash" style="margin-top:8px">Current photograph · sealed sha256 ${esc(cur.sha256)}</div>` : ""}
    <div class="row" style="margin-top:10px"><a class="btn small" href="#/case/${c.id}/authority/${a.id}">Open / retake</a></div></div>`; }).join("") || '<p class="muted">No papers recorded yet.</p>'}
  <div class="card"><h2>A warning this file carries</h2>
  <p class="muted">A power of attorney dies with the person. If one is in the drawer, record it here — it will be tagged EXPIRED AT DEATH, so nobody in the family acts on it by mistake and has the act unwound later.</p></div>`;
}
async function renderAuthorityForm(c, rec) {
  const a = rec || { id: "new", type: "Letters of Authority", tag: "GRANTS", named: "", role: "", issuedBy: "", date: "", limits: "", certified: "certified", photos: [] };
  let photosHTML = "";
  for (const ph of a.photos) {
    const r = await PhotoStore.get(ph.photoId);
    photosHTML += `<div style="margin:10px 0">${r ? `<img class="thumb small" src="${r.dataUrl}" alt="Authority paper photograph">` : ""}<div class="hash">sha256 ${esc(ph.sha256)} · taken ${esc(ph.takenAt.slice(0, 10))} · stamp: ${esc(ph.seal)}</div></div>`;
  }
  const st = rec ? authorityStatus(a) : null;
  app().innerHTML = `${caseTabs(c, "authority")}
  <form id="authForm"><div class="card"><h2>${rec ? "An authority paper" : "Record an authority paper"}</h2>
  ${st ? `<p><span class="tag ${st.ok ? "ok" : "bad"}">${st.label}</span>${st.ok ? "" : " — " + esc(st.reason)}</p>` : ""}
  <label class="flabel">Which paper is it</label>
  <select id="aType">${authTypes(c).map(([t]) => `<option ${a.type === t ? "selected" : ""}>${t}</option>`).join("")}</select>
  <label class="flabel">What the paper does</label>
  <select id="aTag">${["GRANTS", "NOMINATES", "EXPIRED AT DEATH"].map(t => `<option ${a.tag === t ? "selected" : ""}>${t}</option>`).join("")}</select>
  <label class="flabel">Who is named</label><input id="aNamed" value="${esc(a.named || "")}">
  <label class="flabel">In what role</label><input id="aRole" value="${esc(a.role || "")}" placeholder="e.g. Personal Representative">
  <label class="flabel">Issued or written by</label><input id="aIssued" value="${esc(a.issuedBy || "")}" placeholder="e.g. Berrien County Probate Court">
  <label class="flabel">Date on the paper</label><input id="aDate" type="date" value="${esc(a.date || "")}">
  <label class="flabel">Any limits written on it (supervised, bond, two signatures…)</label><textarea id="aLimits">${esc(a.limits || "")}</textarea>
  <label class="flabel">What the family holds</label>
  <select id="aCert"><option value="certified" ${a.certified === "certified" ? "selected" : ""}>A certified copy (bears the official stamp)</option><option value="photocopy" ${a.certified !== "certified" ? "selected" : ""}>An uncertified photocopy</option></select>
  <hr class="divider">
  <h3>The photograph — raw and sealed</h3>
  <p class="muted">Photograph the WHOLE page, the official stamp in the frame. The raw photograph is never edited, cropped or tidied in this app. A retake stands beside the old one — nothing is ever replaced.</p>
  <div id="authPhotos">${photosHTML || '<p class="faint">No photograph yet. Without one, this record stands denied.</p>'}</div>
  <div id="newPhotoZone"></div>
  <button type="button" class="btn block" data-act="authphoto">${rec && a.photos.length ? "Retake — add a newer photograph" : "Photograph the paper"}</button>
  <div id="sealZone"></div>
  <button class="btn primary block" type="submit" style="margin-top:14px">Save this record</button>
  </div></form>`;
  let pending = null;
  document.querySelector('[data-act="authphoto"]').addEventListener("click", () => {
    pickPhoto(async data => {
      if (!data || !data.dataUrl) { toast("No photograph came back."); return; }
      const sealed = await sealPhoto(data.dataUrl);
      pending = { photoId: sealed.photoId, sha256: sealed.sha256, takenAt: sealed.takenAt, seal: "unclear" };
      document.getElementById("newPhotoZone").innerHTML =
        `<img class="thumb" src="${data.dataUrl}" alt="The paper you photographed"><div class="hash">Sealed · sha256 ${esc(sealed.sha256)}</div>`;
      document.getElementById("sealZone").innerHTML =
        `<label class="flabel">Is the official stamp / seal in this picture, and readable?</label>
         <select id="aSeal"><option value="yes">Yes — the stamp is in frame and readable</option><option value="unclear">It is there but faint / I am not sure</option><option value="no">No — the stamp is not in this picture</option></select>
         <p class="faint">If it is not confirmed, this record stands DENIED until a photograph with the stamp in frame is added. That is deliberate: it is denied here, at the kitchen table, so the family is not denied at a counter.</p>`;
      toast("Photograph sealed. Now answer the stamp question, then Save.");
    });
  });
  document.getElementById("authForm").addEventListener("submit", ev => {
    ev.preventDefault();
    const photos = a.photos.slice();
    if (pending) { const sel = document.getElementById("aSeal"); pending.seal = sel ? sel.value : "unclear"; photos.push(pending); }
    const out = {
      id: rec ? a.id : uid("auth"),
      type: document.getElementById("aType").value, tag: document.getElementById("aTag").value,
      named: document.getElementById("aNamed").value.trim(), role: document.getElementById("aRole").value.trim(),
      issuedBy: document.getElementById("aIssued").value.trim(), date: document.getElementById("aDate").value,
      limits: document.getElementById("aLimits").value.trim(), certified: document.getElementById("aCert").value,
      photos: photos
    };
    if (rec) { const i = c.authority.findIndex(x => x.id === a.id); c.authority[i] = out; }
    else c.authority.push(out);
    save(); location.hash = "#/case/" + c.id + "/authority";
  });
}
function renderMoney(c) {
  const tot = c.money.reduce((acc, m) => acc + (m.dir === "in" ? 1 : -1) * (parseFloat(m.amount) || 0), 0);
  const outT = c.money.filter(m => m.dir === "out").reduce((a, m) => a + (parseFloat(m.amount) || 0), 0);
  const inT = c.money.filter(m => m.dir === "in").reduce((a, m) => a + (parseFloat(m.amount) || 0), 0);
  app().innerHTML = `${caseTabs(c, "money")}
  <div class="card"><h2>Money — in, out, and whose pocket</h2>
  <p class="muted">One page, seen by the whole family. Over half of the people who settle an estate spend some of their own money along the way; this page is how nobody has to wonder, later, what came from where.</p>
  <p class="big">Out $${outT.toFixed(2)} · In $${inT.toFixed(2)} · Standing ${tot >= 0 ? "+" : "−"}$${Math.abs(tot).toFixed(2)}</p>
  <form id="moneyForm">
  <div class="row"><div><label class="flabel">Date</label><input type="date" id="mDate" value="${todayISO()}"></div>
  <div><label class="flabel">In or out</label><select id="mDir"><option value="out">Money out</option><option value="in">Money in</option></select></div>
  <div><label class="flabel">Amount $</label><input type="number" step="0.01" min="0" id="mAmt" placeholder="0.00"></div></div>
  <label class="flabel">Whose pocket</label><select id="mPocket"><option>The estate account</option><option>My own pocket</option><option>Another family member</option><option>The deceased's account (before it froze)</option></select>
  <label class="flabel">What for</label><input id="mWhat" placeholder="e.g. Funeral home — first payment">
  <button class="btn primary block" type="submit">Add to the log</button></form>
  ${c.money.slice().reverse().map(m => `<div class="item"><div class="nm">${m.dir === "in" ? "+" : "−"}$${esc(m.amount)} — ${esc(m.what)}</div><div class="meta">${esc(m.date)} · ${esc(m.pocket)}</div></div>`).join("")}
  </div>
  <form id="certForm"><div class="card"><h2>Certified death certificates</h2>
  <p class="muted">${esc((packFor(c).entries.find(e => e.kind === "certificate") || {}).cost || "")} Count the institutions that will ask, then add two spares. Many keep the copy they are given — this tracker is how you always know who holds each one.</p>
  <div class="row"><div><label class="flabel">Copies ordered</label><input type="number" min="0" id="cOrd" value="${c.certs.ordered}"></div>
  <div><label class="flabel">Copies received</label><input type="number" min="0" id="cRec" value="${c.certs.received}"></div></div>
  <h3>Who holds them</h3>
  ${c.certs.holders.map((h, i) => `<div class="item"><div class="nm">${esc(h.name)}</div><div class="meta">${esc(h.count)} cop${h.count == 1 ? "y" : "ies"} · ${h.kept ? "they kept it" : "expected back"}</div></div>`).join("")}
  <div class="row"><input id="hName" placeholder="Holder — e.g. Chase Bank, downtown branch"><input id="hCount" type="number" min="1" value="1" style="max-width:90px"></div>
  <label class="check"><input type="checkbox" id="hKept"><span class="clabel">They kept the copy</span></label>
  <button class="btn block" type="button" data-act="addholder">Add a holder</button>
  <button class="btn primary block" type="submit">Save certificate numbers</button>
  </div></form>`;
  document.getElementById("moneyForm").addEventListener("submit", ev => {
    ev.preventDefault();
    const amt = document.getElementById("mAmt").value, what = document.getElementById("mWhat").value.trim();
    if (!amt || !what) { toast("An amount and a “what for” are needed."); return; }
    c.money.push({ id: uid("money"), date: document.getElementById("mDate").value, dir: document.getElementById("mDir").value,
      amount: parseFloat(amt).toFixed(2), pocket: document.getElementById("mPocket").value, what });
    save(); renderMoney(c);
  });
  document.querySelector('[data-act="addholder"]').addEventListener("click", () => {
    const name = document.getElementById("hName").value.trim();
    if (!name) { toast("Name the holder first."); return; }
    c.certs.holders.push({ name, count: parseInt(document.getElementById("hCount").value || "1", 10), kept: document.getElementById("hKept").checked });
    save(); renderMoney(c);
  });
  document.getElementById("certForm").addEventListener("submit", ev => {
    ev.preventDefault();
    c.certs.ordered = parseInt(document.getElementById("cOrd").value || "0", 10);
    c.certs.received = parseInt(document.getElementById("cRec").value || "0", 10);
    save(); toast("Saved.");
  });
}
function renderResources() {
  app().innerHTML = `
  <div class="card"><h2>Support — the human doors</h2>
  <p class="muted">This app does paperwork. It is not counseling, and it does not pretend to be. But nobody should sit in the dark not knowing the door exists — so the doors are here, in one quiet place, if they are wanted.</p></div>
  <div class="card"><h2>If it is too much, right now</h2>
  <p class="big">Call or text <a href="tel:988">988</a></p>
  <p class="muted">The Suicide &amp; Crisis Lifeline — a person answers, any hour, any day, anywhere in the United States.</p></div>
  <div class="card"><h2>Hospice bereavement support</h2>
  <p class="muted">Hospices commonly offer bereavement support to the whole community — not only to the families they served — and it is commonly free, for about thirteen months after a death. That span matches the life of a case like this one. Ask the hospice near you; if the person who died was in hospice care, start there.</p></div>
  <div class="card"><h2>Grief groups</h2>
  <p class="muted">Community, faith, and hospice-run grief groups meet in most counties. They cost nothing but the showing up. The funeral home that served your family can usually name the ones nearby.</p></div>
  <div class="card"><p class="muted">Nothing on this page will ever pop up, buzz, or be suggested to you. It is a phone number on a refrigerator: there if wanted.</p>
  <a class="btn block" href="#/">Back to your cases</a></div>`;
}
async function renderSettings(c) {
  const v = c.rulesVerdict;
  const st = c.state || "Michigan", pack = packFor(c);
  app().innerHTML = `${caseTabs(c, "settings")}
  <div class="card"><h2>Rule updates</h2>
  <p class="muted">${esc(st)}'s rules — the limits, the fees, the deadlines, the forms — change. Baking them in and never checking would make this app a liar by next year. So: nothing updates itself behind your back. When you have signal, press the button. The app compares this case against <strong>its own state's</strong> pack feed, and tells you in plain words what it found <em>before</em> anything is accepted. A pack that arrives is fingerprint-checked against its manifest before it can be installed — and installing is always its own press.</p>
  <p>${esc(st)} pack on this phone: <strong>v${esc(pack.pack_meta.pack_version)}</strong> · verified ${esc(pack.pack_meta.verified_date || manifestFor(c).verified_date)} · this case was created under v${esc(c.packVersionCreated || pack.pack_meta.pack_version)}<br>
  Rules last checked: <strong>${esc(c.rulesLastChecked || "never")}</strong></p>
  <label class="flabel">Rule feed address — the built-in directory's address is used unless you set one here; a hand-set address is the spare key, for the day the feed's home ever changes</label>
  <input id="feedUrl" value="${esc(S.settings.feedBaseUrl || "")}" placeholder="${esc(DIRECTORY_FEED_BASE)}">
  <button class="btn" data-act="savefeed">Save the address</button>
  <button class="btn primary block" data-act="rulecheck" style="margin-top:12px">CHECK FOR RULE UPDATES</button>
  <div id="verdictZone">${v ? `<hr class="divider"><p class="faint">Last check · ${esc(v.date)}${v.reachedFeed ? " · reached the feed" : " · compared with the latest rules bundled in the app"}</p>${v.lines.map(l => `<p class="big">${esc(l)}</p>`).join("")}` : ""}</div>
  </div>
  <div class="card"><h2>The binder — this whole case, in the open</h2>
  <p class="muted">One press makes the binder: everything in this case — the queue and its stamps, the letters sent, the money, the people, the authority file with its seals' fingerprints. It is the family's copy, the share sheet, and the insurance against a lost phone, all in one. Print it for the relative without a smartphone; keep a copy somewhere that is not this phone.</p>
  <button class="btn primary block" data-act="binderprint">Open the printable binder</button>
  <button class="btn block" data-act="binderexport">Export the case file (JSON)</button>
  <button class="btn block" data-act="ics">Export deadlines to a calendar (.ics)</button>
  <hr class="divider">
  <h3>Bring a case file in</h3>
  <p class="muted">A case exported from another phone opens here, whole — the case is a family object, and it is meant to be passable.</p>
  <button class="btn block" data-act="binderimport">Import a case file (JSON)</button>
  </div>
  <div class="card"><h2>If this app ever closes</h2>
  <p class="muted">Then everything in it unlocks, in full, immediately — that is the rule it was built under, and there is no server in its life that could die and take your case with it. Your cases live on this phone, and the binder above is yours in open formats, forever.</p></div>`;
}

async function binderObject(c) {
  const out = JSON.parse(JSON.stringify(c));
  out._shown = { exported: new Date().toISOString(), pack_state: c.state || "Michigan", pack_version: packFor(c).pack_meta.pack_version, pack_version_created: c.packVersionCreated || null, kind: "shown-case-binder", v: 1 };
  out.photos = {};
  const ids = new Set();
  c.people.forEach(p => { if (p.photoId) ids.add(p.photoId); });
  c.authority.forEach(a => a.photos.forEach(ph => ids.add(ph.photoId)));
  for (const id of ids) { const r = await PhotoStore.get(id); if (r) out.photos[id] = { dataUrl: r.dataUrl, sha256: r.sha256, takenAt: r.takenAt }; }
  return out;
}
async function renderBinder(c) {
  const q = queueOf(c);
  const wic = whosInCharge(c);
  const f = c.facts;
  const rows = q.required.map(r => {
    const dn = c.done[r.entry.id];
    return `<tr><td>${esc(r.entry.name)}</td><td>${esc(dateLine(r))}</td><td>${dn ? "Filed by " + esc(dn.by) + " · " + esc(dn.date) : "Open"}</td></tr>`;
  }).join("");
  app().innerHTML = `<style>
    .binder{background:#fdfaf1;color:#1d1912;border-radius:10px;padding:26px 22px;font-size:15.5px}
    .binder h2,.binder h3{color:#1d1912} .binder table{border-collapse:collapse;width:100%}
    .binder td,.binder th{border:1px solid #b9ac8e;padding:6px 8px;text-align:left;vertical-align:top}
    .binder .hash{color:#5c5340}</style>
  <div class="row noprint"><a class="btn" href="#/case/${c.id}/settings">Back</a><button class="btn primary" data-act="printpage">Print this binder</button></div>
  <div class="binder">
  <h2>${esc(c.title || "Case binder")} — the binder</h2>
  <p>${esc(f.decedent_name || "")} · died ${esc(f.dod || "—")} · ${esc(f.county || "")} County, ${esc(c.state || "Michigan")}<br>
  In charge: ${esc(wic.text)} (${esc(wic.how)})<br>
  ${esc(c.state || "Michigan")} pack v${esc(packFor(c).pack_meta.pack_version)} (case created under v${esc(c.packVersionCreated || "")}) · rules last checked ${esc(c.rulesLastChecked || "never")} · printed ${todayISO()}</p>
  <h3>The queue</h3><table><tr><th>Item</th><th>Date</th><th>Standing</th></tr>${rows}</table>
  <h3>Letters sent</h3>${c.sent.length ? c.sent.map(s => `<p>${esc((entryById(s.entryId, c) || {}).name || "")} — to ${esc(s.to)} · ${esc(s.date)} · ${esc(s.method)}</p>`).join("") : "<p>None logged.</p>"}
  <h3>Money</h3>${c.money.length ? c.money.map(m => `<p>${esc(m.date)} · ${m.dir === "in" ? "in" : "out"} $${esc(m.amount)} · ${esc(m.pocket)} · ${esc(m.what)}</p>`).join("") : "<p>None logged.</p>"}
  <h3>Certificates</h3><p>Ordered ${c.certs.ordered} · received ${c.certs.received}${c.certs.holders.length ? " · " + c.certs.holders.map(h => esc(h.name) + " holds " + h.count + (h.kept ? " (kept)" : "")).join("; ") : ""}</p>
  <h3>People</h3>${c.people.length ? c.people.map(p => `<p>${esc(p.name)}${p.relation ? " · " + esc(p.relation) : ""}${p.phone ? " · " + esc(p.phone) : ""}${p.address ? " · " + esc(p.address) : ""} · ${p.told ? "told " + esc(p.toldDate || "") : "not told yet"}</p>`).join("") : "<p>None recorded.</p>"}
  <h3>The authority file</h3>${c.authority.length ? c.authority.map(a => { const st = authorityStatus(a); const cur = a.photos[a.photos.length - 1]; return `<p>${esc(a.type)} — ${esc(a.tag)} · ${st.label}${a.certified !== "certified" ? " · uncertified photocopy" : ""}${cur ? `<br><span class="hash">sealed photograph sha256 ${esc(cur.sha256)}</span>` : "<br>No photograph — denied."}</p>`; }).join("") : "<p>No authority papers recorded.</p>"}
  <p style="margin-top:20px">Generated by Shown — the paperwork after a death. The knowledge in this binder was free to the family that used it; it belongs to them.</p>
  </div>`;
}
function icsFor(c) {
  const q = queueOf(c);
  const lines = ["BEGIN:VCALENDAR", "VERSION:2.0", "PRODID:-//Songwright//Shown 1.3//EN"];
  q.required.forEach(r => {
    if (!r.date || c.done[r.entry.id]) return;
    const dt = r.date.replace(/-/g, "");
    const end = E.fmt(E.addDays(E.parseDate(r.date), 1)).replace(/-/g, "");
    lines.push("BEGIN:VEVENT", "UID:" + c.id + "-" + r.entry.id + "@shown",
      "DTSTART;VALUE=DATE:" + dt, "DTEND;VALUE=DATE:" + end,
      "SUMMARY:" + (r.verb === "opens" ? "Opens: " : "Due: ") + r.entry.name.replace(/[,;]/g, " "),
      "DESCRIPTION:" + (r.entry.deadline_rule.plain || "").replace(/[,;]/g, " "), "END:VEVENT");
  });
  lines.push("END:VCALENDAR");
  return lines.join("\r\n");
}
/* ---------------- The pull (Laws 5–7 + Law 18) ----------------
 * The feed is a folder: <base>/manifest.json names each assembled state's
 * pack file, its version, its verified date, and the SHA-256 fingerprint of
 * the pack file itself. A fetched pack is installed ONLY after its bytes
 * hash to the manifest's fingerprint, and only on its own press. */
/* The feed address in force (v1.3): a hand-set address — the spare key —
 * wins; otherwise the built-in directory's published address is used, so
 * the normal path never needs an address typed by anyone. */
function feedBase() {
  let u = (S.settings.feedBaseUrl || "").trim();
  if (!u) u = (S.settings.feedUrl || "").trim();       /* v1.0 field, read-only legacy */
  if (!u) u = DIRECTORY_FEED_BASE;                     /* v1.3: the built-in directory */
  if (u.endsWith("/manifest.json")) u = u.slice(0, -"/manifest.json".length);
  return u.replace(/\/+$/, "");
}
function feedBaseIsOverride() {
  return !!((S.settings.feedBaseUrl || "").trim() || (S.settings.feedUrl || "").trim());
}
async function fetchFeedManifest() {
  const d = await fetchFeedManifestDetailed();
  return d.manifest || null;
}
/* Same fetch, but the failure keeps its name: no address / unreachable /
 * answered-with-an-error are three different sentences on the verdict
 * screens, and a family deserves the right one. */
async function fetchFeedManifestDetailed() {
  const base = feedBase();
  if (!base) return { error: "nourl" };
  try {
    const r = await fetch(base + "/manifest.json", { cache: "no-store" });
    if (!r.ok) return { error: "http", status: r.status };
    return { manifest: await r.json() };
  } catch (e) { return { error: "offline" }; }
}
let _manifestFetchedThisSession = false;
function cacheFeedManifest(manifest) {
  S.settings.feedManifestCache = { fetchedAt: new Date().toISOString(), manifest };
  _manifestFetchedThisSession = true;
  save();
}
/* The manifest a grab works from: this session's fresh copy if we already
 * fetched one; otherwise fetch and cache it now (the owner's rule: a cached
 * manifest older than this session is refreshed from the feed first). */
async function manifestForGrab() {
  if (_manifestFetchedThisSession && S.settings.feedManifestCache)
    return { manifest: S.settings.feedManifestCache.manifest };
  const d = await fetchFeedManifestDetailed();
  if (d.manifest) cacheFeedManifest(d.manifest);
  return d;
}
async function fetchFeedPack(entry, slug) {
  const base = feedBase();
  if (!base) return { error: "no feed address is in force — neither a hand-set one nor the built-in directory's", kind: "nourl" };
  try {
    const r = await fetch(base + "/" + (entry.file || (slug + ".json")), { cache: "no-store" });
    if (!r.ok) return { error: "the pack file did not answer (the feed answered with error " + r.status + ")", kind: "http", status: r.status };
    const text = await r.text();
    const digest = sha256Hex(new TextEncoder().encode(text));
    if (entry.sha256 && digest !== entry.sha256)
      return { error: "its fingerprint did not match the manifest (expected " + entry.sha256.slice(0, 12) + "…, got " + digest.slice(0, 12) + "…) — nothing was installed", kind: "hash" };
    let pack = null;
    try { pack = JSON.parse(text); } catch (e) { /* fall through to the plain refusal */ }
    if (!pack || !pack.pack_meta || !Array.isArray(pack.entries)) return { error: "it did not read as a Shown pack", kind: "parse" };
    return { pack };
  } catch (e) { return { error: "it could not be fetched (no connection, or the feed did not answer)", kind: "offline" }; }
}
/* ---------------- THE GRAB (v1.2 — the owner's ruling) ----------------
 * Selecting a state the app does not hold IS the instruction: fetch its
 * pack from the feed, verify the fingerprint against the manifest BEFORE
 * anything installs, install it, and say so in the established language.
 * No separate pull step, no separate install press. A failure at any step
 * installs nothing and leaves the selector exactly as it was. */
let _grab = null;   /* {state, phase: "busy"|"done"|"failed", lines:[...]} */
async function grabState(state) {
  if (isHeld(state)) { toast(state + " is already on this phone."); return; }
  if (location.hash !== "#/states") location.hash = "#/states";
  _grab = { state, phase: "busy", lines: ["Fetching " + state + "…"] };
  renderStates();
  const fail = lines => { _grab = { state, phase: "failed", lines }; renderStates(); };
  if (!feedBase()) {
    fail(["The grab could not start: no feed address is in force — this copy of the app is missing its built-in directory, and no address has been set by hand.",
      "Nothing was installed; " + state + " stands exactly as it was."]);
    return;
  }
  const md = await manifestForGrab();
  if (!md.manifest) {
    fail([md.error === "http"
      ? "The feed answered with an error (" + md.status + ") when asked for its list of packs — the address may be wrong, or the feed is not published there yet."
      : "The feed could not be reached — this phone may be offline, or the feed address is not answering.",
      "Nothing was installed; " + state + " stands exactly as it was. Check the connection and the address, then tap " + state + " again."]);
    return;
  }
  const entry = md.manifest.states && md.manifest.states[state];
  if (!entry) {
    fail(["The feed's list does not carry a " + state + " pack.",
      "The list this phone just fetched names: " + Object.keys(md.manifest.states || {}).join(", ") + ". Nothing was installed; the selector stands exactly as it was."]);
    renderStates();
    return;
  }
  _grab = { state, phase: "busy", lines: ["Fetching " + state + "…", "The feed carries " + state + " pack v" + entry.pack_version + " (verified " + (entry.verified_date || "—") + "). Downloading it and checking its fingerprint against the manifest…"] };
  renderStates();
  const got = await fetchFeedPack(entry, stateSlug(state));
  if (!got.pack) {
    fail(["The " + state + " pack was NOT installed: " + got.error + ".",
      got.kind === "hash"
        ? "A pack whose bytes do not match its manifest's fingerprint is refused out loud, every time — a changed or damaged file never reaches a family's case. Nothing was installed; the selector stands exactly as it was."
        : "Nothing was installed; the selector stands exactly as it was."]);
    return;
  }
  if ((got.pack.pack_meta.state || state) !== state) {
    fail(["The pack that arrived names a different state (" + (got.pack.pack_meta.state || "?") + ") — it was NOT accepted as the " + state + " pack. Nothing was installed."]);
    return;
  }
  if (got.pack.pack_meta.pack_version !== entry.pack_version) {
    fail(["The pack that arrived carries version v" + got.pack.pack_meta.pack_version + " but its manifest promises v" + entry.pack_version + " — it was NOT accepted. Nothing was installed."]);
    return;
  }
  S.settings.packOverrides[state] = { pack: got.pack, pulledAt: todayISO() };
  save();
  _grab = { state, phase: "done", lines: [
    "A new state pack is available / installed: " + state + " pack v" + got.pack.pack_meta.pack_version + ", rules verified " + (got.pack.pack_meta.verified_date || entry.verified_date || "—") + ".",
    "Its fingerprint matched the feed's manifest before anything was installed — that check is the gate every pack passes, or none does.",
    state + " is now held on this phone: " + got.pack.entries.length + " forms, letters and tasks. Make it the default below and new cases will be " + state + " cases. Cases already open keep their own state, untouched."
  ] };
  renderStates();
}
/* Selecting a NOT YET ASSEMBLED state (v1.3): the selection is still the
 * whole instruction — the app asks the feed whether the state has been
 * assembled since the directory was published. If the feed now carries it,
 * the selection becomes the grab. If not, the honest face is spoken here. */
async function checkDirectoryState(state) {
  if (isHeld(state)) { toast(state + " is already on this phone."); return; }
  if (location.hash !== "#/states") location.hash = "#/states";
  _grab = { state, phase: "busy", lines: ["Asking the feed about " + state + "…"] };
  renderStates();
  const note = lines => { _grab = { state, phase: "note", lines }; renderStates(); };
  const md = await manifestForGrab();
  if (!md.manifest) {
    note([state + " is not yet assembled — as of the built-in directory, published " + DIRECTORY_DATE + ".",
      md.error === "http"
        ? "Just now, the feed answered with an error (" + md.status + ") when asked for its list, so this phone could not check whether " + state + " has been assembled since. Nothing was installed, and no placeholder is offered."
        : "Just now, the feed could not be reached to ask whether that has changed — this phone may be offline. Nothing was installed, and no placeholder is offered."]);
    return;
  }
  const entry = md.manifest.states && md.manifest.states[state];
  if (entry && entry.pack_version) { grabState(state); return; }
  note([state + " is not yet assembled.",
    "The feed's list — fetched just now — still carries no " + state + " pack. The built-in directory (published " + DIRECTORY_DATE + ") keeps its place in the list above, with the address its pack will be fetched from the day it is assembled and published. Nothing was installed, and no other state's rules were borrowed in its place."]);
}
function grabZoneHTML() {
  if (!_grab) return "";
  const busy = _grab.phase === "busy";
  return `<div class="card" id="grabZone" style="border-color:var(--accent)"><h2>${busy ? "Fetching " + esc(_grab.state) + "…" : _grab.phase === "done" ? esc(_grab.state) + " — grabbed and installed" : _grab.phase === "note" ? esc(_grab.state) + " — not yet assembled" : "The grab did not land"}</h2>
  ${_grab.lines.map(l => `<p class="big">${esc(l)}</p>`).join("")}
  ${busy ? '<p class="muted">Hold on — the pack is being fetched and its fingerprint checked. Nothing installs until the fingerprint matches.</p>' : ""}
  ${_grab.phase === "done" ? `<div class="row" style="margin-top:10px"><button class="btn primary" data-act="setstate" data-state="${esc(_grab.state)}">Make ${esc(_grab.state)} the default for new cases</button><a class="btn" href="#/cases">Start a ${esc(_grab.state)} case</a></div>` : ""}
  </div>`;
}
function diffLines(src, lines) {
  if (Array.isArray(src.added) && src.added.length)
    lines.push("There's new paperwork to file: " + src.added.join("; ") + ".");
  if (Array.isArray(src.deadline_changes) && src.deadline_changes.length)
    lines.push("A deadline has moved: " + src.deadline_changes.map(d => (d.name || "a filing") + (d.change ? " — " + d.change : "")).join("; ") + ".");
  if (Array.isArray(src.removed) && src.removed.length)
    lines.push("No longer required: " + src.removed.join("; ") + ".");
  return lines;
}
async function runRuleCheck(c) {
  c.rulesLastChecked = todayISO();
  const st = c.state || "Michigan";
  const installed = packFor(c), man = manifestFor(c);
  const lines = [];
  let reachedFeed = false, pending = null;
  const fm = await fetchFeedManifest();
  if (fm) cacheFeedManifest(fm);
  const fentry = fm && fm.states && fm.states[st];
  if (fentry) {
    reachedFeed = true;
    if (fentry.pack_version !== installed.pack_meta.pack_version) {
      lines.push("A new state pack is available: " + st + " pack v" + fentry.pack_version + " (verified " + (fentry.verified_date || "—") + "). This case is running v" + installed.pack_meta.pack_version + ".");
      diffLines(fentry, lines);
      const got = await fetchFeedPack(fentry, stateSlug(st));
      if (got.pack) {
        if ((got.pack.pack_meta.state || st) !== st) {
          lines.push("The pack that arrived names a different state (" + (got.pack.pack_meta.state || "?") + ") — it was NOT accepted for this " + st + " case.");
        } else if (got.pack.pack_meta.pack_version !== fentry.pack_version) {
          lines.push("The pack that arrived carries a different version than its manifest — it was NOT accepted.");
        } else {
          pending = got.pack;
          lines.push("The new pack's fingerprint matches its manifest. Nothing has been installed — installing is the press below, after you have read what changed.");
        }
      } else {
        lines.push("The new pack was NOT accepted: " + got.error + ".");
      }
    } else {
      diffLines(fentry, lines);
      if (!lines.length) lines.push("Just these. Nothing new to file, and no deadline or time frame has moved.");
    }
  }
  if (!reachedFeed) {
    diffLines(man, lines);
    if (!lines.length) lines.push("Just these. Nothing new to file, and no deadline or time frame has moved.");
    lines.push("Note: this check did not reach the feed (the address in force is " + feedBase() + (feedBaseIsOverride() ? " — set by hand on this phone" : " — the built-in directory's") + "), so it compared against the latest " + st + " rules on this phone (" + st + " v" + installed.pack_meta.pack_version + ", verified " + (installed.pack_meta.verified_date || man.verified_date) + "). Your numbers still wear their verified date wherever they are used.");
  }
  c.rulesVerdict = { date: todayISO(), lines, reachedFeed, canAccept: !!pending };
  if (pending) c._pendingInstall = pending; else delete c._pendingInstall;
  save(); renderSettings(c);
  if (c.rulesVerdict.canAccept) {
    const z = document.getElementById("verdictZone");
    z.insertAdjacentHTML("beforeend", '<button class="btn primary block" data-act="acceptpack">Install the new ' + esc(st) + ' pack (v' + esc(pending.pack_meta.pack_version) + ')</button><p class="faint">Installing is its own press, after you have read what changed — never automatic. It updates the ' + esc(st) + ' pack for every ' + esc(st) + ' case on this phone; cases keep their state, always.</p>');
  }
}
/* The states screen: selector + the pull for every assembled state at once. */
let _statesVerdict = null, _statesPending = {};
async function runStatesPull() {
  const out = { date: todayISO(), per: {} };
  _statesPending = {};
  const fm = await fetchFeedManifest();
  if (fm) cacheFeedManifest(fm);
  const states = new Set(heldStates());
  if (fm && fm.states) Object.keys(fm.states).forEach(st => states.add(st));
  for (const st of states) {
    const installed = heldPack(st);
    const lines = [];
    const fentry = fm && fm.states && fm.states[st];
    if (!fm) {
      lines.push("The feed did not answer. Nothing was pulled; the packs on this phone stand, wearing their verified dates.");
    } else if (!fentry) {
      lines.push("The feed carries no " + st + " pack. Nothing was pulled for " + st + ".");
    } else if (!fentry.pack_version) {
      lines.push("The feed's list holds " + st + "'s place in the directory, but its pack is not assembled yet. Nothing was pulled for " + st + ".");
    } else if (!installed) {
      lines.push("A new state pack is available: " + st + " v" + fentry.pack_version + " (verified " + (fentry.verified_date || "—") + ") — and this phone does not hold " + st + " yet.");
      lines.push("No pull-and-install two-step for a state you don't hold: tap " + st + " in the list above and the grab fetches, fingerprint-checks and installs it in the one motion.");
    } else if (fentry.pack_version === installed.pack_meta.pack_version) {
      lines.push("Just these — the feed's " + st + " pack is the one on this phone (v" + installed.pack_meta.pack_version + ").");
    } else {
      lines.push("A new state pack is available: " + st + " v" + fentry.pack_version + " (verified " + (fentry.verified_date || "—") + "); this phone runs v" + installed.pack_meta.pack_version + ".");
      diffLines(fentry, lines);
      const got = await fetchFeedPack(fentry, stateSlug(st));
      if (got.pack && (got.pack.pack_meta.state || st) === st && got.pack.pack_meta.pack_version === fentry.pack_version) {
        _statesPending[st] = got.pack;
        lines.push("Fingerprint verified against the manifest. Installing is its own press, below.");
      } else {
        lines.push("The new pack was NOT accepted: " + (got.error || "it did not match its manifest entry") + ".");
      }
    }
    out.per[st] = lines;
  }
  _statesVerdict = out;
  renderStates();
}
function renderStates() {
  const base = feedBase();
  const pulledStates = Object.keys(_statesVerdict ? _statesVerdict.per : {});
  app().innerHTML = `
  <div class="row noprint" style="margin-bottom:6px"><a class="btn small" href="#/cases">Back to your cases</a></div>
  ${stateSelectorHTML("State packs on this phone")}
  ${grabZoneHTML()}
  <div class="card"><h2>The pull — bring a held state's rules up to date</h2>
  <p class="muted">A rule feed is a folder holding one manifest and one pack file per state. The app fetches the manifest, compares versions, downloads any newer pack, and checks its fingerprint (SHA-256) against the manifest <em>before</em> offering it. For a state this phone already holds, installing an update is its own press, after the verdict. For a state it does <em>not</em> hold, there is no two-step at all: tap the state in the list above and the grab does the whole motion — fetch, fingerprint-check, install — because selecting the state was the instruction.</p>
  <p class="muted">Feed address in force: <strong>${esc(base)}</strong> ${feedBaseIsOverride() ? "— set by hand on this phone (the spare key, below)" : "— the built-in directory's address, published with this app on " + esc(DIRECTORY_DATE)}. Nothing needs typing in the normal course of things: the directory carries every state's address inside it.</p>
  <label class="flabel">Spare-key address — leave this empty unless the feed's home ever changes; if links alter, set the new address here and it takes over from the directory's</label>
  <input id="feedUrl2" value="${esc(S.settings.feedBaseUrl || "")}" placeholder="${esc(DIRECTORY_FEED_BASE)}">
  <button class="btn" data-act="savefeed2">Save the address</button>
  <button class="btn primary block" data-act="pullstates" style="margin-top:12px">PULL THE LATEST PACKS</button>
  <div id="statesVerdict">${_statesVerdict ? `<hr class="divider"><p class="faint">Pulled ${esc(_statesVerdict.date)}${base ? " · feed: " + esc(base) : ""}</p>` +
    pulledStates.map(st => `<h3>${esc(st)}</h3>` + _statesVerdict.per[st].map(l => `<p class="big">${esc(l)}</p>`).join("") +
      (_statesPending[st] ? `<button class="btn primary block" data-act="installstate" data-state="${esc(st)}">Install the new ${esc(st)} pack (v${esc(_statesPending[st].pack_meta.pack_version)})</button>` : "")).join("") : ""}</div>
  </div>
  <div class="card"><h2>Honest absence</h2>
  <p class="muted">States not yet assembled are listed as exactly that — no placeholder packs, no borrowed rules — but each one stands in the built-in directory by name, with its place held and its address written down, so nobody has to go web hunting for anything. A state joins this phone when its pack has been assembled from its own official sources and verified, the way Michigan and Indiana were — and, since v1.2, it can arrive the moment the feed carries it: California is the first state that lives on the feed instead of in the app, and the grab above is how it comes home.</p></div>`;
}

/* ---------------- Global actions ---------------- */
document.addEventListener("click", async ev => {
  const el = ev.target.closest("[data-act]");
  if (!el) return;
  const act = el.dataset.act;
  const c = getCase();
  if (act === "newcase") {
    const nc = blankCase(el.dataset.kind);
    nc.title = el.dataset.kind === "self" ? "My own case" : "";
    S.cases.push(nc); S.currentCaseId = nc.id; save();
    location.hash = "#/case/" + nc.id + "/facts";
    return;
  }
  if (act === "setstate") {
    const st = el.dataset.state;
    if (isHeld(st)) {
      S.settings.activeState = st; save();
      toast(st + " is now the default for new cases. Cases already open keep their own state.");
      route();
    }
    return;
  }
  if (act === "grabstate") {
    const st = el.dataset.state;
    grabState(st);
    return;
  }
  if (act === "dirselect") {
    const st = el.dataset.state;
    checkDirectoryState(st);
    return;
  }
  if (act === "savefeed2") { S.settings.feedBaseUrl = document.getElementById("feedUrl2").value.trim(); save(); toast(S.settings.feedBaseUrl ? "Saved — this address now overrides the directory's." : "Saved — the built-in directory's address is in force."); renderStates(); return; }
  if (act === "pullstates") { toast("Pulling the latest packs…"); runStatesPull(); return; }
  if (act === "installstate") {
    const st = el.dataset.state, p = _statesPending[st];
    if (p) {
      S.settings.packOverrides[st] = { pack: p, pulledAt: todayISO() };
      delete _statesPending[st];
      if (_statesVerdict) _statesVerdict.per[st].push("Installed. " + st + " cases on this phone now run pack v" + p.pack_meta.pack_version + ".");
      save(); toast("The " + st + " pack v" + p.pack_meta.pack_version + " is installed.");
      renderStates();
    }
    return;
  }
  if (!c && !["printpage"].includes(act)) return;
  if (act === "done" || act === "undone") {
    const id = el.dataset.id;
    if (act === "done") {
      const who = prompt("Filed by whom? (the name goes on the stamp)", c.facts.pr_name || "");
      if (who === null) return;
      c.done[id] = { by: who || "—", date: todayISO() };
    } else delete c.done[id];
    save(); route();
  }
  if (act === "copyletter" || act === "shareletter") {
    const t = document.getElementById("letterText").innerText;
    if (act === "copyletter") { navigator.clipboard && navigator.clipboard.writeText(t).then(() => toast("Copied — ready to paste wherever it goes.")); }
    else Bridge.shareText("Letter", t);
  }
  if (act === "printletter" || act === "printpage") Bridge.printPage();
  if (act === "logsent") {
    const to = document.getElementById("sentTo").value.trim();
    if (!to) { toast("Say who it went to — that is the point of the log."); return; }
    c.sent.push({ id: uid("sent"), entryId: el.dataset.id, to, date: todayISO(), method: document.getElementById("sentHow").value });
    if (!c.done[el.dataset.id]) c.done[el.dataset.id] = { by: c.facts.pr_name || "—", date: todayISO() };
    save(); toast("Logged. The letter, and its stamp, are in the case.");
    location.hash = "#/case/" + c.id + "/letters";
  }
  if (act === "delperson") {
    c.people = c.people.filter(p => p.id !== el.dataset.id); save();
    location.hash = "#/case/" + c.id + "/people";
  }
  if (act === "savefeed") { S.settings.feedBaseUrl = document.getElementById("feedUrl").value.trim(); save(); toast(S.settings.feedBaseUrl ? "Saved — this address now overrides the directory's." : "Saved — the built-in directory's address is in force."); }
  if (act === "savefig") {
    const id = el.dataset.id, v = (document.getElementById("localFig") || {}).value || "";
    c.localFigures = c.localFigures || {};
    if (v.trim()) c.localFigures[id] = v.trim(); else delete c.localFigures[id];
    save(); toast("Remembered — this case will show your county's figure."); route();
  }
  if (act === "rulecheck") { toast("Checking the " + (c.state || "Michigan") + " rules…"); runRuleCheck(c); }
  if (act === "acceptpack") {
    if (c._pendingInstall) {
      const p = c._pendingInstall, st = p.pack_meta.state || c.state || "Michigan";
      S.settings.packOverrides[st] = { pack: p, pulledAt: todayISO() };
      S.cases.forEach(x => { delete x._pendingInstall; delete x._pendingPack; });
      save(); toast("The new " + st + " pack (v" + p.pack_meta.pack_version + ") is installed. The queue has re-worked itself.");
      location.hash = "#/case/" + c.id + "/queue";
    }
  }
  if (act === "binderprint") location.hash = "#/case/" + c.id + "/binder";
  if (act === "binderexport") {
    const obj = await binderObject(c);
    Bridge.saveFile("shown-case-" + (c.title || "binder").replace(/[^a-z0-9]+/gi, "-") + ".json", "application/json", JSON.stringify(obj, null, 1));
  }
  if (act === "ics") Bridge.saveFile("shown-deadlines.ics", "text/calendar", icsFor(c));
  if (act === "binderimport") {
    const inp = document.getElementById("importFallback");
    inp.value = ""; inp.click();
  }
});
document.addEventListener("DOMContentLoaded", () => {
  document.getElementById("importFallback").addEventListener("change", ev => {
    const f = ev.target.files[0]; if (!f) return;
    const r = new FileReader();
    r.onload = async () => {
      try {
        const obj = JSON.parse(r.result);
        if (!obj || !obj.id || !obj.facts) throw new Error("not a case");
        const photos = obj.photos || {}; delete obj.photos; delete obj._shown; delete obj._pendingPack; delete obj._pendingInstall;
        for (const [pid, rec] of Object.entries(photos)) await PhotoStore.put({ id: pid, dataUrl: rec.dataUrl, sha256: rec.sha256, takenAt: rec.takenAt });
        obj.id = uid("case");
        S.cases.push(obj); S.currentCaseId = obj.id; save();
        toast("The case is in, whole — seals and all.");
        location.hash = "#/case/" + obj.id + "/";
      } catch (e) { toast("That file did not read as a Shown case."); }
    };
    r.readAsText(f);
  });
});

/* ---------------- Router ---------------- */
function route() {
  const parts = (location.hash || "#/").split("/").filter(x => x !== "" && x !== "#");
  window.scrollTo(0, 0);
  if (!parts.length) { const s9 = document.querySelector("header .sub"); if (s9) s9.textContent = "The paperwork after a death — from Songwright"; renderTitle(); return; }
  if (parts[0] === "resources") { renderResources(); return; }
  if (parts[0] === "states") { renderStates(); return; }
  if (parts[0] === "cases") { const s0 = document.querySelector("header .sub"); if (s0) s0.textContent = "The paperwork after a death — " + defaultState() + " rules by default"; renderCases(); return; }
  if (parts[0] === "rules") { renderRules(); return; }
  if (parts[0] === "timetables") { renderTimetables(); return; }
  if (parts[0] === "ladder") { renderLadder(); return; }
  if (parts[0] === "case" && parts[1]) {
    const c = getCase(parts[1]);
    if (!c) { renderCases(); return; }
    S.currentCaseId = c.id; save();
    const sub = document.querySelector("header .sub");
    if (sub) sub.textContent = "The paperwork after a death — " + (c.state || "Michigan") + " rules";
    const view = parts[2] || "home";
    if (view === "home") renderCaseHome(c);
    else if (view === "facts") renderFacts(c);
    else if (view === "queue") renderQueue(c);
    else if (view === "catalog") renderCatalog(c);
    else if (view === "entry") { const e = entryById(parts[3], c); e ? renderEntry(c, e) : renderCatalog(c); }
    else if (view === "letters") renderLetters(c);
    else if (view === "letter") { const e = entryById(parts[3], c); (e && LETTER_TEMPLATES[e.id]) ? renderLetter(c, e) : renderLetters(c); }
    else if (view === "people") renderPeople(c);
    else if (view === "person") renderPersonForm(c, parts[3] === "new" ? null : c.people.find(p => p.id === parts[3]));
    else if (view === "authority" && !parts[3]) renderAuthority(c);
    else if (view === "authority" && parts[3] === "new") renderAuthorityForm(c, null);
    else if (view === "authority") renderAuthorityForm(c, c.authority.find(a => a.id === parts[3]) || null);
    else if (view === "money") renderMoney(c);
    else if (view === "resources") renderResources();
    else if (view === "settings") renderSettings(c);
    else if (view === "binder") renderBinder(c);
    else renderCaseHome(c);
    return;
  }
  const sub0 = document.querySelector("header .sub");
  if (sub0) sub0.textContent = "The paperwork after a death — from Songwright";
  renderTitle();
}
window.addEventListener("hashchange", route);
route();
