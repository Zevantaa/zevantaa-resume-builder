-- Zevantaa Help Desk: deterministic, human-authored knowledge only. Never expose data directly to browser roles.
begin;
create table public.help_articles (
  id uuid primary key default gen_random_uuid(),
  title text not null check (char_length(title) between 5 and 140),
  summary text not null check (char_length(summary) between 10 and 300),
  body text not null check (char_length(body) between 15 and 10000),
  category text not null check (category in ('onboarding','regional','documents','ats','account','general')),
  audience text not null default 'client' check (audience in ('client','admin','both')),
  keywords text[] not null default '{}' check (cardinality(keywords) <= 20),
  status text not null default 'draft' check (status in ('draft','published','archived')),
  created_by_user_id uuid references auth.users(id) on delete restrict,
  updated_by_user_id uuid references auth.users(id) on delete restrict,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  published_at timestamptz,
  revision integer not null default 1 check (revision > 0),
  constraint published_help_timestamp check (status <> 'published' or published_at is not null)
);
create index help_articles_discovery on public.help_articles(status,audience,category,updated_at desc);
create table public.help_article_revisions (
  article_id uuid not null references public.help_articles(id) on delete restrict,
  revision integer not null,
  title text not null, summary text not null, body text not null,
  category text not null, audience text not null, keywords text[] not null,
  status text not null, changed_by_user_id uuid references auth.users(id) on delete restrict,
  changed_at timestamptz not null default now(),
  primary key(article_id,revision)
);
create table public.help_article_feedback (
  article_id uuid not null references public.help_articles(id) on delete restrict,
  candidate_profile_id uuid not null references public.candidate_profiles(id) on delete restrict,
  helpful boolean not null,
  updated_at timestamptz not null default now(),
  primary key(article_id,candidate_profile_id)
);
create table public.help_support_requests (
  id uuid primary key default gen_random_uuid(),
  candidate_profile_id uuid not null references public.candidate_profiles(id) on delete restrict,
  subject text not null check (char_length(subject) between 8 and 160),
  description text not null check (char_length(description) between 15 and 3000),
  category text not null check (category in ('onboarding','regional','documents','ats','account','general')),
  status text not null default 'open' check (status in ('open','in-progress','resolved')),
  admin_reply text check (admin_reply is null or char_length(admin_reply) <= 3000),
  assigned_to_user_id uuid references auth.users(id) on delete restrict,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  resolved_at timestamptz
);
create index help_support_queue on public.help_support_requests(status,created_at desc);
create index help_support_client on public.help_support_requests(candidate_profile_id,created_at desc);
alter table public.help_articles enable row level security;
alter table public.help_article_revisions enable row level security;
alter table public.help_article_feedback enable row level security;
alter table public.help_support_requests enable row level security;
revoke all on public.help_articles, public.help_article_revisions,
  public.help_article_feedback, public.help_support_requests from public,anon,authenticated;
grant select,insert,update on public.help_articles to service_role;
grant select,insert on public.help_article_revisions to service_role;
grant select,insert,update on public.help_article_feedback,public.help_support_requests to service_role;
create function public.help_article_revision_guard()
returns trigger language plpgsql security invoker set search_path = '' as $$
begin
  if new.revision <> old.revision+1 then raise exception 'Help article revision must increase by one'; end if;
  insert into public.help_article_revisions
    (article_id,revision,title,summary,body,category,audience,keywords,status,changed_by_user_id)
  values(old.id,old.revision,old.title,old.summary,old.body,old.category,
    old.audience,old.keywords,old.status,new.updated_by_user_id);
  new.updated_at := now();
  return new;
end $$;
create trigger help_article_revision_snapshot before update on public.help_articles
  for each row execute function public.help_article_revision_guard();
create function public.help_revision_immutable()
returns trigger language plpgsql security invoker set search_path = '' as $$
begin raise exception 'Knowledge revision history is immutable'; end $$;
create trigger help_revision_no_update before update or delete on public.help_article_revisions
  for each row execute function public.help_revision_immutable();
revoke all on function public.help_article_revision_guard() from public,anon,authenticated;
revoke all on function public.help_revision_immutable() from public,anon,authenticated;
-- Seed only verified, non-speculative product instructions; no client-specific data.
insert into public.help_articles(title,summary,body,category,audience,keywords,status,published_at) values
('How do I complete my resume onboarding?',
 'Upload an existing resume, review your extracted career details, then answer regional questions.',
 'Open Complete your profile from your dashboard. Upload your current PDF, DOC or DOCX resume. Review extracted information, correct anything inaccurate and confirm your saved career facts. Answer the regional questions that apply to your assigned package. Final generation confirmation is separate from simply saving or skipping questions.',
 'onboarding','client',array['start','setup','upload','first login','career details'],'published',now()),
('Can I skip regional questions and finish them later?',
 'You can defer regional questions without losing access to your workspace.',
 'Choose Skip regional details for now to enter your dashboard, or Skip this group for now for individual requirements. Skipping does not confirm any facts. The dashboard keeps a checklist of missing details. Some document formats remain pending until required facts are confirmed.',
 'regional','client',array['skip','opt out','defer','later','regional onboarding'],'published',now()),
('Why are some documents not ready yet?',
 'Document preparation depends on your assigned package and verified information.',
 'Open My Documents to see which files are ready and which need attention. A resume upload or skipped regional response does not mean the final documents have been approved for generation. Complete the missing checklist items in onboarding, and contact Zevantaa if a document shows an update failure.',
 'documents','client',array['pending','generation','processing','not ready'],'published',now()),
('Where can I download my finished resume?',
 'Download verified PDFs from My Documents.',
 'Open My Documents, select Resumes or Cover Letters and choose Download PDF for an available document. Previous versions may appear in History. Only authorized, verified private documents can be downloaded from your account.',
 'documents','client',array['download','pdf','files','history','cover letter'],'published',now()),
('What does my ATS score mean?',
 'ATS scores are internal, indicative assessments, not guarantees of hiring results.',
 'Open ATS Performance to see available assessments. When compatible original and generated document scores exist, the system can display their measured difference. Scores are not third-party ATS certifications and do not guarantee employer acceptance. A job description can help make comparisons more specific.',
 'ats','client',array['score','performance','comparison','keywords','93'],'published',now()),
('How do I improve a role-specific resume?',
 'Provide accurate career facts, a target role and an optional job description.',
 'Review the work experience, education, skills and certifications saved in Career Profile. In regional preferences, add a target job title and, if available, the relevant job description and truthful keywords. Never add skills or work authorization you do not possess.',
 'ats','client',array['improve','optimization','job title','job description','keyword'],'published',now()),
('Can I change my uploaded resume or career history?',
 'Your career profile and uploads can be updated through the client workspace.',
 'Open Career Profile to correct saved work experience, education, skills and related facts. Use private uploads to replace your source resume. Changes may require renewed review or confirmation before new document versions can be generated; earlier document history is preserved.',
 'onboarding','client',array['edit','replace','change','profile','career'],'published',now()),
('Does skipping a visa, language or eligibility field confirm it?',
 'No. Missing or unknown regional facts are never inferred or invented.',
 'Only enter current visa status, work rights, nationality, language levels, relocation availability and eligibility facts you can verify. A skipped response remains incomplete. Where a document requires that information, preparation remains pending until it is confirmed.',
 'regional','client',array['visa','authorization','CEFR','GCC','EU','Germany','unknown'],'published',now()),
('How do I reset my password?',
 'Use the password assistance link on the sign-in screen.',
 'From the sign-in page choose Forgot password and follow the instructions sent to your registered account. On your first login you may be required to replace a temporary password before other sections can be accessed. Never share your password with a support representative.',
 'account','client',array['password','login','sign in','temporary password'],'published',now()),
('How does the Help Desk answer questions?',
 'Answers are human-written and published by Zevantaa administrators.',
 'Use the search box or choose a topic. The Help Desk matches your words and keywords against published articles; it does not generate answers with artificial intelligence. Mark an answer helpful or unhelpful, or submit a support request if you need personal assistance.',
 'general','both',array['help','support','knowledge','search','feedback'],'published',now()),
('How do administrators maintain Help Desk answers?',
 'Write and review knowledge articles, then publish the approved version.',
 'Open Knowledge Desk in the admin dashboard. Create a draft article with a clear title, short summary, plain-text instructions, category, audience and keywords. Review the information before publishing. Feedback identifies weak or missing answers. Do not include candidate data, login secrets or unverified legal promises.',
 'general','admin',array['admin','publish','edit','article','knowledge desk'],'published',now());
commit;