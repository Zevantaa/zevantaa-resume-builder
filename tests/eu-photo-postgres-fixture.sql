-- Synthetic local fixture only. Existing files/documents must survive replacement.
insert into public.package_definitions(code,display_name,target_markets,resume_format_families,sort_order)
values ('europass-european-union','Fictional EU',array['european-union']::public.target_market[],array['europass-european-union']::public.resume_format_family[],3)
on conflict (code) do nothing;
insert into public.file_records(id,candidate_profile_id,purpose,original_file_name,stored_file_name,mime_type,file_extension,size_bytes,storage_bucket_name,storage_object_key,status,uploaded_at,content_sha256)
select x.id::uuid,'11111111-1111-4111-8111-111111111111','gcc-profile-photo','fictional.png',x.id||'.png','image/png','png',100,'candidate-intake-private',
 '11111111-1111-4111-8111-111111111111/gcc-profile-photo/'||x.id||'.png','available',now(),repeat('b',64)
from (values ('aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa'),('bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb')) x(id);
do $$
declare p uuid:='11111111-1111-4111-8111-111111111111'; a uuid:='22222222-2222-4222-8222-222222222222';
 rev bigint; r bigint; n bigint; rejected boolean;
 payload jsonb:='{"version":1,"eu":{"photoConsent":true,"photoFileId":"aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa"}}';
begin
 select count(*) into n from public.document_records where candidate_profile_id=p;
 update public.candidate_profiles set selected_package_code='europass-european-union',regional_intake='{"version":1}',gcc_photo_file_id='aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa' where id=p;
 select career_revision into rev from public.candidate_profiles where id=p;
 if has_function_privilege('authenticated','public.guard_eu_photo_consent()','execute') then raise exception 'Browser trigger grant'; end if;
 rejected:=false;
 begin perform public.apply_client_regional_intake_v1(p,'99999999-9999-4999-8999-999999999999',rev,payload); exception when others then rejected:=true; end;
 if not rejected then raise exception 'Cross-account EU consent accepted'; end if;
 r:=public.apply_client_regional_intake_v1(p,a,rev,payload);
 if r<>rev+1 or not exists(select 1 from public.candidate_profiles where id=p and eu_photo_consent_at is not null) then raise exception 'EU consent not persisted/revisioned'; end if;
 if public.apply_client_regional_intake_v1(p,a,r,payload)<>r then raise exception 'Identical save duplicated revision'; end if;
 update public.candidate_profiles set gcc_photo_file_id='bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb' where id=p;
 if exists(select 1 from public.candidate_profiles where id=p and (eu_photo_consent_at is not null or regional_intake#>>'{eu,photoConsent}'='true')) then raise exception 'Replacement retained consent'; end if;
 if public.client_generation_confirmed(p) then raise exception 'Replacement retained confirmation'; end if;
 if public.apply_client_regional_intake_v1(p,a,r,payload) is not null then raise exception 'Stale EU consent restored'; end if;
 select career_revision into rev from public.candidate_profiles where id=p;
 rejected:=false;
 begin perform public.apply_client_regional_intake_v1(p,a,rev,payload); exception when others then rejected:=true; end;
 if not rejected then raise exception 'Consent to noncurrent photograph accepted'; end if;
 payload:=jsonb_set(payload,'{eu,photoFileId}','"bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb"');
 r:=public.apply_client_regional_intake_v1(p,a,rev,payload);
 if r is null then raise exception 'New photo consent rejected'; end if;
 update public.candidate_profiles set selected_package_code='indian-domestic' where id=p;
 update public.candidate_profiles set selected_package_code='europass-european-union' where id=p;
 if exists(select 1 from public.candidate_profiles where id=p and (eu_photo_consent_at is not null or regional_intake#>>'{eu,photoConsent}'='true')) then raise exception 'Package restoration inferred new consent'; end if;
 select career_revision into rev from public.candidate_profiles where id=p;
 r:=public.apply_client_regional_intake_v1(p,a,rev,payload);
 r:=public.apply_client_regional_intake_v1(p,a,r,'{"version":1,"eu":{}}');
 if exists(select 1 from public.candidate_profiles where id=p and eu_photo_consent_at is not null) then raise exception 'Revocation retained timestamp'; end if;
 if (select count(*) from public.document_records where candidate_profile_id=p)<>n then raise exception 'Historical documents removed'; end if;
 if (select count(*) from public.file_records where id in ('aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa','bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb'))<>2 then raise exception 'Photo history removed'; end if;
end $$;
