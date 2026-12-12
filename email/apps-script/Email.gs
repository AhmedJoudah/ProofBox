/**
 * ProofBox reminder email: subject, plain text and HTML.
 * Pure function (no Google services), so it can be unit-tested in Node
 * (tests/email-template.test.ts).
 *
 * row: one result of public.email_claim_batch()
 *   kind, reminder_title, reminder_message, reminder_date (YYYY-MM-DD),
 *   days_left, ref_product_id, ref_product_name, ref_task_id, ref_task_name, recipient_name
 */
function buildReminderEmail(row, siteUrl) {
  var site = String(siteUrl || "").replace(/\/+$/, "");
  var product = row.ref_product_name || "your product";
  var task = row.ref_task_name || "Maintenance";
  var days = typeof row.days_left === "number" ? row.days_left : null;
  var date = formatDateTR_(row.reminder_date);
  var isTask = String(row.kind).indexOf("maintenance") === 0;

  var inDays = days === null ? "" : days === 0 ? "today" : days === 1 ? "tomorrow" : "in " + days + " days";
  var subject, headline, lead, badge;
  if (row.kind === "warranty_expired") {
    subject = "Warranty ended: " + product;
    headline = "The warranty has ended";
    lead = "The warranty for " + product + " ended on " + date + ".";
    badge = "Ended";
  } else if (!isTask) {
    subject = "Warranty ends " + inDays + ": " + product;
    headline = "Warranty ends " + inDays;
    lead = "The warranty for " + product + " ends on " + date +
      ". If something is wrong with it, contact the seller or service before then.";
    badge = days === 0 ? "Last day" : days + (days === 1 ? " day left" : " days left");
  } else if (row.kind === "maintenance_overdue") {
    subject = "Overdue: " + task + " (" + product + ")";
    headline = "Maintenance is overdue";
    lead = task + " for " + product + " was due on " + date + ".";
    badge = Math.abs(days || 0) + (Math.abs(days || 0) === 1 ? " day late" : " days late");
  } else {
    subject = (days === 0 ? "Due today: " : "Due " + inDays + ": ") + task + " (" + product + ")";
    headline = days === 0 ? "Maintenance is due today" : "Maintenance due " + inDays;
    lead = task + " for " + product + " is due on " + date + ".";
    badge = days === 0 ? "Due today" : days + (days === 1 ? " day left" : " days left");
  }

  var link = site
    ? isTask && row.ref_task_id
      ? site + "/maintenance/" + row.ref_task_id
      : row.ref_product_id
        ? site + "/products/" + row.ref_product_id
        : site + "/notifications"
    : "";
  var settings = site ? site + "/settings" : "";
  var buttonText = isTask ? "Open the task" : "Open the product";
  var hello = row.recipient_name ? "Hello " + String(row.recipient_name).split(" ")[0] + "," : "Hello,";

  var text = [
    hello, "", lead, "",
    isTask ? "Task: " + task : null,
    "Product: " + product,
    (isTask ? "Due date: " : "Warranty end date: ") + date,
    link ? "" : null,
    link ? buttonText + ": " + link : null,
    "", "—", "ProofBox reminder. You receive this because email reminders are on.",
    settings ? "Turn them off: " + settings : null,
  ].filter(function (l) { return l !== null; }).join("\n");

  var e = escapeHtml_;
  var rowHtml = function (label, value) {
    return '<tr><td style="padding:6px 0;color:#6b7c8a;font-size:14px;width:150px;">' + e(label) +
      '</td><td style="padding:6px 0;color:#263746;font-size:14px;font-weight:600;">' + e(value) + "</td></tr>";
  };
  var html =
    '<!doctype html><html><body style="margin:0;padding:0;background:#F5F9FB;">' +
    '<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:#F5F9FB;padding:24px 12px;font-family:Arial,Helvetica,sans-serif;">' +
    '<tr><td align="center">' +
    '<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:560px;background:#FFFFFF;border:1px solid #E3EBF0;border-radius:16px;overflow:hidden;">' +
    '<tr><td style="background:#009DD1;height:6px;line-height:6px;font-size:0;">&nbsp;</td></tr>' +
    '<tr><td style="padding:24px 28px 8px;font-size:20px;font-weight:700;color:#073B57;">Proof<span style="color:#009DD1;">Box</span></td></tr>' +
    '<tr><td style="padding:8px 28px 0;">' +
    '<span style="display:inline-block;background:#DFF5FC;color:#006B91;font-size:12px;font-weight:700;padding:4px 10px;border-radius:999px;">' + e(badge) + "</span>" +
    '<h1 style="margin:12px 0 8px;font-size:22px;line-height:1.3;color:#073B57;">' + e(headline) + "</h1>" +
    '<p style="margin:0 0 4px;font-size:15px;line-height:1.6;color:#263746;">' + e(hello) + "</p>" +
    '<p style="margin:0 0 16px;font-size:15px;line-height:1.6;color:#263746;">' + e(lead) + "</p>" +
    '<table role="presentation" cellpadding="0" cellspacing="0" style="width:100%;border-top:1px solid #E3EBF0;border-bottom:1px solid #E3EBF0;margin-bottom:20px;">' +
    (isTask ? rowHtml("Task", task) : "") +
    rowHtml("Product", product) +
    rowHtml(isTask ? "Due date" : "Warranty ends", date) +
    "</table>" +
    (link
      ? '<a href="' + e(link) + '" style="display:inline-block;background:#009DD1;color:#FFFFFF;text-decoration:none;font-size:15px;font-weight:700;padding:12px 22px;border-radius:10px;">' + e(buttonText) + "</a>"
      : "") +
    "</td></tr>" +
    '<tr><td style="padding:24px 28px;font-size:12px;line-height:1.6;color:#6b7c8a;">' +
    "You receive this because email reminders are on in your ProofBox account." +
    (settings ? ' <a href="' + e(settings) + '" style="color:#006B91;">Change email settings</a>.' : "") +
    "</td></tr></table></td></tr></table></body></html>";

  return { subject: "ProofBox · " + subject, text: text, html: html };
}

function escapeHtml_(s) {
  return String(s == null ? "" : s)
    .replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;").replace(/'/g, "&#39;");
}

/** "2026-12-19" -> "19.12.2026" */
function formatDateTR_(iso) {
  var m = /^(\d{4})-(\d{2})-(\d{2})/.exec(String(iso || ""));
  return m ? m[3] + "." + m[2] + "." + m[1] : String(iso || "");
}

/** Simple address check before handing the email to Gmail. */
function isValidEmail_(address) {
  return /^[^\s@<>()",;:]+@[^\s@<>()",;:]+\.[A-Za-z]{2,}$/.test(String(address || "")) && String(address).length <= 254;
}
