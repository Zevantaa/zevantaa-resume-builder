-- Admin directory: move filtering, review-state calculations and paging into
-- one private database query. Never expose this RPC to authenticated browsers.
begin;
create index if not exists user_roles_client_directory_idx
  on public.user_roles(role_code,candidate_profile_id) where candidate_profile_id is not null;
create index if not exists profile_resume_reviews_current_source_idx
  on public.profile_resume_reviews(candidate_profile_id,source_file_id);

create function public.admin_directory_page_v1(
  p_actor_id uuid, p_search text default '', p_package text default '',
  p_status text default 'all', p_page integer default 1
) returns jsonb language plpgsql stable security invoker set search_path='' as $$
declare output jsonb;
begin
  if p_actor_id is null or p_page is null or p_page < 1 or p_page > 9999
     or p_search is null or char_length(p_search) > 80
     or p_package is null or char_length(p_package) > 100
     or p_status not in ('all','needs-resume','under-review','reviewed')
  then raise exception 'Invalid directory query'; end if;

  if not exists(select 1 from public.user_roles r where
    r.user_id=p_actor_id and r.role_code='admin' and r.account_status='active')
  then raise exception 'Active administrator required'; end if;

  with base as materialized (
    select r.user_id,r.account_status,c.id as profile_id,c.full_name,
      c.primary_email,c.mobile_number,c.whatsapp_number,c.linkedin_url,
      c.selected_package_code::text as package_code,
      exists(select 1 from public.file_records f
        where f.id=c.existing_resume_file_id and f.candidate_profile_id=c.id
          and f.purpose='source-resume' and f.status='available'
          and f.archived_at is null) as has_source_resume,
      exists(select 1 from public.profile_resume_reviews rv
        where rv.candidate_profile_id=c.id and
          rv.source_file_id=c.existing_resume_file_id) as review_confirmed
    from public.user_roles r
    join public.candidate_profiles c on c.id=r.candidate_profile_id
      and c.archived_at is null
    where r.role_code='client' and r.candidate_profile_id is not null
  ),
  classified as materialized (
    select b.*,
      case when not b.has_source_resume then 'needs-resume'
        when b.review_confirmed then 'reviewed'
        else 'under-review' end as resume_status
    from base b
  ),
  matching as materialized (
    select * from classified v
    where (p_package='' or v.package_code=p_package)
      and (p_status='all' or v.resume_status=p_status)
      and (trim(p_search)='' or
        strpos(lower(coalesce(v.full_name,'')),lower(trim(p_search)))>0 or
        strpos(lower(coalesce(v.primary_email,'')),lower(trim(p_search)))>0 or
        strpos(lower(coalesce(v.mobile_number,'')),lower(trim(p_search)))>0 or
        strpos(lower(coalesce(v.whatsapp_number,'')),lower(trim(p_search)))>0 or
        strpos(lower(coalesce(v.linkedin_url,'')),lower(trim(p_search)))>0)
  ),
  totals as (
    select count(*)::integer as clients,
      count(*) filter(where has_source_resume)::integer as source_resumes,
      count(*) filter(where resume_status='under-review')::integer as awaiting_review,
      count(*) filter(where resume_status='reviewed')::integer as reviewed
    from classified
  ),
  matches as (select count(*)::integer as total from matching),
  paged as (
    select * from matching
    order by full_name collate "C",user_id
    limit 25
    offset ((least(p_page,greatest(1,((select total from matches)+24)/25))-1)*25)
  )
  select jsonb_build_object(
    'totalMatching',(select total from matches),
    'currentPage',least(p_page,greatest(1,((select total from matches)+24)/25)),
    'pageCount',greatest(1,((select total from matches)+24)/25),
    'clients',(select clients from totals),
    'sourceResumes',(select source_resumes from totals),
    'awaitingReview',(select awaiting_review from totals),
    'reviewed',(select reviewed from totals),
    'rows',coalesce((select jsonb_agg(jsonb_build_object(
      'userId',user_id,'profileId',profile_id,'fullName',full_name,
      'email',primary_email,'mobileNumber',mobile_number,
      'whatsappNumber',whatsapp_number,'linkedinUrl',linkedin_url,
      'packageCode',package_code,'accountStatus',account_status,
      'resumeStatus',resume_status,'hasSourceResume',has_source_resume)
      order by full_name collate "C",user_id) from paged),'[]'::jsonb)
  ) into output;
  return output;
end $$;

revoke all on function public.admin_directory_page_v1(uuid,text,text,text,integer)
  from public,anon,authenticated;
grant execute on function public.admin_directory_page_v1(uuid,text,text,text,integer)
  to service_role;
commit;