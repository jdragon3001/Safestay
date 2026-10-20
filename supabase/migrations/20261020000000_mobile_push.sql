-- The phone app. Two things the website never needed:
--   1. staff get a push notification the moment a bed is held at their shelter,
--   2. staff can delete their own login from inside the app (App Store 5.1.1(v)).
-- Safe to run twice.

create extension if not exists pg_net with schema extensions;

-- One row per phone. The token is the key, so a shared phone that changes hands
-- moves to its new owner instead of keeping the old one's guests.
create table if not exists push_tokens (
  token      text primary key,
  user_id    uuid not null references auth.users(id) on delete cascade,
  updated_at timestamptz not null default now()
);
-- No policies on purpose: only the definer functions below touch it.
alter table push_tokens enable row level security;

create or replace function register_push_token(p_token text)
returns void language plpgsql security definer set search_path = public as $$
begin
  if auth.uid() is null then
    raise exception 'Sign in first.' using errcode = '42501';
  end if;
  if p_token !~ '^Expo(nent)?PushToken\[[A-Za-z0-9_-]{8,200}\]$' then
    raise exception 'invalid push token' using errcode = '22023';
  end if;
  insert into push_tokens (token, user_id) values (p_token, auth.uid())
  on conflict (token) do update set user_id = excluded.user_id, updated_at = now();
end $$;

create or replace function unregister_push_token(p_token text)
returns void language sql security definer set search_path = public as $$
  delete from push_tokens where token = p_token and user_id = auth.uid();
$$;

revoke execute on function register_push_token, unregister_push_token from public, anon;
grant execute on function register_push_token, unregister_push_token to authenticated;

-- Sent from the database itself, so a hold made on the website and one made in
-- the app both notify, and there is no server or webhook to keep running.
create or replace function notify_staff_of_hold()
returns trigger language plpgsql security definer set search_path = public as $$
declare
  v_msgs jsonb;
begin
  -- ponytail: one request per hold; Expo takes up to 100 messages a request,
  -- far more phones than any shelter has staff.
  select jsonb_agg(jsonb_build_object(
    'to', t.token,
    'title', 'Bed reserved',
    'body', new.guest_name || ' · ' ||
            case new.kind when 'male' then 'Men''s bed' when 'female' then 'Women''s bed' else 'Family room' end ||
            ' · arriving within 30 min',
    'sound', 'default',
    'priority', 'high',
    'channelId', 'holds',
    'data', jsonb_build_object('reservation', new.id)
  ))
  into v_msgs
  from push_tokens t
  join shelter_admins a on a.user_id = t.user_id
  where a.shelter_id = new.shelter_id;

  if v_msgs is not null then
    perform net.http_post(
      url := 'https://exp.host/--/api/v2/push/send',
      body := v_msgs,
      headers := '{"Content-Type": "application/json"}'::jsonb
    );
  end if;
  return new;
exception when others then
  -- A notification is a courtesy; the hold is the promise. Never lose the hold.
  return new;
end $$;

drop trigger if exists reservations_notify_staff on reservations;
create trigger reservations_notify_staff
  after insert on reservations
  for each row execute function notify_staff_of_hold();

-- A login deleted from the app takes its shelter off the map when nobody else
-- can manage it — an unmanaged listing would keep promising beds.
create or replace function delete_my_account()
returns void language plpgsql security definer set search_path = public as $$
declare
  v_uid uuid := auth.uid();
begin
  if v_uid is null then
    raise exception 'Sign in first.' using errcode = '42501';
  end if;
  update shelters s set is_active = false
   where s.id in (select shelter_id from shelter_admins where user_id = v_uid)
     and not exists (
       select 1 from shelter_admins o where o.shelter_id = s.id and o.user_id <> v_uid
     );
  delete from auth.users where id = v_uid;
end $$;

revoke execute on function delete_my_account from public, anon;
grant execute on function delete_my_account to authenticated;
