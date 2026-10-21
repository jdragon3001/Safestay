-- Run: psql <db-url> -v ON_ERROR_STOP=1 -f supabase/tests/push_on_hold.sql
-- Everything happens in one transaction that is rolled back, so pg_net never
-- sends anything (its worker only sees committed requests) and no data stays.
begin;

do $$
declare
  a_shelter uuid; b_shelter uuid;
  a_staff uuid := gen_random_uuid(); b_staff uuid := gen_random_uuid();
  tok_a text := 'ExponentPushToken[aaaaaaaaaaaaaaaaaaaaaa]';
  tok_b text := 'ExponentPushToken[bbbbbbbbbbbbbbbbbbbbbb]';
  before_id bigint; body text; n int;
begin
  insert into auth.users (id, email, aud, role) values
    (a_staff, 'a-' || a_staff || '@test.local', 'authenticated', 'authenticated'),
    (b_staff, 'b-' || b_staff || '@test.local', 'authenticated', 'authenticated');
  update auth.users set encrypted_password = extensions.crypt('test-pass-1', extensions.gen_salt('bf'))
   where id = a_staff;
  insert into shelters (name, address, lat, lng, approved) values ('Test A', '1 A St', 39.1, -86.5, true) returning id into a_shelter;
  insert into shelters (name, address, lat, lng, approved) values ('Test B', '1 B St', 39.2, -86.5, true) returning id into b_shelter;
  insert into shelter_admins values (a_shelter, a_staff), (b_shelter, b_staff);
  insert into bed_types (shelter_id, kind, total) values (a_shelter, 'male', 5), (b_shelter, 'male', 5);

  -- Each staff member registers their phone, as themselves.
  perform set_config('request.jwt.claims', json_build_object('sub', a_staff, 'role', 'authenticated')::text, true);
  perform register_push_token(tok_a);
  perform set_config('request.jwt.claims', json_build_object('sub', b_staff, 'role', 'authenticated')::text, true);
  perform register_push_token(tok_b);

  -- A seeker holds a bed at A.
  perform set_config('request.jwt.claims', '{"role":"anon"}', true);
  select coalesce(max(id), 0) into before_id from net.http_request_queue;
  perform reserve_bed(a_shelter, 'male', 'device-test-0001', 'Marcus');
  select count(*), string_agg(convert_from(q.body, 'utf8'), '') into n, body
    from net.http_request_queue q where q.id > before_id and q.url = 'https://exp.host/--/api/v2/push/send';
  assert n = 1, format('expected 1 push request for the hold, got %s', n);
  assert body like '%' || tok_a || '%', 'shelter A staff phone was not notified';
  assert body like '%Marcus%', 'push does not carry the guest''s first name';
  assert body not like '%' || tok_b || '%', 'shelter B staff phone was notified about shelter A';

  -- A signs out: the next hold sends them nothing.
  perform set_config('request.jwt.claims', json_build_object('sub', a_staff, 'role', 'authenticated')::text, true);
  perform unregister_push_token(tok_a);
  perform set_config('request.jwt.claims', '{"role":"anon"}', true);
  select coalesce(max(id), 0) into before_id from net.http_request_queue;
  perform reserve_bed(a_shelter, 'male', 'device-test-0002', 'Dana');
  select count(*) into n from net.http_request_queue q where q.id > before_id;
  assert n = 0, format('signed-out staff still got %s push request(s)', n);

  -- A's only admin deletes their account: A leaves the public map.
  perform set_config('request.jwt.claims', json_build_object('sub', a_staff, 'role', 'authenticated')::text, true);
  begin
    perform delete_my_account('wrong-password');
    raise exception 'delete_my_account accepted a wrong password';
  exception when sqlstate '28P01' then null;
  end;
  assert exists (select 1 from auth.users where id = a_staff), 'a wrong password still deleted the account';
  -- A platform admin is refused even with the right password.
  insert into platform_admins values (a_staff);
  begin
    perform delete_my_account('test-pass-1');
    raise exception 'a platform admin deleted their own login';
  exception when sqlstate '42501' then null;
  end;
  delete from platform_admins where user_id = a_staff;
  -- B never set a password: refused as wrong, not an "invalid salt" crash.
  perform set_config('request.jwt.claims', json_build_object('sub', b_staff, 'role', 'authenticated')::text, true);
  begin
    perform delete_my_account('anything');
    raise exception 'a login with no password was deleted';
  exception when sqlstate '28P01' then null;
  end;
  perform set_config('request.jwt.claims', json_build_object('sub', a_staff, 'role', 'authenticated')::text, true);
  perform delete_my_account('test-pass-1');
  assert not exists (select 1 from auth.users where id = a_staff), 'auth user was not deleted';
  assert not exists (select 1 from public_shelters where id = a_shelter), 'orphaned shelter A is still on the public map';
  assert exists (select 1 from public_shelters where id = b_shelter), 'shelter B wrongly left the map';

  raise notice 'push_on_hold: all checks passed';
end $$;

rollback;
