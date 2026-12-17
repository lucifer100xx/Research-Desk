-- Research content: questions, folders, resources, files, tags, literature review,
-- findings, comments and the review (verification) history.

create type public.resource_type as enum (
  'paper', 'pdf', 'journal_article', 'website', 'book', 'report', 'dataset', 'spreadsheet',
  'document', 'image', 'video', 'audio', 'code', 'note', 'other'
);
create type public.review_status as enum (
  'collected', 'pending_review', 'under_review', 'verified', 'changes_requested', 'rejected'
);
create type public.finding_status as enum (
  'draft', 'submitted', 'in_review', 'changes_requested', 'verified', 'rejected'
);
create type public.confidence_level as enum ('low', 'medium', 'high');
create type public.screening_status as enum ('pending', 'included', 'excluded');
create type public.review_action as enum (
  'requested', 'started', 'approved', 'changes_requested', 'rejected', 'comment'
);

create or replace function app.authors_text(p jsonb)
returns text language sql immutable as $$
  select coalesce(string_agg(
    concat_ws(' ', a ->> 'given', a ->> 'family', a ->> 'literal'), ' '), '')
  from jsonb_array_elements(case when jsonb_typeof(p) = 'array' then p else '[]'::jsonb end) a;
$$;

-- array_to_string is only STABLE in general; for text[] it is deterministic.
create or replace function app.join_text(p text[])
returns text language sql immutable as $$
  select coalesce(array_to_string(p, ' '), '');
$$;

-- ---------------------------------------------------------------------------
-- Research questions and folders
-- ---------------------------------------------------------------------------
create table public.research_questions (
  id uuid primary key default gen_random_uuid(),
  workspace_id uuid not null references public.workspaces (id) on delete cascade,
  question text not null check (char_length(question) between 3 and 500),
  description text,
  position int not null default 0,
  created_by uuid references public.profiles (id) on delete set null default auth.uid(),
  created_at timestamptz not null default now()
);
create index research_questions_ws_idx on public.research_questions (workspace_id, position);

create table public.folders (
  id uuid primary key default gen_random_uuid(),
  workspace_id uuid not null references public.workspaces (id) on delete cascade,
  parent_id uuid references public.folders (id) on delete cascade,
  kind text not null default 'library' check (kind in ('library', 'notes')),
  name text not null check (char_length(name) between 1 and 80),
  created_by uuid references public.profiles (id) on delete set null default auth.uid(),
  created_at timestamptz not null default now()
);
create index folders_ws_idx on public.folders (workspace_id, kind);

-- A folder's parent must live in the same workspace.
create or replace function app.check_same_workspace_parent()
returns trigger language plpgsql as $$
begin
  if new.parent_id is not null and not exists (
    select 1 from public.folders f where f.id = new.parent_id and f.workspace_id = new.workspace_id
  ) then
    raise exception 'Parent folder belongs to another workspace' using errcode = '22023';
  end if;
  return new;
end $$;
create trigger folders_parent_check before insert or update on public.folders
  for each row execute function app.check_same_workspace_parent();

-- ---------------------------------------------------------------------------
-- Resources
-- ---------------------------------------------------------------------------
create table public.resources (
  id uuid primary key default gen_random_uuid(),
  workspace_id uuid not null references public.workspaces (id) on delete cascade,
  folder_id uuid references public.folders (id) on delete set null,
  type public.resource_type not null default 'paper',
  title text not null check (char_length(title) between 1 and 500),
  description text,
  authors jsonb not null default '[]'::jsonb,
  year int check (year is null or year between 1000 and 2200),
  journal text,
  publisher text,
  volume text,
  issue text,
  pages text,
  doi text,
  doi_normalized text,
  url text,
  url_normalized text,
  abstract text,
  summary text,
  key_findings text[] not null default '{}',
  relevance text,
  collection_reason text,
  methodology text,
  limitations text,
  page_references text,
  research_question_id uuid references public.research_questions (id) on delete set null,
  review_status public.review_status not null default 'collected',
  contributor_id uuid references public.profiles (id) on delete set null default auth.uid(),
  metadata_source text not null default 'manual' check (metadata_source in ('manual', 'crossref', 'openalex', 'bibtex', 'ris')),
  metadata jsonb not null default '{}'::jsonb,
  is_pinned boolean not null default false,
  archived_at timestamptz,
  deleted_at timestamptz,
  deleted_by uuid references public.profiles (id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  search tsvector generated always as (
    setweight(to_tsvector('simple', coalesce(title, '')), 'A') ||
    setweight(to_tsvector('simple', app.authors_text(authors) || ' ' || coalesce(doi, '')), 'B') ||
    setweight(to_tsvector('simple', coalesce(abstract, '') || ' ' || coalesce(summary, '') || ' ' ||
      coalesce(journal, '')), 'C') ||
    setweight(to_tsvector('simple', coalesce(description, '') || ' ' || coalesce(relevance, '') || ' ' ||
      coalesce(collection_reason, '') || ' ' || app.join_text(key_findings)), 'D')
  ) stored
);
create index resources_ws_created_idx on public.resources (workspace_id, created_at desc);
create index resources_ws_status_idx on public.resources (workspace_id, review_status);
create index resources_contributor_idx on public.resources (workspace_id, contributor_id);
create index resources_search_idx on public.resources using gin (search);
create index resources_doi_idx on public.resources (workspace_id, doi_normalized) where doi_normalized is not null;
create index resources_url_idx on public.resources (workspace_id, url_normalized) where url_normalized is not null;
create index resources_title_trgm on public.resources using gin (title extensions.gin_trgm_ops);

create trigger resources_touch before update on public.resources
  for each row execute function app.touch_updated_at();

create table public.resource_files (
  id uuid primary key default gen_random_uuid(),
  workspace_id uuid not null references public.workspaces (id) on delete cascade,
  resource_id uuid not null references public.resources (id) on delete cascade,
  storage_path text not null unique,
  file_name text not null,
  mime_type text,
  size_bytes bigint not null default 0 check (size_bytes >= 0),
  sha256 text,
  uploaded_by uuid references public.profiles (id) on delete set null default auth.uid(),
  created_at timestamptz not null default now()
);
create index resource_files_resource_idx on public.resource_files (resource_id);
create index resource_files_hash_idx on public.resource_files (workspace_id, sha256) where sha256 is not null;

create table public.tags (
  id uuid primary key default gen_random_uuid(),
  workspace_id uuid not null references public.workspaces (id) on delete cascade,
  name text not null check (char_length(name) between 1 and 40),
  color text not null default 'sand',
  created_at timestamptz not null default now()
);
create unique index tags_ws_name_idx on public.tags (workspace_id, lower(name));

create table public.resource_tags (
  resource_id uuid not null references public.resources (id) on delete cascade,
  tag_id uuid not null references public.tags (id) on delete cascade,
  workspace_id uuid not null references public.workspaces (id) on delete cascade,
  primary key (resource_id, tag_id)
);
create index resource_tags_tag_idx on public.resource_tags (tag_id);

create table public.resource_bookmarks (
  user_id uuid not null references public.profiles (id) on delete cascade default auth.uid(),
  resource_id uuid not null references public.resources (id) on delete cascade,
  workspace_id uuid not null references public.workspaces (id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (user_id, resource_id)
);

-- ---------------------------------------------------------------------------
-- Literature review
-- ---------------------------------------------------------------------------
create table public.literature_reviews (
  id uuid primary key default gen_random_uuid(),
  workspace_id uuid not null references public.workspaces (id) on delete cascade,
  resource_id uuid not null references public.resources (id) on delete cascade,
  objective text,
  research_questions text,
  methodology text,
  sample_size text,
  dataset text,
  evaluation_metrics text,
  main_findings text,
  strengths text,
  weaknesses text,
  limitations text,
  research_gaps text,
  relevance text check (relevance is null or relevance in ('high', 'medium', 'low')),
  supporting_pages text,
  screening_status public.screening_status not null default 'pending',
  exclusion_reason text,
  custom jsonb not null default '{}'::jsonb,
  reviewer_id uuid references public.profiles (id) on delete set null default auth.uid(),
  approved_by uuid references public.profiles (id) on delete set null,
  approved_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (resource_id),
  constraint exclusion_needs_reason check (screening_status <> 'excluded' or coalesce(trim(exclusion_reason), '') <> '')
);
create index literature_reviews_ws_idx on public.literature_reviews (workspace_id);
create trigger literature_reviews_touch before update on public.literature_reviews
  for each row execute function app.touch_updated_at();

create table public.literature_columns (
  id uuid primary key default gen_random_uuid(),
  workspace_id uuid not null references public.workspaces (id) on delete cascade,
  label text not null check (char_length(label) between 1 and 60),
  position int not null default 0,
  created_at timestamptz not null default now()
);

create table public.research_gaps (
  id uuid primary key default gen_random_uuid(),
  workspace_id uuid not null references public.workspaces (id) on delete cascade,
  title text not null check (char_length(title) between 3 and 300),
  description text,
  research_question_id uuid references public.research_questions (id) on delete set null,
  resource_ids uuid[] not null default '{}',
  status text not null default 'open' check (status in ('open', 'addressed', 'dismissed')),
  created_by uuid references public.profiles (id) on delete set null default auth.uid(),
  created_at timestamptz not null default now()
);

-- ---------------------------------------------------------------------------
-- Findings
-- ---------------------------------------------------------------------------
create table public.findings (
  id uuid primary key default gen_random_uuid(),
  workspace_id uuid not null references public.workspaces (id) on delete cascade,
  title text not null check (char_length(title) between 3 and 300),
  body text not null default '',
  category text,
  confidence public.confidence_level not null default 'medium',
  status public.finding_status not null default 'draft',
  contradictory_evidence text,
  contributor_id uuid references public.profiles (id) on delete set null default auth.uid(),
  reviewer_id uuid references public.profiles (id) on delete set null,
  verified_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  search tsvector generated always as (
    setweight(to_tsvector('simple', coalesce(title, '')), 'A') ||
    setweight(to_tsvector('simple', coalesce(body, '') || ' ' || coalesce(category, '')), 'B')
  ) stored
);
create index findings_ws_idx on public.findings (workspace_id, created_at desc);
create index findings_search_idx on public.findings using gin (search);
create trigger findings_touch before update on public.findings
  for each row execute function app.touch_updated_at();

create table public.finding_questions (
  finding_id uuid not null references public.findings (id) on delete cascade,
  question_id uuid not null references public.research_questions (id) on delete cascade,
  workspace_id uuid not null references public.workspaces (id) on delete cascade,
  primary key (finding_id, question_id)
);

-- Sources keep provenance: which resource (or note), which page/section, which quote.
create table public.finding_sources (
  id uuid primary key default gen_random_uuid(),
  workspace_id uuid not null references public.workspaces (id) on delete cascade,
  finding_id uuid not null references public.findings (id) on delete cascade,
  resource_id uuid references public.resources (id) on delete cascade,
  note_id uuid,
  kind text not null default 'supporting' check (kind in ('supporting', 'contradicting')),
  page_ref text,
  section text,
  quote text,
  created_by uuid references public.profiles (id) on delete set null default auth.uid(),
  created_at timestamptz not null default now(),
  constraint source_target check (resource_id is not null or note_id is not null)
);
create index finding_sources_finding_idx on public.finding_sources (finding_id);
create index finding_sources_resource_idx on public.finding_sources (resource_id);

-- ---------------------------------------------------------------------------
-- Review history (immutable) and comments
-- ---------------------------------------------------------------------------
create table public.reviews (
  id uuid primary key default gen_random_uuid(),
  workspace_id uuid not null references public.workspaces (id) on delete cascade,
  target_type text not null check (target_type in ('resource', 'finding', 'literature_review', 'task')),
  target_id uuid not null,
  actor_id uuid references public.profiles (id) on delete set null,
  action public.review_action not null,
  from_status text,
  to_status text,
  comment text,
  checks jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now()
);
create index reviews_target_idx on public.reviews (target_type, target_id, created_at);
create index reviews_ws_actor_idx on public.reviews (workspace_id, actor_id);

create table public.comments (
  id uuid primary key default gen_random_uuid(),
  workspace_id uuid not null references public.workspaces (id) on delete cascade,
  target_type text not null check (target_type in ('resource', 'finding', 'task', 'note', 'literature_review')),
  target_id uuid not null,
  parent_id uuid references public.comments (id) on delete cascade,
  author_id uuid references public.profiles (id) on delete set null default auth.uid(),
  body text not null check (char_length(body) between 1 and 5000),
  mentions uuid[] not null default '{}',
  is_feedback boolean not null default false,
  created_at timestamptz not null default now(),
  edited_at timestamptz,
  deleted_at timestamptz
);
create index comments_target_idx on public.comments (target_type, target_id, created_at);

-- Only reviewers can flag a comment as formal feedback.
create or replace function app.guard_comment()
returns trigger language plpgsql as $$
begin
  if new.is_feedback and not app.can_review(new.workspace_id) then
    new.is_feedback := false;
  end if;
  if tg_op = 'UPDATE' then
    new.author_id := old.author_id;
    new.created_at := old.created_at;
    if new.body is distinct from old.body then
      new.edited_at := now();
    end if;
  end if;
  return new;
end $$;
create trigger comments_guard before insert or update on public.comments
  for each row execute function app.guard_comment();

-- ---------------------------------------------------------------------------
-- Guard: contributor identity and review status cannot be edited directly.
-- Status changes go through request_review / submit_review.
-- ---------------------------------------------------------------------------
-- Redefined with the full verification rules in the workflow migration.
create or replace function app.guard_review_columns()
returns trigger language plpgsql as $$
begin
  if current_setting('app.review_rpc', true) = 'on' then
    return new;
  end if;
  if tg_op = 'INSERT' then
    if tg_table_name = 'resources' then
      new.review_status := 'collected';
      new.contributor_id := auth.uid();
    elsif tg_table_name = 'findings' then
      new.status := 'draft';
      new.contributor_id := auth.uid();
      new.reviewer_id := null;
      new.verified_at := null;
    end if;
    return new;
  end if;
  if tg_table_name = 'resources' then
    if new.review_status is distinct from old.review_status then
      raise exception 'Review status changes go through the review workflow' using errcode = '42501';
    end if;
    new.contributor_id := old.contributor_id;
  elsif tg_table_name = 'findings' then
    if new.status is distinct from old.status or new.reviewer_id is distinct from old.reviewer_id
       or new.verified_at is distinct from old.verified_at then
      raise exception 'Finding status changes go through the review workflow' using errcode = '42501';
    end if;
    new.contributor_id := old.contributor_id;
  end if;
  return new;
end $$;

create trigger resources_guard before insert or update on public.resources
  for each row execute function app.guard_review_columns();
create trigger findings_guard before insert or update on public.findings
  for each row execute function app.guard_review_columns();
create trigger literature_reviews_guard before insert or update on public.literature_reviews
  for each row execute function app.guard_review_columns();

-- ---------------------------------------------------------------------------
-- RLS
-- ---------------------------------------------------------------------------
alter table public.research_questions enable row level security;
alter table public.folders enable row level security;
alter table public.resources enable row level security;
alter table public.resource_files enable row level security;
alter table public.tags enable row level security;
alter table public.resource_tags enable row level security;
alter table public.resource_bookmarks enable row level security;
alter table public.literature_reviews enable row level security;
alter table public.literature_columns enable row level security;
alter table public.research_gaps enable row level security;
alter table public.findings enable row level security;
alter table public.finding_questions enable row level security;
alter table public.finding_sources enable row level security;
alter table public.reviews enable row level security;
alter table public.comments enable row level security;

-- Shared shape: members read; editors write. Managers can change anything,
-- researchers change what they created.
create policy "rq: read" on public.research_questions for select to authenticated using (app.is_member(workspace_id));
create policy "rq: insert" on public.research_questions for insert to authenticated with check (app.can_edit(workspace_id));
create policy "rq: update" on public.research_questions for update to authenticated using (app.can_edit(workspace_id)) with check (app.can_edit(workspace_id));
create policy "rq: delete" on public.research_questions for delete to authenticated using (app.can_manage(workspace_id) or created_by = auth.uid());

create policy "folders: read" on public.folders for select to authenticated using (app.is_member(workspace_id));
create policy "folders: insert" on public.folders for insert to authenticated with check (app.can_participate(workspace_id));
create policy "folders: update" on public.folders for update to authenticated using (app.can_participate(workspace_id)) with check (app.can_participate(workspace_id));
create policy "folders: delete" on public.folders for delete to authenticated using (app.can_manage(workspace_id) or created_by = auth.uid());

create policy "resources: read" on public.resources for select to authenticated using (app.is_member(workspace_id));
create policy "resources: insert" on public.resources for insert to authenticated with check (app.can_edit(workspace_id));
create policy "resources: update" on public.resources for update to authenticated
  using (app.can_edit(workspace_id) and (app.can_manage(workspace_id) or contributor_id = auth.uid()))
  with check (app.can_edit(workspace_id));
create policy "resources: delete" on public.resources for delete to authenticated using (app.can_manage(workspace_id));

create policy "files: read" on public.resource_files for select to authenticated using (app.is_member(workspace_id));
create policy "files: insert" on public.resource_files for insert to authenticated with check (
  app.can_edit(workspace_id) and exists (select 1 from public.resources r where r.id = resource_id and r.workspace_id = resource_files.workspace_id));
create policy "files: delete" on public.resource_files for delete to authenticated using (app.can_manage(workspace_id) or uploaded_by = auth.uid());

create policy "tags: read" on public.tags for select to authenticated using (app.is_member(workspace_id));
create policy "tags: insert" on public.tags for insert to authenticated with check (app.can_edit(workspace_id));
create policy "tags: update" on public.tags for update to authenticated using (app.can_manage(workspace_id)) with check (app.can_manage(workspace_id));
create policy "tags: delete" on public.tags for delete to authenticated using (app.can_manage(workspace_id));

create policy "resource_tags: read" on public.resource_tags for select to authenticated using (app.is_member(workspace_id));
create policy "resource_tags: insert" on public.resource_tags for insert to authenticated with check (
  app.can_edit(workspace_id)
  and exists (select 1 from public.resources r where r.id = resource_id and r.workspace_id = resource_tags.workspace_id)
  and exists (select 1 from public.tags t where t.id = tag_id and t.workspace_id = resource_tags.workspace_id));
create policy "resource_tags: delete" on public.resource_tags for delete to authenticated using (app.can_edit(workspace_id));

create policy "bookmarks: own" on public.resource_bookmarks for all to authenticated
  using (user_id = auth.uid()) with check (user_id = auth.uid() and app.is_member(workspace_id));

create policy "lit: read" on public.literature_reviews for select to authenticated using (app.is_member(workspace_id));
create policy "lit: insert" on public.literature_reviews for insert to authenticated with check (
  app.can_edit(workspace_id)
  and exists (select 1 from public.resources r where r.id = resource_id and r.workspace_id = literature_reviews.workspace_id));
create policy "lit: update" on public.literature_reviews for update to authenticated
  using (app.can_edit(workspace_id)) with check (app.can_edit(workspace_id));
create policy "lit: delete" on public.literature_reviews for delete to authenticated using (app.can_manage(workspace_id) or reviewer_id = auth.uid());

create policy "litcols: read" on public.literature_columns for select to authenticated using (app.is_member(workspace_id));
create policy "litcols: write" on public.literature_columns for all to authenticated using (app.can_edit(workspace_id)) with check (app.can_edit(workspace_id));

create policy "gaps: read" on public.research_gaps for select to authenticated using (app.is_member(workspace_id));
create policy "gaps: insert" on public.research_gaps for insert to authenticated with check (app.can_participate(workspace_id));
create policy "gaps: update" on public.research_gaps for update to authenticated using (app.can_participate(workspace_id)) with check (app.can_participate(workspace_id));
create policy "gaps: delete" on public.research_gaps for delete to authenticated using (app.can_manage(workspace_id) or created_by = auth.uid());

create policy "findings: read" on public.findings for select to authenticated using (app.is_member(workspace_id));
create policy "findings: insert" on public.findings for insert to authenticated with check (app.can_edit(workspace_id));
create policy "findings: update" on public.findings for update to authenticated
  using (app.can_edit(workspace_id) and (app.can_manage(workspace_id) or contributor_id = auth.uid()))
  with check (app.can_edit(workspace_id));
create policy "findings: delete" on public.findings for delete to authenticated
  using (app.can_manage(workspace_id) or (contributor_id = auth.uid() and status = 'draft'));

create policy "fq: read" on public.finding_questions for select to authenticated using (app.is_member(workspace_id));
create policy "fq: write" on public.finding_questions for all to authenticated
  using (app.can_edit(workspace_id)) with check (
    app.can_edit(workspace_id)
    and exists (select 1 from public.findings f where f.id = finding_id and f.workspace_id = finding_questions.workspace_id)
    and exists (select 1 from public.research_questions q where q.id = question_id and q.workspace_id = finding_questions.workspace_id));

create policy "fs: read" on public.finding_sources for select to authenticated using (app.is_member(workspace_id));
create policy "fs: insert" on public.finding_sources for insert to authenticated with check (
  app.can_edit(workspace_id)
  and exists (select 1 from public.findings f where f.id = finding_id and f.workspace_id = finding_sources.workspace_id)
  and (resource_id is null or exists (select 1 from public.resources r where r.id = resource_id and r.workspace_id = finding_sources.workspace_id)));
-- Note sources are checked in the work migration, once the notes table exists.
create policy "fs: delete" on public.finding_sources for delete to authenticated using (app.can_edit(workspace_id));

create policy "reviews: read" on public.reviews for select to authenticated using (app.is_member(workspace_id));
-- No insert/update/delete policies: written only by review RPCs, never edited.

create policy "comments: read" on public.comments for select to authenticated using (app.is_member(workspace_id));
create policy "comments: insert" on public.comments for insert to authenticated with check (
  app.can_participate(workspace_id) and author_id = auth.uid());
create policy "comments: update own" on public.comments for update to authenticated
  using (author_id = auth.uid()) with check (author_id = auth.uid() and app.is_member(workspace_id));
create policy "comments: delete" on public.comments for delete to authenticated using (author_id = auth.uid() or app.can_manage(workspace_id));
