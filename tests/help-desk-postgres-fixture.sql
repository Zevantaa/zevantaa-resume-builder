-- Isolated synthetic database rehearsal for Help Desk permissions and revisions.
do $$
declare v_article_id uuid; first_revision integer; old_count integer;
begin
  if has_table_privilege('authenticated','public.help_articles','select')
    or has_table_privilege('authenticated','public.help_support_requests','select')
    or has_table_privilege('authenticated','public.help_article_feedback','insert')
    or has_table_privilege('anon','public.help_articles','select')
  then raise exception 'Help Desk exposes private server-owned tables'; end if;
  select count(*) into old_count from public.help_articles where status='published';
  if old_count<10 then raise exception 'Help Desk seed knowledge is incomplete'; end if;
  select id, revision into v_article_id,first_revision from public.help_articles
    where title='How do I complete my resume onboarding?';
  if v_article_id is null then raise exception 'Onboarding knowledge article missing'; end if;
  update public.help_articles set summary='Reviewed and confirmed fictional support answer.',
    revision=revision+1 where id=v_article_id;
  if not exists(select 1 from public.help_article_revisions
    where article_id=v_article_id and revision=first_revision)
  then raise exception 'Knowledge version history was not retained'; end if;
  begin
    update public.help_article_revisions set title='tampered' where article_id=v_article_id;
    raise exception 'Immutable historical knowledge was changed';
  exception when others then
    if sqlerrm='Immutable historical knowledge was changed' then raise; end if;
  end;
end $$;
