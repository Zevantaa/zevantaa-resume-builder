-- Explicit country-preference deferral permits generation without inventing candidate facts.
CREATE OR REPLACE FUNCTION public.confirm_client_onboarding(p_profile_id uuid, p_actor_id uuid, p_revision bigint, p_source uuid, p_photo uuid, p_package text)
 RETURNS boolean
 LANGUAGE plpgsql
 SET search_path TO ''
AS $function$
declare p public.candidate_profiles%rowtype;
begin
  select c.* into p from public.candidate_profiles c
    join public.user_roles r on r.candidate_profile_id = c.id
      and r.user_id = p_actor_id and r.role_code = 'client' and r.account_status = 'active'
    where c.id = p_profile_id and c.archived_at is null for update of c;
  if not found or p_revision is null or p.career_revision <> p_revision then return false; end if;
  if p_source is distinct from p.existing_resume_file_id or p_photo is distinct from p.gcc_photo_file_id
    or p_package is distinct from p.selected_package_code::text then return false; end if;
  if not exists(select 1 from public.file_records f where f.id = p.existing_resume_file_id
    and f.candidate_profile_id = p.id and f.purpose = 'source-resume' and f.status = 'available'
    and f.archived_at is null and f.access_level = 'private') then return false; end if;
  if not public.client_temporary_password_replaced(p_actor_id) then return false; end if;
  if not exists(select 1 from public.resume_processing_jobs j where j.candidate_profile_id = p.id
    and j.source_file_id = p.existing_resume_file_id and j.status = 'completed') and not exists(
      select 1 from public.profile_resume_reviews r where r.candidate_profile_id = p.id
        and r.source_file_id = p.existing_resume_file_id and r.review_mode in ('client-confirmed','admin-confirmed')
    ) then return false; end if;
  -- Regional preferences improve tailoring but are not facts required for ordinary outputs.
  -- Preserve the previous full-readiness gate unless the client explicitly chose to skip.
  if not exists (select 1 from public.client_regional_deferrals d where d.candidate_profile_id=p.id
    and d.source_file_id=p_source and d.package_code=p_package and d.skip_all) then
  if not public.germany_profile_ready(p.id) then return false; end if;
  if p.selected_package_code::text <> 'germany' and (coalesce(p.regional_intake #>> '{global,market}', '') not in ('india','global-mnc','usa','canada','uk','australia')
    or length(trim(coalesce(p.regional_intake #>> '{global,targetJobTitle}', ''))) = 0) then return false; end if;
  if public.is_v1_output_entitled(p.selected_package_code, 'gcc-resume') and (
    length(trim(coalesce(p.regional_intake #>> '{gcc,nationality}', ''))) = 0 or
    length(trim(coalesce(p.regional_intake #>> '{gcc,visaWorkStatus}', ''))) = 0 or
    length(trim(coalesce(p.regional_intake #>> '{gcc,noticePeriod}', ''))) = 0
  ) then return false; end if;
  if public.is_v1_output_entitled(p.selected_package_code, 'gcc-resume') and not exists(
    select 1 from public.profile_languages l where l.candidate_profile_id = p.id and l.archived_at is null
  ) then return false; end if;
  if public.is_v1_output_entitled(p.selected_package_code, 'europass-eu-resume') and (
    length(trim(coalesce(p.regional_intake #>> '{eu,motherTongue}', ''))) = 0 or
    length(trim(coalesce(p.regional_intake #>> '{eu,workAuthorization}', ''))) = 0 or
    jsonb_array_length(coalesce(p.regional_intake #> '{eu,cefr}', '[]'::jsonb)) = 0
  ) then return false; end if;
  end if;
  update public.candidate_profiles set onboarding_confirmed_revision = career_revision,
    onboarding_confirmed_source = existing_resume_file_id, onboarding_confirmed_photo = gcc_photo_file_id,
    onboarding_confirmed_package = selected_package_code::text, onboarding_confirmed_at = now()
    where id = p.id;
  perform public.enqueue_entitled_document_outputs(p.id);
  return true;
end;
$function$;

CREATE OR REPLACE FUNCTION public.enqueue_entitled_document_outputs(p_profile_id uuid)
 RETURNS integer
 LANGUAGE plpgsql
 SET search_path TO ''
AS $function$
declare
  v_profile record;
  v_count integer := 0;
begin
  select p.selected_package_code, p.career_revision, p.existing_resume_file_id into v_profile
  from public.candidate_profiles p
  where p.id = p_profile_id and p.archived_at is null
  for update;
  if not found then raise exception 'Candidate profile unavailable'; end if;

  if not public.client_generation_confirmed(p_profile_id) then return 0; end if;
  -- Only a confirmation tied to the current private source may enqueue work.
  -- Admin-confirmed is retained solely for already reviewed legacy sources.
  if not exists (
    select 1 from public.profile_resume_reviews r
    where r.candidate_profile_id = p_profile_id
      and r.source_file_id = v_profile.existing_resume_file_id
      and r.review_mode in ('client-confirmed', 'admin-confirmed')
  ) and not exists (
    select 1 from public.resume_processing_jobs j
    where j.candidate_profile_id = p_profile_id
      and j.source_file_id = v_profile.existing_resume_file_id
      and j.status = 'completed'
      and j.input_confirmed_by_user_id is not null
      and j.input_confirmed_at is not null
  ) then return 0; end if;

  insert into public.document_regeneration_jobs
    (candidate_profile_id, output_kind, source_career_revision)
  select p_profile_id, output, v_profile.career_revision
  from unnest(enum_range(null::public.generated_output_kind)) as outputs(output)
  where public.is_v1_output_entitled(v_profile.selected_package_code, output)
    and (output not in ('germany-lebenslauf','germany-anschreiben') or public.germany_profile_ready(p_profile_id))
    and not exists (
      select 1 from public.document_records d
      where d.candidate_profile_id = p_profile_id and d.output_kind = output
        and d.source_career_revision = v_profile.career_revision
        and d.status = 'available' and d.archived_at is null
    )
  on conflict (candidate_profile_id, output_kind, source_career_revision)
  do update set status = 'pending', attempts = 0, lease_token = null,
    lease_until = null, next_attempt_at = now(), last_error_code = null,
    completed_at = null, updated_at = now()
  where public.document_regeneration_jobs.status in ('failed', 'completed');
  get diagnostics v_count = row_count;
  return v_count;
end;
$function$;

CREATE OR REPLACE FUNCTION public.claim_document_regeneration_job(p_profile_id uuid DEFAULT NULL::uuid)
 RETURNS TABLE(job_id uuid, candidate_profile_id uuid, output_kind generated_output_kind, source_career_revision bigint, lease_token uuid, actor_user_id uuid)
 LANGUAGE plpgsql
 SET search_path TO ''
AS $function$
begin
  update public.document_regeneration_jobs j
  set status = 'processing', lease_token = gen_random_uuid(),
      lease_until = now() + interval '6 minutes', attempts = j.attempts + 1,
      updated_at = now()
  where j.id = (
    select q.id
    from public.document_regeneration_jobs q
    join public.candidate_profiles p on p.id = q.candidate_profile_id
      and p.archived_at is null
    join public.user_roles r on r.candidate_profile_id = q.candidate_profile_id
      and r.role_code = 'client' and r.account_status = 'active'
    where (p_profile_id is null or q.candidate_profile_id = p_profile_id)
      and public.client_generation_confirmed(p.id)
      and q.source_career_revision = p.career_revision
      and q.attempts < 3 and q.next_attempt_at <= now()
      and public.is_v1_output_entitled(p.selected_package_code, q.output_kind)
      and (q.output_kind not in ('germany-lebenslauf','germany-anschreiben') or public.germany_profile_ready(p.id))
      and (q.status in ('pending', 'failed')
        or (q.status = 'processing' and q.lease_until < now()))
    order by q.next_attempt_at, q.created_at, q.id
    limit 1 for update of q skip locked
  )
  returning j.id, j.candidate_profile_id, j.output_kind,
    j.source_career_revision, j.lease_token,
    (select r.user_id from public.user_roles r
      where r.candidate_profile_id = j.candidate_profile_id
        and r.role_code = 'client' and r.account_status = 'active'
      order by r.created_at, r.user_id limit 1)
  into job_id, candidate_profile_id, output_kind,
    source_career_revision, lease_token, actor_user_id;
  if job_id is not null then return next; end if;
end;
$function$;
