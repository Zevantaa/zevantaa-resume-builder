-- Fictional records only, used by the hardcoded-local rehearsal harness.
insert into public.package_definitions(code,display_name,target_markets,resume_format_families,sort_order)
values ('indian-domestic','Fictional Domestic',array['indian-domestic']::public.target_market[],array['global-ats','domestic']::public.resume_format_family[],1) on conflict (code) do nothing;
insert into auth.users(id,raw_app_meta_data) values ('22222222-2222-4222-8222-222222222222','{"must_change_password":false}');
insert into public.candidate_profiles(id,full_name,primary_email,mobile_number,current_location,relocation_preference,selected_package_code,target_markets,regional_intake)
values ('11111111-1111-4111-8111-111111111111','Fictional QA','qa@example.invalid','+910000000000','Fictional city','not-specified','indian-domestic',array['indian-domestic']::public.target_market[],
 '{"version":1,"global":{"market":"india","targetJobTitle":"Analyst"}}');
insert into public.user_roles(user_id,role_code,candidate_profile_id,account_status)
values ('22222222-2222-4222-8222-222222222222','client','11111111-1111-4111-8111-111111111111','active');
insert into public.file_records(id,candidate_profile_id,purpose,original_file_name,stored_file_name,mime_type,file_extension,size_bytes,storage_bucket_name,storage_object_key,status,uploaded_at,content_sha256)
values ('33333333-3333-4333-8333-333333333333','11111111-1111-4111-8111-111111111111','source-resume','fictional.pdf','33333333-3333-4333-8333-333333333333.pdf','application/pdf','pdf',100,'candidate-intake-private','11111111-1111-4111-8111-111111111111/33333333-3333-4333-8333-333333333333.pdf','available',now(),repeat('a',64));
update public.candidate_profiles set existing_resume_file_id='33333333-3333-4333-8333-333333333333' where id='11111111-1111-4111-8111-111111111111';
update public.resume_processing_jobs set status='completed',completed_at=now(),input_confirmed_at=now(),input_confirmed_by_user_id='22222222-2222-4222-8222-222222222222';

do $$declare n integer; ok boolean;
begin
  if has_function_privilege('authenticated','public.confirm_client_onboarding(uuid,uuid,bigint,uuid,uuid,text)','execute') then raise exception 'Browser can confirm through privileged RPC'; end if;
  if public.confirm_client_onboarding('11111111-1111-4111-8111-111111111111','44444444-4444-4444-8444-444444444444',0,'33333333-3333-4333-8333-333333333333',null,'indian-domestic') then raise exception 'Cross-account confirmation'; end if;
  update auth.users set raw_app_meta_data='{"must_change_password":true}';
  if public.confirm_client_onboarding('11111111-1111-4111-8111-111111111111','22222222-2222-4222-8222-222222222222',0,'33333333-3333-4333-8333-333333333333',null,'indian-domestic') then raise exception 'Temporary password bypass'; end if;
  update auth.users set raw_app_meta_data='{"must_change_password":false}';
  if public.client_generation_confirmed('11111111-1111-4111-8111-111111111111') then raise exception 'Premature confirmation'; end if;
  select public.enqueue_entitled_document_outputs('11111111-1111-4111-8111-111111111111') into n;
  if n <> 0 then raise exception 'Premature queue'; end if;
  select public.confirm_client_onboarding('11111111-1111-4111-8111-111111111111','22222222-2222-4222-8222-222222222222',0,'33333333-3333-4333-8333-333333333333',null,'indian-domestic') into ok;
  if not ok then raise exception 'Valid confirmation rejected'; end if;
  select count(*) into n from public.document_regeneration_jobs;
  if n <> 6 then raise exception 'Expected six entitled resumes, got %', n; end if;
  perform public.confirm_client_onboarding('11111111-1111-4111-8111-111111111111','22222222-2222-4222-8222-222222222222',0,'33333333-3333-4333-8333-333333333333',null,'indian-domestic');
  select count(*) into n from public.document_regeneration_jobs;
  if n <> 6 then raise exception 'Duplicate generation'; end if;
  update public.candidate_profiles set career_revision=career_revision+1 where id='11111111-1111-4111-8111-111111111111';
  if public.client_generation_confirmed('11111111-1111-4111-8111-111111111111') then raise exception 'Stale confirmation accepted'; end if;
  select count(*) into n from public.claim_document_regeneration_job(null);
  if n <> 0 then raise exception 'Unconfirmed changed profile claimed'; end if;
  select public.confirm_client_onboarding('11111111-1111-4111-8111-111111111111','22222222-2222-4222-8222-222222222222',0,'33333333-3333-4333-8333-333333333333',null,'indian-domestic') into ok;
  if ok then raise exception 'Stale tab confirmed'; end if;
end$$;
