-- Shelters can now sign themselves up, so three things have to be true that
-- were not needed while every shelter was entered by hand:
--   1. a new listing is invisible until the platform admin approves it,
--   2. a shelter cannot approve itself,
--   3. staff can stop intake with one switch instead of zeroing every bed count.

-- Safe to run twice. `approved` is added with default true so the shelters that
-- already exist (all entered by hand) stay visible, then the default flips so
-- every later sign-up starts hidden. There is deliberately no
-- `update shelters set approved = true`: on a second run that would approve
-- every shelter still waiting for review.
alter table shelters add column if not exists approved  boolean not null default true;
alter table shelters alter column approved set default false;
alter table shelters add column if not exists accepting boolean not null default true;

-- `admin_edits_shelter` lets staff update their own row, and until now that
-- meant every column. Narrow it, or a new shelter could set approved = true
-- (or move its pin after being approved).
revoke update on shelters from authenticated;
grant update (accepting, phone, checkin_time, notes) on shelters to authenticated;

-- Those three are shown to the public and staff can now write them directly,
-- so the length limits cannot live only inside register_shelter.
alter table shelters drop constraint if exists shelters_public_text_lengths;
alter table shelters add constraint shelters_public_text_lengths check (
  length(coalesce(phone, '')) <= 30
  and length(coalesce(checkin_time, '')) <= 30
  and length(coalesce(notes, '')) <= 300
);

-- ---- platform admin: the person who approves listings ----

create table if not exists platform_admins (
  user_id uuid primary key references auth.users(id) on delete cascade
);
-- No policies on purpose: only the definer functions below ever read it.
alter table platform_admins enable row level security;

create or replace function is_platform_admin() returns boolean
  language sql stable security definer set search_path = public as $$
  select exists (select 1 from platform_admins where user_id = auth.uid())
$$;

create or replace function platform_shelters()
returns table (
  id uuid, name text, address text, lat double precision, lng double precision,
  phone text, approved boolean, accepting boolean, created_at timestamptz,
  contact_email text, beds int
)
language sql stable security definer set search_path = public as $$
  select s.id, s.name, s.address, s.lat, s.lng, s.phone, s.approved, s.accepting, s.created_at,
         (select u.email::text from shelter_admins a
            join auth.users u on u.id = a.user_id
           where a.shelter_id = s.id order by u.created_at limit 1),
         coalesce((select sum(b.total) from bed_types b where b.shelter_id = s.id), 0)::int
  from shelters s
  where is_platform_admin()
  order by s.approved, s.created_at desc
$$;

create or replace function set_shelter_approved(p_shelter uuid, p_approved boolean)
returns void language plpgsql security definer set search_path = public as $$
begin
  if not is_platform_admin() then
    raise exception 'not allowed' using errcode = '42501';
  end if;
  update shelters set approved = p_approved where id = p_shelter;
end $$;

-- ---- self-serve sign-up: one shelter per account, created unapproved ----

create or replace function register_shelter(
  p_name text, p_address text, p_lat double precision, p_lng double precision,
  p_phone text, p_checkin text, p_notes text,
  p_male int, p_female int, p_family int
)
returns uuid language plpgsql security definer set search_path = public as $$
declare
  v_id uuid;
  v_name text := btrim(coalesce(p_name, ''));
  v_address text := btrim(coalesce(p_address, ''));
  v_male int := coalesce(p_male, 0);
  v_female int := coalesce(p_female, 0);
  v_family int := coalesce(p_family, 0);
begin
  if auth.uid() is null then
    raise exception 'Sign in first.' using errcode = '42501';
  end if;
  if exists (select 1 from shelter_admins where user_id = auth.uid()) then
    raise exception 'This account already has a shelter.' using errcode = 'P0001';
  end if;
  if length(v_name) not between 2 and 80 then
    raise exception 'Please enter the shelter''s name.' using errcode = '22023';
  end if;
  if length(v_address) not between 5 and 200 then
    raise exception 'Please enter the full street address.' using errcode = '22023';
  end if;
  if length(regexp_replace(coalesce(p_phone, ''), '\D', '', 'g')) < 7 then
    raise exception 'Please enter the shelter''s phone number.' using errcode = '22023';
  end if;
  if p_lat is null or p_lng is null
     or p_lat not between -90 and 90 or p_lng not between -180 and 180 then
    raise exception 'We could not place that address on the map.' using errcode = '22023';
  end if;
  if least(v_male, v_female, v_family) < 0 or greatest(v_male, v_female, v_family) > 2000 then
    raise exception 'Bed counts must be between 0 and 2000.' using errcode = '22023';
  end if;
  if v_male + v_female + v_family = 0 then
    raise exception 'Enter how many beds you have.' using errcode = '22023';
  end if;

  insert into shelters (name, address, lat, lng, phone, checkin_time, notes)
  values (
    v_name, v_address, p_lat, p_lng,
    nullif(left(btrim(coalesce(p_phone, '')), 30), ''),
    nullif(left(btrim(coalesce(p_checkin, '')), 30), ''),
    nullif(left(btrim(coalesce(p_notes, '')), 300), '')
  )
  returning id into v_id;

  insert into shelter_admins (shelter_id, user_id) values (v_id, auth.uid());

  insert into bed_types (shelter_id, kind, total)
  select v_id, t.kind, t.n
  from (values ('male'::bed_kind, v_male), ('female', v_female), ('family', v_family)) as t(kind, n)
  where t.n > 0;

  return v_id;
end $$;

revoke execute on function register_shelter, platform_shelters, set_shelter_approved, is_platform_admin
  from public, anon;
grant execute on function register_shelter, platform_shelters, set_shelter_approved, is_platform_admin
  to authenticated;

-- ---- the public surface: approved only, and a closed shelter shows no beds ----

create or replace view public_shelters
  with (security_invoker = off) as
select
  s.id, s.name, s.address, s.lat, s.lng, s.phone, s.checkin_time, s.notes,
  b.kind,
  b.total,
  case when s.accepting then
    greatest(
      b.total - b.occupied - (
        select count(*) from reservations r
        where r.shelter_id = s.id and r.kind = b.kind
          and r.status = 'held' and r.expires_at > now()
      ), 0
    )::int
  else 0 end as available,
  s.accepting
from shelters s
join bed_types b on b.shelter_id = s.id
where s.is_active and s.approved and b.total > 0;

-- Same function as before, plus the one new refusal: the view hiding a shelter
-- is not enough, because this can be called with any shelter id.
create or replace function reserve_bed(p_shelter uuid, p_kind bed_kind, p_device text, p_name text)
returns table (id uuid, guest_name text, expires_at timestamptz)
language plpgsql security definer set search_path = public as $$
declare
  v_available int;
  v_name text := btrim(coalesce(p_name, ''));
begin
  if length(coalesce(p_device, '')) < 8 then
    raise exception 'invalid device' using errcode = '22023';
  end if;
  if length(v_name) < 1 then
    raise exception 'Please give a first name so staff can find your bed.' using errcode = '22023';
  end if;
  v_name := left(v_name, 40);

  if not exists (
    select 1 from shelters s
    where s.id = p_shelter and s.is_active and s.approved and s.accepting
  ) then
    raise exception 'That shelter is not taking people right now.' using errcode = 'P0003';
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

  return query
  insert into reservations (shelter_id, kind, guest_name, device_id, expires_at)
  values (p_shelter, p_kind, v_name, p_device, now() + interval '30 minutes')
  returning reservations.id, reservations.guest_name, reservations.expires_at;
end $$;
