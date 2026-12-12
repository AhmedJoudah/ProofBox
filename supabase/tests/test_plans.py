"""ProofBox Free / Plus checks (task 5, section F). Runs after 0004 on the email scenario data."""
import sys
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


_ok = True


def check(name, cond, detail=""):
    global _ok
    _ok &= bool(cond)
    print(("PASS " if cond else "FAIL ") + name, "" if cond else detail)


def ok_state():
    print("\nPLANS: ALL PASS" if _ok else "\nPLANS: SOME FAILED")
    return _ok

A = "aaaaaaaa-0000-0000-0000-000000000001"   # existing user, becomes a demo account
B = "bbbbbbbb-0000-0000-0000-000000000002"   # existing user, stays Free
N = "dddddddd-0000-0000-0000-000000000004"   # new signup after 0004
ADM = "eeeeeeee-0000-0000-0000-000000000005"  # administrator


def as_user(uid, sql):
    return q(sql, "authenticated", uid)


def err(r, text=""):
    return isinstance(r, str) and r.startswith("ERROR") and text in r


# --- 1. every account has Free; new signups get Free --------------------------------
q(f"insert into auth.users (id, email, raw_user_meta_data) values ('{N}', 'n@example.com', '{{}}'), ('{ADM}', 'admin@example.com', '{{}}')")
plans = dict(q("select u.email, public.user_plan(u.id) from auth.users u"))
check("1 existing and new accounts are Free", set(plans.values()) == {"free"}, plans)
check("1 subscription row created on signup", q(f"select plan, source from public.subscriptions where user_id='{N}'") == [("free", "default")])

# --- 10. nobody can make themselves Plus -----------------------------------------------
r = as_user(N, f"update public.subscriptions set plan='plus' where user_id='{N}'")
check("10 cannot update own subscription row", err(r, "permission"), r)
r = as_user(N, f"insert into public.subscriptions (user_id, plan) values ('{N}', 'plus')")
check("10 cannot insert a subscription row", err(r, "permission"), r)
r = as_user(N, "select public.change_my_plan('plus')")
check("10 non-demo account cannot upgrade itself", err(r, "demonstration"), r)
r = as_user(N, f"select public.admin_set_plan('{N}', 'plus')")
check("10 non-admin cannot use admin_set_plan", err(r, "Administrators"), r)
r = as_user(N, f"select public.set_plan_internal('{N}', 'plus', 'demo', '{N}')")
check("10 internal function not callable", err(r, "permission"), r)
r = as_user(N, f"insert into public.demo_accounts values ('{N}')")
check("10 cannot add self to demo accounts", err(r, "permission"), r)
r = q("select public.change_my_plan('plus')", "anon")
check("10 anonymous visitor cannot change plans", err(r), r)
check("10 still Free after all attempts", q(f"select public.user_plan('{N}')") == [("free",)])
r = as_user(A, f"select count(*) from public.subscriptions")
check("10 users see only their own subscription", r == [(1,)], r)

# --- 2. Free limit: 10 products ---------------------------------------------------------
for i in range(10):
    r = as_user(N, f"insert into public.products (product_name) values ('N item {i}')")
r = as_user(N, "insert into public.products (product_name) values ('N item 11')")
check("2 Free account blocked at product 11", err(r, "up to 10 products"), r)
check("2 Free account has exactly 10", as_user(N, "select count(*) from public.products") == [(10,)])
acct = as_user(N, "select plan, product_count, product_limit from public.my_account()")
check("7 my_account shows plan and limit", acct == [("free", 10, 10)], acct)

# --- 4. Plus-only features blocked on Free -----------------------------------------------
pid = as_user(N, "select id from public.products limit 1")[0][0]
r = as_user(N, f"insert into public.maintenance_tasks (product_id, task_name, due_date, recurrence_value, recurrence_unit) values ('{pid}', 'Descale', current_date + 30, 3, 'month')")
check("4 Free: repeating maintenance blocked", err(r, "Plus"), r)
r = as_user(N, f"insert into public.maintenance_tasks (product_id, task_name, due_date) values ('{pid}', 'One-off check', current_date + 30)")
check("4 Free: one-off maintenance allowed", r == 1, r)
r = as_user(N, "insert into public.household_members (name) values ('Mum')")
check("4 Free: household members blocked", err(r, "row-level security"), r)

# --- 5. demo upgrade -------------------------------------------------------------------
q(f"insert into public.demo_accounts values ('{A}'), ('{N}')")
q(f"insert into public.app_admins values ('{ADM}')")
r = as_user(N, "select public.change_my_plan('plus')")
check("5 demo account upgrades itself", r == [("plus",)], r)
row = q(f"select plan, source, price_cents, currency from public.subscriptions where user_id='{N}'")
check("5 marked as demo, $3.99 shown", row == [("plus", "demo", 399, "USD")], row)

# --- 3. Plus: more than 10 products, Plus features work -----------------------------------
for i in range(11, 14):
    r = as_user(N, f"insert into public.products (product_name) values ('N item {i}')")
check("3 Plus account holds 13 products", as_user(N, "select count(*) from public.products") == [(13,)])
check("5 repeating maintenance allowed on Plus",
      as_user(N, f"insert into public.maintenance_tasks (product_id, task_name, due_date, recurrence_value, recurrence_unit) values ('{pid}', 'Descale', current_date + 30, 3, 'month')") == 1)
check("5 household member allowed on Plus", as_user(N, "insert into public.household_members (name) values ('Mum')") == 1)
mid = as_user(N, "select id from public.household_members")[0][0]
check("5 product assigned to member", as_user(N, f"update public.products set member_id='{mid}' where id='{pid}'") == 1)
r = as_user(B, f"insert into public.products (product_name, member_id) values ('steal', '{mid}')")
check("10 cannot link a product to someone else's member", err(r), r)

# --- 6 + 9. downgrade: limits back, nothing deleted ----------------------------------------
before = q(f"select (select count(*) from public.products where user_id='{N}'), (select count(*) from public.maintenance_tasks where user_id='{N}'), (select count(*) from public.household_members where user_id='{N}')")
check("6 downgrade to Free", as_user(N, "select public.change_my_plan('free')") == [("free",)])
after = q(f"select (select count(*) from public.products where user_id='{N}'), (select count(*) from public.maintenance_tasks where user_id='{N}'), (select count(*) from public.household_members where user_id='{N}')")
check("9 all products, tasks and members kept", before == after, (before, after))
r = as_user(N, "insert into public.products (product_name) values ('N item 14')")
check("6 Free limit applies again (13 > 10)", err(r, "up to 10"), r)
r = as_user(N, "insert into public.household_members (name) values ('Dad')")
check("6 household blocked again", err(r), r)
r = as_user(N, f"update public.products set product_name='renamed' where id='{pid}'")
check("9 existing product still editable on Free", r == 1, r)
r = as_user(N, f"delete from public.products where id = (select id from public.products where member_id is null and user_id='{N}' limit 1)")
check("9 Free user can still delete products", r == 1, r)
ev = q(f"select from_plan, to_plan, source from public.subscription_events where user_id='{N}' order by created_at")
check("history records upgrade and downgrade", ev == [("free", "plus", "demo"), ("plus", "free", "demo")], ev)

# --- admin ---------------------------------------------------------------------------------
check("admin sets Plus for B", as_user(ADM, f"select public.admin_set_plan('{B}', 'plus')") == [("plus",)])
lst = as_user(ADM, "select email, plan, source from public.admin_list_subscriptions() order by email")
check("admin list shows B Plus by admin", ("b@example.com", "plus", "admin") in lst, lst)
check("admin sets B back to Free", as_user(ADM, f"select public.admin_set_plan('{B}', 'free')") == [("free",)])
r = as_user(A, "select * from public.admin_list_subscriptions()")
check("non-admin cannot list subscriptions", err(r, "Administrators"), r)

# --- 8. plan survives a new login (new connection, same user) ------------------------------
as_user(A, "select public.change_my_plan('plus')")
check("8 plan same in a new session", as_user(A, "select plan from public.my_account()") == [("plus",)])

# --- 7. reminder schedule depends on plan --------------------------------------------------
# products of A (Plus): TV 30, Fridge 7, Phone 1, Laptop 45, Kettle 20 (days to warranty end)
# new products for B (Free) with the same days
q(f"""insert into public.products (id, user_id, product_name) values
  ('50000000-0000-0000-0000-000000000030', '{B}', 'NF 30'), ('50000000-0000-0000-0000-000000000014', '{B}', 'NF 14'),
  ('50000000-0000-0000-0000-000000000007', '{B}', 'NF 7'),  ('50000000-0000-0000-0000-000000000001', '{B}', 'NF 1')""")
q(f"""insert into public.warranties (product_id, user_id, expiration_date)
      select p.id, p.user_id, (now() at time zone 'Europe/Istanbul')::date + split_part(p.product_name, ' ', 2)::int
        from public.products p where p.product_name like 'NF %'""")
q("delete from public.notifications")
q("select public.generate_notifications()")
kinds = q("select p.product_name, n.notification_type from public.notifications n join public.products p on p.id = n.product_id where n.notification_type like 'warranty%' order by 1")
k = dict(kinds)
check("7 Free gets only the 7-day warranty reminder",
      [x for x in kinds if x[0].startswith("NF")] == [("NF 1", "warranty_7d"), ("NF 7", "warranty_7d")], kinds)
check("7 Plus gets 30/14/7/1 buckets",
      k.get("TV 30") == "warranty_30d" and k.get("Kettle 20") == "warranty_30d" and k.get("Fridge 7") == "warranty_7d"
      and k.get("Phone 1") == "warranty_1d" and "Laptop 45" not in k, k)
q("select public.generate_notifications()")
check("7 no duplicates on second run", q("select count(*) from public.notifications where notification_type like 'warranty%'")[0][0] == len(kinds))

# custom days (Plus only)
r = as_user(A, f"update public.profiles set warranty_reminder_days='{{60,3}}' where id='{A}'")
check("Plus user saves own reminder days", r == 1, r)
r = as_user(A, f"update public.profiles set warranty_reminder_days='{{500}}' where id='{A}'")
check("invalid custom days rejected", err(r), r)
q("select public.generate_notifications()")
check("custom 60-day reminder for Laptop 45",
      q("select n.notification_type from public.notifications n join public.products p on p.id=n.product_id where p.product_name='Laptop 45'") == [("warranty_60d",)])

# maintenance: Plus 7 days ahead, Free only due day
q(f"insert into public.maintenance_tasks (product_id, user_id, task_name, due_date) values ('50000000-0000-0000-0000-000000000030', '{B}', 'Free soon', current_date + 3)")
q(f"insert into public.maintenance_tasks (product_id, user_id, task_name, due_date) values ('10000000-0000-0000-0000-000000000045', '{A}', 'Plus soon', current_date + 3)")
q("select public.generate_notifications()")
mt = dict(q("select t.task_name, n.notification_type from public.notifications n join public.maintenance_tasks t on t.id = n.maintenance_task_id where t.task_name like '% soon'"))
check("7 maintenance ahead-reminder only on Plus", mt == {"Plus soon": "maintenance_7d"}, mt)

# priority: Plus emails first; downgrade drops Plus-only pending emails before sending
q("update public.notifications set email_status='pending', email_attempts=0 where email_status <> 'sent'")
batch = q("select notification_id, recipient, kind from public.email_claim_batch(100)", "service_role")
first_free = next((i for i, r in enumerate(batch) if r[1] != "a@example.com"), len(batch))
check("Plus emails are sent first", all(r[1] == "a@example.com" for r in batch[:first_free]) and first_free > 0, [r[1] for r in batch])
for r in batch:
    q(f"select public.email_mark('{r[0]}', false, 'test')", "service_role")
as_user(A, "select public.change_my_plan('free')")
again = q("select recipient, kind from public.email_claim_batch(100)", "service_role")
a_kinds = sorted(r[1] for r in again if r[0] == "a@example.com")
check("downgrade: only Free-rule emails left for A", all(x in ("warranty_7d", "maintenance_due", "maintenance_overdue") for x in a_kinds), a_kinds)
skipped = q(f"select count(*) from public.notifications where user_id='{A}' and email_error='not part of the current plan'")
check("downgrade: Plus-only reminders skipped, not deleted", skipped[0][0] > 0, skipped)

sys.exit(0 if ok_state() else 1)
