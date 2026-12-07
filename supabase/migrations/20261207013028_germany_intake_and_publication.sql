-- Additive Germany integration. All Germany packages remain inactive until explicit approval.
-- Rehearse only in isolated PostgreSQL/Supabase. No production backfill or history repair.
begin;
alter table public.candidate_profiles
 add column germany_intake_revision bigint,
 add column germany_intake_source uuid,
 add column germany_intake_photo uuid;
insert into public.package_definitions(code,display_name,target_markets,resume_format_families,is_active,sort_order)
values ('germany','Germany',array['european-union']::public.target_market[],array['germany']::public.resume_format_family[],false,20);
insert into public.package_definitions(code,display_name,target_markets,resume_format_families,cover_letter_configuration_ref,is_active,sort_order)
select (code::text||'-germany')::public.v1_package_code, display_name||' + Germany',target_markets,
 array_append(resume_format_families,'germany'::public.resume_format_family),cover_letter_configuration_ref,false,20+sort_order
from public.package_definitions where code::text not like '%germany';

-- Renamed legacy function remains service-only and retains the seven exact grants.
alter function public.is_v1_output_entitled(public.v1_package_code,public.generated_output_kind) rename to is_legacy_output_entitled;
create function public.is_v1_output_entitled(p_package public.v1_package_code,p_output public.generated_output_kind)
returns boolean language plpgsql stable security invoker set search_path='' as $$
declare base text;
begin
 if p_package::text = 'germany' or p_package::text like '%-germany' then
  if not exists(select 1 from public.package_definitions where code=p_package and is_active and archived_at is null) then return false; end if;
  if p_output in ('germany-lebenslauf','germany-anschreiben') then return true; end if;
  if p_package::text='germany' then return false; end if;
  base := left(p_package::text,length(p_package::text)-8);
  return public.is_legacy_output_entitled(base::public.v1_package_code,p_output);
 end if;
 return public.is_legacy_output_entitled(p_package,p_output);
end; $$;
revoke all on function public.is_v1_output_entitled(public.v1_package_code,public.generated_output_kind) from public,anon,authenticated;
grant execute on function public.is_v1_output_entitled(public.v1_package_code,public.generated_output_kind) to service_role;

create function public.germany_profile_ready(p_id uuid)
returns boolean language plpgsql stable security invoker set search_path='' as $$
declare p public.candidate_profiles%rowtype; g jsonb; e record; s integer; t integer; previous_end integer; k text;
 current_month integer := extract(year from current_date)::integer*12+extract(month from current_date)::integer-1;
begin
 select * into p from public.candidate_profiles where id=p_id and archived_at is null;
 if not found then return false; end if;
 if p.selected_package_code::text <> 'germany' and p.selected_package_code::text not like '%-germany' then return true; end if;
 if not public.is_v1_output_entitled(p.selected_package_code,'germany-lebenslauf') then return false; end if;
 g := p.regional_intake->'germany';
 if g is null or coalesce(g->>'language','') not in ('en','de') or coalesce(length(trim(g->>'targetJobTitle')),0)=0
  or coalesce(length(trim(g->>'workAuthorization')),0)=0
  or p.germany_intake_revision is distinct from p.career_revision
  or p.germany_intake_source is distinct from p.existing_resume_file_id
  or p.germany_intake_photo is distinct from p.gcc_photo_file_id
  or jsonb_typeof(g->'gapReviews') is distinct from 'array'
  or jsonb_typeof(g->'letter') is distinct from 'object'
  or jsonb_array_length(coalesce(g#>'{letter,paragraphs}','[]'))=0
  or jsonb_array_length(coalesce(g#>'{letter,recipientLines}','[]'))=0
  or coalesce(length(trim(g#>>'{letter,subject}')),0)=0
  or coalesce(length(trim(g#>>'{letter,salutation}')),0)=0 then return false; end if;
 if g ? 'photograph' and (g#>>'{photograph,fileId}' is distinct from p.gcc_photo_file_id::text
   or g#>>'{photograph,consentedFileId}' is distinct from p.gcc_photo_file_id::text
   or not exists(select 1 from public.file_records f where f.id=p.gcc_photo_file_id and f.candidate_profile_id=p.id
    and f.purpose='gcc-profile-photo' and f.status='available' and f.access_level='private' and f.archived_at is null)) then return false; end if;
 -- Reject unknown dates first; uncertain roles could cover an apparent gap.
 for e in select * from public.profile_work_experiences where candidate_profile_id=p.id and archived_at is null order by start_date,end_date,id loop
  if e.start_date is null or e.start_date !~ '^(19|20)[0-9]{2}-(0[1-9]|1[0-2])$'
   or (e.is_current_role and nullif(e.end_date,'') is not null)
   or (not e.is_current_role and (e.end_date is null or e.end_date !~ '^(19|20)[0-9]{2}-(0[1-9]|1[0-2])$')) then return false; end if;
  s := left(e.start_date,4)::integer*12+right(e.start_date,2)::integer-1;
  t := case when e.is_current_role then current_month else left(e.end_date,4)::integer*12+right(e.end_date,2)::integer-1 end;
  if s>t or t>current_month then return false; end if;
  if previous_end is not null and s-previous_end-1>2 then
   k := ((previous_end+1)/12)::text||'-'||lpad(((previous_end+1)%12+1)::text,2,'0')||'/'||((s-1)/12)::text||'-'||lpad(((s-1)%12+1)::text,2,'0');
   if not exists(select 1 from jsonb_array_elements(g->'gapReviews') r where r->>'key'=k and r->'reviewed'='true'::jsonb) then return false; end if;
  end if;
  previous_end := greatest(previous_end,t);
 end loop;
 return true;
end; $$;
revoke all on function public.germany_profile_ready(uuid) from public,anon,authenticated;
grant execute on function public.germany_profile_ready(uuid) to service_role;
create or replace function public.apply_client_regional_intake_v1(
  p_profile_id uuid,
  p_actor_id uuid,
  p_expected_revision bigint,
  p_payload jsonb
)
returns bigint language plpgsql security invoker set search_path = '' as $$
declare v_revision bigint;
begin
  if p_expected_revision is null or p_expected_revision < 0
    or jsonb_typeof(p_payload) <> 'object'
    or octet_length(p_payload::text) > 40000
    or exists (
      select 1 from jsonb_object_keys(p_payload) as k(key)
      where k.key not in ('version', 'global', 'gcc', 'eu', 'germany')
    )
    or p_payload->>'version' is distinct from '1'
    or (p_payload ? 'global' and jsonb_typeof(p_payload->'global') <> 'object')
    or (p_payload ? 'gcc' and jsonb_typeof(p_payload->'gcc') <> 'object')
    or (p_payload ? 'eu' and jsonb_typeof(p_payload->'eu') <> 'object')
  then raise exception 'Invalid regional intake'; end if;

  select p.career_revision into v_revision
  from public.candidate_profiles p
  join public.user_roles r on r.candidate_profile_id = p.id
    and r.user_id = p_actor_id and r.role_code = 'client'
    and r.account_status = 'active'
  where p.id = p_profile_id and p.archived_at is null
  for update of p;
  if not found then raise exception 'Linked active client profile unavailable'; end if;
  if v_revision <> p_expected_revision then return null; end if;

  if p_payload ? 'germany' and (jsonb_typeof(p_payload->'germany') is distinct from 'object'
    or p_payload#>>'{germany,language}' not in ('en','de')) then raise exception 'Invalid Germany intake'; end if;
  if p_payload ? 'germany' and not exists(select 1 from public.candidate_profiles p where p.id=p_profile_id
    and (public.is_v1_output_entitled(p.selected_package_code,'germany-lebenslauf')
      or p.regional_intake->'germany' = p_payload->'germany')) then raise exception 'Germany not entitled'; end if;
  update public.candidate_profiles set
    germany_intake_revision = case when p_payload ? 'germany' and public.is_v1_output_entitled(selected_package_code,'germany-lebenslauf') then career_revision + case when regional_intake is distinct from p_payload then 1 else 0 end else null end,
    germany_intake_source = case when p_payload ? 'germany' and public.is_v1_output_entitled(selected_package_code,'germany-lebenslauf') then existing_resume_file_id else null end,
    germany_intake_photo = case when p_payload ? 'germany' and public.is_v1_output_entitled(selected_package_code,'germany-lebenslauf') then gcc_photo_file_id else null end,
    regional_intake = p_payload,
    -- Explicitly name career_revision in SET: the existing AFTER UPDATE OF
    -- career_revision lifecycle trigger then invalidates stale documents and
    -- enqueues the entitled outputs exactly once for the new revision.
    career_revision = career_revision + case
      when regional_intake is distinct from p_payload then 1 else 0 end,
    regional_intake_confirmed_at = now(),
    gcc_photo_consent_at = case when p_payload #>> '{gcc,photoConsent}' = 'true'
      then coalesce(gcc_photo_consent_at, now()) else null end,
    updated_by_user_id = p_actor_id,
    updated_at = now()
  where id = p_profile_id and archived_at is null;
  if not found then raise exception 'Regional intake could not be saved'; end if;
  select career_revision into v_revision from public.candidate_profiles where id = p_profile_id;
  return v_revision;
end;
$$;
create or replace function public.client_generation_confirmed(p_profile_id uuid)
returns boolean language sql volatile security invoker set search_path = '' as $$
  select exists(select 1 from public.candidate_profiles p
    where p.id = p_profile_id and p.archived_at is null and public.germany_profile_ready(p.id)
      and p.existing_resume_file_id is not null
      and p.onboarding_confirmed_revision = p.career_revision
      and p.onboarding_confirmed_source = p.existing_resume_file_id
      and p.onboarding_confirmed_photo is not distinct from p.gcc_photo_file_id
      and p.onboarding_confirmed_package = p.selected_package_code::text
      and exists(select 1 from public.file_records f where f.id = p.existing_resume_file_id
        and f.candidate_profile_id = p.id and f.purpose = 'source-resume' and f.status = 'available'
        and f.archived_at is null and f.access_level = 'private'));
$$;
create or replace function public.confirm_client_onboarding(p_profile_id uuid, p_actor_id uuid, p_revision bigint, p_source uuid, p_photo uuid, p_package text)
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
  update public.candidate_profiles set onboarding_confirmed_revision = career_revision,
    onboarding_confirmed_source = existing_resume_file_id, onboarding_confirmed_photo = gcc_photo_file_id,
    onboarding_confirmed_package = selected_package_code::text, onboarding_confirmed_at = now()
    where id = p.id;
  perform public.enqueue_entitled_document_outputs(p.id);
  return true;
end;
$$;
create or replace function public.publish_generated_document(
  p_profile_id uuid, p_output_kind public.generated_output_kind,
  p_document_id uuid, p_file_id uuid, p_object_key text,
  p_file_name text, p_byte_size bigint, p_career_revision bigint,
  p_package_code public.v1_package_code, p_mask_source_id uuid default null,
  p_job_id uuid default null, p_lease_token uuid default null)
returns table (published_document_id uuid, published_version integer)
language plpgsql security invoker set search_path = '' as $$
declare v_profile record; v_previous_file_id uuid; v_previous_version integer; v_version integer;
  v_family public.resume_format_family; v_letter public.cover_letter_type;
  v_mask boolean := p_output_kind = 'global-ats-employer-masked';
begin
  select selected_package_code, career_revision into v_profile
  from public.candidate_profiles where id = p_profile_id and archived_at is null for update;
  if not found or v_profile.selected_package_code <> p_package_code
      or v_profile.career_revision <> p_career_revision then
    raise exception 'Profile/package/revision changed before publication';
  end if;
  if not public.is_v1_output_entitled(p_package_code,case when v_mask then 'global-ats-resume'::public.generated_output_kind else p_output_kind end) then raise exception 'Output not entitled'; end if;
  if p_output_kind in ('germany-lebenslauf','germany-anschreiben') then
    perform 1 from public.package_definitions where code=p_package_code and is_active and archived_at is null for share;
    if not found or p_job_id is null then raise exception 'Approved queued generation required'; end if;
  end if;
  if p_byte_size <= 0 or p_byte_size > 10485760
      or p_object_key <> (p_profile_id::text || '/' || p_document_id::text || '/' || p_file_id::text || '.pdf')
      or p_file_name !~ '^[^/\\[:cntrl:]]{1,160}\.pdf$' then
    raise exception 'Invalid generated-file metadata';
  end if;
  if (p_job_id is not null and not exists (
    select 1 from public.document_regeneration_jobs j where j.id = p_job_id
      and j.candidate_profile_id = p_profile_id and j.output_kind = p_output_kind
      and j.source_career_revision = p_career_revision and j.status = 'processing'
      and j.lease_token = p_lease_token and j.lease_until > now())) then
    raise exception 'Regeneration lease is stale';
  end if;
  if v_mask then
    if p_mask_source_id is null or not exists (
      select 1 from public.document_records d where d.id = p_mask_source_id
        and d.candidate_profile_id = p_profile_id and d.output_kind = 'global-ats-resume'
        and d.status = 'available' and d.source_career_revision = p_career_revision) then
      raise exception 'Current unmasked source document is required';
    end if;
  elsif p_mask_source_id is not null then
    raise exception 'Only masked output may reference a source';
  end if;
  select file_record_id, version_number into v_previous_file_id, v_previous_version
    from public.document_records where candidate_profile_id = p_profile_id
      and output_kind = p_output_kind order by version_number desc limit 1;
  v_version := coalesce(v_previous_version, 0) + 1;
  if p_output_kind = 'germany-anschreiben' then
    v_letter := 'germany';
  elsif p_output_kind in ('general-corporate-cover-letter',
      'international-relocation-cover-letter','technology-startup-cover-letter') then
    v_letter := replace(p_output_kind::text, '-cover-letter', '')::public.cover_letter_type;
  else
    v_family := case when p_output_kind in ('global-ats-resume','global-ats-employer-masked') then 'global-ats'
      when p_output_kind::text like 'domestic-resume-%' then 'domestic'
      when p_output_kind = 'gcc-resume' then 'gcc-middle-east'
      when p_output_kind = 'germany-lebenslauf' then 'germany'
      else 'europass-european-union' end;
  end if;
  update public.document_records set status = 'superseded', updated_at = now()
    where candidate_profile_id = p_profile_id and output_kind = p_output_kind
      and status = 'available' and archived_at is null;
  insert into public.file_records (id, candidate_profile_id, purpose, original_file_name,
    stored_file_name, mime_type, file_extension, size_bytes, storage_bucket_name,
    storage_object_key, access_level, status, version_number, replaces_file_id, uploaded_at)
  values (p_file_id, p_profile_id, 'generated-document', p_file_name,
    p_file_id::text || '.pdf', 'application/pdf', 'pdf', p_byte_size,
    'candidate-documents-private', p_object_key, 'private', 'available',
    v_version, v_previous_file_id, now());
  insert into public.document_records (id, candidate_profile_id, category, origin,
    status, version_number, package_code, resume_format_family, cover_letter_type,
    is_privacy_masked, privacy_mask_source_document_id, file_record_id,
    file_name_stem, file_extension, generated_at, output_kind, source_career_revision)
  values (p_document_id, p_profile_id,
    case when v_letter is null then 'resume' else 'cover-letter' end::public.document_category,
    'generated', 'available', v_version, p_package_code, v_family, v_letter,
    v_mask, p_mask_source_id, p_file_id,
    left(p_file_name, length(p_file_name) - 4), 'pdf', now(), p_output_kind, p_career_revision);
  if p_job_id is not null then
    update public.document_regeneration_jobs set status = 'completed',
      lease_token = null, lease_until = null, completed_at = now(), updated_at = now()
      where id = p_job_id and lease_token = p_lease_token and status = 'processing';
  end if;
  published_document_id := p_document_id; published_version := v_version;
  return next;
end $$;

alter table public.document_ats_assessments drop constraint document_ats_assessments_algorithm_version_check;
alter table public.document_ats_assessments add constraint document_ats_assessments_algorithm_version_check
 check (algorithm_version in ('zevantaa-document-ats-v1','zevantaa-document-ats-de-v1'));
alter table public.document_ats_assessments drop constraint document_ats_assessments_resume_output_check;
alter table public.document_ats_assessments add constraint document_ats_assessments_resume_output_check
 check (source_kind='original' or output_kind in ('global-ats-resume','domestic-resume-1','domestic-resume-2',
 'domestic-resume-3','domestic-resume-4','domestic-resume-5','gcc-resume','europass-eu-resume','germany-lebenslauf'));
create or replace function public.enqueue_document_ats_assessment_for_generated()
returns trigger language plpgsql security invoker set search_path = '' as $$
declare algorithm text := 'zevantaa-document-ats-v1'; source_id uuid;
begin
  if new.origin = 'generated' and new.status = 'available'
      and new.file_record_id is not null and new.output_kind is not null
      and new.output_kind in (
        'global-ats-resume', 'domestic-resume-1', 'domestic-resume-2',
        'domestic-resume-3', 'domestic-resume-4', 'domestic-resume-5',
        'gcc-resume', 'europass-eu-resume', 'germany-lebenslauf'
      )
      and new.archived_at is null and not new.is_privacy_masked then
    if new.output_kind='germany-lebenslauf' then
      select case when regional_intake#>>'{germany,language}'='de' then 'zevantaa-document-ats-de-v1' else 'zevantaa-document-ats-v1' end,
        existing_resume_file_id into algorithm,source_id from public.candidate_profiles where id=new.candidate_profile_id;
      insert into public.document_ats_assessments(candidate_profile_id,source_kind,source_file_id,algorithm_version)
        values(new.candidate_profile_id,'original',source_id,algorithm) on conflict(source_file_id,algorithm_version) do nothing;
    end if;
    insert into public.document_ats_assessments (
      candidate_profile_id, source_kind, source_file_id, document_record_id,
      output_kind, document_version, algorithm_version
    ) values (
      new.candidate_profile_id, 'generated', new.file_record_id, new.id,
      new.output_kind, new.version_number, algorithm
    ) on conflict (source_file_id, algorithm_version) do nothing;
  end if;
  return new;
end;
$$;
-- Explicit browser snapshot is checked while holding the same profile lock used by publication.
create function public.apply_client_germany_intake(p_profile_id uuid,p_actor_id uuid,p_expected_revision bigint,
 p_payload jsonb,p_source uuid,p_photo uuid)
returns bigint language plpgsql security invoker set search_path='' as $$
declare p public.candidate_profiles%rowtype;
begin
 select c.* into p from public.candidate_profiles c join public.user_roles r on r.candidate_profile_id=c.id
  and r.user_id=p_actor_id and r.role_code='client' and r.account_status='active'
  where c.id=p_profile_id and c.archived_at is null for update of c;
 if not found then raise exception 'Linked active client unavailable'; end if;
 if p.career_revision is distinct from p_expected_revision or p.existing_resume_file_id is distinct from p_source
  or p.gcc_photo_file_id is distinct from p_photo then return null; end if;
 if not public.is_v1_output_entitled(p.selected_package_code,'germany-lebenslauf') then raise exception 'Germany not entitled'; end if;
 if p_payload#>'{germany,photograph}' is not null then
  if p_photo is null or p_payload#>>'{germany,photograph,fileId}' is distinct from p_photo::text
   or p_payload#>>'{germany,photograph,consentedFileId}' is distinct from p_photo::text then raise exception 'Photo consent mismatch'; end if;
  p_payload := jsonb_set(p_payload,'{germany,photograph,consentAt}',to_jsonb(now()::text));
 end if;
 return public.apply_client_regional_intake_v1(p_profile_id,p_actor_id,p_expected_revision,p_payload);
end; $$;
revoke all on function public.apply_client_germany_intake(uuid,uuid,bigint,jsonb,uuid,uuid) from public,anon,authenticated;
grant execute on function public.apply_client_germany_intake(uuid,uuid,bigint,jsonb,uuid,uuid) to service_role;
-- Additive result column; parameters unchanged. Existing callers ignore it.
drop function public.claim_document_ats_assessment();
create function public.claim_document_ats_assessment()
returns table (
  assessment_id uuid, candidate_profile_id uuid, source_kind text,
  source_file_id uuid, document_record_id uuid, lease_token uuid, algorithm_version text
)
language plpgsql security invoker set search_path = '' as $$
begin
  update public.document_ats_assessments a
  set status = 'processing', lease_token = gen_random_uuid(),
      lease_until = now() + interval '6 minutes', attempts = a.attempts + 1,
      updated_at = now(), last_error_code = null
  where a.id = (
    select q.id from public.document_ats_assessments q
    join public.candidate_profiles p on p.id = q.candidate_profile_id
      and p.archived_at is null
    join public.user_roles r on r.candidate_profile_id = q.candidate_profile_id
      and r.role_code = 'client' and r.account_status = 'active'
    where q.attempts < 3 and q.next_attempt_at <= now()
      and (q.status in ('pending','failed')
        or (q.status = 'processing' and q.lease_until < now()))
    order by q.next_attempt_at, q.created_at, q.id
    limit 1 for update of q skip locked
  )
  returning a.id, a.candidate_profile_id, a.source_kind,
    a.source_file_id, a.document_record_id, a.lease_token, a.algorithm_version
  into assessment_id, candidate_profile_id, source_kind,
    source_file_id, document_record_id, lease_token, algorithm_version;
  if assessment_id is not null then return next; end if;
end;
$$;
revoke all on function public.claim_document_ats_assessment() from public,anon,authenticated;
grant execute on function public.claim_document_ats_assessment() to service_role;
-- Changed facts require a new client confirmation. Never carry obsolete or
-- no-longer-entitled work to the new revision; confirmation enqueues once.
create or replace function public.invalidate_generated_documents_on_career_change()
returns trigger language plpgsql security invoker set search_path='' as $$
begin
 if new.career_revision = old.career_revision then return new; end if;
 update public.document_regeneration_jobs set status='failed',attempts=3,lease_token=null,lease_until=null,
  last_error_code='profile-changed',updated_at=now()
 where candidate_profile_id=new.id and source_career_revision<new.career_revision and status in ('pending','processing','failed');
 update public.document_records set status='outdated',updated_at=now()
 where candidate_profile_id=new.id and status='available' and origin='generated' and output_kind is not null and archived_at is null;
 return new;
end; $$;
commit;
