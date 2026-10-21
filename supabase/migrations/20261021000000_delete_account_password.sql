-- Deleting a login now needs its password, checked here rather than only in the
-- app: a phone left unlocked at the intake desk must not be one tap from
-- taking a shelter off the map. Safe to run twice.

drop function if exists delete_my_account();

create or replace function delete_my_account(p_password text)
returns void language plpgsql security definer set search_path = public, extensions as $$
declare
  v_uid uuid := auth.uid();
begin
  if v_uid is null then
    raise exception 'Sign in first.' using errcode = '42501';
  end if;
  if not exists (
    select 1 from auth.users u
    where u.id = v_uid
      and u.encrypted_password is not null
      and u.encrypted_password = crypt(coalesce(p_password, ''), u.encrypted_password)
  ) then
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
