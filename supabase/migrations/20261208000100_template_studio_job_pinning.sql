-- Pin an immutable Studio template to each new document job at enqueue time.
-- Null means built-in renderer. Existing jobs retain their built-in selection.
-- This migration is additive and MUST be rehearsed against a restored database.
begin;
alter table public.document_regeneration_jobs
  add column studio_template_draft_id text
  references public.template_studio_drafts(id);

create function public.pin_template_studio_job_version()
returns trigger language plpgsql security invoker set search_path = '' as $$
begin
  if new.output_kind = 'global-ats-employer-masked' then
    new.studio_template_draft_id := null;
  else
    select e.draft_id into new.studio_template_draft_id
    from public.template_studio_activation_events e
    where e.output_kind = new.output_kind
    order by e.id desc limit 1;
  end if;
  return new;
end
$$;

create trigger studio_pin_new_regeneration_job
before insert on public.document_regeneration_jobs
for each row execute function public.pin_template_studio_job_version();

create function public.guard_template_studio_job_pin()
returns trigger language plpgsql security invoker set search_path = '' as $$
begin
  if new.studio_template_draft_id is distinct from old.studio_template_draft_id then
    raise exception 'Pinned Studio template is immutable for the document job';
  end if;
  return new;
end
$$;

create trigger studio_job_pin_immutable
before update on public.document_regeneration_jobs
for each row execute function public.guard_template_studio_job_pin();

revoke all on function public.pin_template_studio_job_version()
  from public, anon, authenticated;
revoke all on function public.guard_template_studio_job_pin()
  from public, anon, authenticated;

comment on column public.document_regeneration_jobs.studio_template_draft_id
  is 'Immutable enqueue-time template snapshot; null keeps the built-in renderer, including for older jobs.';
commit;
