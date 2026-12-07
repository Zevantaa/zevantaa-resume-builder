-- Supabase service_role cannot SELECT from protected auth.users in real GoTrue.
-- Preserve the snapshot gate without granting the application Auth table access.
-- The helper returns only a boolean and has no browser EXECUTE grant.
begin;

create function public.client_temporary_password_replaced(p_user_id uuid)
returns boolean language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from auth.users u
    where u.id = p_user_id
      and coalesce(u.raw_app_meta_data->>'must_change_password', 'false') = 'false'
  );
$$;
revoke all on function public.client_temporary_password_replaced(uuid) from public, anon, authenticated;
grant execute on function public.client_temporary_password_replaced(uuid) to service_role;

-- Recreate the existing service-only onboarding RPC with identical checks,
-- replacing direct Auth-table SELECT with the narrow SECURITY DEFINER helper.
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
  if not public.client_temporary_password_replaced(p_actor_id) then return false; end if;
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
revoke all on function public.confirm_client_onboarding(uuid,uuid,bigint,uuid,uuid,text)
  from public, anon, authenticated;
grant execute on function public.confirm_client_onboarding(uuid,uuid,bigint,uuid,uuid,text)
  to service_role;
comment on function public.client_temporary_password_replaced(uuid) is
  'Boolean-only check for a verified account after temporary-password replacement. Server-only EXECUTE; no direct Auth data exposed.';
commit;
