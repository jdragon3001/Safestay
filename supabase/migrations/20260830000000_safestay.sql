-- SafeStay core schema.

create type bed_kind as enum ('male', 'female', 'family');
create type reservation_status as enum ('held', 'arrived', 'cancelled', 'expired');

create table shelters (
  id           uuid primary key default gen_random_uuid(),
  name         text not null,
  address      text not null,
  lat          double precision not null,
  lng          double precision not null,
  phone        text,
  checkin_time text,
  notes        text,
  is_active    boolean not null default true,
  created_at   timestamptz not null default now()
);

create table shelter_admins (
  shelter_id uuid not null references shelters(id) on delete cascade,
  user_id    uuid not null references auth.users(id) on delete cascade,
  primary key (shelter_id, user_id)
);

create table bed_types (
  shelter_id uuid not null references shelters(id) on delete cascade,
  kind       bed_kind not null,
  total      integer not null default 0 check (total >= 0),
  occupied   integer not null default 0 check (occupied >= 0),
  primary key (shelter_id, kind),
  constraint occupied_within_total check (occupied <= total)
);

create table reservations (
  id         uuid primary key default gen_random_uuid(),
  shelter_id uuid not null references shelters(id) on delete cascade,
  kind       bed_kind not null,
  code       text not null,
  device_id  text not null,
  status     reservation_status not null default 'held',
  expires_at timestamptz not null,
  created_at timestamptz not null default now()
);

create index reservations_shelter_active on reservations (shelter_id, kind) where status = 'held';
create index reservations_device on reservations (device_id);

-- The one public read surface. Anon never touches a base table.
-- A hold only counts while it is 'held' and unexpired; nothing sweeps the
-- table, an abandoned hold simply stops being counted.
create view public_shelters
  with (security_invoker = off) as
select
  s.id, s.name, s.address, s.lat, s.lng, s.phone, s.checkin_time, s.notes,
  b.kind,
  b.total,
  greatest(
    b.total - b.occupied - (
      select count(*) from reservations r
      where r.shelter_id = s.id and r.kind = b.kind
        and r.status = 'held' and r.expires_at > now()
    ), 0
  )::int as available
from shelters s
join bed_types b on b.shelter_id = s.id
where s.is_active;

grant select on public_shelters to anon, authenticated;

-- Hold a bed. All the invariants live here, not in the client:
-- one active hold per device, and never below zero available.
create or replace function reserve_bed(p_shelter uuid, p_kind bed_kind, p_device text)
returns table (id uuid, code text, expires_at timestamptz)
language plpgsql security definer set search_path = public as $$
declare
  v_available int;
  v_code text;
begin
  if length(coalesce(p_device, '')) < 8 then
    raise exception 'invalid device' using errcode = '22023';
  end if;

  if exists (
    select 1 from reservations r
    where r.device_id = p_device and r.status = 'held' and r.expires_at > now()
  ) then
    raise exception 'You already have a bed on hold.' using errcode = 'P0001';
  end if;

  -- Lock the row so two people cannot take the last bed.
  select b.total - b.occupied - (
    select count(*) from reservations r
    where r.shelter_id = b.shelter_id and r.kind = b.kind
      and r.status = 'held' and r.expires_at > now()
  )
  into v_available
  from bed_types b
  where b.shelter_id = p_shelter and b.kind = p_kind
  for update;

  if v_available is null then
    raise exception 'That shelter does not offer this bed type.' using errcode = 'P0002';
  end if;
  if v_available < 1 then
    raise exception 'That bed was just taken.' using errcode = 'P0003';
  end if;

  -- 4 chars, no vowels or lookalikes (0/O, 1/I) so it is safe to read aloud.
  select string_agg(substr('23456789BCDFGHJKLMNPQRSTVWXZ', (random() * 27)::int + 1, 1), '')
    into v_code from generate_series(1, 4);

  return query
  insert into reservations (shelter_id, kind, code, device_id, expires_at)
  values (p_shelter, p_kind, v_code, p_device, now() + interval '30 minutes')
  returning reservations.id, reservations.code, reservations.expires_at;
end $$;

create or replace function cancel_reservation(p_id uuid, p_device text)
returns void language plpgsql security definer set search_path = public as $$
begin
  update reservations set status = 'cancelled'
  where id = p_id and device_id = p_device and status = 'held';
end $$;

-- Lets a returning device re-hydrate its hold without exposing the table.
create or replace function get_reservation(p_id uuid, p_device text)
returns table (
  id uuid, code text, expires_at timestamptz, status reservation_status,
  kind bed_kind, shelter_name text, shelter_address text, shelter_phone text,
  lat double precision, lng double precision
)
language sql security definer set search_path = public as $$
  select r.id, r.code, r.expires_at, r.status, r.kind,
         s.name, s.address, s.phone, s.lat, s.lng
  from reservations r join shelters s on s.id = r.shelter_id
  where r.id = p_id and r.device_id = p_device;
$$;

grant execute on function reserve_bed, cancel_reservation, get_reservation to anon, authenticated;

-- ---- RLS: base tables are admin-only. ----

alter table shelters       enable row level security;
alter table shelter_admins enable row level security;
alter table bed_types      enable row level security;
alter table reservations   enable row level security;

create or replace function admins_shelter(p_shelter uuid) returns boolean
  language sql stable security definer set search_path = public as $$
  select exists (
    select 1 from shelter_admins a
    where a.shelter_id = p_shelter and a.user_id = auth.uid()
  )
$$;

create policy admin_reads_shelter on shelters
  for select to authenticated using (admins_shelter(id));
create policy admin_edits_shelter on shelters
  for update to authenticated using (admins_shelter(id)) with check (admins_shelter(id));

create policy admin_reads_link on shelter_admins
  for select to authenticated using (user_id = auth.uid());

create policy admin_reads_beds on bed_types
  for select to authenticated using (admins_shelter(shelter_id));
create policy admin_writes_beds on bed_types
  for all to authenticated using (admins_shelter(shelter_id)) with check (admins_shelter(shelter_id));

create policy admin_reads_reservations on reservations
  for select to authenticated using (admins_shelter(shelter_id));
create policy admin_updates_reservations on reservations
  for update to authenticated using (admins_shelter(shelter_id)) with check (admins_shelter(shelter_id));

-- Marking a guest arrived consumes the bed: the hold closes and occupied rises.
create or replace function mark_arrived(p_id uuid)
returns void language plpgsql security definer set search_path = public as $$
declare r reservations;
begin
  select * into r from reservations where id = p_id;
  if r is null or not admins_shelter(r.shelter_id) then
    raise exception 'not allowed' using errcode = '42501';
  end if;
  if r.status <> 'held' then return; end if;

  update reservations set status = 'arrived' where id = p_id;
  update bed_types set occupied = least(occupied + 1, total)
   where shelter_id = r.shelter_id and kind = r.kind;
end $$;

-- No-show: close the hold, free the bed immediately.
create or replace function mark_no_show(p_id uuid)
returns void language plpgsql security definer set search_path = public as $$
declare r reservations;
begin
  select * into r from reservations where id = p_id;
  if r is null or not admins_shelter(r.shelter_id) then
    raise exception 'not allowed' using errcode = '42501';
  end if;
  update reservations set status = 'expired' where id = p_id and status = 'held';
end $$;

grant execute on function mark_arrived, mark_no_show to authenticated;

-- Realtime: admins get pushed new holds, seekers get pushed count changes.
alter publication supabase_realtime add table reservations;
alter publication supabase_realtime add table bed_types;
