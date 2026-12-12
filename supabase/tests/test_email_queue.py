import psycopg
from pg import uri

def q(sql, role=None, jwt_sub=None):
    with psycopg.connect(uri, autocommit=True) as c:
        if jwt_sub:
            c.execute(f"select set_config('request.jwt.claim.sub', '{jwt_sub}', false)")
        if role:
            c.execute(f"set role {role}")
        try:
            cur = c.execute(sql)
            return cur.fetchall() if cur.description else cur.rowcount
        except Exception as e:
            return f"ERROR {type(e).__name__}: {str(e).splitlines()[0]}"

ok = True
def check(name, cond, detail=""):
    global ok
    ok &= bool(cond)
    print(("PASS " if cond else "FAIL ") + name, detail)

# permissions
for role in ("anon", "authenticated"):
    r = q("select * from public.email_claim_batch(10)", role, "aaaaaaaa-0000-0000-0000-000000000001")
    check(f"{role} cannot claim emails", str(r).startswith("ERROR") and "permission" in str(r), r)
    r = q("select public.email_mark('00000000-0000-0000-0000-000000000000', true)", role)
    check(f"{role} cannot mark emails", str(r).startswith("ERROR"), r)
    r = q("select * from public.reminder_settings", role)
    check(f"{role} cannot read reminder_settings", str(r).startswith("ERROR"), r)
r = q("update public.notifications set email_status='pending' where true", "authenticated", "aaaaaaaa-0000-0000-0000-000000000001")
check("user cannot change email_status", str(r).startswith("ERROR"), r)
r = q("update public.profiles set notify_email=false where id='aaaaaaaa-0000-0000-0000-000000000001'", "authenticated", "aaaaaaaa-0000-0000-0000-000000000001")
check("user can switch own notify_email", r == 1, r)
q("update public.profiles set notify_email=true where id='aaaaaaaa-0000-0000-0000-000000000001'")

# stale reminder: complete the 'Clean filter' task -> its pending reminder must be skipped
q("update public.maintenance_tasks set due_date = due_date + 30 where task_name='Clean filter'")

batch = q("select * from public.email_claim_batch(50)", "service_role")
print("claimed:", len(batch))
for row in batch:
    print("   ", row[1], "|", row[3], "|", row[7], "days |", row[9], "|", row[11])
recips = {r[1] for r in batch}
check("never emails user B (email off)", "b@example.com" not in recips, recips)
check("stale task reminder dropped", all(r[11] != "Clean filter" for r in batch))
check("each row goes to its owner",
      all((r[1] == "a@example.com") == (r[9] in ("TV 30", "Fridge 7", "Phone 1", "Kettle 20")) for r in batch))
days = sorted(r[7] for r in batch if r[3].startswith("warranty"))
check("warranty days left 1/7/7/20/30", days == [1, 7, 7, 20, 30], days)

again = q("select * from public.email_claim_batch(50)", "service_role")
check("second claim returns nothing (no duplicates)", again == [], again)

# results: first ok, one temporary failure, invalid address permanent failure
ids = {r[9]: r[0] for r in batch if r[3].startswith("warranty")}
q(f"select public.email_mark('{ids['TV 30']}', true)", "service_role")
q(f"select public.email_mark('{ids['Fridge 7']}', false, 'smtp timeout')", "service_role")
q(f"select public.email_mark('{ids['C Mixer 7']}', false, 'invalid email address', true)", "service_role")
retry = q("select * from public.email_claim_batch(50)", "service_role")
check("temporary failure retried once", [r[9] for r in retry] == ["Fridge 7"], retry)
q(f"select public.email_mark('{ids['Fridge 7']}', true)", "service_role")
r = q(f"select public.email_mark('{ids['TV 30']}', false, 'late')", "service_role")
st = dict(q("select p.product_name, n.email_status from public.notifications n join public.products p on p.id=n.product_id where n.notification_type like 'warranty%'"))
check("sent row cannot be changed back", st["TV 30"] == "sent", st)
check("invalid address marked failed", st["C Mixer 7"] == "failed", st)

# rows left in 'sending' (others claimed in batch but never marked) are released after 30 min
q("update public.notifications set email_claimed_at = now() - interval '31 minutes' where email_status='sending'")
rel = q("select * from public.email_claim_batch(50)", "service_role")
check("crashed run's rows picked up again", len(rel) > 0, len(rel))
for r in rel:
    q(f"select public.email_mark('{r[0]}', false, 'down')", "service_role")

# 3 attempts max
for _ in range(4):
    for r in q("select * from public.email_claim_batch(50)", "service_role"):
        q(f"select public.email_mark('{r[0]}', false, 'down')", "service_role")
left = q("select count(*) from public.notifications where email_status in ('pending','sending')")
check("gives up after 3 attempts", left[0][0] == 0, left)
print(q("select * from public.email_queue_status()", "service_role"))

# configurable days
q("update public.reminder_settings set warranty_days='{45,30,7,1}'")
q("select public.generate_notifications()")
t = q("select notification_type from public.notifications n join public.products p on p.id=n.product_id where p.product_name='Laptop 45'")
check("custom 45-day reminder created", t == [("warranty_45d",)], t)
r = q("update public.reminder_settings set warranty_days='{0}'")
check("invalid settings rejected", str(r).startswith("ERROR"), r)

print("\nALL PASS" if ok else "\nSOME FAILED")

import sys; sys.exit(0 if ok else 1)
