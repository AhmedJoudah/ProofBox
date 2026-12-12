"""Builds a fresh database from the migrations, loads the email scenario and runs the checks."""
import pathlib, subprocess, sys
from pg import run_file

HERE = pathlib.Path(__file__).parent
MIG = HERE.parent / "migrations"

run_file(HERE / "supabase_stub.sql")
for m in sorted(MIG.glob("*.sql")):
    run_file(m, drop_pg_cron=True)
run_file(HERE / "email_scenario.sql")
sys.exit(subprocess.call([sys.executable, str(HERE / "test_email_queue.py")], cwd=HERE))
