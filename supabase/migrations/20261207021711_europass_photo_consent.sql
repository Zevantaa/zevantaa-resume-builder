begin;
-- Reuse the private regional portrait; never copy objects or infer consent from GCC.
alter table public.candidate_profiles add column eu_photo_consent_at timestamptz;

create function public.guard_eu_photo_consent()
returns trigger language plpgsql security invoker set search_path = '' as $$
begin
  if tg_op = 'UPDATE' and new.gcc_photo_file_id is distinct from old.gcc_photo_file_id then
    new.regional_intake := new.regional_intake #- '{eu,photoConsent}' #- '{eu,photoFileId}';
    new.eu_photo_consent_at := null;
    return new;
  end if;
  if new.regional_intake #> '{eu,photoConsent}' = 'true'::jsonb then
    -- Unchanged historical facts can remain after package removal, but grant no consent.
    if not public.is_v1_output_entitled(new.selected_package_code, 'europass-eu-resume') then
      if tg_op = 'INSERT' or new.regional_intake->'eu' is distinct from old.regional_intake->'eu' then
        raise exception 'EU photograph not entitled';
      end if;
      new.eu_photo_consent_at := null;
      new.regional_intake := new.regional_intake #- '{eu,photoConsent}' #- '{eu,photoFileId}';
      return new;
    end if;
    if new.gcc_photo_file_id is null or new.regional_intake #>> '{eu,photoFileId}' is distinct from new.gcc_photo_file_id::text
      or not exists(select 1 from public.file_records f where f.id = new.gcc_photo_file_id
        and f.candidate_profile_id = new.id and f.purpose = 'gcc-profile-photo'
        and f.status = 'available' and f.archived_at is null and f.access_level = 'private'
        and f.storage_bucket_name = 'candidate-intake-private'
        and f.size_bytes between 1 and 2097152
        and f.storage_object_key = new.id::text || '/gcc-profile-photo/' || f.id::text || '.' || f.file_extension::text) then
      raise exception 'EU photograph requires the current private file';
    end if;
    new.eu_photo_consent_at := case when tg_op = 'UPDATE' and old.regional_intake #> '{eu,photoConsent}' = 'true'::jsonb
      and old.regional_intake #>> '{eu,photoFileId}' = new.gcc_photo_file_id::text then coalesce(old.eu_photo_consent_at, now()) else now() end;
  else
    new.eu_photo_consent_at := null;
  end if;
  return new;
end;
$$;
create trigger candidate_profiles_eu_photo_consent before insert or update of regional_intake, gcc_photo_file_id, selected_package_code
on public.candidate_profiles for each row execute function public.guard_eu_photo_consent();
revoke all on function public.guard_eu_photo_consent() from public, anon, authenticated;
-- Existing photo replacement revision trigger and publication lease/revision guards
-- invalidate old confirmations and reject in-flight stale documents. No historical
-- document, file, Auth account, package grant or Storage object is changed here.
commit;
