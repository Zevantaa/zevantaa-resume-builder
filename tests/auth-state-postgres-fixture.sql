-- Real Supabase keeps auth.users private from the PostgREST service role.
-- Prove the password-state gate works without granting broad Auth-table SELECT.
revoke select on auth.users from service_role;
do $$
begin
  if has_table_privilege('service_role','auth.users','select') then
    raise exception 'service_role unexpectedly has raw Auth-user access';
  end if;
  if has_function_privilege('authenticated',
      'public.client_temporary_password_replaced(uuid)','execute') or
     has_function_privilege('anon',
      'public.client_temporary_password_replaced(uuid)','execute') then
    raise exception 'Browser role can inspect Auth password replacement state';
  end if;
end $$;

set role service_role;
do $$
begin
  if not public.client_temporary_password_replaced('22222222-2222-4222-8222-222222222222') then
    raise exception 'Verified fictional client did not satisfy password replacement gate';
  end if;
  if public.client_temporary_password_replaced('11111111-1111-4111-8111-111111111111') then
    raise exception 'Unknown Auth user was accepted';
  end if;
end $$;
reset role;

update auth.users set raw_app_meta_data='{"must_change_password":true}'::jsonb
where id='22222222-2222-4222-8222-222222222222';
set role service_role;
do $$
begin
  if public.client_temporary_password_replaced('22222222-2222-4222-8222-222222222222') then
    raise exception 'Temporary-password client was accepted';
  end if;
end $$;
reset role;
update auth.users set raw_app_meta_data='{"must_change_password":false}'::jsonb
where id='22222222-2222-4222-8222-222222222222';
