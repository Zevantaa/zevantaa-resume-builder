-- Synthetic database contract for admin-only immutable Template Studio drafts.
-- This runs only in the verified throwaway PostgreSQL fixture.
insert into auth.users(id,raw_app_meta_data)
values ('abababab-abab-4bab-8bab-abababababab','{}');
insert into public.user_roles(user_id,role_code,account_status)
values ('abababab-abab-4bab-8bab-abababababab','admin','active');

do $$
declare manifest jsonb; h text := repeat('a',64); other text := repeat('b',64);
begin
  manifest := '{"schemaVersion":1,"outputKind":"global-ats-resume","title":"Fictional","pageSize":"A4","accentColor":"#0F2042","blocks":[{"kind":"field","field":"identity.fullName"}]}'::jsonb;
  if has_table_privilege('authenticated','public.template_studio_drafts','insert') or
     has_table_privilege('anon','public.template_studio_drafts','select') or
     has_table_privilege('authenticated','public.template_studio_drafts','select') then
    raise exception 'Browser can access private Studio draft records';
  end if;
  insert into public.template_studio_drafts(id,content_hash,output_kind,title,manifest,created_by_user_id)
  values ('studio-draft-sha256-'||h,h,'global-ats-resume','Fictional',manifest,
    'abababab-abab-4bab-8bab-abababababab');
  if (select count(*) from public.template_studio_drafts where content_hash=h) <> 1 then
    raise exception 'Draft insert failed';
  end if;
  begin
    insert into public.template_studio_drafts(id,content_hash,output_kind,title,manifest,created_by_user_id)
    values ('studio-draft-sha256-'||other,other,'global-ats-resume','Fictional',manifest,
    '22222222-2222-4222-8222-222222222222');
    raise exception 'Non-admin was allowed to create a draft';
  exception when others then
    if sqlerrm='Non-admin was allowed to create a draft' then raise; end if;
  end;
  begin
    update public.template_studio_drafts set title='changed' where content_hash=h;
    raise exception 'Published draft could mutate';
  exception when others then
    if sqlerrm='Published draft could mutate' then raise; end if;
  end;
  begin
    delete from public.template_studio_drafts where content_hash=h;
    raise exception 'Published draft could be deleted';
  exception when others then
    if sqlerrm='Published draft could be deleted' then raise; end if;
  end;
  if (select count(*) from public.template_studio_drafts where content_hash=h) <> 1 then
    raise exception 'Immutable snapshot lost';
  end if;
end $$;

-- Production-like activation record checks. The source draft remains immutable.
do $$
declare
  admin_id uuid := 'abababab-abab-4bab-8bab-abababababab';
  hash_id text := 'studio-draft-sha256-' || repeat('a',64);
  first_id bigint; second_id bigint; restored_id bigint;
begin
  if has_table_privilege('authenticated','public.template_studio_activation_events','insert') or
     has_table_privilege('anon','public.template_studio_activation_events','select') or
     has_function_privilege('authenticated',
       'public.record_template_studio_activation(public.generated_output_kind,text,bigint,uuid)','execute') then
    raise exception 'Browser role can access Template Studio activation controls';
  end if;
  first_id := public.record_template_studio_activation('global-ats-resume',hash_id,0,admin_id);
  if first_id is null then raise exception 'Initial activation failed'; end if;
  begin
    perform public.record_template_studio_activation('global-ats-resume',hash_id,0,admin_id);
    raise exception 'Stale activation revision accepted';
  exception when others then
    if sqlerrm = 'Stale activation revision accepted' then raise; end if;
  end;
  begin
    perform public.record_template_studio_activation('gcc-resume',hash_id,0,admin_id);
    raise exception 'Cross-kind draft activated';
  exception when others then
    if sqlerrm = 'Cross-kind draft activated' then raise; end if;
  end;
  second_id := public.record_template_studio_activation('global-ats-resume',hash_id,first_id,admin_id);
  restored_id := public.record_template_studio_activation('global-ats-resume',null,second_id,admin_id);
  if (select count(*) from public.template_studio_activation_events where output_kind='global-ats-resume') <> 3 then
    raise exception 'Activation history was overwritten';
  end if;
  if (select action from public.template_studio_activation_events where id=restored_id) <> 'restore_builtin' then
    raise exception 'Built-in rollback record incorrect';
  end if;
  begin
    update public.template_studio_activation_events set action='activate' where id=first_id;
    raise exception 'Activation history was mutable';
  exception when others then
    if sqlerrm = 'Activation history was mutable' then raise; end if;
  end;
  begin
    perform public.record_template_studio_activation('global-ats-resume',hash_id,restored_id,
      '22222222-2222-4222-8222-222222222222');
    raise exception 'Non-admin activation succeeded';
  exception when others then
    if sqlerrm = 'Non-admin activation succeeded' then raise; end if;
  end;
end $$;
