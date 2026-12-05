// Checks, as a logged-out visitor (publishable key only), that no private data is reachable.
// Run: npm run check:security   (reads .env.local)
import { readFileSync } from "node:fs";
import { createClient } from "@supabase/supabase-js";

const env = Object.fromEntries(
  readFileSync(new URL("../.env.local", import.meta.url), "utf8")
    .split(/\r?\n/)
    .filter((l) => l.includes("=") && !l.trim().startsWith("#"))
    .map((l) => [l.slice(0, l.indexOf("=")).trim(), l.slice(l.indexOf("=") + 1).trim()])
);
const url = env.NEXT_PUBLIC_SUPABASE_URL?.replace(/\/+$/, "");
const key = env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY;
if (!url || !key) {
  console.error("Missing NEXT_PUBLIC_SUPABASE_URL or NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY in .env.local");
  process.exit(2);
}

const supabase = createClient(url, key, { auth: { persistSession: false } });
const TABLES = [
  "profiles", "receipts", "products", "warranties", "maintenance_tasks",
  "maintenance_completions", "notifications", "claim_reports",
];
const BUCKETS = ["receipts", "product-images", "warranty-docs", "reports"];
let failures = 0;
const pass = (m) => console.log("  PASS ", m);
const fail = (m) => { failures++; console.log("  FAIL ", m); };

console.log("Guest (not logged in) access check against", new URL(url).host);

for (const t of TABLES) {
  const { data, error } = await supabase.from(t).select("*").limit(1);
  if (error || (data ?? []).length === 0) pass(`read ${t}: blocked or empty`);
  else fail(`read ${t}: returned rows to a guest`);
}

for (const t of ["products", "notifications"]) {
  const { error } = await supabase.from(t).insert({ product_name: "x", title: "x", message: "x", notification_type: "warranty_30d" });
  if (error) pass(`insert ${t}: refused`);
  else fail(`insert ${t}: a guest could insert`);
}

for (const b of BUCKETS) {
  const { data, error } = await supabase.storage.from(b).list("", { limit: 1 });
  if (error || (data ?? []).length === 0) pass(`list bucket ${b}: blocked or empty`);
  else fail(`list bucket ${b}: guest can list files`);
}

{
  const { error } = await supabase.rpc("generate_notifications");
  if (error) pass("run generate_notifications(): refused");
  else fail("run generate_notifications(): a guest could run the scheduler");
}

console.log(failures ? `\n${failures} problem(s) found.` : "\nAll checks passed.");
process.exit(failures ? 1 : 0);
