-- Synthetic only. Saving a skip alone never confirms; explicit confirmation may queue eligible outputs.
do $$
declare p record; ok boolean; initial_count integer; new_count integer;
  profile_id uuid := '11111111-1111-4111-8111-111111111111';
  actor_id uuid := '22222222-2222-4222-8222-222222222222';
begin
  if has_function_privilege('authenticated',
    'public.save_client_regional_deferral(uuid,uuid,bigint,uuid,text,text,boolean)','execute')
  then raise exception 'Browser role must not call deferral RPC'; end if;
  select count(*) into initial_count from public.document_records;
  -- Source and package remain intact; regional data is intentionally missing.
  update public.candidate_profiles set regional_intake='{"version":1}'::jsonb,
    career_revision=career_revision+1 where id=profile_id;
  select career_revision,existing_resume_file_id,gcc_photo_file_id,selected_package_code into p
    from public.candidate_profiles where id=profile_id;
  if public.save_client_regional_deferral(profile_id,'44444444-4444-4444-8444-444444444444',
      p.career_revision,p.existing_resume_file_id,p.selected_package_code::text,'all',true)
  then raise exception 'Cross-account skip accepted'; end if;
  if public.save_client_regional_deferral(profile_id,actor_id,
      p.career_revision-1,p.existing_resume_file_id,p.selected_package_code::text,'all',true)
  then raise exception 'Stale skip accepted'; end if;
  if public.save_client_regional_deferral(profile_id,actor_id,
      p.career_revision,p.existing_resume_file_id,p.selected_package_code::text,'unknown',true)
  then raise exception 'Unrecognized skip group accepted'; end if;
  if not public.save_client_regional_deferral(profile_id,actor_id,
      p.career_revision,p.existing_resume_file_id,p.selected_package_code::text,'gcc-visa',true)
  then raise exception 'Individual skip rejected'; end if;
  if not public.save_client_regional_deferral(profile_id,actor_id,
      p.career_revision,p.existing_resume_file_id,p.selected_package_code::text,'all',true)
  then raise exception 'Overall skip rejected'; end if;
  if not exists(select 1 from public.client_regional_deferrals
      where candidate_profile_id=profile_id and skip_all
        and 'gcc-visa'=any(skipped_groups)) then raise exception 'Deferred preferences not persisted'; end if;
  if public.client_generation_confirmed(profile_id) then
    raise exception 'Regional opt-out bypassed source confirmation'; end if;
  -- An explicit subsequent confirmation must allow eligible outputs without inventing facts.
  if not public.confirm_client_onboarding(profile_id,actor_id,p.career_revision,
      p.existing_resume_file_id,p.gcc_photo_file_id,p.selected_package_code::text) then
    raise exception 'Explicit skip confirmation rejected'; end if;
  if public.confirm_client_onboarding(profile_id,actor_id,p.career_revision-1,
      p.existing_resume_file_id,p.gcc_photo_file_id,p.selected_package_code::text) then
    raise exception 'Stale confirmation accepted after skip'; end if;
  if not public.client_generation_confirmed(profile_id) then
    raise exception 'Generation was not authorized'; end if;
  if (select regional_intake from public.candidate_profiles where id=profile_id) <> '{"version":1}'::jsonb then
    raise exception 'Missing facts were modified'; end if;
  select count(*) into new_count from public.document_records;
  if new_count<>initial_count then raise exception 'Skipping modified document history'; end if;
end $$;
