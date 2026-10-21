-- Staff can delete their own login from inside the app (App Store 5.1.1(v)).
-- It needs the password, checked here rather than only in the app: a phone left
-- unlocked at the intake desk must not be one tap from taking a shelter off the
-- map. A login deleted this way takes its shelter off the map when nobody else
-- can manage it — an unmanaged listing would keep promising beds.
-- Safe to run twice. The drop removes a password-less version that only ever
-- existed on development databases.

drop function if exists delete_my_account();

create or replace function delete_my_account(p_password text)
returns void language plpgsql security definer set search_path = public, extensions as $$
declare
  v_uid uuid := auth.uid();
begin
  if v_uid is null then
    raise exception 'Sign in first.' using errcode = '42501';
  end if;
  -- The person who approves shelters stays: losing the last one strands every
  -- sign-up waiting for review. That is a change made by hand, not from a phone.
  if exists (select 1 from platform_admins where user_id = v_uid) then
    raise exception 'Platform admins can''t delete their login from the app.' using errcode = '42501';
  end if;
  -- An empty hash (no password ever set) would make crypt() fail with
  -- "invalid salt"; treat it as a wrong password instead.
  if not exists (
    select 1 from auth.users u
    where u.id = v_uid
      and coalesce(u.encrypted_password, '') <> ''
      and u.encrypted_password = crypt(coalesce(p_password, ''), u.encrypted_password)
  ) then
    -- ponytail: a 1s pause slows guessing from a stolen session; a per-user
    -- attempt counter if anyone ever scripts it.
    perform pg_sleep(1);
    raise exception 'That password is not right.' using errcode = '28P01';
  end if;
  update shelters s set is_active = false
   where s.id in (select shelter_id from shelter_admins where user_id = v_uid)
     and not exists (
       select 1 from shelter_admins o where o.shelter_id = s.id and o.user_id <> v_uid
     );
  delete from auth.users where id = v_uid;
end $$;

revoke execute on function delete_my_account(text) from public, anon;
grant execute on function delete_my_account(text) to authenticated;
