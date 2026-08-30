-- Identify a hold by the guest's first name instead of a generated code.
--
-- The code only ever existed on the seeker's own screen. A dead battery, a
-- closed private tab, or a borrowed phone and the person had no way to claim
-- the bed they were promised — at the exact moment they had least to spare.
-- A first name is carried by the person, not the device, and staff can look it
-- up. Two identifiers would be worse than one, so the code is removed.

alter table reservations add column guest_name text;
update reservations set guest_name = 'Guest' where guest_name is null;
alter table reservations
  alter column guest_name set not null,
  add constraint guest_name_length check (length(btrim(guest_name)) between 1 and 40);
alter table reservations drop column code;

drop function if exists reserve_bed(uuid, bed_kind, text);
drop function if exists get_reservation(uuid, text);

create function reserve_bed(p_shelter uuid, p_kind bed_kind, p_device text, p_name text)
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

create function get_reservation(p_id uuid, p_device text)
returns table (
  id uuid, guest_name text, expires_at timestamptz, status reservation_status,
  kind bed_kind, shelter_name text, shelter_address text, shelter_phone text,
  lat double precision, lng double precision
)
language sql security definer set search_path = public as $$
  select r.id, r.guest_name, r.expires_at, r.status, r.kind,
         s.name, s.address, s.phone, s.lat, s.lng
  from reservations r join shelters s on s.id = r.shelter_id
  where r.id = p_id and r.device_id = p_device;
$$;

grant execute on function reserve_bed, get_reservation to anon, authenticated;
