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
