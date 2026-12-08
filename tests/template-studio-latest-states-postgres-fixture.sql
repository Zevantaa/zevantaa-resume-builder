do $$
declare count_rows int;
begin
  if has_function_privilege('authenticated',
    'public.get_template_studio_latest_activations(uuid)','execute')
  then raise exception 'Browser may read private Studio activation list'; end if;
  begin
    perform public.get_template_studio_latest_activations('22222222-2222-4222-8222-222222222222');
    raise exception 'Client obtained Studio activation list';
  exception when others then
    if sqlerrm='Client obtained Studio activation list' then raise; end if;
  end;
  select count(*) into count_rows from
    public.get_template_studio_latest_activations('abababab-abab-4bab-8bab-abababababab');
  if count_rows<1 then raise exception 'Studio activation list unexpectedly empty'; end if;
end $$;
