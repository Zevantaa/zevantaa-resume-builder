-- Atomic document-version audit for all Template Studio selected PDF outputs.
-- Apply after the enqueue-time pin migration, BEFORE deploying dependent code.
begin;
create table public.template_studio_document_versions (
  document_id uuid primary key references public.document_records(id) on delete restrict,
  output_kind public.generated_output_kind not null,
  studio_template_draft_id text references public.template_studio_drafts(id),
  created_at timestamptz not null default now()
);
create index template_studio_document_draft_idx on
  public.template_studio_document_versions(studio_template_draft_id,created_at desc);
alter table public.template_studio_document_versions enable row level security;
revoke all on public.template_studio_document_versions from public, anon, authenticated;
grant select, insert on public.template_studio_document_versions to service_role;

-- The preexisting immutable activation guard prohibits UPDATE and DELETE.
create trigger template_studio_document_versions_immutable
before update or delete on public.template_studio_document_versions
for each row execute function public.guard_template_studio_activation_immutable();

-- Single-transaction wrapper: publish first under the existing guarded RPC,
-- then record the exact immutable Studio version. Failure rolls back BOTH rows.
create function public.publish_studio_generated_document(
  p_profile_id uuid, p_output_kind public.generated_output_kind,
  p_document_id uuid, p_file_id uuid, p_object_key text,
  p_file_name text, p_byte_size bigint, p_career_revision bigint,
  p_package_code public.v1_package_code, p_mask_source_id uuid default null,
  p_job_id uuid default null, p_lease_token uuid default null,
  p_studio_draft_id text default null
) returns table(published_document_id uuid, published_version integer)
language plpgsql security invoker set search_path = '' as $$
declare
  v_document_id uuid;
  v_version integer;
  v_pinned text;
begin
  if p_output_kind = 'global-ats-employer-masked' and p_studio_draft_id is not null then
    raise exception 'Masked exports must use the built-in private renderer';
  end if;
  if p_studio_draft_id is not null and not exists (
    select 1 from public.template_studio_drafts d
    where d.id = p_studio_draft_id
      and d.output_kind = p_output_kind and d.status = 'draft'
  ) then
    raise exception 'Studio draft mismatches the generated document kind';
  end if;
  if p_job_id is not null then
    select j.studio_template_draft_id into v_pinned
    from public.document_regeneration_jobs j
    where j.id = p_job_id and j.lease_token = p_lease_token
      and j.candidate_profile_id = p_profile_id
      and j.output_kind = p_output_kind and j.status = 'processing'
      and j.lease_until > now();
    if not found then raise exception 'Studio job lease is stale'; end if;
    -- An active Studio render must match the immutable job pin. When the
    -- runtime switch is off, the built-in output intentionally records null.
    if p_studio_draft_id is not null and p_studio_draft_id is distinct from v_pinned then
      raise exception 'Studio template changed after job enqueue';
    end if;
  end if;
  select r.published_document_id,r.published_version
    into v_document_id,v_version
  from public.publish_generated_document(
    p_profile_id => p_profile_id, p_output_kind => p_output_kind,
    p_document_id => p_document_id, p_file_id => p_file_id,
    p_object_key => p_object_key, p_file_name => p_file_name,
    p_byte_size => p_byte_size, p_career_revision => p_career_revision,
    p_package_code => p_package_code, p_mask_source_id => p_mask_source_id,
    p_job_id => p_job_id, p_lease_token => p_lease_token
  ) r;
  if v_document_id is distinct from p_document_id or v_version is null then
    raise exception 'Studio document could not be published';
  end if;
  insert into public.template_studio_document_versions (
    document_id,output_kind,studio_template_draft_id
  ) values(p_document_id,p_output_kind,p_studio_draft_id);
  published_document_id := v_document_id;
  published_version := v_version;
  return next;
end;
$$;
revoke all on function public.publish_studio_generated_document(
  uuid,public.generated_output_kind,uuid,uuid,text,text,bigint,bigint,
  public.v1_package_code,uuid,uuid,uuid,text
) from public,anon,authenticated;
grant execute on function public.publish_studio_generated_document(
  uuid,public.generated_output_kind,uuid,uuid,text,text,bigint,bigint,
  public.v1_package_code,uuid,uuid,uuid,text
) to service_role;
commit;
