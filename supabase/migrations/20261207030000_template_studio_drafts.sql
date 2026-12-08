-- Admin Template Studio: immutable draft snapshots only; no publication/activation.
-- Apply ONLY after earlier migrations on an authorized, isolated environment.
begin;

create table public.template_studio_drafts (
  id text primary key,
  content_hash text not null unique,
  output_kind public.generated_output_kind not null,
  title text not null,
  schema_version integer not null default 1 check (schema_version = 1),
  manifest jsonb not null,
  created_by_user_id uuid not null references auth.users(id),
  created_at timestamptz not null default now(),
  status text not null default 'draft' check (status = 'draft'),
  constraint studio_draft_hash check (content_hash ~ '^[0-9a-f]{64}$'),
  constraint studio_draft_id check (id = 'studio-draft-sha256-' || content_hash),
  constraint studio_draft_size check (octet_length(manifest::text) <= 24576),
  constraint studio_draft_shape check (
    jsonb_typeof(manifest) = 'object'
    and manifest->>'schemaVersion' = '1'
    and manifest->>'outputKind' = output_kind::text
    and jsonb_typeof(manifest->'blocks') = 'array'
    and jsonb_array_length(manifest->'blocks') between 1 and 24
  )
);

alter table public.template_studio_drafts enable row level security;
revoke all on public.template_studio_drafts from public, anon, authenticated;
grant select, insert on public.template_studio_drafts to service_role;

-- Database-level administrative identity check: service key alone must not
-- allow a record to be attributed to a non-admin or inactive account.
create function public.guard_template_studio_draft_insert()
returns trigger language plpgsql security invoker set search_path = '' as $$
begin
  if not exists (
    select 1 from public.user_roles r
    where r.user_id = new.created_by_user_id
      and r.role_code = 'admin' and r.account_status = 'active'
  ) then raise exception 'Active administrator required for template draft creation'; end if;
  return new;
end;
$$;
create trigger template_studio_admin_only_insert before insert on public.template_studio_drafts
for each row execute function public.guard_template_studio_draft_insert();
revoke all on function public.guard_template_studio_draft_insert() from public, anon, authenticated;

-- Historical draft snapshots are never altered or deleted. Future publish/
-- rollback features must use separate audited activation records.
create function public.forbid_template_studio_draft_mutation()
returns trigger language plpgsql security invoker set search_path = '' as $$
begin
  raise exception 'Template draft snapshots are immutable';
end;
$$;
create trigger template_studio_draft_immutable before update or delete on public.template_studio_drafts
for each row execute function public.forbid_template_studio_draft_mutation();
revoke all on function public.forbid_template_studio_draft_mutation() from public, anon, authenticated;

comment on table public.template_studio_drafts is
  'Admin-authored inert, versioned design manifests. Draft only: no direct rendering or activation.';
commit;
