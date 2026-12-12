/**
 * ProofBox email reminder sender (Google Apps Script + Gmail).
 *
 * Runs once a day (time-driven trigger created by setup()). Each run:
 *   1. asks Supabase for reminders waiting to be emailed (email_claim_batch),
 *   2. sends each one from this Google account with MailApp,
 *   3. reports the result (email_mark), so nothing is sent twice.
 *
 * Secrets live in Project Settings > Script Properties, never in this file:
 *   SUPABASE_URL          https://<project>.supabase.co
 *   SUPABASE_SECRET_KEY   Supabase secret key (sb_secret_...) or legacy service_role key
 *   SITE_URL              https://<your domain>   (links in the emails)
 *
 * Quota: a normal Gmail account may email about 100 recipients a day from
 * Apps Script. Each run sends at most MAX_PER_RUN and never more than the
 * remaining daily quota; the rest waits for the next run.
 */

var MAX_PER_RUN = 80;
var TRIGGER_HOUR = 7; // Istanbul time; the reminders themselves are created at 06:00

/** Daily job. */
function sendReminderEmails() {
  var cfg = config_();
  var quota = MailApp.getRemainingDailyQuota();
  if (quota <= 0) {
    console.warn("Gmail daily quota used up; reminders wait for the next run.");
    return { sent: 0, failed: 0, waiting: true };
  }

  var rows = rpc_(cfg, "email_claim_batch", { p_limit: Math.min(MAX_PER_RUN, quota) });
  var sent = 0, failed = 0;
  rows.forEach(function (row) {
    if (!isValidEmail_(row.recipient)) {
      rpc_(cfg, "email_mark", { p_id: row.notification_id, p_sent: false, p_error: "invalid email address", p_permanent: true });
      failed++;
      return;
    }
    try {
      var mail = buildReminderEmail(row, cfg.siteUrl);
      MailApp.sendEmail({ to: row.recipient, subject: mail.subject, body: mail.text, htmlBody: mail.html, name: "ProofBox" });
      rpc_(cfg, "email_mark", { p_id: row.notification_id, p_sent: true });
      sent++;
    } catch (err) {
      // temporary problem: the reminder is retried on the next runs (max 3 attempts)
      rpc_(cfg, "email_mark", { p_id: row.notification_id, p_sent: false, p_error: String(err && err.message || err) });
      failed++;
    }
  });
  console.log("ProofBox reminders: " + rows.length + " picked, " + sent + " sent, " + failed + " failed.");
  return { sent: sent, failed: failed, waiting: false };
}

/** Run once after pasting the code: checks the settings and creates the daily trigger. */
function setup() {
  var cfg = config_();
  console.log("Supabase reachable. Queue: " + JSON.stringify(rpc_(cfg, "email_queue_status", {})));
  ScriptApp.getProjectTriggers().forEach(function (t) {
    if (t.getHandlerFunction() === "sendReminderEmails") ScriptApp.deleteTrigger(t);
  });
  ScriptApp.newTrigger("sendReminderEmails").timeBased().everyDays(1).atHour(TRIGGER_HOUR)
    .inTimezone("Europe/Istanbul").create();
  console.log("Daily trigger created: sendReminderEmails around " + TRIGGER_HOUR + ":00 Istanbul time.");
}

/** Sends three sample emails (30, 7 and 1 day) to your own address. Touches no data. */
function sendTestEmail() {
  var cfg = config_();
  var me = Session.getEffectiveUser().getEmail();
  var today = new Date();
  [30, 7, 1].forEach(function (d) {
    var date = Utilities.formatDate(new Date(today.getTime() + d * 864e5), "Europe/Istanbul", "yyyy-MM-dd");
    var mail = buildReminderEmail({
      kind: "warranty_" + d + "d", days_left: d, reminder_date: date,
      ref_product_name: "Sample washing machine (test)", recipient_name: "Test",
    }, cfg.siteUrl);
    MailApp.sendEmail({ to: me, subject: "[TEST] " + mail.subject, body: mail.text, htmlBody: mail.html, name: "ProofBox" });
  });
  console.log("3 test emails sent to " + me);
}

/** Shows how many reminders are pending / sent / failed / skipped. */
function showQueue() {
  console.log(JSON.stringify(rpc_(config_(), "email_queue_status", {})));
}

// ---------------------------------------------------------------- helpers

function config_() {
  var p = PropertiesService.getScriptProperties();
  var url = (p.getProperty("SUPABASE_URL") || "").replace(/\/+$/, "");
  var key = p.getProperty("SUPABASE_SECRET_KEY") || "";
  var site = p.getProperty("SITE_URL") || "";
  if (!/^https:\/\/[a-z0-9-]+\.supabase\.co$/.test(url)) throw new Error("Script property SUPABASE_URL is missing or wrong.");
  if (!key) throw new Error("Script property SUPABASE_SECRET_KEY is missing.");
  if (!/^https:\/\//.test(site)) throw new Error("Script property SITE_URL is missing (https://...).");
  return { url: url, key: key, siteUrl: site };
}

function rpc_(cfg, fn, args) {
  var headers = { apikey: cfg.key };
  // legacy service_role keys are JWTs and also go in Authorization; new sb_secret_ keys must not
  if (cfg.key.indexOf("sb_secret_") !== 0) headers.Authorization = "Bearer " + cfg.key;
  var res = UrlFetchApp.fetch(cfg.url + "/rest/v1/rpc/" + fn, {
    method: "post",
    contentType: "application/json",
    headers: headers,
    payload: JSON.stringify(args || {}),
    muteHttpExceptions: true,
  });
  var code = res.getResponseCode();
  var body = res.getContentText();
  if (code < 200 || code >= 300) throw new Error("Supabase " + fn + " failed (" + code + "): " + body.slice(0, 300));
  return body ? JSON.parse(body) : null;
}
