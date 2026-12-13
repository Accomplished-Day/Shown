/* Shown — queue derivation engine.
 * A faithful port of the proven desk sample (~/workspace/death-admin/sample/engine.py):
 * case facts -> required catalog entries -> dated queue, with ruled-out reasons.
 * Pure functions only: runs in the WebView page and under node for the build check.
 */
(function (global) {
  "use strict";

  function parseDate(s) {
    if (!s) return null;
    var p = s.split("-");
    return new Date(Date.UTC(+p[0], +p[1] - 1, +p[2]));
  }
  function fmt(d) {
    if (!d) return null;
    function z(n) { return (n < 10 ? "0" : "") + n; }
    return d.getUTCFullYear() + "-" + z(d.getUTCMonth() + 1) + "-" + z(d.getUTCDate());
  }
  function daysInMonth(y, m0) { return new Date(Date.UTC(y, m0 + 1, 0)).getUTCDate(); }
  function addMonths(d, months) {
    var total = d.getUTCFullYear() * 12 + d.getUTCMonth() + months;
    var y = Math.floor(total / 12), m0 = total % 12;
    var day = Math.min(d.getUTCDate(), daysInMonth(y, m0));
    return new Date(Date.UTC(y, m0, day));
  }
  function addDays(d, days) { return new Date(d.getTime() + days * 86400000); }

  function entryRequired(entry, facts) {
    var trig = entry.triggers || {};
    var all = trig.all || [], any = trig.any || [], not = trig.not || [];
    for (var i = 0; i < all.length; i++) if (!facts[all[i]]) return false;
    if (any.length && !any.some(function (k) { return !!facts[k]; })) return false;
    for (var j = 0; j < not.length; j++) if (facts[not[j]]) return false;
    return true;
  }
  function failedTriggers(entry, facts) {
    var trig = entry.triggers || {};
    var all = trig.all || [], any = trig.any || [], not = trig.not || [];
    var reasons = [];
    all.forEach(function (k) { if (!facts[k]) reasons.push("needs " + k); });
    if (any.length && !any.some(function (k) { return !!facts[k]; }))
      reasons.push("needs one of " + any.join(", "));
    not.forEach(function (k) { if (facts[k]) reasons.push("excluded by " + k); });
    return reasons;
  }
  function computeDeadline(entry, dates) {
    var rule = entry.deadline_rule || { type: "none" };
    var direction = rule.direction || "due_by";
    var verb = direction === "not_before" ? "opens" : "due";
    var t = rule.type || "none";
    var dod = dates.date_of_death;
    if (t === "none" || !dod) return { date: null, verb: null };
    if (t === "days_after_death") return { date: addDays(dod, rule.days), verb: verb };
    if (t === "months_after_death") return { date: addMonths(dod, rule.months), verb: verb };
    if (t === "days_after_appointment") {
      if (!dates.appointment_date) return { date: null, verb: "needs appointment date" };
      return { date: addDays(dates.appointment_date, rule.days), verb: verb };
    }
    if (t === "months_after_appointment") {
      /* Schema v0.2: Indiana's inventory clock (IC 29-1-12-1) runs in calendar
       * months from appointment; 60 days would be a false figure. */
      if (!dates.appointment_date) return { date: null, verb: "needs appointment date" };
      return { date: addMonths(dates.appointment_date, rule.months), verb: verb };
    }
    if (t === "months_after_publication") {
      if (!dates.publication_date) return { date: null, verb: "needs publication date" };
      return { date: addMonths(dates.publication_date, rule.months), verb: verb };
    }
    if (t === "fixed_annual") {
      return { date: new Date(Date.UTC(dod.getUTCFullYear() + (rule.year_offset || 1), rule.month - 1, rule.day)), verb: verb };
    }
    return { date: null, verb: null };
  }

  /* caseLike: {facts:{...}, bank_account_count, date_of_death, appointment_date, publication_date} */
  function buildQueue(pack, caseLike) {
    var facts = {};
    Object.keys(caseLike.facts || {}).forEach(function (k) { facts[k] = caseLike.facts[k]; });
    facts.bank_account_count = caseLike.bank_account_count || facts.bank_account_count || 1;
    var dates = {
      date_of_death: parseDate(caseLike.date_of_death),
      appointment_date: parseDate(caseLike.appointment_date),
      publication_date: parseDate(caseLike.publication_date)
    };
    var required = [], notRequired = [];
    pack.entries.forEach(function (entry) {
      if (entryRequired(entry, facts)) {
        var dl = computeDeadline(entry, dates);
        var repeat = entry.repeat_by ? (facts[entry.repeat_by] || 1) : 1;
        required.push({ entry: entry, date: dl.date ? fmt(dl.date) : null, verb: dl.verb, repeat: repeat });
      } else {
        notRequired.push({ entry: entry, reasons: failedTriggers(entry, facts) });
      }
    });
    required.sort(function (a, b) {
      function key(r) {
        if (r.date) return [0, r.date, r.entry.name];
        if (r.entry.prompt) return [1, "", r.entry.name];
        return [2, "", r.entry.name];
      }
      var ka = key(a), kb = key(b);
      for (var i = 0; i < 3; i++) { if (ka[i] < kb[i]) return -1; if (ka[i] > kb[i]) return 1; }
      return 0;
    });
    return { required: required, notRequired: notRequired };
  }

  var api = { parseDate: parseDate, fmt: fmt, addMonths: addMonths, addDays: addDays,
              entryRequired: entryRequired, failedTriggers: failedTriggers,
              computeDeadline: computeDeadline, buildQueue: buildQueue };
  global.ShownEngine = api;
  if (typeof module !== "undefined" && module.exports) module.exports = api;
})(typeof window !== "undefined" ? window : globalThis);
