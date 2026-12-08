-- Safe synthetic role boundary and paging checks. No production access.
do $$
declare r jsonb;
begin
  if has_function_privilege('authenticated',
    'public.admin_directory_page_v1(uuid,text,text,text,integer)','execute')
  then raise exception 'Browser role may query private directory'; end if;
  begin
    perform public.admin_directory_page_v1(
      '22222222-2222-4222-8222-222222222222','','','all',1);
    raise exception 'Client-role directory bypass';
  exception when others then
    if sqlerrm='Client-role directory bypass' then raise; end if;
  end;
  r:=public.admin_directory_page_v1('abababab-abab-4bab-8bab-abababababab','','','all',1);
  if (r->>'clients')::integer<1 or jsonb_typeof(r->'rows')<>'array'
     or (r->>'currentPage')::integer<>1 then
    raise exception 'Admin directory did not return verified page'; end if;
  r:=public.admin_directory_page_v1('abababab-abab-4bab-8bab-abababababab',
    'NONEXISTENT-FICTIONAL-NAME','','all',999);
  if (r->>'totalMatching')::integer<>0 or (r->>'currentPage')::integer<>1 then
    raise exception 'Empty admin search must clamp page'; end if;
end $$;

-- Scale fixture: server-side query must page through more than two screens
-- without scanning and transferring all role/profile rows to Next.js.
do $$
declare i integer; actor uuid; profile uuid; response jsonb;
begin
  for i in 1..60 loop
    actor:=gen_random_uuid();profile:=gen_random_uuid();
    insert into auth.users(id,raw_app_meta_data) values(actor,'{}');
    insert into public.candidate_profiles(id,full_name,primary_email,mobile_number,
      current_location,relocation_preference,selected_package_code,target_markets)
    values(profile,'Synthetic Batch '||lpad(i::text,3,'0'),
      'directory-'||i::text||'@example.invalid','+910000000000',
      'Fictional City','not-specified','indian-domestic',
      array['indian-domestic']::public.target_market[]);
    insert into public.user_roles(user_id,role_code,candidate_profile_id,account_status)
    values(actor,'client',profile,'active');
  end loop;
  response:=public.admin_directory_page_v1('abababab-abab-4bab-8bab-abababababab',
    'Synthetic Batch','','needs-resume',2);
  if (response->>'totalMatching')::integer<>60
    or (response->>'pageCount')::integer<>3
    or (response->>'currentPage')::integer<>2
    or jsonb_array_length(response->'rows')<>25 then
    raise exception 'SQL directory page failed at 60 fictional clients'; end if;
  response:=public.admin_directory_page_v1('abababab-abab-4bab-8bab-abababababab',
    'Synthetic Batch 060','','needs-resume',99);
  if (response->>'totalMatching')::integer<>1
    or (response->>'currentPage')::integer<>1
    or (response->'rows'->0->>'fullName')<>'Synthetic Batch 060' then
    raise exception 'SQL directory search/last-page clamp failed'; end if;
end $$;
