-- The person who held a bed gets the last word on whether it was really there.
-- "Got my bed" / "No bed for me" is recorded on the hold itself, so the
-- platform admin can see which shelters turn people away. Safe to run twice.

alter table reservations
  add column if not exists seeker_report text check (seeker_report in ('got_bed', 'no_bed')),
  add column if not exists seeker_reported_at timestamptz;

-- Staff only ever change a hold through mark_arrived / mark_no_show. Their
-- direct UPDATE right has to go, or a shelter could erase the reports about it.
revoke update on reservations from authenticated;

-- Identity is the same as for cancelling: the hold's id plus the device that
-- made it. One answer per hold, and only for a day-old-or-newer hold.
create or replace function report_outcome(p_id uuid, p_device text, p_got_bed boolean)
returns void language plpgsql security definer set search_path = public as $$
begin
  update reservations
     set seeker_report = case when p_got_bed then 'got_bed' else 'no_bed' end,
         seeker_reported_at = now(),
         -- Turned away: end the hold so they can hold a bed somewhere else now.
         status = case when status = 'held' and not p_got_bed
                       then 'expired'::reservation_status else status end
   where id = p_id and device_id = p_device
     and seeker_report is null
     and status <> 'cancelled'
     and expires_at > now() - interval '12 hours';
end $$;

grant execute on function report_outcome to anon, authenticated;

-- What the platform admin reads: every "no bed" report from the last 90 days,
-- beside what the shelter's own staff recorded for that same hold.
create or replace function platform_no_bed_reports()
returns table (
  shelter_id uuid, guest_name text, kind bed_kind,
  reported_at timestamptz, staff_status reservation_status
)
language sql stable security definer set search_path = public as $$
  select r.shelter_id, r.guest_name, r.kind, r.seeker_reported_at, r.status
  from reservations r
  where is_platform_admin()
    and r.seeker_report = 'no_bed'
    and r.seeker_reported_at > now() - interval '90 days'
  order by r.seeker_reported_at desc
$$;

revoke execute on function platform_no_bed_reports from public, anon;
grant execute on function platform_no_bed_reports to authenticated;
