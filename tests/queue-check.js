/* Build check v1.1: the app's JS engine against BOTH bundled packs.
 * Michigan: the proven desk sample case (sample_case.json) must still derive
 * exactly 38 required items with the identical spine under pack v0.3 (the
 * county-variable retrofit + hidden-rules waves changed metadata and text,
 * never this case's derivation).
 * Indiana: the fictional Marion County case from engine_indiana.py must
 * derive 40 required items with the Indiana spine (inventory in calendar
 * months, creditor bar at 3 months, closing opening the same day). */
const fs = require("fs");
const path = require("path");
const W = path.join(__dirname, "..", "app/src/main/assets/www");
const E = require(path.join(W, "engine.js"));
let fail = 0;
function check(label, cond, extra) {
  console.log((cond ? "PASS " : "FAIL ") + label + (extra !== undefined ? " — " + extra : ""));
  if (!cond) fail++;
}

/* ---------------- Michigan regression ---------------- */
const mi = JSON.parse(fs.readFileSync(path.join(W, "pack-michigan.json"), "utf8"));
const sample = JSON.parse(fs.readFileSync(path.join(__dirname, "sample_case.json"), "utf8"));
const q = E.buildQueue(mi, {
  facts: sample.case_facts, bank_account_count: sample.bank_account_count,
  date_of_death: sample.date_of_death, appointment_date: sample.appointment_date,
  publication_date: sample.publication_date
});
check("MI pack v0.3", mi.pack_meta.pack_version === "0.3", mi.pack_meta.pack_version);
check("MI 54 pack entries", mi.entries.length === 54, String(mi.entries.length));
check("MI 38 required items", q.required.length === 38, String(q.required.length));
check("MI 16 ruled out", q.notRequired.length === 16, String(q.notRequired.length));
const byId = {};
q.required.forEach(r => { byId[r.entry.id] = r; });
const spine = {
  mi_pc577_inventory: "2027-02-02",
  mi_pc574_creditor_notice: "2027-03-10",
  mi_closing_statement: "2027-03-10",
  final_form_1040: "2027-04-15",
  form_1041: "2027-04-15",
  mi_final_income_tax: "2027-04-15",
  ssa_255_lump_sum: "2028-10-20"
};
for (const [id, want] of Object.entries(spine)) {
  check("MI spine " + id, byId[id] && byId[id].date === want, byId[id] ? byId[id].date : "absent");
}
check("MI closing verb is 'opens'", byId.mi_closing_statement && byId.mi_closing_statement.verb === "opens");
check("MI bank letter repeats x2", byId.bank_notify_close && byId.bank_notify_close.repeat === 2);
const ruledOut = q.notRequired.map(r => r.entry.id).sort();
check("MI affidavit + assignment ruled out",
  ruledOut.includes("mi_pc598_affidavit") && ruledOut.includes("mi_assignment_of_property"));
const horizon = "2026-11-13";
const week = q.required.filter(r => (r.date && r.date <= horizon) || (!r.date && r.entry.prompt));
check("MI this-week view holds 17", week.length === 17, String(week.length));

/* ---------------- Indiana case ---------------- */
const inPack = JSON.parse(fs.readFileSync(path.join(W, "pack-indiana.json"), "utf8"));
const ALL_KEYS = ["has_surviving_spouse","has_minor_children","decedent_received_ssa","had_job","had_pension",
  "owned_home","has_mortgage","home_passes_outside_probate","had_vehicle","vehicle_joint_full_rights",
  "had_bank_account","had_credit_card","had_life_insurance","had_phone_plan","had_utilities","had_subscriptions",
  "had_digital_accounts","had_passport","was_veteran","on_medicare","had_state_id","estate_within_small_estate_limit",
  "opens_probate","has_letters","estate_income_over_600","gross_estate_over_estate_tax_threshold",
  "has_out_of_state_property","family_cannot_afford_burial","had_prepaid_funeral","death_resulted_from_crime"];
const inFacts = {};
ALL_KEYS.forEach(k => inFacts[k] = false);
Object.assign(inFacts, {
  has_surviving_spouse: true, had_job: true, owned_home: true, has_mortgage: true,
  had_vehicle: true, had_bank_account: true, had_credit_card: true, had_life_insurance: true,
  had_phone_plan: true, had_utilities: true, had_subscriptions: true, had_digital_accounts: true,
  had_passport: true, had_state_id: true, opens_probate: true, has_letters: true,
  estate_income_over_600: true,
  bank_account_count: 2, credit_card_count: 1, life_insurance_policy_count: 1
});
const q2 = E.buildQueue(inPack, {
  facts: inFacts, bank_account_count: 2,
  date_of_death: "2026-10-20", appointment_date: "2026-11-03", publication_date: "2026-11-10"
});
check("IN pack v0.2", inPack.pack_meta.pack_version === "0.2", inPack.pack_meta.pack_version);
check("IN 56 pack entries", inPack.entries.length === 56, String(inPack.entries.length));
check("IN 40 required items", q2.required.length === 40, String(q2.required.length));
check("IN 16 ruled out", q2.notRequired.length === 16, String(q2.notRequired.length));
const byId2 = {};
q2.required.forEach(r => { byId2[r.entry.id] = r; });
const spine2 = {
  in_inventory: "2027-01-03",
  in_survivor_allowance: "2027-02-01",
  in_creditor_notice: "2027-02-10",
  in_close_estate: "2027-02-10",
  final_form_1040: "2027-04-15",
  form_1041: "2027-04-15",
  in_final_income_tax: "2027-04-15",
  ssa_255_lump_sum: "2028-10-20"
};
for (const [id, want] of Object.entries(spine2)) {
  check("IN spine " + id, byId2[id] && byId2[id].date === want, byId2[id] ? byId2[id].date : "absent");
}
check("IN closing verb is 'opens'", byId2.in_close_estate && byId2.in_close_estate.verb === "opens");
check("IN inventory uses months_after_appointment",
  (inPack.entries.find(e => e.id === "in_inventory") || {}).deadline_rule.type === "months_after_appointment");
check("IN bank letter repeats x2", byId2.bank_notify_close && byId2.bank_notify_close.repeat === 2);

/* ---------------- California (FEED-ONLY pack) ----------------
 * California is deliberately NOT a www asset: the grab must fetch the real
 * file from the feed. These checks run against feed/california.json — the
 * exact bytes the manifest fingerprints — and assert the pack's absence
 * from the bundled assets. The fictional Los Angeles County case and the
 * expectations come from engine_california.py (44 required / 15 out). */
const fsx = require("fs");
check("CA is NOT bundled as a www asset", !fsx.existsSync(path.join(W, "pack-california.json")) && !fsx.existsSync(path.join(W, "pack-california.js")));
const ca = JSON.parse(fs.readFileSync(path.join(__dirname, "..", "feed", "california.json"), "utf8"));
const CA_KEYS = ALL_KEYS.concat(["ca_real_property_within_13200_limit", "ca_primary_residence_within_13151_limit",
  "ca_estate_within_set_aside_limit", "ca_has_tod_deed", "ca_home_inherited_by_child"]);
const caFacts = {};
CA_KEYS.forEach(k => caFacts[k] = false);
Object.assign(caFacts, {
  has_surviving_spouse: true, had_job: true, owned_home: true, has_mortgage: true,
  had_vehicle: true, had_bank_account: true, had_credit_card: true, had_life_insurance: true,
  had_phone_plan: true, had_utilities: true, had_subscriptions: true, had_digital_accounts: true,
  had_passport: true, had_state_id: true, opens_probate: true, has_letters: true,
  estate_income_over_600: true,
  bank_account_count: 2, credit_card_count: 1, life_insurance_policy_count: 1
});
const q3 = E.buildQueue(ca, {
  facts: caFacts, bank_account_count: 2,
  date_of_death: "2026-10-20", appointment_date: "2026-11-03", publication_date: "2026-11-10"
});
check("CA pack v0.1", ca.pack_meta.pack_version === "0.1", ca.pack_meta.pack_version);
check("CA 59 pack entries", ca.entries.length === 59, String(ca.entries.length));
check("CA 44 required items", q3.required.length === 44, String(q3.required.length));
check("CA 15 ruled out", q3.notRequired.length === 15, String(q3.notRequired.length));
const byId3 = {};
q3.required.forEach(r => { byId3[r.entry.id] = r; });
const spine3 = {
  ca_creditor_notice: "2027-03-03",
  ca_inventory_appraisal: "2027-03-03",
  final_form_1040: "2027-04-15",
  form_1041: "2027-04-15",
  ca_final_income_tax: "2027-04-15",
  ca_estate_income_tax: "2027-04-15",
  ca_final_distribution: "2027-11-03",
  ssa_255_lump_sum: "2028-10-20"
};
for (const [id, want] of Object.entries(spine3)) {
  check("CA spine " + id, byId3[id] && byId3[id].date === want, byId3[id] ? byId3[id].date : "absent");
}
check("CA inventory uses months_after_appointment",
  (ca.entries.find(e => e.id === "ca_inventory_appraisal") || {}).deadline_rule.type === "months_after_appointment");
/* The affidavit track: day 40 opens the §13100 affidavit and the REG 5 lane. */
const caSmall = {};
CA_KEYS.forEach(k => caSmall[k] = false);
Object.assign(caSmall, { estate_within_small_estate_limit: true, had_vehicle: true, had_bank_account: true,
  bank_account_count: 1 });
const q4 = E.buildQueue(ca, { facts: caSmall, bank_account_count: 1, date_of_death: "2026-10-20" });
const byId4 = {};
q4.required.forEach(r => { byId4[r.entry.id] = r; });
check("CA §13100 affidavit opens 2026-11-29 (day 40)",
  byId4.ca_small_estate_affidavit && byId4.ca_small_estate_affidavit.date === "2026-11-29" && byId4.ca_small_estate_affidavit.verb === "opens",
  byId4.ca_small_estate_affidavit ? byId4.ca_small_estate_affidavit.date : "absent");
check("CA REG 5 opens the same day 40",
  byId4.ca_vehicle_reg5 && byId4.ca_vehicle_reg5.date === "2026-11-29",
  byId4.ca_vehicle_reg5 ? byId4.ca_vehicle_reg5.date : "absent");
/* ---------------- The built-in state directory (v1.3) ----------------
 * The owner's ruling: every state listed as of the publication date, each
 * with the published address its pack is fetched from — built from
 * feed/manifest-v2-draft.json. The directory's fingerprints for assembled
 * states must equal the feed manifest's, and the feed files themselves
 * must hash to those fingerprints. */
const vm = require("vm");
const dirBox = { window: {} };
vm.runInNewContext(fs.readFileSync(path.join(W, "directory.js"), "utf8"), dirBox);
const dir = dirBox.window.STATE_DIRECTORY;
check("DIR asset parses", !!dir);
check("DIR lists 51 states (50 + DC)", Object.keys(dir.states).length === 51, String(Object.keys(dir.states).length));
check("DIR includes District of Columbia", !!dir.states["District of Columbia"]);
check("DIR publication date 2026-11-11", dir.publication_date === "2026-11-11", dir.publication_date);
check("DIR California assembled (feed-only)", dir.states.California.status === "assembled");
check("DIR Ohio not yet assembled", dir.states.Ohio.status === "not_yet_assembled");
check("DIR Michigan + Indiana assembled (bundled)",
  dir.states.Michigan.status === "assembled" && dir.states.Indiana.status === "assembled");
check("DIR every state carries its published address on the directory base",
  Object.values(dir.states).every(e => e.feed_url === dir.feed_base + "/" + e.file));
const crypto = require("crypto");
const feedMan = JSON.parse(fs.readFileSync(path.join(__dirname, "..", "feed", "manifest.json"), "utf8"));
for (const [name, e] of Object.entries(feedMan.states)) {
  const de = dir.states[name];
  check("DIR " + name + " fingerprint == feed manifest", de && de.sha256 === e.sha256, de && de.sha256);
  check("DIR " + name + " version == feed manifest", de && de.pack_version === e.pack_version);
  const bytes = fs.readFileSync(path.join(__dirname, "..", "feed", e.file));
  check("FEED " + name + " file hashes to its manifest fingerprint",
    crypto.createHash("sha256").update(bytes).digest("hex") === e.sha256);
}
const appSrc = fs.readFileSync(path.join(W, "app.js"), "utf8");
check("APP the v1.2 dead-end string is gone", !appSrc.includes("No rule feed address is set"));
check("APP the directory drives the state list", appSrc.includes("window.STATE_DIRECTORY"));
check("APP index loads the directory asset",
  fs.readFileSync(path.join(W, "index.html"), "utf8").includes('src="directory.js"'));

console.log(fail ? "\nQUEUE CHECK FAILED (" + fail + ")" : "\nQUEUE CHECK: ALL PASS");
process.exit(fail ? 1 : 0);
