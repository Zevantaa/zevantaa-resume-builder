begin;
do $$
declare
 p uuid:=gen_random_uuid(); a uuid:=gen_random_uuid(); f uuid:=gen_random_uuid(); j uuid; rev bigint;
 result jsonb;
 entries jsonb:='[{"id":"employment:0:revision","section":"employment","sourceLines":[2,3],"fields":{"jobTitle":"Analyst","employerName":"Fictional Company","location":"","startDate":"2020","endDate":"2024","isCurrentRole":"false","description":"","highlights":"Prepared reports."}}]';
 patch jsonb:='{"fullName":"Fictional Fast Review","mobileNumber":"+910000000005","whatsappNumber":"","linkedinUrl":"","currentLocation":"Fictional City","relocationPreference":"not-specified"}';
begin
 if has_function_privilege('authenticated','public.confirm_prepared_resume_review(uuid,uuid,text,bigint,uuid,uuid,text,boolean,jsonb,jsonb)','execute') or has_function_privilege('anon','public.confirm_prepared_resume_review(uuid,uuid,text,bigint,uuid,uuid,text,boolean,jsonb,jsonb)','execute') then raise exception 'Private RPC granted to browser roles'; end if;
 insert into auth.users(id,raw_app_meta_data) values(a,'{"must_change_password":false}');
 insert into public.candidate_profiles(id,full_name,primary_email,mobile_number,current_location,relocation_preference,selected_package_code,target_markets,regional_intake)
 values(p,'Fictional Fast Review',p||'@example.invalid','+910000000005','Fictional City','not-specified','indian-domestic',array['indian-domestic']::public.target_market[],'{"version":1,"global":{"market":"india","targetJobTitle":"Analyst"}}');
 insert into public.user_roles(user_id,role_code,candidate_profile_id,account_status) values(a,'client',p,'active');
 insert into public.file_records(id,candidate_profile_id,purpose,original_file_name,stored_file_name,mime_type,file_extension,size_bytes,storage_bucket_name,storage_object_key,status,uploaded_at,content_sha256,access_level)
 values(f,p,'source-resume','fictional-fast.pdf',f||'.pdf','application/pdf','pdf',100,'candidate-intake-private',p||'/'||f||'.pdf','available',now(),repeat('b',64),'private');
 update public.candidate_profiles set existing_resume_file_id=f where id=p;
 update public.resume_processing_jobs set status='needs-input',completed_at=now(),extractor='pdfjs-dist',normalized_text_sha256=repeat('c',64),structured_result=jsonb_build_object('engineVersion','resume-engine-v2.2','reviewRevision','revision','proposals',entries) where candidate_profile_id=p and source_file_id=f returning id into j;
 select career_revision into rev from public.candidate_profiles where id=p;
 if public.confirm_prepared_resume_review(j,a,'stale',rev,f,null,'indian-domestic',true,patch,entries) is not null or public.confirm_prepared_resume_review(j,gen_random_uuid(),'revision',rev,f,null,'indian-domestic',true,patch,entries) is not null or public.confirm_prepared_resume_review(j,a,'revision',rev-1,f,null,'indian-domestic',true,patch,entries) is not null then raise exception 'Stale or foreign approval accepted'; end if;
 if exists(select 1 from public.profile_work_experiences where candidate_profile_id=p) then raise exception 'Stale review wrote facts'; end if;
 result:=public.confirm_prepared_resume_review(j,a,'revision',rev,f,null,'indian-domestic',true,patch,entries);
 if result->>'prepared' is distinct from 'true' or not public.client_generation_confirmed(p) then raise exception 'Ready profile was not confirmed atomically'; end if;
 if not exists(select 1 from public.profile_work_experiences where candidate_profile_id=p and job_title='Analyst' and start_date='2020' and end_date='2024') then raise exception 'Source facts missing'; end if;
 if not exists(select 1 from public.document_regeneration_jobs where candidate_profile_id=p and status='pending') then raise exception 'Ready documents not queued'; end if;
 if public.confirm_prepared_resume_review(j,a,'revision',rev,f,null,'indian-domestic',true,patch,entries) is not null then raise exception 'Repeated old review accepted'; end if;
end $$;
rollback;
