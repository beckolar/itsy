-- ITSY core vault.
--
-- The rules that make a receipt trustworthy live here, on the server, so
-- they hold even if someone edits the app or changes their phone's clock:
--   * A call is sealed with the server's time, never the phone's.
--   * Each call gets a SHA-256 fingerprint of its owner, words and times.
--   * Nobody can edit a sealed call's words or times. Not the app, not the
--     owner, not even an admin with the service key (a trigger blocks it).
--   * Only the owner can read their own calls. Friends will only ever see
--     counts and results (added in phase 3).
--   * A call can be marked Called it / Missed once, and only after it opens.
--   * Free accounts can hold 5 locked calls at a time.

create extension if not exists pgcrypto with schema extensions;

-- ---------------------------------------------------------------- profiles

create table public.profiles (
  id uuid primary key references auth.users (id) on delete cascade,
  handle text not null unique check (handle ~ '^[a-z0-9_]{3,20}$'),
  display_name text not null check (char_length(btrim(display_name)) between 1 and 40),
  is_public boolean not null default false,
  created_at timestamptz not null default now()
);

alter table public.profiles enable row level security;

create policy "Read own profile" on public.profiles
  for select to authenticated using (id = (select auth.uid()));
create policy "Create own profile" on public.profiles
  for insert to authenticated with check (id = (select auth.uid()));
create policy "Update own profile" on public.profiles
  for update to authenticated using (id = (select auth.uid())) with check (id = (select auth.uid()));

-- ------------------------------------------------------------ entitlements
-- Written only by the server (the payments webhook in phase 5).

create table public.entitlements (
  user_id uuid primary key references auth.users (id) on delete cascade,
  plan text not null default 'free' check (plan in ('free', 'lifetime', 'monthly')),
  active_until timestamptz,
  updated_at timestamptz not null default now()
);

alter table public.entitlements enable row level security;

create policy "Read own entitlement" on public.entitlements
  for select to authenticated using (user_id = (select auth.uid()));

-- ------------------------------------------------------------------- calls

create table public.calls (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null references auth.users (id) on delete cascade,
  body text not null check (char_length(btrim(body)) between 1 and 280),
  sealed_at timestamptz not null default now(),
  opens_at timestamptz not null,
  fingerprint text not null,
  notify_friends boolean not null default false,
  opened_early text check (opened_early in ('visible', 'secret')),
  opened_early_at timestamptz,
  mark text check (mark in ('called', 'missed')),
  marked_at timestamptz,
  shared_at timestamptz,
  constraint opens_after_sealing check (opens_at > sealed_at),
  constraint mark_has_time check ((mark is null) = (marked_at is null))
);

create index calls_owner_opens_idx on public.calls (owner_id, opens_at);

alter table public.calls enable row level security;

create policy "Owner reads own calls" on public.calls
  for select to authenticated using (owner_id = (select auth.uid()));

-- No insert, update or delete policies: the app can only change calls
-- through the functions below.
revoke all on public.calls from anon, authenticated;
grant select on public.calls to authenticated;
revoke all on public.entitlements from anon, authenticated;
grant select on public.entitlements to authenticated;
revoke all on public.profiles from anon;

-- The seal. Runs for every update, whoever makes it.
create function public.calls_guard() returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if new.owner_id is distinct from old.owner_id
     or new.body is distinct from old.body
     or new.sealed_at is distinct from old.sealed_at
     or new.opens_at is distinct from old.opens_at
     or new.fingerprint is distinct from old.fingerprint
     or new.notify_friends is distinct from old.notify_friends then
    raise exception 'sealed_call: a sealed call cannot be changed' using errcode = 'P0001';
  end if;

  if old.opened_early is not null and new.opened_early is distinct from old.opened_early then
    raise exception 'sealed_call: early opening cannot be changed' using errcode = 'P0001';
  end if;

  if old.mark is not null and (new.mark is distinct from old.mark or new.marked_at is distinct from old.marked_at) then
    raise exception 'already_marked: this call has already been marked' using errcode = 'P0001';
  end if;

  if old.mark is null and new.mark is not null
     and now() < old.opens_at and new.opened_early is null then
    raise exception 'not_open: this call has not opened yet' using errcode = 'P0001';
  end if;

  if new.shared_at is not null and new.mark is null then
    raise exception 'not_marked: mark a call before sharing it' using errcode = 'P0001';
  end if;

  return new;
end;
$$;

create trigger calls_guard
  before update on public.calls
  for each row execute function public.calls_guard();

-- ----------------------------------------------------------- the functions

create function public.has_unlimited_calls(p_user uuid) returns boolean
language sql stable
security definer
set search_path = ''
as $$
  select exists (
    select 1 from public.entitlements e
    where e.user_id = p_user
      and (e.plan = 'lifetime' or (e.plan = 'monthly' and e.active_until > now()))
  );
$$;

-- The fingerprint text is public and versioned so anyone can re-check a
-- receipt later: itsy-v1|<owner id>|<sealed ms>|<opens ms>|<words>
create function public.call_fingerprint(p_owner uuid, p_sealed timestamptz, p_opens timestamptz, p_body text)
returns text
language sql immutable
set search_path = ''
as $$
  select encode(
    extensions.digest(
      'itsy-v1|' || p_owner::text
        || '|' || (floor(extract(epoch from p_sealed) * 1000))::bigint::text
        || '|' || (floor(extract(epoch from p_opens) * 1000))::bigint::text
        || '|' || p_body,
      'sha256'),
    'hex');
$$;

create function public.vault_call(p_body text, p_opens_at timestamptz, p_notify_friends boolean default false)
returns public.calls
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_user uuid := auth.uid();
  v_now timestamptz := date_trunc('milliseconds', clock_timestamp());
  v_opens timestamptz := date_trunc('milliseconds', p_opens_at);
  v_body text := btrim(p_body);
  v_locked int;
  v_row public.calls;
begin
  if v_user is null then
    raise exception 'not_signed_in: sign in to vault a call' using errcode = 'P0001';
  end if;
  if v_body is null or char_length(v_body) = 0 or char_length(v_body) > 280 then
    raise exception 'bad_body: a call must be 1 to 280 characters' using errcode = 'P0001';
  end if;
  if v_opens is null or v_opens <= v_now then
    raise exception 'bad_time: pick a time in the future' using errcode = 'P0001';
  end if;

  -- Serialise vaulting per person so two quick taps can't beat the limit.
  perform pg_advisory_xact_lock(hashtextextended(v_user::text, 0));

  select count(*) into v_locked
  from public.calls c
  where c.owner_id = v_user and c.opens_at > v_now and c.opened_early is null;

  if v_locked >= 5 and not public.has_unlimited_calls(v_user) then
    raise exception 'free_limit: free accounts can hold 5 locked calls' using errcode = 'P0001';
  end if;

  insert into public.calls (owner_id, body, sealed_at, opens_at, fingerprint, notify_friends)
  values (v_user, v_body, v_now, v_opens,
          public.call_fingerprint(v_user, v_now, v_opens, v_body),
          coalesce(p_notify_friends, false))
  returning * into v_row;

  return v_row;
end;
$$;

create function public.mark_call(p_call uuid, p_mark text)
returns public.calls
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_row public.calls;
begin
  if p_mark not in ('called', 'missed') then
    raise exception 'bad_mark: mark must be called or missed' using errcode = 'P0001';
  end if;

  update public.calls
     set mark = p_mark, marked_at = now()
   where id = p_call and owner_id = auth.uid()
  returning * into v_row;

  if v_row.id is null then
    raise exception 'not_found: call not found' using errcode = 'P0001';
  end if;
  return v_row;
end;
$$;

create function public.mark_shared(p_call uuid)
returns public.calls
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_row public.calls;
begin
  update public.calls
     set shared_at = coalesce(shared_at, now())
   where id = p_call and owner_id = auth.uid()
  returning * into v_row;

  if v_row.id is null then
    raise exception 'not_found: call not found' using errcode = 'P0001';
  end if;
  return v_row;
end;
$$;

-- Lets the app line its countdowns up with the server's clock.
create function public.server_time() returns timestamptz
language sql stable
set search_path = ''
as $$ select now(); $$;

revoke execute on all functions in schema public from public, anon;
grant execute on function public.vault_call(text, timestamptz, boolean) to authenticated;
grant execute on function public.mark_call(uuid, text) to authenticated;
grant execute on function public.mark_shared(uuid) to authenticated;
grant execute on function public.server_time() to authenticated;
grant execute on function public.call_fingerprint(uuid, timestamptz, timestamptz, text) to authenticated;
