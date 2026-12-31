"""Run against a disposable PostgreSQL 17 cluster with a private local socket."""
import json
import os
from pathlib import Path
import secrets
import subprocess
import time

if os.environ.get("PGHOST") not in {"127.0.0.1", "::1"}:
    raise SystemExit("Use a disposable PostgreSQL cluster on loopback")

root = Path(__file__).resolve().parents[1]
pg = os.environ.get("PSQL", "psql")
args = [pg, "-XAtq", "-v", "ON_ERROR_STOP=1"]
white = "mascot_white"
alice, bob = secrets.token_hex(16), secrets.token_hex(16)


def query(sql, *, expect_error=None):
    result = subprocess.run(args, input=sql, text=True, capture_output=True, timeout=12)
    if expect_error:
        assert result.returncode != 0 and expect_error in result.stderr, result.stderr
    else:
        result.check_returncode()
    return result.stdout.strip()


def load(path):
    query((root / "db" / path).read_text())


def rpc(token, action="load", item="", day=""):
    return f"select public.syndicate_rewards('{token}','{action}','{item}','{day}')"


query("""
create role anon;
create role authenticated;
create schema extensions;
create extension pgcrypto schema extensions;
create table public.invites (
 code text primary key, nick text not null, game_id text,
 password_hash text, is_test boolean default false
);
create table public.login_attempts (
 login_key text, ip_key text, attempts integer, window_started_at timestamptz,
 locked_until timestamptz, primary key(login_key,ip_key)
);
alter table public.invites enable row level security;
alter table public.login_attempts enable row level security;
revoke all on public.invites, public.login_attempts from public, anon, authenticated;
""")
load("syndicate_rewards.sql")
load("pending/mascot_rewards_baseline.sql")
load("pending/mascot_login_baseline.sql")
load("pending/mascot_rewards_apply.sql")
load("pending/mascot_rewards_rollback.sql")
load("pending/mascot_rewards_apply.sql")
query(f"""
insert into public.invites(code,nick,game_id,password_hash) values
 ('{alice}','Alice','10001',extensions.crypt('local-alice-pass', extensions.gen_salt('bf'))),
 ('{bob}','Bob','10002',extensions.crypt('local-bob-pass', extensions.gen_salt('bf')));
insert into syndicate_rewards.wallet(player,balance,skin)
 values ('{alice}',200,'aurora'), ('{bob}',200,'northern');
""")
fail = json.loads(query("set role anon; select public.login_camp('10001','wrong-pass');"))
assert fail == {"ok": False, "error": "login_failed"}
alice_login = json.loads(query("set role anon; select public.login_camp('10001','local-alice-pass');"))
bob_login = json.loads(query("set role anon; select public.login_camp('10002','local-bob-pass');"))
assert alice_login == {"ok": True, "code": alice}
assert bob_login == {"ok": True, "code": bob}
query("set role anon; select code from public.invites;", expect_error="permission denied")
query("set role authenticated; update syndicate_rewards.wallet set mascot=null;", expect_error="permission denied")
query("set role anon; " + rpc("10001") + ";", expect_error="invite")
day = json.loads(query("set role anon; " + rpc(alice_login["code"]) + ";"))["day"]
buy = rpc(alice_login["code"], "buy", white, day)
query(f"begin; set role anon; {buy}; rollback;")
assert json.loads(query("set role anon; " + rpc(alice) + ";"))["balance"] == 200

first = subprocess.Popen(
    args, env=dict(os.environ, PGAPPNAME="mascot-buyer-first"),
    text=True, stdin=subprocess.PIPE, stdout=subprocess.PIPE, stderr=subprocess.PIPE,
)
second = None
try:
    first.stdin.write(f"begin; set role anon; {buy};\n")
    first.stdin.flush()
    bought = json.loads(first.stdout.readline())
    assert bought["balance"] == 80 and bought["skin"] == "aurora"
    second = subprocess.Popen(
        args + ["-c", f"set role anon; {buy};"], text=True, stdout=subprocess.PIPE,
        stderr=subprocess.PIPE, env=dict(os.environ, PGAPPNAME="mascot-buyer-second"),
    )
    deadline = time.monotonic() + 5
    while time.monotonic() < deadline:
        waiting = query(
            "select count(*) from pg_stat_activity "
            "where application_name='mascot-buyer-second' and wait_event_type='Lock';"
        )
        if waiting == "1":
            break
        time.sleep(0.05)
    else:
        raise AssertionError("The independent buyer did not wait on a database lock")
    first.stdin.write("commit;\n")
    first.stdin.close()
    assert first.wait(timeout=5) == 0, first.stderr.read()
    _, error = second.communicate(timeout=5)
    assert second.returncode != 0 and "already" in error, error
finally:
    for process in [first, second]:
        if process and process.poll() is None:
            process.kill()
            process.wait()
query("set role anon; " + rpc(bob_login["code"], "equip", white, day) + ";", expect_error="not_owned")
query("set role anon; " + rpc(bob_login["code"], "remove", "mascot", day) + ";")
new_login = json.loads(query("set role anon; select public.login_camp('Alice','local-alice-pass');"))
alice_state = json.loads(query("set role authenticated; " + rpc(new_login["code"]) + ";"))
bob_state = json.loads(query("set role authenticated; " + rpc(bob_login["code"]) + ";"))
assert (alice_state["mascot"], alice_state["skin"], alice_state["balance"]) == (white, "aurora", 80)
assert (bob_state["mascot"], bob_state["skin"], bob_state["balance"]) == (None, "northern", 200)
assert query("""
select count(*) || ':' || sum(amount) from syndicate_rewards.ledger
where reason='buy' and period='mascot_white';
""") == "1:-120"
query((root / "db/pending/mascot_rewards_rollback.sql").read_text(), expect_error="Mascot ownership exists")
assert json.loads(query("set role anon; " + rpc(alice) + ";"))["mascot"] == white
print("Production login RPC, independent contested purchase, account isolation, persistence and rollback passed.")
