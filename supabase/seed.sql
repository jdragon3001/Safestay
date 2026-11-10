-- Demo data: real Bloomington, IN shelters and addresses.
-- Bed counts are sample values chosen to show every availability state.

-- short_name is what goes in a text message: plain ASCII, 18 characters at most.
insert into shelters (id, name, address, lat, lng, phone, checkin_time, notes, short_name) values
  ('11111111-1111-1111-1111-111111111111', 'Riverside Center for Men (demo)',
   '101 Demo St, Bloomington, IN', 39.1682098, -86.5563362, '555-0101', '4:30 PM',
   'Dinner served at 6 PM. Showers and laundry on site.', 'Riverside'),
  ('22222222-2222-2222-2222-222222222222', 'Family Haven (demo)',
   '202 Demo St, Bloomington, IN', 39.1593384, -86.5402826, '555-0102', '5:00 PM',
   'Private rooms for households with children.', 'Family Haven'),
  ('33333333-3333-3333-3333-333333333333', 'Maple Street Shelter (demo)',
   '303 Demo St, Bloomington, IN', 39.1689148, -86.5404898, '555-0103', '6:00 PM',
   'Adults. Evening meal included.', 'Maple Street'),
  ('44444444-4444-4444-4444-444444444444', 'Anchor House (demo)',
   '404 Demo St, Bloomington, IN', 39.1611929, -86.5354666, '555-0104', '7:00 PM',
   'Overnight beds plus day services, meals and showers.', 'Anchor House'),
  ('55555555-5555-5555-5555-555555555555', 'Winter Overflow Shelter (demo)',
   '505 Demo St, Bloomington, IN', 39.1569, -86.5352, '211', '8:00 PM',
   'Seasonal overflow. Call 211 to confirm tonight''s site.', 'Winter Shelter');

insert into bed_types (shelter_id, kind, total, occupied) values
  -- Riverside: men only, plenty free.
  ('11111111-1111-1111-1111-111111111111', 'male',   40, 28),
  -- Family Haven: families only, down to the last one.
  ('22222222-2222-2222-2222-222222222222', 'family', 12, 11),
  -- Maple Street: men full, women have room.
  ('33333333-3333-3333-3333-333333333333', 'male',   20, 20),
  ('33333333-3333-3333-3333-333333333333', 'female', 14,  6),
  -- Anchor House: all three, comfortable.
  ('44444444-4444-4444-4444-444444444444', 'male',   24, 10),
  ('44444444-4444-4444-4444-444444444444', 'female', 16,  4),
  ('44444444-4444-4444-4444-444444444444', 'family',  6,  2),
  -- Winter contingency: big overflow room.
  ('55555555-5555-5555-5555-555555555555', 'male',   30, 12),
  ('55555555-5555-5555-5555-555555555555', 'female', 20,  9);

-- Admin logins. Password for all: demo1234
do $$
declare
  v_user uuid;
  s record;
  n int := 0;
begin
  for s in select id, name from shelters order by name loop
    n := n + 1;
    v_user := gen_random_uuid();
    -- GoTrue reads these token columns as NOT NULL text; leaving them NULL
    -- makes every sign-in fail with "Database error querying schema".
    insert into auth.users (
      id, instance_id, aud, role, email, encrypted_password,
      email_confirmed_at, raw_app_meta_data, raw_user_meta_data,
      created_at, updated_at,
      confirmation_token, recovery_token, email_change, email_change_token_new,
      email_change_token_current, phone_change, phone_change_token, reauthentication_token
    ) values (
      v_user, '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated',
      'shelter' || n || '@safestay.demo', crypt('demo1234', gen_salt('bf')),
      now(), '{"provider":"email","providers":["email"]}'::jsonb,
      jsonb_build_object('shelter_name', s.name), now(), now(),
      '', '', '', '', '', '', '', ''
    );
    insert into auth.identities (
      id, user_id, provider_id, provider, identity_data, created_at, updated_at
    ) values (
      gen_random_uuid(), v_user, v_user::text, 'email',
      jsonb_build_object('sub', v_user::text, 'email', 'shelter' || n || '@safestay.demo',
                         'email_verified', true),
      now(), now()
    );
    insert into shelter_admins (shelter_id, user_id) values (s.id, v_user);
  end loop;
end $$;
