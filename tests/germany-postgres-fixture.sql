-- Synthetic localhost fixture only; prior onboarding fixture owns these fictional IDs.
do $$
declare p uuid := '11111111-1111-4111-8111-111111111111';
 a uuid := '22222222-2222-4222-8222-222222222222';
 s uuid := '33333333-3333-4333-8333-333333333333';
 rev bigint; saved bigint; n integer; j record; d uuid; f uuid; rejected boolean;
 payload jsonb := '{"version":1,"germany":{"language":"de","targetJobTitle":"Analyst","workAuthorization":"Unknown","gapReviews":[],"letter":{"recipientLines":["Fictional company"],"city":"Berlin","date":"2026-12-07","subject":"Application","salutation":"Dear hiring team,","paragraphs":["Verified candidate facts."]}}}';
begin
 if (select count(*) from public.package_definitions where code::text like '%germany' and is_active)<>8 then
   raise exception 'All eight Germany packages must be active'; end if;
 if not public.is_v1_output_entitled('germany','germany-lebenslauf') then raise exception 'Active Germany entitlement missing'; end if;
 if public.is_v1_output_entitled('executive-transition-agency-distribution','germany-lebenslauf') then raise exception 'Legacy package silently expanded'; end if;
 if has_function_privilege('authenticated','public.apply_client_germany_intake(uuid,uuid,bigint,jsonb,uuid,uuid)','execute') then raise exception 'Browser Germany RPC privilege'; end if;
 update public.candidate_profiles set selected_package_code='germany' where id=p;
 select career_revision into rev from public.candidate_profiles where id=p;
 update public.package_definitions set is_active=false where code='germany';
 rejected := false;
 begin perform public.apply_client_germany_intake(p,a,rev,payload,s,null); exception when others then rejected:=true; end;
 if not rejected then raise exception 'Temporarily deactivated package allowed intake'; end if;
 -- Restore the approved test catalog after proving inactive-state denial.
 update public.package_definitions set is_active=true where code='germany';
 rejected := false;
 begin perform public.apply_client_germany_intake(p,'44444444-4444-4444-8444-444444444444',rev,payload,s,null); exception when others then rejected:=true; end;
 if not rejected then raise exception 'Cross-account Germany edit'; end if;
 if public.apply_client_germany_intake(p,a,rev,payload,'44444444-4444-4444-8444-444444444444',null) is not null then raise exception 'Replacement source race accepted'; end if;
 if public.apply_client_germany_intake(p,a,rev,payload,s,'44444444-4444-4444-8444-444444444444') is not null then raise exception 'Replacement photo race accepted'; end if;
 saved := public.apply_client_germany_intake(p,a,rev,payload,s,null);
 if saved is null or not public.germany_profile_ready(p) then raise exception 'Valid Germany intake denied'; end if;
 if public.client_generation_confirmed(p) then raise exception 'Save implicitly confirmed generation'; end if;
 if not public.confirm_client_onboarding(p,a,saved,s,null,'germany') then raise exception 'Germany confirmation denied'; end if;
 select count(*) into n from public.document_regeneration_jobs where candidate_profile_id=p and source_career_revision=saved and status='pending';
 if n<>2 then raise exception 'Expected exactly two Germany jobs, got %',n; end if;
 perform public.confirm_client_onboarding(p,a,saved,s,null,'germany');
 select count(*) into n from public.document_regeneration_jobs where candidate_profile_id=p and source_career_revision=saved;
 if n<>2 then raise exception 'Duplicate jobs'; end if;
 for n in 1..2 loop
  select * into j from public.claim_document_regeneration_job(p);
  if j.job_id is null then raise exception 'Germany claim missing'; end if;
  d:=gen_random_uuid();f:=gen_random_uuid();rejected:=false;
  begin
   perform public.publish_generated_document(p,j.output_kind,d,f,p||'/'||d||'/'||f||'.pdf','Fictional.pdf',100,saved,'germany',null,j.job_id,gen_random_uuid());
  exception when others then rejected:=true; end;
  if not rejected then raise exception 'Wrong lease published'; end if;
  perform public.publish_generated_document(p,j.output_kind,d,f,p||'/'||d||'/'||f||'.pdf','Fictional.pdf',100,saved,'germany',null,j.job_id,j.lease_token);
  rejected:=false;
  begin
   perform public.publish_generated_document(p,j.output_kind,gen_random_uuid(),gen_random_uuid(),'invalid','Fictional.pdf',100,saved,'germany',null,j.job_id,j.lease_token);
  exception when others then rejected:=true; end;
  if not rejected then raise exception 'Completed lease republished'; end if;
 end loop;
 if (select count(*) from public.document_records where candidate_profile_id=p and status='available')<>2 then raise exception 'Missing published Germany documents'; end if;
 if not exists(select 1 from public.document_records where candidate_profile_id=p and output_kind='germany-anschreiben' and category='cover-letter' and cover_letter_type='germany') then raise exception 'Letter misclassified'; end if;
 if (select count(*) from public.document_ats_assessments where candidate_profile_id=p and algorithm_version='zevantaa-document-ats-de-v1')<>2 then raise exception 'Missing matching original/generated German ATS'; end if;
 if exists(select 1 from public.document_ats_assessments where output_kind='germany-anschreiben') then raise exception 'Letter scored as resume'; end if;
 if exists(select 1 from public.file_records where purpose='generated-document' and access_level<>'private') then raise exception 'Public generated file'; end if;
 perform public.confirm_client_onboarding(p,a,saved,s,null,'germany');
 if exists(select 1 from public.document_regeneration_jobs where candidate_profile_id=p and source_career_revision=saved and status<>'completed') then raise exception 'Reconfirmed outputs duplicated'; end if;
 update public.candidate_profiles set career_revision=career_revision+1 where id=p;
 if public.germany_profile_ready(p) or public.client_generation_confirmed(p) then raise exception 'Stale Germany snapshot accepted'; end if;
 if (select count(*) from public.file_records where candidate_profile_id=p and purpose='generated-document')<>2 then raise exception 'Historical files lost'; end if;
 if public.confirm_client_onboarding(p,a,saved,s,null,'germany') then raise exception 'Stale confirmation'; end if;
 insert into public.profile_work_experiences(candidate_profile_id,sort_order,employer_name,job_title,start_date,end_date,is_current_role)
 values(p,0,'Fictional A','Analyst','2018-01','2018-05',false),(p,1,'Fictional B','Analyst','2018-09','2020-01',false);
 select career_revision into rev from public.candidate_profiles where id=p;
 saved:=public.apply_client_germany_intake(p,a,rev,payload,s,null);
 if public.germany_profile_ready(p) or public.confirm_client_onboarding(p,a,saved,s,null,'germany') then raise exception 'Unreviewed three-month gap accepted'; end if;
 payload:=jsonb_set(payload,'{germany,gapReviews}','[{"key":"2018-06/2018-08","reviewed":true}]');
 saved:=public.apply_client_germany_intake(p,a,saved,payload,s,null);
 if not public.confirm_client_onboarding(p,a,saved,s,null,'germany') then raise exception 'Reviewed gap rejected'; end if;
 for n in 1..2 loop
  select * into j from public.claim_document_regeneration_job(p);
  d:=gen_random_uuid();f:=gen_random_uuid();
  perform public.publish_generated_document(p,j.output_kind,d,f,p||'/'||d||'/'||f||'.pdf','Fictional.pdf',100,saved,'germany',null,j.job_id,j.lease_token);
 end loop;
 if (select count(*) from public.document_records where candidate_profile_id=p and version_number=2 and status='available')<>2 then raise exception 'Second immutable version missing'; end if;
 if (select count(*) from public.file_records where candidate_profile_id=p and purpose='generated-document')<>4 then raise exception 'Historical immutable bytes metadata overwritten'; end if;
 update public.package_definitions set is_active=false where code='germany';
 if public.client_generation_confirmed(p) then raise exception 'Revoked approval remains usable'; end if;
 if (select count(*) from public.file_records where candidate_profile_id=p and purpose='generated-document')<>4 then raise exception 'Revocation removed history'; end if;
 update public.package_definitions set is_active=true where code='germany';
 update public.candidate_profiles set career_revision=career_revision+1 where id=p;
 -- Return to a current confirmed state for independent concurrent-session tests.
 select career_revision into rev from public.candidate_profiles where id=p;
 saved:=public.apply_client_germany_intake(p,a,rev,payload,s,null);
 if not public.confirm_client_onboarding(p,a,saved,s,null,'germany') then raise exception 'Reconfirmation failed'; end if;
end $$;
