-- Tests for the vault rules. Run with scripts/test-db.sh.
-- Each check raises an exception if a rule is broken.
\set ON_ERROR_STOP on

insert into auth.users values
  ('11111111-1111-1111-1111-111111111111'),
  ('22222222-2222-2222-2222-222222222222');

create function pg_temp.expect_error(p_sql text, p_code text) returns void language plpgsql as $$
begin
  execute p_sql;
  raise exception 'expected % but the statement succeeded: %', p_code, p_sql;
exception when others then
  if sqlerrm not like p_code || '%' then
    raise exception 'expected % but got: %', p_code, sqlerrm;
  end if;
end $$;
grant execute on function pg_temp.expect_error(text, text) to authenticated, anon, service_role;

-- ---------------------------------------------------------------- Becky
set role authenticated;
select set_config('request.jwt.claim.sub', '11111111-1111-1111-1111-111111111111', false);

-- Vaulting seals with server time and a fingerprint
do $$
declare r public.calls;
begin
  r := public.vault_call('Tom bails on drinks Saturday at 8pm', now() + interval '1 day');
  assert r.sealed_at <= clock_timestamp(), 'sealed_at is server time';
  assert r.fingerprint = public.call_fingerprint(r.owner_id, r.sealed_at, r.opens_at, r.body), 'fingerprint matches';
  assert length(r.fingerprint) = 64, 'sha-256 hex';
end $$;

-- Past or empty calls are refused
select pg_temp.expect_error($$select public.vault_call('x', now() - interval '1 minute')$$, 'bad_time');
select pg_temp.expect_error($$select public.vault_call('   ', now() + interval '1 day')$$, 'bad_body');

-- The app cannot write calls directly
select pg_temp.expect_error($$insert into public.calls (owner_id, body, opens_at, fingerprint) values (auth.uid(), 'sneaky', now() + interval '1 day', 'x')$$, 'permission denied');
select pg_temp.expect_error($$update public.calls set body = 'changed'$$, 'permission denied');
select pg_temp.expect_error($$delete from public.calls$$, 'permission denied');

-- Free limit: 5 locked calls
select public.vault_call('call ' || g, now() + interval '2 days') from generate_series(2, 5) g;
select pg_temp.expect_error($$select public.vault_call('sixth', now() + interval '2 days')$$, 'free_limit');

-- Can't mark before it opens
select pg_temp.expect_error(
  $$select public.mark_call((select id from public.calls where body like 'Tom%'), 'called')$$, 'not_open');
-- Can't share before marking
select pg_temp.expect_error(
  $$select public.mark_shared((select id from public.calls where body like 'Tom%'))$$, 'not_marked');

-- ------------------------------------------------------------- Somebody else
select set_config('request.jwt.claim.sub', '22222222-2222-2222-2222-222222222222', false);
do $$ begin
  assert (select count(*) from public.calls) = 0, 'another person sees none of Becky''s calls';
end $$;
select pg_temp.expect_error(
  $$select public.mark_call((select id from public.calls limit 1), 'called')$$, 'not_found');

-- Signed out sees nothing and can't vault
reset role;
set role anon;
select pg_temp.expect_error($$select * from public.calls$$, 'permission denied');
select pg_temp.expect_error($$select public.vault_call('anon', now() + interval '1 day')$$, 'permission denied');

-- ------------------------------------------------- Even an admin can't edit
reset role;
set role service_role;
select pg_temp.expect_error($$update public.calls set body = 'rewritten' where body like 'Tom%'$$, 'sealed_call');
select pg_temp.expect_error($$update public.calls set opens_at = now() where body like 'Tom%'$$, 'sealed_call');
select pg_temp.expect_error($$update public.calls set mark = 'called', marked_at = now() where body like 'Tom%'$$, 'not_open');

-- Let one call open (test only: shift both times back, bypassing the guard)
reset role;
alter table public.calls disable trigger calls_guard;
update public.calls set sealed_at = sealed_at - interval '3 days', opens_at = now() - interval '1 second' where body like 'Tom%';
alter table public.calls enable trigger calls_guard;

-- ----------------------------------------------------------- Becky again
set role authenticated;
select set_config('request.jwt.claim.sub', '11111111-1111-1111-1111-111111111111', false);

-- A slot freed up when it opened
select public.vault_call('fifth locked', now() + interval '2 days');
select pg_temp.expect_error($$select public.vault_call('too many', now() + interval '2 days')$$, 'free_limit');

-- Mark once, then share
do $$
declare r public.calls;
begin
  r := public.mark_call((select id from public.calls where body like 'Tom%'), 'called');
  assert r.mark = 'called' and r.marked_at is not null, 'marked';
  r := public.mark_shared(r.id);
  assert r.shared_at is not null, 'shared';
end $$;
select pg_temp.expect_error(
  $$select public.mark_call((select id from public.calls where body like 'Tom%'), 'missed')$$, 'already_marked');
select pg_temp.expect_error($$select public.mark_call(gen_random_uuid(), 'maybe')$$, 'bad_mark');

-- A lifetime plan lifts the limit
reset role;
insert into public.entitlements (user_id, plan) values ('11111111-1111-1111-1111-111111111111', 'lifetime');
set role authenticated;
select set_config('request.jwt.claim.sub', '11111111-1111-1111-1111-111111111111', false);
select public.vault_call('unlimited now', now() + interval '2 days');
select pg_temp.expect_error($$update public.entitlements set plan = 'lifetime'$$, 'permission denied');

reset role;
select 'ALL VAULT RULE TESTS PASSED' as result;
