-- Work management: milestones, events, tasks, notes, discussions.

create type public.task_status as enum ('todo', 'in_progress', 'in_review', 'completed');
create type public.task_priority as enum ('low', 'medium', 'high', 'urgent');

-- ---------------------------------------------------------------------------
-- Milestones and events
-- ---------------------------------------------------------------------------
create table public.milestones (
  id uuid primary key default gen_random_uuid(),
  workspace_id uuid not null references public.workspaces (id) on delete cascade,
  title text not null check (char_length(title) between 1 and 120),
  description text,
  position int not null default 0,
  weight numeric not null default 1 check (weight >= 0 and weight <= 100),
  start_date date,
  due_date date,
  completed_at timestamptz,
  created_at timestamptz not null default now()
);
create index milestones_ws_idx on public.milestones (workspace_id, position);

create table public.events (
  id uuid primary key default gen_random_uuid(),
  workspace_id uuid not null references public.workspaces (id) on delete cascade,
  title text not null check (char_length(title) between 1 and 200),
  kind text not null default 'meeting' check (kind in ('meeting', 'deadline', 'event')),
  starts_at timestamptz not null,
  ends_at timestamptz,
  location text,
  notes text,
  created_by uuid references public.profiles (id) on delete set null default auth.uid(),
  created_at timestamptz not null default now(),
  constraint events_order check (ends_at is null or ends_at >= starts_at)
);
create index events_ws_idx on public.events (workspace_id, starts_at);

-- ---------------------------------------------------------------------------
-- Tasks
-- ---------------------------------------------------------------------------
create table public.tasks (
  id uuid primary key default gen_random_uuid(),
  workspace_id uuid not null references public.workspaces (id) on delete cascade,
  parent_id uuid references public.tasks (id) on delete cascade,
  title text not null check (char_length(title) between 1 and 300),
  description text,
  status public.task_status not null default 'todo',
  priority public.task_priority not null default 'medium',
  start_date date,
  due_date date,
  position double precision not null default 0,
  research_question_id uuid references public.research_questions (id) on delete set null,
  milestone_id uuid references public.milestones (id) on delete set null,
  completion_evidence text,
  requires_approval boolean not null default false,
  approved_by uuid references public.profiles (id) on delete set null,
  approved_at timestamptz,
  completed_at timestamptz,
  created_by uuid references public.profiles (id) on delete set null default auth.uid(),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  search tsvector generated always as (
    setweight(to_tsvector('simple', coalesce(title, '')), 'A') ||
    setweight(to_tsvector('simple', coalesce(description, '')), 'B')
  ) stored,
  constraint tasks_dates check (start_date is null or due_date is null or due_date >= start_date)
);
create index tasks_ws_status_idx on public.tasks (workspace_id, status, position);
create index tasks_due_idx on public.tasks (workspace_id, due_date) where status <> 'completed';
create index tasks_search_idx on public.tasks using gin (search);
create trigger tasks_touch before update on public.tasks
  for each row execute function app.touch_updated_at();

create table public.task_assignees (
  task_id uuid not null references public.tasks (id) on delete cascade,
  user_id uuid not null references public.profiles (id) on delete cascade,
  workspace_id uuid not null references public.workspaces (id) on delete cascade,
  assigned_by uuid references public.profiles (id) on delete set null default auth.uid(),
  assigned_at timestamptz not null default now(),
  primary key (task_id, user_id)
);
create index task_assignees_user_idx on public.task_assignees (user_id);

create table public.task_checklist_items (
  id uuid primary key default gen_random_uuid(),
  workspace_id uuid not null references public.workspaces (id) on delete cascade,
  task_id uuid not null references public.tasks (id) on delete cascade,
  label text not null check (char_length(label) between 1 and 300),
  done boolean not null default false,
  position int not null default 0,
  created_at timestamptz not null default now()
);
create index checklist_task_idx on public.task_checklist_items (task_id, position);

create table public.task_resources (
  task_id uuid not null references public.tasks (id) on delete cascade,
  resource_id uuid not null references public.resources (id) on delete cascade,
  workspace_id uuid not null references public.workspaces (id) on delete cascade,
  primary key (task_id, resource_id)
);

create table public.task_dependencies (
  task_id uuid not null references public.tasks (id) on delete cascade,
  depends_on_id uuid not null references public.tasks (id) on delete cascade,
  workspace_id uuid not null references public.workspaces (id) on delete cascade,
  primary key (task_id, depends_on_id),
  constraint no_self_dependency check (task_id <> depends_on_id)
);

create or replace function app.is_task_assignee(p_task uuid)
returns boolean language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.task_assignees a where a.task_id = p_task and a.user_id = auth.uid());
$$;

-- Task completion rules: completed_at bookkeeping, and tasks that need approval
-- can only be completed by a reviewer.
create or replace function app.guard_task()
returns trigger language plpgsql as $$
begin
  if current_setting('app.review_rpc', true) = 'on' then
    return new;
  end if;
  if tg_op = 'UPDATE' then
    new.approved_by := old.approved_by;
    new.approved_at := old.approved_at;
    new.created_by := old.created_by;
  else
    new.approved_by := null;
    new.approved_at := null;
  end if;
  if new.status = 'completed' and (tg_op = 'INSERT' or old.status <> 'completed') then
    -- Approval goes through public.submit_review (which sets app.review_rpc and
    -- returned early above), so the reviewer and the self-review rule are recorded.
    if new.requires_approval then
      raise exception 'This task needs reviewer approval before it is completed' using errcode = '42501';
    end if;
    new.completed_at := now();
  elsif new.status <> 'completed' then
    new.completed_at := null;
    if tg_op = 'UPDATE' and old.status = 'completed' then
      new.approved_by := null;
      new.approved_at := null;
    end if;
  end if;
  return new;
end $$;
create trigger tasks_guard before insert or update on public.tasks
  for each row execute function app.guard_task();

-- ---------------------------------------------------------------------------
-- Notes
-- ---------------------------------------------------------------------------
create table public.notes (
  id uuid primary key default gen_random_uuid(),
  workspace_id uuid not null references public.workspaces (id) on delete cascade,
  folder_id uuid references public.folders (id) on delete set null,
  resource_id uuid references public.resources (id) on delete set null,
  title text not null default 'Untitled note' check (char_length(title) between 1 and 200),
  content jsonb not null default '{"type":"doc","content":[]}'::jsonb,
  content_text text not null default '',
  visibility text not null default 'shared' check (visibility in ('private', 'shared')),
  author_id uuid references public.profiles (id) on delete set null default auth.uid(),
  last_edited_by uuid references public.profiles (id) on delete set null default auth.uid(),
  version int not null default 1,
  is_pinned boolean not null default false,
  deleted_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  search tsvector generated always as (
    setweight(to_tsvector('simple', coalesce(title, '')), 'A') ||
    setweight(to_tsvector('simple', coalesce(content_text, '')), 'B')
  ) stored
);
create index notes_ws_idx on public.notes (workspace_id, updated_at desc);
create index notes_search_idx on public.notes using gin (search);

alter table public.finding_sources
  add constraint finding_sources_note_fk foreign key (note_id) references public.notes (id) on delete cascade;

create table public.note_versions (
  id uuid primary key default gen_random_uuid(),
  workspace_id uuid not null references public.workspaces (id) on delete cascade,
  note_id uuid not null references public.notes (id) on delete cascade,
  version int not null,
  title text not null,
  content jsonb not null,
  content_text text not null default '',
  edited_by uuid references public.profiles (id) on delete set null,
  created_at timestamptz not null default now()
);
create index note_versions_note_idx on public.note_versions (note_id, version desc);

-- Every content change bumps the version (used for conflict detection) and,
-- at most every 5 minutes per note, stores the previous state as a snapshot.
create or replace function app.on_note_update()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  new.author_id := old.author_id;
  -- Teammates can edit a shared note, but only its author decides who can see it.
  if new.visibility is distinct from old.visibility and old.author_id is distinct from auth.uid() then
    raise exception 'Only the author can change who sees this note' using errcode = '42501';
  end if;
  if new.content is distinct from old.content or new.title is distinct from old.title then
    new.version := old.version + 1;
    new.last_edited_by := auth.uid();
    new.updated_at := now();
    -- Snapshot when forced (restores), when someone else picks up the note,
    -- or when the last snapshot is more than five minutes old.
    if current_setting('app.force_note_snapshot', true) = 'on'
      or old.last_edited_by is distinct from auth.uid()
      or not exists (
        select 1 from public.note_versions v
        where v.note_id = old.id and v.created_at > now() - interval '5 minutes'
      ) then
      insert into public.note_versions (workspace_id, note_id, version, title, content, content_text, edited_by)
      values (old.workspace_id, old.id, old.version, old.title, old.content, old.content_text, old.last_edited_by);
    end if;
  end if;
  return new;
end $$;
create trigger notes_on_update before update on public.notes
  for each row execute function app.on_note_update();

-- Restores always keep the text being replaced, whatever the snapshot throttle says.
create or replace function public.restore_note_version(p_version uuid)
returns int language plpgsql security invoker set search_path = '' as $$
declare
  v record;
  v_new int;
begin
  select note_id, title, content, content_text into v from public.note_versions where id = p_version;
  if not found then
    raise exception 'Version not found' using errcode = 'P0002';
  end if;
  perform set_config('app.force_note_snapshot', 'on', true);
  update public.notes set title = v.title, content = v.content, content_text = v.content_text
   where id = v.note_id and deleted_at is null
  returning version into v_new;
  perform set_config('app.force_note_snapshot', 'off', true);
  if v_new is null then
    raise exception 'You cannot edit this note' using errcode = '42501';
  end if;
  return v_new;
end $$;
grant execute on function public.restore_note_version(uuid) to authenticated;

-- ---------------------------------------------------------------------------
-- Discussions
-- ---------------------------------------------------------------------------
create table public.channels (
  id uuid primary key default gen_random_uuid(),
  workspace_id uuid not null references public.workspaces (id) on delete cascade,
  name text not null check (char_length(name) between 1 and 60),
  topic text,
  kind text not null default 'topic' check (kind in ('general', 'topic', 'announcements')),
  created_by uuid references public.profiles (id) on delete set null default auth.uid(),
  archived_at timestamptz,
  created_at timestamptz not null default now()
);
create unique index channels_ws_name_idx on public.channels (workspace_id, lower(name));

create table public.messages (
  id uuid primary key default gen_random_uuid(),
  workspace_id uuid not null references public.workspaces (id) on delete cascade,
  channel_id uuid not null references public.channels (id) on delete cascade,
  parent_id uuid references public.messages (id) on delete cascade,
  author_id uuid references public.profiles (id) on delete set null default auth.uid(),
  body text not null check (char_length(body) between 1 and 8000),
  mentions uuid[] not null default '{}',
  resource_id uuid references public.resources (id) on delete set null,
  is_pinned boolean not null default false,
  is_decision boolean not null default false,
  created_at timestamptz not null default now(),
  edited_at timestamptz,
  deleted_at timestamptz,
  search tsvector generated always as (to_tsvector('simple', coalesce(body, ''))) stored
);
create index messages_channel_idx on public.messages (channel_id, created_at);
create index messages_search_idx on public.messages using gin (search);

-- Announcements are posted by managers and supervisors only; pins and decisions
-- are set by managers or the author.
create or replace function app.guard_message()
returns trigger language plpgsql as $$
declare
  v_kind text;
begin
  select kind into v_kind from public.channels where id = new.channel_id and workspace_id = new.workspace_id;
  if v_kind is null then
    raise exception 'Channel not found in this workspace' using errcode = '22023';
  end if;
  if tg_op = 'INSERT' and v_kind = 'announcements' and new.parent_id is null
     and not app.has_role(new.workspace_id, array['owner', 'team_leader', 'supervisor']::public.workspace_role[]) then
    raise exception 'Only leaders and supervisors can post announcements' using errcode = '42501';
  end if;
  if tg_op = 'UPDATE' then
    new.author_id := old.author_id;
    new.created_at := old.created_at;
    if old.deleted_at is not null then
      raise exception 'This message was deleted' using errcode = '22023';
    end if;
    if new.deleted_at is not null then
      -- Deleting clears the content; the row stays so replies keep their thread.
      new.body := '(deleted)';
      new.mentions := '{}';
      new.resource_id := null;
    elsif new.body is distinct from old.body then
      if old.author_id is distinct from auth.uid() then
        raise exception 'Only the author can edit a message' using errcode = '42501';
      end if;
      new.edited_at := now();
    end if;
  end if;
  return new;
end $$;
create trigger messages_guard before insert or update on public.messages
  for each row execute function app.guard_message();

-- ---------------------------------------------------------------------------
-- RLS
-- ---------------------------------------------------------------------------
alter table public.milestones enable row level security;
alter table public.events enable row level security;
alter table public.tasks enable row level security;
alter table public.task_assignees enable row level security;
alter table public.task_checklist_items enable row level security;
alter table public.task_resources enable row level security;
alter table public.task_dependencies enable row level security;
alter table public.notes enable row level security;
alter table public.note_versions enable row level security;
alter table public.channels enable row level security;
alter table public.messages enable row level security;

create policy "milestones: read" on public.milestones for select to authenticated using (app.is_member(workspace_id));
create policy "milestones: write" on public.milestones for all to authenticated using (app.can_manage(workspace_id)) with check (app.can_manage(workspace_id));

create policy "events: read" on public.events for select to authenticated using (app.is_member(workspace_id));
create policy "events: insert" on public.events for insert to authenticated with check (app.can_participate(workspace_id));
create policy "events: update" on public.events for update to authenticated
  using (app.can_manage(workspace_id) or created_by = auth.uid()) with check (app.can_participate(workspace_id));
create policy "events: delete" on public.events for delete to authenticated using (app.can_manage(workspace_id) or created_by = auth.uid());

create policy "tasks: read" on public.tasks for select to authenticated using (app.is_member(workspace_id));
create policy "tasks: insert" on public.tasks for insert to authenticated with check (app.can_edit(workspace_id));
create policy "tasks: update" on public.tasks for update to authenticated
  using (
    (app.can_edit(workspace_id) and (app.can_manage(workspace_id) or created_by = auth.uid() or app.is_task_assignee(id)))
    or app.can_review(workspace_id)
  )
  with check (app.can_edit(workspace_id) or app.can_review(workspace_id));
create policy "tasks: delete" on public.tasks for delete to authenticated using (app.can_manage(workspace_id) or created_by = auth.uid());

create policy "assignees: read" on public.task_assignees for select to authenticated using (app.is_member(workspace_id));
create policy "assignees: insert" on public.task_assignees for insert to authenticated with check (
  app.can_edit(workspace_id)
  and exists (select 1 from public.tasks t where t.id = task_id and t.workspace_id = task_assignees.workspace_id)
  and exists (select 1 from public.workspace_members m where m.workspace_id = task_assignees.workspace_id and m.user_id = task_assignees.user_id));
create policy "assignees: delete" on public.task_assignees for delete to authenticated using (app.can_edit(workspace_id));

create policy "checklist: read" on public.task_checklist_items for select to authenticated using (app.is_member(workspace_id));
create policy "checklist: write" on public.task_checklist_items for all to authenticated
  using (app.can_edit(workspace_id))
  with check (app.can_edit(workspace_id) and exists (select 1 from public.tasks t where t.id = task_id and t.workspace_id = task_checklist_items.workspace_id));

create policy "task_resources: read" on public.task_resources for select to authenticated using (app.is_member(workspace_id));
create policy "task_resources: write" on public.task_resources for all to authenticated
  using (app.can_edit(workspace_id))
  with check (
    app.can_edit(workspace_id)
    and exists (select 1 from public.tasks t where t.id = task_id and t.workspace_id = task_resources.workspace_id)
    and exists (select 1 from public.resources r where r.id = resource_id and r.workspace_id = task_resources.workspace_id));

create policy "deps: read" on public.task_dependencies for select to authenticated using (app.is_member(workspace_id));
create policy "deps: write" on public.task_dependencies for all to authenticated
  using (app.can_edit(workspace_id))
  with check (
    app.can_edit(workspace_id)
    and exists (select 1 from public.tasks t where t.id = task_id and t.workspace_id = task_dependencies.workspace_id)
    and exists (select 1 from public.tasks t where t.id = depends_on_id and t.workspace_id = task_dependencies.workspace_id));

-- Private notes are visible to their author only.
create policy "notes: read" on public.notes for select to authenticated
  using (app.is_member(workspace_id) and (author_id = auth.uid() or visibility = 'shared'));
create policy "notes: insert" on public.notes for insert to authenticated
  with check (app.can_participate(workspace_id) and author_id = auth.uid());
create policy "notes: update" on public.notes for update to authenticated
  using (app.can_participate(workspace_id) and (author_id = auth.uid() or visibility = 'shared'))
  with check (app.can_participate(workspace_id) and (author_id = auth.uid() or visibility = 'shared'));
create policy "notes: delete" on public.notes for delete to authenticated using (author_id = auth.uid() or app.can_manage(workspace_id));

create policy "note_versions: read" on public.note_versions for select to authenticated using (
  exists (select 1 from public.notes n where n.id = note_id
          and app.is_member(n.workspace_id) and (n.author_id = auth.uid() or n.visibility = 'shared')));

create policy "channels: read" on public.channels for select to authenticated using (app.is_member(workspace_id));
create policy "channels: insert" on public.channels for insert to authenticated with check (app.can_participate(workspace_id) and kind = 'topic');
create policy "channels: update" on public.channels for update to authenticated using (app.can_manage(workspace_id)) with check (app.can_manage(workspace_id));
create policy "channels: delete" on public.channels for delete to authenticated using (app.can_manage(workspace_id) and kind = 'topic');

create policy "messages: read" on public.messages for select to authenticated using (app.is_member(workspace_id));
create policy "messages: insert" on public.messages for insert to authenticated
  with check (app.can_participate(workspace_id) and author_id = auth.uid());
create policy "messages: update" on public.messages for update to authenticated
  using (author_id = auth.uid() or app.can_manage(workspace_id))
  with check (app.is_member(workspace_id));
create policy "messages: delete" on public.messages for delete to authenticated using (author_id = auth.uid() or app.can_manage(workspace_id));

-- ---------------------------------------------------------------------------
-- New workspace defaults: the standard research milestones and two channels.
-- ---------------------------------------------------------------------------
create or replace function app.seed_workspace_defaults()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  insert into public.milestones (workspace_id, title, position)
  select new.id, t.title, t.pos
  from (values
    ('Topic selection', 1), ('Research proposal', 2), ('Literature review', 3), ('Methodology', 4),
    ('Data collection', 5), ('Data analysis', 6), ('Report writing', 7), ('Final submission', 8)
  ) as t(title, pos);

  insert into public.channels (workspace_id, name, topic, kind, created_by)
  values (new.id, 'General', 'Day-to-day research conversation', 'general', new.owner_id),
         (new.id, 'Announcements', 'Updates from leaders and supervisors', 'announcements', new.owner_id);
  return new;
end $$;
create trigger workspaces_seed after insert on public.workspaces
  for each row execute function app.seed_workspace_defaults();
