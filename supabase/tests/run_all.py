"""Builds a fresh database, runs the email checks on 0001-0003, then upgrades the
same database with 0004 (as on the real project) and runs the plan checks."""
import pathlib, subprocess, sys
from pg import run_file

HERE = pathlib.Path(__file__).parent
MIG = sorted((HERE.parent / "migrations").glob("*.sql"))


def py(script):
    return subprocess.call([sys.executable, str(HERE / script)], cwd=HERE)


run_file(HERE / "supabase_stub.sql")
for m in MIG:
    if m.name < "0004":
        run_file(m, drop_pg_cron=True)
run_file(HERE / "email_scenario.sql")
rc = py("test_email_queue.py")
for m in MIG:
    if m.name >= "0004":
        run_file(m, drop_pg_cron=True)
run_file(MIG[-1], drop_pg_cron=True)  # the latest migration must be safe to run twice
rc |= py("test_plans.py")
print("\nEVERYTHING PASSED" if rc == 0 else "\nFAILURES ABOVE")
sys.exit(rc)
