begin;
-- Uploaded photo consent is specific to the exact bytes selected by the client.
create function public.invalidate_replacement_photo_consent()
returns trigger language plpgsql security invoker set search_path = '' as $$
begin
  if new.gcc_photo_file_id is distinct from old.gcc_photo_file_id then
    new.gcc_photo_consent_at := null;
    if new.regional_intake ? 'gcc' then
      new.regional_intake := jsonb_set(new.regional_intake, '{gcc,photoConsent}', 'false'::jsonb);
    end if;
  end if;
  return new;
end;
$$;
create trigger candidate_profiles_reset_photo_consent before update of gcc_photo_file_id on public.candidate_profiles
for each row execute function public.invalidate_replacement_photo_consent();
revoke all on function public.invalidate_replacement_photo_consent() from public, anon, authenticated;
-- Revisions also protect an in-flight renderer from publishing an old photo.
create function public.advance_photo_snapshot_revision()
returns trigger language plpgsql security invoker set search_path = '' as $$
begin
  update public.candidate_profiles set career_revision = career_revision + 1 where id = new.id;
  return new;
end;
$$;
create trigger candidate_profiles_advance_photo_snapshot after update of gcc_photo_file_id on public.candidate_profiles
for each row when (new.gcc_photo_file_id is distinct from old.gcc_photo_file_id)
execute function public.advance_photo_snapshot_revision();
revoke all on function public.advance_photo_snapshot_revision() from public, anon, authenticated;
alter table public.candidate_profiles
  add column onboarding_confirmed_revision bigint,
  add column onboarding_confirmed_source uuid,
  add column onboarding_confirmed_photo uuid,
  add column onboarding_confirmed_package text,
  add column onboarding_confirmed_at timestamptz;

create function public.client_generation_confirmed(p_profile_id uuid)
returns boolean language sql volatile security invoker set search_path = '' as $$
  select exists(select 1 from public.candidate_profiles p
    where p.id = p_profile_id and p.archived_at is null
      and p.existing_resume_file_id is not null
      and p.onboarding_confirmed_revision = p.career_revision
      and p.onboarding_confirmed_source = p.existing_resume_file_id
      and p.onboarding_confirmed_photo is not distinct from p.gcc_photo_file_id
      and p.onboarding_confirmed_package = p.selected_package_code::text
      and exists(select 1 from public.file_records f where f.id = p.existing_resume_file_id
        and f.candidate_profile_id = p.id and f.purpose = 'source-resume' and f.status = 'available'
        and f.archived_at is null and f.access_level = 'private'));
$$;
revoke all on function public.client_generation_confirmed(uuid) from public, anon, authenticated;
grant execute on function public.client_generation_confirmed(uuid) to service_role;

create function public.confirm_client_onboarding(p_profile_id uuid, p_actor_id uuid, p_revision bigint, p_source uuid, p_photo uuid, p_package text)
returns boolean language plpgsql security invoker set search_path = '' as $$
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
  if not exists(select 1 from auth.users u where u.id = p_actor_id
    and coalesce(u.raw_app_meta_data->>'must_change_password', 'false') = 'false') then return false; end if;
  if not exists(select 1 from public.resume_processing_jobs j where j.candidate_profile_id = p.id
    and j.source_file_id = p.existing_resume_file_id and j.status = 'completed') and not exists(
      select 1 from public.profile_resume_reviews r where r.candidate_profile_id = p.id
        and r.source_file_id = p.existing_resume_file_id and r.review_mode in ('client-confirmed','admin-confirmed')
    ) then return false; end if;
  if coalesce(p.regional_intake #>> '{global,market}', '') not in ('india','global-mnc','usa','canada','uk','australia')
    or length(trim(coalesce(p.regional_intake #>> '{global,targetJobTitle}', ''))) = 0 then return false; end if;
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
  update public.candidate_profiles set onboarding_confirmed_revision = career_revision,
    onboarding_confirmed_source = existing_resume_file_id, onboarding_confirmed_photo = gcc_photo_file_id,
    onboarding_confirmed_package = selected_package_code::text, onboarding_confirmed_at = now()
    where id = p.id;
  perform public.enqueue_entitled_document_outputs(p.id);
  return true;
end;
$$;
revoke all on function public.confirm_client_onboarding(uuid,uuid,bigint,uuid,uuid,text) from public, anon, authenticated;
grant execute on function public.confirm_client_onboarding(uuid,uuid,bigint,uuid,uuid,text) to service_role;

-- Publication rechecks the current confirmation under the profile lock.
create function public.guard_confirmed_document_publication()
returns trigger language plpgsql security invoker set search_path = '' as $$
begin
  if new.origin = 'generated' and new.status = 'available' then
    perform 1 from public.candidate_profiles where id = new.candidate_profile_id for update;
    if not public.client_generation_confirmed(new.candidate_profile_id) then
      raise exception 'Latest client confirmation required';
    end if;
  end if;
  return new;
end;
$$;
create trigger document_records_require_client_confirmation before insert or update of status on public.document_records
for each row execute function public.guard_confirmed_document_publication();
revoke all on function public.guard_confirmed_document_publication() from public, anon, authenticated;

create or replace function public.enqueue_entitled_document_outputs(p_profile_id uuid)
returns integer
language plpgsql
security invoker
set search_path = ''
as $$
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
$$;

comment on function public.enqueue_entitled_document_outputs(uuid) is
  'Idempotently queues package outputs only after current-source client confirmation (or preserved legacy admin confirmation).';

revoke all on function public.enqueue_entitled_document_outputs(uuid)
  from public, anon, authenticated;
grant execute on function public.enqueue_entitled_document_outputs(uuid)
  to service_role;

create or replace function public.claim_document_regeneration_job(p_profile_id uuid default null)
returns table (
  job_id uuid,
  candidate_profile_id uuid,
  output_kind public.generated_output_kind,
  source_career_revision bigint,
  lease_token uuid,
  actor_user_id uuid
)
language plpgsql
security invoker
set search_path = ''
as $$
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
$$;


commit;
