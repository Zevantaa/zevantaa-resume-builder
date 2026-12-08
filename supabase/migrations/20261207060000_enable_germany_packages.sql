-- Business-approved Germany package catalogue activation.
-- Eight existing package rows; preserve the original seven and all assignments.
begin;
update public.package_definitions
set is_active = true
where code::text in (
  'germany','indian-domestic-germany','gcc-middle-east-germany',
  'europass-european-union-germany','domestic-gcc-germany',
  'domestic-europass-european-union-germany','global-mobility-master-germany',
  'executive-transition-agency-distribution-germany'
) and archived_at is null;
do $$
begin
  if (select count(*) from public.package_definitions
      where is_active and archived_at is null and
        code::text in (
          'germany','indian-domestic-germany','gcc-middle-east-germany',
          'europass-european-union-germany','domestic-gcc-germany',
          'domestic-europass-european-union-germany','global-mobility-master-germany',
          'executive-transition-agency-distribution-germany'
        )) <> 8 then
    raise exception 'Germany package activation incomplete; no partial activation permitted';
  end if;
end $$;
commit;
