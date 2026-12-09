-- Fictional PostgreSQL fixture. The harness enforces a disposable localhost DB.
begin;
do $$
declare
 p uuid := gen_random_uuid();
 a uuid := gen_random_uuid();
 f uuid := gen_random_uuid();
 j uuid;
 r uuid;
 entries jsonb := '[{"id":"employment:0","section":"employment","sourceLines":[2,3],"fields":{"jobTitle":"Fictional Analyst","employerName":"Fictional Company","startDate":"2020","endDate":"2024","isCurrentRole":"false","location":"Fictional City","description":"","highlights":"Prepared fictional reports."}},{"id":"correction:employment:4","section":"employment","sourceLines":[4],"fields":{"jobTitle":"Fictional Reviewer","employerName":"Fictional Company","startDate":"2025-12","endDate":"2024","isCurrentRole":"false","location":"","description":"","highlights":""}}]';
 patch jsonb := '{"fullName":"Fictional Date QA","mobileNumber":"+910000000000","whatsappNumber":"","linkedinUrl":"","currentLocation":"Fictional City","relocationPreference":"not-specified"}';
 corrected jsonb;
 rejected boolean;
begin
 if has_function_privilege('authenticated','public.confirm_resume_review(uuid,uuid,text,text,uuid,jsonb)','execute') or
    has_function_privilege('anon','public.confirm_client_resume_processing_input_v2(uuid,uuid,jsonb,jsonb)','execute') then
   raise exception 'Browser gained privileged review execution';
 end if;
 insert into auth.users(id,raw_app_meta_data) values(a,'{"must_change_password":false}');
 insert into public.candidate_profiles(id,full_name,primary_email,mobile_number,current_location,relocation_preference,selected_package_code,target_markets,regional_intake)
 values(p,'Fictional Date QA',p||'@example.invalid','+910000000000','Fictional City','not-specified','indian-domestic',array['indian-domestic']::public.target_market[],'{"version":1}');
 insert into public.user_roles(user_id,role_code,candidate_profile_id,account_status) values(a,'client',p,'active');
 insert into public.file_records(id,candidate_profile_id,purpose,original_file_name,stored_file_name,mime_type,file_extension,size_bytes,storage_bucket_name,storage_object_key,status,uploaded_at,content_sha256,access_level)
 values(f,p,'source-resume','fictional-date.pdf',f||'.pdf','application/pdf','pdf',100,'candidate-intake-private',p||'/'||f||'.pdf','available',now(),repeat('b',64),'private');
 update public.candidate_profiles set existing_resume_file_id=f where id=p;
 update public.resume_processing_jobs set status='needs-input',completed_at=now(),extractor='pdfjs-dist',normalized_text_sha256=repeat('c',64),structured_result=jsonb_build_object('proposals',entries) where candidate_profile_id=p and source_file_id=f returning id into j;
 if j is null then raise exception 'Synthetic source job not created'; end if;
 rejected:=false;
 begin perform public.confirm_client_resume_processing_input_v2(j,gen_random_uuid(),patch,entries);
 exception when others then rejected:=true; end;
 if not rejected then raise exception 'Cross-account review accepted'; end if;
 rejected:=false;
 begin perform public.confirm_client_resume_processing_input_v2(j,a,patch,entries);
 exception when check_violation then rejected:=true; end;
 if not rejected then raise exception 'Conflicting dates accepted'; end if;
 if exists(select 1 from public.profile_work_experiences where candidate_profile_id=p) or exists(select 1 from public.profile_resume_reviews where candidate_profile_id=p) then raise exception 'Partial write after invalid review'; end if;
 corrected:=jsonb_set(entries,'{1,fields,endDate}','"2025"'::jsonb);
 r:=public.confirm_client_resume_processing_input_v2(j,a,patch,corrected);
 if r is null then raise exception 'Confirmed review missing'; end if;
 if not exists(select 1 from public.profile_work_experiences where candidate_profile_id=p and job_title='Fictional Analyst' and start_date='2020' and end_date='2024' and highlights=array['Prepared fictional reports.']::text[]) then raise exception 'Year date or highlight changed'; end if;
 if not exists(select 1 from public.profile_work_experiences where candidate_profile_id=p and job_title='Fictional Reviewer' and start_date='2025-12' and end_date='2025') then raise exception 'Mixed precision not preserved'; end if;
 if not exists(select 1 from public.profile_resume_reviews where id=r and source_file_id=f and review_mode='client-confirmed') then raise exception 'Source provenance missing'; end if;
 if not exists(select 1 from public.resume_processing_jobs where id=j and status='completed' and input_confirmed_by_user_id=a) then raise exception 'Review job not completed'; end if;
 rejected:=false;
 begin update public.profile_work_experiences set start_date='2025-13' where candidate_profile_id=p;
 exception when check_violation then rejected:=true; end;
 if not rejected then raise exception 'Invalid month accepted'; end if;
 rejected:=false;
 begin update public.profile_work_experiences set is_current_role=true where candidate_profile_id=p;
 exception when check_violation then rejected:=true; end;
 if not rejected then raise exception 'Current role with end date accepted'; end if;
end $$;
rollback;
