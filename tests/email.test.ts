/* eslint-disable @typescript-eslint/no-explicit-any -- loose fakes of Google's services */
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import vm from "node:vm";

/** Loads the Apps Script files into a sandbox with fake Google services. */
function loadScript(fakes: Record<string, unknown> = {}) {
  const ctx = vm.createContext({ console: { log() {}, warn() {} }, ...fakes });
  for (const f of ["Email.gs", "Code.gs"]) {
    vm.runInContext(readFileSync(new URL(`../email/apps-script/${f}`, import.meta.url), "utf8"), ctx);
  }
  return ctx as Record<string, (...a: unknown[]) => any>;
}

const SITE = "https://proofbox.example";
const base = {
  notification_id: "n1",
  recipient: "ayse@example.com",
  recipient_name: "Ayşe Yılmaz",
  reminder_date: "2026-12-19",
  ref_product_id: "p1",
  ref_product_name: "Çamaşır Makinesi",
  ref_task_id: null,
  ref_task_name: null,
};

test("warranty emails for 30, 7 and 1 day", () => {
  const s = loadScript();
  const e30 = s.buildReminderEmail({ ...base, kind: "warranty_30d", days_left: 30 }, SITE);
  assert.equal(e30.subject, "ProofBox · Warranty ends in 30 days: Çamaşır Makinesi");
  assert.match(e30.html, /30 days left/);
  assert.match(e30.html, /19\.12\.2026/);
  assert.match(e30.html, /href="https:\/\/proofbox\.example\/products\/p1"/);
  assert.match(e30.html, /href="https:\/\/proofbox\.example\/settings"/);
  assert.match(e30.text, /Hello Ayşe,/);
  const e7 = s.buildReminderEmail({ ...base, kind: "warranty_7d", days_left: 7 }, SITE);
  assert.match(e7.subject, /in 7 days/);
  const e1 = s.buildReminderEmail({ ...base, kind: "warranty_1d", days_left: 1 }, SITE);
  assert.match(e1.subject, /Warranty ends tomorrow/);
  assert.match(e1.html, /1 day left/);
  const e0 = s.buildReminderEmail({ ...base, kind: "warranty_1d", days_left: 0 }, SITE);
  assert.match(e0.subject, /Warranty ends today/);
});

test("maintenance emails link to the task", () => {
  const s = loadScript();
  const m = s.buildReminderEmail({ ...base, kind: "maintenance_due", days_left: 0, ref_task_id: "t1", ref_task_name: "Filtre değişimi" }, SITE);
  assert.equal(m.subject, "ProofBox · Due today: Filtre değişimi (Çamaşır Makinesi)");
  assert.match(m.html, /\/maintenance\/t1/);
  const o = s.buildReminderEmail({ ...base, kind: "maintenance_overdue", days_left: -3, ref_task_id: "t1", ref_task_name: "Oil" }, SITE);
  assert.match(o.subject, /^ProofBox · Overdue: Oil/);
  assert.match(o.html, /3 days late/);
});

test("user text is escaped in the HTML", () => {
  const s = loadScript();
  const e = s.buildReminderEmail({ ...base, kind: "warranty_7d", days_left: 7, ref_product_name: '<img src=x onerror="a">' }, SITE);
  assert.doesNotMatch(e.html, /<img/);
  assert.match(e.html, /&lt;img src=x onerror=&quot;a&quot;&gt;/);
});

test("missing product name still gives a readable email", () => {
  const s = loadScript();
  const e = s.buildReminderEmail({ ...base, kind: "warranty_7d", days_left: 7, ref_product_name: null, ref_product_id: null }, SITE);
  assert.match(e.subject, /your product/);
  assert.match(e.html, /\/notifications/);
});

test("email address check", () => {
  const s = loadScript();
  assert.equal(s.isValidEmail_("a.b@example.com"), true);
  for (const bad of ["not-an-email", "a@b", "a b@example.com", "", null]) assert.equal(s.isValidEmail_(bad), false);
});

test("sender: sends, marks, retries failures, never emails invalid addresses", () => {
  const calls: { fn: string; args: any }[] = [];
  const sent: any[] = [];
  const rows = [
    { ...base, notification_id: "ok", kind: "warranty_7d", days_left: 7 },
    { ...base, notification_id: "bad-addr", recipient: "not-an-email", kind: "warranty_1d", days_left: 1 },
    { ...base, notification_id: "gmail-err", recipient: "boom@example.com", kind: "warranty_30d", days_left: 30 },
  ];
  const s = loadScript({
    PropertiesService: {
      getScriptProperties: () => ({
        getProperty: (k: string) =>
          ({ SUPABASE_URL: "https://abc.supabase.co", SUPABASE_SECRET_KEY: "sb_secret_x", SITE_URL: SITE })[k] ?? null,
      }),
    },
    MailApp: {
      getRemainingDailyQuota: () => 100,
      sendEmail: (m: any) => {
        if (m.to === "boom@example.com") throw new Error("Service unavailable");
        sent.push(m);
      },
    },
    UrlFetchApp: {
      fetch: (url: string, opt: any) => {
        const fn = url.split("/rpc/")[1];
        calls.push({ fn, args: JSON.parse(opt.payload), headers: opt.headers } as any);
        assert.equal(opt.headers.apikey, "sb_secret_x");
        assert.equal(opt.headers.Authorization, undefined); // new secret keys are not JWTs
        const body = fn === "email_claim_batch" ? JSON.stringify(rows) : "";
        return { getResponseCode: () => 200, getContentText: () => body };
      },
    },
  });

  const result = s.sendReminderEmails();
  assert.deepEqual(JSON.parse(JSON.stringify(result)), { sent: 1, failed: 2, waiting: false });
  assert.equal(sent.length, 1);
  assert.equal(sent[0].to, "ayse@example.com");
  assert.equal(sent[0].name, "ProofBox");
  const marks = calls.filter((c) => c.fn === "email_mark").map((c) => c.args);
  assert.deepEqual(marks.find((m) => m.p_id === "ok"), { p_id: "ok", p_sent: true });
  assert.equal(marks.find((m) => m.p_id === "bad-addr").p_permanent, true);
  const err = marks.find((m) => m.p_id === "gmail-err");
  assert.equal(err.p_sent, false);
  assert.equal(err.p_permanent, undefined); // temporary: retried next run
  assert.match(err.p_error, /Service unavailable/);
});

test("sender stops when the Gmail quota is used up", () => {
  let fetched = false;
  const s = loadScript({
    PropertiesService: { getScriptProperties: () => ({ getProperty: (k: string) =>
      ({ SUPABASE_URL: "https://abc.supabase.co", SUPABASE_SECRET_KEY: "k", SITE_URL: SITE })[k] ?? null }) },
    MailApp: { getRemainingDailyQuota: () => 0, sendEmail: () => {} },
    UrlFetchApp: { fetch: () => { fetched = true; } },
  });
  assert.equal(s.sendReminderEmails().waiting, true);
  assert.equal(fetched, false); // nothing claimed, so nothing gets stuck
});

test("sender refuses to run without its settings", () => {
  const s = loadScript({
    PropertiesService: { getScriptProperties: () => ({ getProperty: () => null }) },
    MailApp: { getRemainingDailyQuota: () => 100 },
  });
  assert.throws(() => s.sendReminderEmails(), /SUPABASE_URL/);
});
