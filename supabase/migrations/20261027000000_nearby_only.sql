-- Seekers see and hold only shelters within 10 miles of where they are, so
-- nobody far away can browse or block a town's beds. The location comes from
-- the phone and can be faked; this stops casual and scripted abuse, not a
-- determined spoofer.

create function miles_between(lat1 float8, lng1 float8, lat2 float8, lng2 float8)
returns float8 language sql immutable as $$
  select 3958.8 * 2 * asin(sqrt(
    sin(radians(lat2 - lat1) / 2) ^ 2
    + cos(radians(lat1)) * cos(radians(lat2)) * sin(radians(lng2 - lng1) / 2) ^ 2
  ))
$$;

-- Same view, plus is_demo. A name is the marker so seeds need nothing extra;
-- a real shelter renaming itself "(demo)" only hides itself from seekers.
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
  s.accepting,
  s.name like '%(demo)' as is_demo
from shelters s
join bed_types b on b.shelter_id = s.id
where s.is_active and s.approved and b.total > 0;

-- The whole list is no longer readable; only what is near you is.
revoke select on public_shelters from anon, authenticated;

-- Real seekers never see demo shelters. Test mode (a password in the app, so
-- not a secret) shows only demo shelters, from anywhere: it can reach nothing real.
create function nearby_shelters(p_kind bed_kind, p_lat float8, p_lng float8, p_test boolean default false)
returns setof public_shelters
language sql stable security definer set search_path = public as $$
  select * from public_shelters
  where kind = p_kind
    and case when p_test then is_demo
             else not is_demo and miles_between(p_lat, p_lng, lat, lng) <= 10 end
$$;

drop function reserve_bed(uuid, bed_kind, text, text);

create function reserve_bed(p_shelter uuid, p_kind bed_kind, p_device text, p_name text, p_lat float8, p_lng float8)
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

  -- A missing location fails this too: the distance comes out null.
  if not exists (
    select 1 from shelters s
    where s.id = p_shelter
      and (s.name like '%(demo)' or miles_between(p_lat, p_lng, s.lat, s.lng) <= 10)
  ) then
    raise exception 'You can only hold a bed within 10 miles of where you are.' using errcode = 'P0003';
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

grant execute on function nearby_shelters, reserve_bed to anon, authenticated;
