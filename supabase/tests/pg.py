"""Throwaway local Postgres for testing the migrations (no Supabase account needed).

Setup once (any folder outside the repo is fine for the venv):
    python -m venv .pgvenv
    .pgvenv/Scripts/python -m pip install pgserver "psycopg[binary]" tzdata
    # Windows builds of pgserver ship without time-zone data; copy it in:
    #   copy  .pgvenv/Lib/site-packages/tzdata/zoneinfo
    #   to    .pgvenv/Lib/site-packages/pgserver/pginstall/share/postgresql/timezone

Run (from supabase/tests):
    python run_all.py
"""
import pathlib, sys, tempfile
import pgserver, psycopg

DATA = pathlib.Path(tempfile.gettempdir()) / "proofbox-pgtest"
srv = pgserver.get_server(str(DATA))
uri = srv.get_uri()


def run(sql: str):
    with psycopg.connect(uri, autocommit=True) as c:
        cur = c.execute(sql)
        while True:
            if cur.description:
                print(" | ".join(d.name for d in cur.description))
                for r in cur.fetchall():
                    print(" | ".join("" if v is None else str(v) for v in r))
            if not cur.nextset():
                break


def run_file(path: pathlib.Path, drop_pg_cron=False):
    sql = path.read_text(encoding="utf-8-sig")
    if drop_pg_cron:  # pg_cron is stubbed in supabase_stub.sql
        sql = "\n".join(l for l in sql.splitlines() if not l.lower().startswith("create extension if not exists pg_cron"))
    print(f"--- {path.name}")
    run(sql)


if __name__ == "__main__":
    for a in sys.argv[1:]:
        run_file(pathlib.Path(a), drop_pg_cron=True)
