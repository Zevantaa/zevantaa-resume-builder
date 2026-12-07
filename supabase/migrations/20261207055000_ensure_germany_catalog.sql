-- Additive, idempotent catalogue baseline for fresh hosted and disposable environments.
-- Some production environments have the seven original packages seeded already;
-- the automated migration path must also work when supabase/seed.sql runs later.
-- No existing rows, prices, assignments or entitlements are overwritten.
begin;
insert into public.package_definitions
 (code,display_name,target_markets,resume_format_families,is_active,sort_order)
values
 ('indian-domestic','Indian Domestic',array['indian-domestic']::public.target_market[],array['global-ats','domestic']::public.resume_format_family[],true,1),
 ('gcc-middle-east','GCC / Middle East',array['gcc-middle-east']::public.target_market[],array['global-ats','gcc-middle-east']::public.resume_format_family[],true,2),
 ('europass-european-union','Europass / EU',array['european-union']::public.target_market[],array['global-ats','europass-european-union']::public.resume_format_family[],true,3),
 ('domestic-gcc','Domestic + GCC',array['indian-domestic','gcc-middle-east']::public.target_market[],array['global-ats','domestic','gcc-middle-east']::public.resume_format_family[],true,4),
 ('domestic-europass-european-union','Domestic + Europass / EU',array['indian-domestic','european-union']::public.target_market[],array['global-ats','domestic','europass-european-union']::public.resume_format_family[],true,5),
 ('global-mobility-master','Domestic + GCC + Europass',array['indian-domestic','gcc-middle-east','european-union']::public.target_market[],array['global-ats','domestic','gcc-middle-east','europass-european-union']::public.resume_format_family[],true,6),
 ('executive-transition-agency-distribution','Executive All-Inclusive',array['indian-domestic','gcc-middle-east','european-union']::public.target_market[],array['global-ats','domestic','gcc-middle-east','europass-european-union']::public.resume_format_family[],true,7)
on conflict (code) do nothing;

insert into public.package_definitions
 (code,display_name,target_markets,resume_format_families,is_active,sort_order)
values ('germany','Germany',array['european-union']::public.target_market[],
        array['germany']::public.resume_format_family[],false,20)
on conflict (code) do nothing;

insert into public.package_definitions
 (code,display_name,target_markets,resume_format_families,
  cover_letter_configuration_ref,is_active,sort_order)
select (code::text || '-germany')::public.v1_package_code,
       display_name || ' + Germany',target_markets,
       array_append(resume_format_families,'germany'::public.resume_format_family),
       cover_letter_configuration_ref,false,20 + sort_order
from public.package_definitions
where code::text in (
 'indian-domestic','gcc-middle-east','europass-european-union',
 'domestic-gcc','domestic-europass-european-union',
 'global-mobility-master','executive-transition-agency-distribution')
on conflict (code) do nothing;
commit;
