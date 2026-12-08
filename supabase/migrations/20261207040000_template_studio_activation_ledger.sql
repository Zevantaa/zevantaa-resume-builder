-- Immutable Template Studio activation ledger.
-- Activation remains metadata-only until a reviewed runtime adapter is enabled.
-- Never overwrites template snapshots or existing generated PDFs.
begin;

create table public.template_studio_activation_events (
  id bigint generated always as identity primary key,
  output_kind public.generated_output_kind not null,
  draft_id text references public.template_studio_drafts(id),
  previous_event_id bigint references public.template_studio_activation_events(id),
  action text not null check (action in ('activate','restore_builtin')),
  created_by_user_id uuid not null references auth.users(id),
  created_at timestamptz not null default now(),
  constraint studio_activation_action_target check (
    (action = 'activate' and draft_id is not null) or
    (action = 'restore_builtin' and draft_id is null)
  )
);
create index studio_activation_lookup on public.template_studio_activation_events(output_kind,id desc);
alter table public.template_studio_activation_events enable row level security;
revoke all on public.template_studio_activation_events from public, anon, authenticated;
grant select, insert on public.template_studio_activation_events to service_role;

create function public.guard_template_studio_activation_immutable()
returns trigger language plpgsql security invoker set search_path = '' as $$
begin
  raise exception 'Template activation history is immutable';
end;
$$;
create trigger studio_activation_immutable before update or delete on public.template_studio_activation_events
  for each row execute function public.guard_template_studio_activation_immutable();
revoke all on function public.guard_template_studio_activation_immutable() from public, anon, authenticated;

-- Fail closed for direct service-role inserts: require a valid active admin,
-- a matching immutable draft, and a truthful previous-event pointer.
create function public.guard_template_studio_activation_insert()
returns trigger language plpgsql security invoker set search_path = '' as $$
declare current_id bigint;
begin
  if not exists (
    select 1 from public.user_roles r where r.user_id = new.created_by_user_id
      and r.role_code = 'admin' and r.account_status = 'active'
  ) then raise exception 'Active administrator required'; end if;
  if new.draft_id is not null and not exists (
    select 1 from public.template_studio_drafts d where d.id = new.draft_id
      and d.output_kind = new.output_kind and d.status = 'draft'
  ) then raise exception 'Unknown or mismatched immutable template draft'; end if;
  select id into current_id from public.template_studio_activation_events
    where output_kind = new.output_kind order by id desc limit 1;
  if new.previous_event_id is distinct from current_id then
    raise exception 'Stale Template Studio activation';
  end if;
  return new;
end;
$$;
create trigger studio_activation_validated before insert on public.template_studio_activation_events
  for each row execute function public.guard_template_studio_activation_insert();
revoke all on function public.guard_template_studio_activation_insert() from public, anon, authenticated;

-- A transaction-scoped advisory lock serializes writes for an output kind.
-- Expected event ID is mandatory (0 means no previous activation).
create function public.record_template_studio_activation(
  p_output_kind public.generated_output_kind,
  p_draft_id text,
  p_expected_event_id bigint,
  p_actor_user_id uuid
) returns bigint language plpgsql security invoker set search_path = '' as $$
declare current_id bigint; new_id bigint; operation text;
begin
  if p_actor_user_id is null or p_expected_event_id is null then
    raise exception 'Actor and expected revision required';
  end if;
  perform pg_advisory_xact_lock(hashtextextended('studio:' || p_output_kind::text,0));
  select id into current_id from public.template_studio_activation_events
    where output_kind = p_output_kind order by id desc limit 1;
  if coalesce(current_id,0) <> p_expected_event_id then
    raise exception 'Template activation changed; reload before retrying';
  end if;
  operation := case when p_draft_id is null then 'restore_builtin' else 'activate' end;
  insert into public.template_studio_activation_events(
    output_kind,draft_id,previous_event_id,action,created_by_user_id
  ) values (p_output_kind,p_draft_id,current_id,operation,p_actor_user_id)
  returning id into new_id;
  return new_id;
end;
$$;
revoke all on function public.record_template_studio_activation(public.generated_output_kind,text,bigint,uuid) from public, anon, authenticated;
grant execute on function public.record_template_studio_activation(public.generated_output_kind,text,bigint,uuid) to service_role;

comment on table public.template_studio_activation_events is
  'Append-only audited activation history. Historical PDFs and drafts remain immutable; runtime adapter is separately gated.';
commit;
