-- Safe synthetic role boundary and paging checks. No production access.
do $$
declare r jsonb;
begin
  if has_function_privilege('authenticated',
    'public.admin_directory_page_v1(uuid,text,text,text,integer)','execute')
  then raise exception 'Browser role may query private directory'; end if;
  begin
    perform public.admin_directory_page_v1(
      '22222222-2222-4222-8222-222222222222','','','all',1);
    raise exception 'Client-role directory bypass';
  exception when others then
    if sqlerrm='Client-role directory bypass' then raise; end if;
  end;
  r:=public.admin_directory_page_v1('abababab-abab-4bab-8bab-abababababab','','','all',1);
  if (r->>'clients')::integer<1 or jsonb_typeof(r->'rows')<>'array'
     or (r->>'currentPage')::integer<>1 then
    raise exception 'Admin directory did not return verified page'; end if;
  r:=public.admin_directory_page_v1('abababab-abab-4bab-8bab-abababababab',
    'NONEXISTENT-FICTIONAL-NAME','','all',999);
  if (r->>'totalMatching')::integer<>0 or (r->>'currentPage')::integer<>1 then
    raise exception 'Empty admin search must clamp page'; end if;
end $$;
