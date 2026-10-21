-- Local only. A throwaway shelter + login for staff-extras.yaml, which deletes it.
-- psql <local-db-url> -v ON_ERROR_STOP=1 -f mobile/.maestro/setup-disposable-staff.sql
do $$
declare v_user uuid := gen_random_uuid(); v_shelter uuid;
begin
  delete from auth.users where email = 'throwaway@safestay.test';
  delete from shelters where name = 'Throwaway Shelter (test)';
  insert into shelters (name, address, lat, lng, phone, approved)
  values ('Throwaway Shelter (test)', '9 Test St, Bloomington, IN', 39.16, -86.53, '555-0199', true)
  returning id into v_shelter;
  insert into bed_types (shelter_id, kind, total, occupied) values (v_shelter, 'male', 5, 1);
  insert into auth.users (
    id, instance_id, aud, role, email, encrypted_password, email_confirmed_at,
    raw_app_meta_data, raw_user_meta_data, created_at, updated_at,
    confirmation_token, recovery_token, email_change, email_change_token_new,
    email_change_token_current, phone_change, phone_change_token, reauthentication_token
  ) values (
    v_user, '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated',
    'throwaway@safestay.test', crypt('demo1234', gen_salt('bf')), now(),
    '{"provider":"email","providers":["email"]}'::jsonb, '{}'::jsonb, now(), now(),
    '', '', '', '', '', '', '', ''
  );
  insert into auth.identities (id, user_id, provider_id, provider, identity_data, created_at, updated_at)
  values (gen_random_uuid(), v_user, v_user::text, 'email',
          jsonb_build_object('sub', v_user::text, 'email', 'throwaway@safestay.test', 'email_verified', true),
          now(), now());
  insert into shelter_admins values (v_shelter, v_user);
end $$;
