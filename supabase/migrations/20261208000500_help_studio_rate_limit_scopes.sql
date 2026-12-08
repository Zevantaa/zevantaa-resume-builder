-- Separate bounded Help Desk and Template Studio traffic from career edits.
-- Counters remain HMAC-keyed; no raw IP/email or user data is stored.
begin;
alter table public.security_rate_limit_counters drop constraint security_rate_limit_counters_scope_check;
alter table public.security_rate_limit_counters
  add constraint security_rate_limit_counters_scope_check check(scope in (
    'recovery-callback','password-update','client-provision','client-edit',
    'career-save','resume-upload','photo-upload','brand-upload',
    'pdf-generation','resume-review',
    'studio-admin','help-admin','help-feedback','help-request'
  ));
create or replace function public.consume_application_rate_limit(
  p_scope text,p_subject_hash text,p_window_seconds integer,p_limit integer
) returns boolean language plpgsql security invoker set search_path='' as $$
declare v_count integer; v_window timestamptz;
begin
  if p_scope not in ('recovery-callback','password-update','client-provision',
    'client-edit','career-save','resume-upload','photo-upload','brand-upload',
    'pdf-generation','resume-review','studio-admin','help-admin','help-feedback','help-request')
    or p_subject_hash !~ '^[0-9a-f]{64}$'
    or p_window_seconds not between 60 and 86400
    or p_limit not between 1 and 100
  then raise exception 'Invalid rate-limit request'; end if;
  v_window:=to_timestamp(floor(extract(epoch from clock_timestamp())/p_window_seconds)*p_window_seconds);
  insert into public.security_rate_limit_counters(scope,subject_hash,window_start,request_count)
  values(p_scope,p_subject_hash,v_window,1)
  on conflict(scope,subject_hash,window_start) do update
    set request_count=public.security_rate_limit_counters.request_count+1
  returning request_count into v_count;
  return v_count<=p_limit;
end $$;
revoke all on function public.consume_application_rate_limit(text,text,integer,integer)
  from public,anon,authenticated;
grant execute on function public.consume_application_rate_limit(text,text,integer,integer)
  to service_role;
commit;
