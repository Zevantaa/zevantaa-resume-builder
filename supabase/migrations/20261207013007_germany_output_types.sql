-- Commit new enum values before the dependent Germany migration. No grants activated.
alter type public.generated_output_kind add value 'germany-lebenslauf';
alter type public.generated_output_kind add value 'germany-anschreiben';
alter type public.resume_format_family add value 'germany';
alter type public.cover_letter_type add value 'germany';
alter type public.v1_package_code add value 'germany';
alter type public.v1_package_code add value 'indian-domestic-germany';
alter type public.v1_package_code add value 'gcc-middle-east-germany';
alter type public.v1_package_code add value 'europass-european-union-germany';
alter type public.v1_package_code add value 'domestic-gcc-germany';
alter type public.v1_package_code add value 'domestic-europass-european-union-germany';
alter type public.v1_package_code add value 'global-mobility-master-germany';
alter type public.v1_package_code add value 'executive-transition-agency-distribution-germany';
