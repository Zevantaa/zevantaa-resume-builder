-- One private query returns the latest immutable activation for every template family.
begin;
create index if not exists template_studio_activation_family_latest_idx
  on public.template_studio_activation_events(output_kind,id desc);
create function public.get_template_studio_latest_activations(p_actor_id uuid)
returns table(output_kind text,event_id bigint,draft_id text)
language plpgsql stable security invoker set search_path='' as $$
begin
  if p_actor_id is null or not exists(select 1 from public.user_roles r where
    r.user_id=p_actor_id and r.role_code='admin' and r.account_status='active')
  then raise exception 'Active administrator required'; end if;
  return query
    select distinct on (e.output_kind) e.output_kind::text,e.id::bigint,e.draft_id
    from public.template_studio_activation_events e
    order by e.output_kind,e.id desc;
end $$;
revoke all on function public.get_template_studio_latest_activations(uuid)
  from public,anon,authenticated;
grant execute on function public.get_template_studio_latest_activations(uuid)
  to service_role;
commit;