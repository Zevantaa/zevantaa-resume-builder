-- One transaction for source review and optional ready domestic publication.
-- Reuse existing authorization, validation, entitlement and generation gates.
begin;
create or replace function public.confirm_prepared_resume_review(
 p_job_id uuid,p_actor_user_id uuid,p_review_revision text,p_expected_revision bigint,
 p_source uuid,p_photo uuid,p_package text,p_prepare boolean,p_profile_patch jsonb,p_approved jsonb
) returns jsonb
language plpgsql security invoker set search_path = '' as $$
declare
 v_profile public.candidate_profiles%rowtype;
 v_review_id uuid;
 v_ready boolean:=false;
begin
 select c.* into v_profile from public.candidate_profiles c
 join public.resume_processing_jobs j on j.candidate_profile_id=c.id and j.source_file_id=c.existing_resume_file_id
 join public.user_roles r on r.candidate_profile_id=c.id and r.user_id=p_actor_user_id and r.role_code='client' and r.account_status='active'
 join auth.users u on u.id=r.user_id and coalesce(u.raw_app_meta_data->>'must_change_password','false')='false'
 where j.id=p_job_id and j.status='needs-input' and j.input_confirmed_at is null and c.archived_at is null
   and j.structured_result->>'engineVersion'='resume-engine-v2.1'
   and nullif(p_review_revision,'') is not null and j.structured_result->>'reviewRevision'=p_review_revision
 for update of c,j;
 if not found or v_profile.career_revision is distinct from p_expected_revision or
   v_profile.existing_resume_file_id is distinct from p_source or
   v_profile.gcc_photo_file_id is distinct from p_photo or
   v_profile.selected_package_code::text is distinct from p_package then
   return null;
 end if;
 v_review_id:=public.confirm_client_resume_processing_input_v2(p_job_id,p_actor_user_id,p_profile_patch,p_approved);
 -- The locked profile's revision now includes precisely this accepted review.
 -- Do not grant permission for a different profile revision or package.
 if p_prepare is true and p_package='indian-domestic' then
   select c.* into v_profile from public.candidate_profiles c where c.id=v_profile.id;
   v_ready:=public.confirm_client_onboarding(v_profile.id,p_actor_user_id,v_profile.career_revision,p_source,p_photo,p_package);
 end if;
 return jsonb_build_object('reviewId',v_review_id,'prepared',coalesce(v_ready,false));
end;
$$;
revoke all on function public.confirm_prepared_resume_review(uuid,uuid,text,bigint,uuid,uuid,text,boolean,jsonb,jsonb) from public,anon,authenticated;
grant execute on function public.confirm_prepared_resume_review(uuid,uuid,text,bigint,uuid,uuid,text,boolean,jsonb,jsonb) to service_role;
commit;
