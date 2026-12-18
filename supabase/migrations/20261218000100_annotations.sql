-- Saved highlights and margin notes on PDF files.
--
-- Positions are stored as rectangles in page-relative units (0–1), so a
-- highlight lines up at any zoom level and on any screen.

create table public.pdf_annotations (
  id uuid primary key default gen_random_uuid(),
  workspace_id uuid not null references public.workspaces (id) on delete cascade,
  resource_id uuid not null references public.resources (id) on delete cascade,
  file_id uuid not null references public.resource_files (id) on delete cascade,
  page integer not null check (page between 1 and 100000),
  quote text not null default '' check (char_length(quote) <= 2000),
  rects jsonb not null default '[]'::jsonb check (jsonb_typeof(rects) = 'array' and jsonb_array_length(rects) <= 200),
  color text not null default 'yellow' check (color in ('yellow', 'green', 'blue', 'pink')),
  note text check (char_length(note) <= 2000),
  visibility text not null default 'shared' check (visibility in ('shared', 'private')),
  author_id uuid references public.profiles (id) on delete set null default auth.uid(),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index pdf_annotations_file_idx on public.pdf_annotations (file_id, page);
create index pdf_annotations_ws_idx on public.pdf_annotations (workspace_id);

create trigger pdf_annotations_touch before update on public.pdf_annotations
  for each row execute function app.touch_updated_at();

-- The workspace and resource always come from the file, and nobody can take
-- over someone else's annotation or move it to another file.
create or replace function app.guard_pdf_annotation()
returns trigger language plpgsql security definer set search_path = '' as $$
declare
  f record;
begin
  if tg_op = 'UPDATE' then
    new.workspace_id := old.workspace_id;
    new.resource_id := old.resource_id;
    new.file_id := old.file_id;
    new.author_id := old.author_id;
    new.created_at := old.created_at;
    return new;
  end if;
  select rf.workspace_id, rf.resource_id into f from public.resource_files rf where rf.id = new.file_id;
  if not found then
    raise exception 'That file no longer exists' using errcode = '23503';
  end if;
  new.workspace_id := f.workspace_id;
  new.resource_id := f.resource_id;
  return new;
end $$;
create trigger pdf_annotations_guard before insert or update on public.pdf_annotations
  for each row execute function app.guard_pdf_annotation();

alter table public.pdf_annotations enable row level security;

-- Shared annotations are visible to the workspace; private ones to their author only.
create policy "annotations: read" on public.pdf_annotations for select to authenticated using (
  app.is_member(workspace_id) and (visibility = 'shared' or author_id = auth.uid()));
create policy "annotations: insert" on public.pdf_annotations for insert to authenticated with check (
  app.can_participate(workspace_id) and author_id = auth.uid());
create policy "annotations: update own" on public.pdf_annotations for update to authenticated
  using (author_id = auth.uid() and app.can_participate(workspace_id))
  with check (author_id = auth.uid());
-- Managers can tidy up shared annotations, never read or remove private ones.
create policy "annotations: delete" on public.pdf_annotations for delete to authenticated using (
  author_id = auth.uid() or (visibility = 'shared' and app.can_manage(workspace_id)));

grant select, insert, update, delete on public.pdf_annotations to authenticated;

do $$ begin
  alter publication supabase_realtime add table public.pdf_annotations;
exception when undefined_object then null;
end $$;
