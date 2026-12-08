-- Client-directed onboarding deferral is navigation-only: it never supplies career facts,
-- confirms documents or relaxes publication/authorization checks.
begin;

create table public.client_regional_deferrals (
  candidate_profile_id uuid primary key references public.candidate_profiles(id) on delete restrict,
  source_file_id uuid not null references public.file_records(id),
  package_code text not null,
  skipped_groups text[] not null default '{}',
  skip_all boolean not null default false,
  updated_at timestamptz not null default now(),
  constraint valid_regional_deferral_groups check (
    skipped_groups <@ array[
      'global-market','global-title','germany','gcc-nationality','gcc-visa',
      'gcc-notice','gcc-languages','eu-language','eu-authorization','eu-cefr'
    ]::text[]
  ),
  constraint unique_regional_deferral_groups check (
    cardinality(skipped_groups) = (select count(distinct g) from unnest(skipped_groups) g)
  )
);
alter table public.client_regional_deferrals enable row level security;
revoke all on public.client_regional_deferrals from public, anon, authenticated;
grant select,insert,update on public.client_regional_deferrals to service_role;

create function public.save_client_regional_deferral(
  p_profile_id uuid, p_actor_id uuid, p_expected_revision bigint,
  p_source_id uuid, p_package_code text, p_group text, p_defer boolean
) returns boolean language plpgsql security invoker set search_path = '' as $$
declare p record; previous record; groups text[] := '{}'; all_skipped boolean := false;
begin
  if p_group not in ('all','global-market','global-title','germany','gcc-nationality',
    'gcc-visa','gcc-notice','gcc-languages','eu-language','eu-authorization','eu-cefr')
    or p_defer is null then return false; end if;
  select c.career_revision,c.existing_resume_file_id,c.selected_package_code
    into p from public.candidate_profiles c
    join public.user_roles r on r.candidate_profile_id=c.id
      and r.user_id=p_actor_id and r.role_code='client' and r.account_status='active'
    where c.id=p_profile_id and c.archived_at is null for update of c;
  if not found or p.career_revision is distinct from p_expected_revision
    or p.existing_resume_file_id is distinct from p_source_id
    or p.selected_package_code::text is distinct from p_package_code
    or p.existing_resume_file_id is null then return false; end if;
  select * into previous from public.client_regional_deferrals
    where candidate_profile_id=p_profile_id for update;
  if found and previous.source_file_id=p_source_id and previous.package_code=p_package_code then
    groups := previous.skipped_groups;
    all_skipped := previous.skip_all;
  end if;
  if p_group='all' then
    all_skipped := p_defer;
  elsif p_defer then
    groups := array(select distinct unnest(groups || array[p_group]) order by 1);
  else
    groups := array_remove(groups,p_group);
  end if;
  insert into public.client_regional_deferrals
    (candidate_profile_id,source_file_id,package_code,skipped_groups,skip_all,updated_at)
  values(p_profile_id,p_source_id,p_package_code,groups,all_skipped,now())
  on conflict(candidate_profile_id) do update
    set source_file_id=excluded.source_file_id,package_code=excluded.package_code,
      skipped_groups=excluded.skipped_groups,skip_all=excluded.skip_all,updated_at=now();
  return true;
end;
$$;
revoke all on function public.save_client_regional_deferral(uuid,uuid,bigint,uuid,text,text,boolean)
  from public,anon,authenticated;
grant execute on function public.save_client_regional_deferral(uuid,uuid,bigint,uuid,text,text,boolean)
  to service_role;
commit;
