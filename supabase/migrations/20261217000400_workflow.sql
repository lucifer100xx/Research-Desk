-- Activity log, notifications, verification workflow, search, statistics,
-- storage policies and realtime.

-- ---------------------------------------------------------------------------
-- Comments on private notes are only visible to people who can see the note.
-- ---------------------------------------------------------------------------
drop policy "comments: read" on public.comments;
create policy "comments: read" on public.comments for select to authenticated using (
  app.is_member(workspace_id) and (
    target_type <> 'note' or exists (
      select 1 from public.notes n where n.id = target_id and (n.author_id = auth.uid() or n.visibility = 'shared'))));

-- ---------------------------------------------------------------------------
-- Activity log (append-only, written by triggers)
-- ---------------------------------------------------------------------------
create table public.activity_log (
  id bigint generated always as identity primary key,
  workspace_id uuid not null references public.workspaces (id) on delete cascade,
  actor_id uuid references public.profiles (id) on delete set null,
  action text not null,
  entity_type text not null,
  entity_id uuid,
  entity_title text,
  metadata jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now()
);
create index activity_ws_idx on public.activity_log (workspace_id, created_at desc);
create index activity_actor_idx on public.activity_log (workspace_id, actor_id, created_at desc);

alter table public.activity_log enable row level security;
create policy "activity: read" on public.activity_log for select to authenticated using (app.is_member(workspace_id));

create or replace function app.log(
  p_ws uuid, p_action text, p_entity_type text, p_entity_id uuid, p_title text, p_meta jsonb default '{}'::jsonb
) returns void language sql security definer set search_path = '' as $$
  insert into public.activity_log (workspace_id, actor_id, action, entity_type, entity_id, entity_title, metadata)
  values (p_ws, auth.uid(), p_action, p_entity_type, p_entity_id, left(p_title, 300), coalesce(p_meta, '{}'::jsonb));
$$;

create or replace function app.track_activity()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  case tg_table_name
  when 'resources' then
    if tg_op = 'INSERT' then
      perform app.log(new.workspace_id, 'resource.created', 'resource', new.id, new.title, jsonb_build_object('type', new.type));
    elsif new.deleted_at is not null and old.deleted_at is null then
      perform app.log(new.workspace_id, 'resource.deleted', 'resource', new.id, new.title);
    elsif new.deleted_at is null and old.deleted_at is not null then
      perform app.log(new.workspace_id, 'resource.restored', 'resource', new.id, new.title);
    end if;
  when 'findings' then
    if tg_op = 'INSERT' then
      perform app.log(new.workspace_id, 'finding.created', 'finding', new.id, new.title);
    end if;
  when 'notes' then
    if tg_op = 'INSERT' and new.visibility = 'shared' then
      perform app.log(new.workspace_id, 'note.created', 'note', new.id, new.title);
    elsif tg_op = 'UPDATE' and new.visibility = 'shared' and old.visibility = 'private' then
      perform app.log(new.workspace_id, 'note.shared', 'note', new.id, new.title);
    end if;
  when 'tasks' then
    if tg_op = 'INSERT' then
      perform app.log(new.workspace_id, 'task.created', 'task', new.id, new.title);
    elsif new.status is distinct from old.status then
      perform app.log(new.workspace_id,
        case when new.status = 'completed' then 'task.completed' else 'task.moved' end,
        'task', new.id, new.title, jsonb_build_object('from', old.status, 'to', new.status));
    end if;
  when 'literature_reviews' then
    if tg_op = 'INSERT' then
      perform app.log(new.workspace_id, 'literature.reviewed', 'literature_review', new.id,
        (select r.title from public.resources r where r.id = new.resource_id));
    elsif new.screening_status is distinct from old.screening_status then
      perform app.log(new.workspace_id, 'literature.screened', 'literature_review', new.id,
        (select r.title from public.resources r where r.id = new.resource_id),
        jsonb_build_object('status', new.screening_status));
    end if;
  when 'comments' then
    if tg_op = 'INSERT' then
      perform app.log(new.workspace_id, case when new.is_feedback then 'feedback.created' else 'comment.created' end,
        new.target_type, new.target_id, left(new.body, 120));
    end if;
  when 'workspace_members' then
    if tg_op = 'INSERT' then
      perform app.log(new.workspace_id, 'member.joined', 'member', new.user_id,
        (select p.full_name from public.profiles p where p.id = new.user_id), jsonb_build_object('role', new.role));
    elsif tg_op = 'DELETE' then
      if exists (select 1 from public.workspaces w where w.id = old.workspace_id) then
        perform app.log(old.workspace_id, 'member.left', 'member', old.user_id,
          (select p.full_name from public.profiles p where p.id = old.user_id));
      end if;
      return old;
    elsif new.role is distinct from old.role then
      perform app.log(new.workspace_id, 'member.role_changed', 'member', new.user_id,
        (select p.full_name from public.profiles p where p.id = new.user_id),
        jsonb_build_object('from', old.role, 'to', new.role));
    end if;
  when 'research_gaps' then
    if tg_op = 'INSERT' then
      perform app.log(new.workspace_id, 'gap.created', 'research_gap', new.id, new.title);
    end if;
  else
    null;
  end case;
  return coalesce(new, old);
end $$;

create trigger resources_activity after insert or update on public.resources for each row execute function app.track_activity();
create trigger findings_activity after insert on public.findings for each row execute function app.track_activity();
create trigger notes_activity after insert or update of visibility on public.notes for each row execute function app.track_activity();
create trigger tasks_activity after insert or update of status on public.tasks for each row execute function app.track_activity();
create trigger lit_activity after insert or update of screening_status on public.literature_reviews for each row execute function app.track_activity();
create trigger comments_activity after insert on public.comments for each row execute function app.track_activity();
create trigger members_activity after insert or update of role or delete on public.workspace_members for each row execute function app.track_activity();
create trigger gaps_activity after insert on public.research_gaps for each row execute function app.track_activity();

-- ---------------------------------------------------------------------------
-- Notifications
-- ---------------------------------------------------------------------------
create table public.notifications (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles (id) on delete cascade,
  workspace_id uuid references public.workspaces (id) on delete cascade,
  type text not null,
  title text not null,
  body text,
  link text,
  actor_id uuid references public.profiles (id) on delete set null,
  dedupe_key text,
  read_at timestamptz,
  created_at timestamptz not null default now(),
  unique (user_id, dedupe_key)
);
create index notifications_user_idx on public.notifications (user_id, created_at desc);
create index notifications_unread_idx on public.notifications (user_id) where read_at is null;

alter table public.notifications enable row level security;
create policy "notifications: own read" on public.notifications for select to authenticated using (user_id = auth.uid());
create policy "notifications: own update" on public.notifications for update to authenticated using (user_id = auth.uid()) with check (user_id = auth.uid());
create policy "notifications: own delete" on public.notifications for delete to authenticated using (user_id = auth.uid());

-- Notification categories a user can switch off: invitation, task, deadline,
-- review, comment, mention, announcement, feedback, member.
create or replace function app.notify(
  p_user uuid, p_ws uuid, p_type text, p_title text, p_body text, p_link text, p_dedupe text default null
) returns void language plpgsql security definer set search_path = '' as $$
declare
  v_prefs jsonb;
begin
  if p_user is null or p_user = auth.uid() then
    return;
  end if;
  if p_ws is not null and not exists (
    select 1 from public.workspace_members m where m.workspace_id = p_ws and m.user_id = p_user) then
    return;
  end if;
  select notification_prefs into v_prefs from public.profiles where id = p_user;
  if coalesce(v_prefs ->> p_type, 'true') = 'false' then
    return;
  end if;
  insert into public.notifications (user_id, workspace_id, type, title, body, link, actor_id, dedupe_key)
  values (p_user, p_ws, p_type, left(p_title, 200), left(p_body, 500), p_link, auth.uid(), p_dedupe)
  on conflict (user_id, dedupe_key) do nothing;
end $$;

create or replace function app.actor_name()
returns text language sql stable security definer set search_path = '' as $$
  select coalesce(nullif(p.full_name, ''), split_part(p.email, '@', 1), 'Someone')
  from public.profiles p where p.id = auth.uid();
$$;

create or replace function app.on_task_assigned()
returns trigger language plpgsql security definer set search_path = '' as $$
declare
  v_task public.tasks;
begin
  select * into v_task from public.tasks where id = new.task_id;
  perform app.notify(new.user_id, new.workspace_id, 'task',
    coalesce(app.actor_name(), 'Someone') || ' assigned you a task',
    v_task.title, '/w/' || new.workspace_id || '/tasks?task=' || new.task_id,
    'assign:' || new.task_id || ':' || new.user_id);
  return new;
end $$;
create trigger task_assignees_notify after insert on public.task_assignees
  for each row execute function app.on_task_assigned();

create or replace function app.target_link(p_ws uuid, p_type text, p_id uuid)
returns text language sql immutable as $$
  select '/w/' || p_ws || case p_type
    when 'resource' then '/library/' || p_id
    when 'finding' then '/findings/' || p_id
    when 'task' then '/tasks?task=' || p_id
    when 'note' then '/notes/' || p_id
    when 'literature_review' then '/literature/' || p_id
    else '' end;
$$;

create or replace function app.on_comment_created()
returns trigger language plpgsql security definer set search_path = '' as $$
declare
  v_owner uuid;
  v_title text;
  v_link text := app.target_link(new.workspace_id, new.target_type, new.target_id);
  v_user uuid;
  v_type text := case when new.is_feedback then 'feedback' else 'comment' end;
begin
  if new.target_type = 'resource' then
    select contributor_id, title into v_owner, v_title from public.resources where id = new.target_id;
  elsif new.target_type = 'finding' then
    select contributor_id, title into v_owner, v_title from public.findings where id = new.target_id;
  elsif new.target_type = 'note' then
    select author_id, title into v_owner, v_title from public.notes where id = new.target_id;
  elsif new.target_type = 'task' then
    select created_by, title into v_owner, v_title from public.tasks where id = new.target_id;
    for v_user in select user_id from public.task_assignees where task_id = new.target_id loop
      perform app.notify(v_user, new.workspace_id, v_type, app.actor_name() || ' commented on ' || coalesce(v_title, 'a task'),
        left(new.body, 200), v_link, 'comment:' || new.id || ':' || v_user);
    end loop;
  elsif new.target_type = 'literature_review' then
    select reviewer_id into v_owner from public.literature_reviews where id = new.target_id;
    v_title := 'a literature review';
  end if;

  perform app.notify(v_owner, new.workspace_id, v_type,
    app.actor_name() || case when new.is_feedback then ' left feedback on ' else ' commented on ' end || coalesce(v_title, 'your work'),
    left(new.body, 200), v_link, 'comment:' || new.id || ':' || v_owner);

  foreach v_user in array new.mentions loop
    perform app.notify(v_user, new.workspace_id, 'mention', app.actor_name() || ' mentioned you',
      left(new.body, 200), v_link, 'mention:' || new.id || ':' || v_user);
  end loop;
  return new;
end $$;
create trigger comments_notify after insert on public.comments
  for each row execute function app.on_comment_created();

create or replace function app.on_message_created()
returns trigger language plpgsql security definer set search_path = '' as $$
declare
  v_kind text;
  v_user uuid;
  v_link text := '/w/' || new.workspace_id || '/discussions?channel=' || new.channel_id;
begin
  select kind into v_kind from public.channels where id = new.channel_id;
  if v_kind = 'announcements' and new.parent_id is null then
    for v_user in select user_id from public.workspace_members where workspace_id = new.workspace_id loop
      perform app.notify(v_user, new.workspace_id, 'announcement', app.actor_name() || ' posted an announcement',
        left(new.body, 200), v_link, 'announce:' || new.id || ':' || v_user);
    end loop;
  end if;
  foreach v_user in array new.mentions loop
    perform app.notify(v_user, new.workspace_id, 'mention', app.actor_name() || ' mentioned you in a discussion',
      left(new.body, 200), v_link, 'mention:' || new.id || ':' || v_user);
  end loop;
  return new;
end $$;
create trigger messages_notify after insert on public.messages
  for each row execute function app.on_message_created();

create or replace function app.on_member_joined()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if new.invited_by is not null then
    perform app.notify(new.invited_by, new.workspace_id, 'member',
      coalesce((select nullif(full_name, '') from public.profiles where id = new.user_id), 'A new member') || ' joined your workspace',
      null, '/w/' || new.workspace_id || '/team', 'joined:' || new.workspace_id || ':' || new.user_id);
  end if;
  return new;
end $$;
create trigger members_notify after insert on public.workspace_members
  for each row execute function app.on_member_joined();

-- Existing users get an in-app notice for email invitations.
create or replace function app.on_invitation_created()
returns trigger language plpgsql security definer set search_path = '' as $$
declare
  v_user uuid;
begin
  if new.email is null then
    return new;
  end if;
  select id into v_user from public.profiles where lower(email) = new.email;
  if v_user is not null and v_user <> coalesce(auth.uid(), '00000000-0000-0000-0000-000000000000'::uuid) then
    insert into public.notifications (user_id, workspace_id, type, title, body, link, actor_id, dedupe_key)
    values (v_user, null, 'invitation',
      coalesce(app.actor_name(), 'Someone') || ' invited you to ' || (select name from public.workspaces where id = new.workspace_id),
      'Role: ' || replace(new.role::text, '_', ' '), '/invitations', 'invite:' || new.id)
    on conflict (user_id, dedupe_key) do nothing;
  end if;
  return new;
end $$;
create trigger invitations_notify after insert on public.invitations
  for each row execute function app.on_invitation_created();

create or replace function public.my_invitations()
returns table (id uuid, workspace_id uuid, workspace_name text, role public.workspace_role, inviter_name text, expires_at timestamptz)
language sql stable security definer set search_path = '' as $$
  select i.id, i.workspace_id, w.name, i.role, p.full_name, i.expires_at
  from public.invitations i
  join public.workspaces w on w.id = i.workspace_id
  left join public.profiles p on p.id = i.invited_by
  where i.email = lower(coalesce(auth.jwt() ->> 'email', '-'))
    and i.accepted_at is null and i.declined_at is null and i.revoked_at is null and i.expires_at > now()
    and not exists (select 1 from public.workspace_members m where m.workspace_id = i.workspace_id and m.user_id = auth.uid());
$$;

create or replace function public.respond_to_invitation(p_id uuid, p_accept boolean)
returns uuid language plpgsql security definer set search_path = '' as $$
declare
  v_inv public.invitations;
begin
  select * into v_inv from public.invitations
   where id = p_id and email = lower(coalesce(auth.jwt() ->> 'email', '-'))
     and accepted_at is null and declined_at is null and revoked_at is null and expires_at > now()
   for update;
  if not found then
    raise exception 'This invitation is no longer valid' using errcode = '22023';
  end if;
  if p_accept then
    insert into public.workspace_members (workspace_id, user_id, role, invited_by)
    values (v_inv.workspace_id, auth.uid(), v_inv.role, v_inv.invited_by)
    on conflict (workspace_id, user_id) do nothing;
    update public.invitations set accepted_at = now(), accepted_by = auth.uid(), use_count = use_count + 1 where id = p_id;
    return v_inv.workspace_id;
  end if;
  update public.invitations set declined_at = now() where id = p_id;
  return null;
end $$;

-- ---------------------------------------------------------------------------
-- Verification workflow
-- ---------------------------------------------------------------------------
-- Editing the substance of verified evidence sends it back for review.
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
    elsif tg_table_name = 'literature_reviews' then
      new.reviewer_id := auth.uid();
      new.approved_by := null;
      new.approved_at := null;
    end if;
    return new;
  end if;
  if tg_table_name = 'resources' then
    if new.review_status is distinct from old.review_status then
      raise exception 'Review status changes go through the review workflow' using errcode = '42501';
    end if;
    new.contributor_id := old.contributor_id;
    if old.review_status = 'verified' and (
      new.title is distinct from old.title or new.authors is distinct from old.authors
      or new.year is distinct from old.year or new.doi is distinct from old.doi
      or new.url is distinct from old.url or new.abstract is distinct from old.abstract
      or new.key_findings is distinct from old.key_findings or new.journal is distinct from old.journal) then
      new.review_status := 'pending_review';
    end if;
  elsif tg_table_name = 'findings' then
    if new.status is distinct from old.status or new.reviewer_id is distinct from old.reviewer_id
       or new.verified_at is distinct from old.verified_at then
      raise exception 'Finding status changes go through the review workflow' using errcode = '42501';
    end if;
    new.contributor_id := old.contributor_id;
    if old.status = 'verified' and (
      new.title is distinct from old.title or new.body is distinct from old.body
      or new.confidence is distinct from old.confidence
      or new.contradictory_evidence is distinct from old.contradictory_evidence) then
      new.status := 'submitted';
      new.verified_at := null;
    end if;
  elsif tg_table_name = 'literature_reviews' then
    if new.approved_by is distinct from old.approved_by or new.approved_at is distinct from old.approved_at then
      raise exception 'Approval goes through the review workflow' using errcode = '42501';
    end if;
    new.reviewer_id := old.reviewer_id;
    -- An approved entry that is edited is no longer the thing that was approved.
    if old.approved_at is not null
       and (to_jsonb(new) - array['updated_at', 'approved_by', 'approved_at'])
           is distinct from (to_jsonb(old) - array['updated_at', 'approved_by', 'approved_at']) then
      new.approved_by := null;
      new.approved_at := null;
    end if;
  end if;
  return new;
end $$;

create or replace function app.on_verified_edit()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  -- Nested on purpose: plpgsql resolves every field in an expression, so a column that
  -- exists on only one of the tables must never share a condition with tg_table_name.
  if tg_table_name = 'resources' then
    if old.review_status = 'verified' and new.review_status = 'pending_review' then
      insert into public.reviews (workspace_id, target_type, target_id, actor_id, action, from_status, to_status, comment)
      values (new.workspace_id, 'resource', new.id, auth.uid(), 'requested', 'verified', 'pending_review',
              'Edited after verification, so it needs another review.');
    end if;
  elsif tg_table_name = 'findings' then
    if old.status = 'verified' and new.status = 'submitted' then
      insert into public.reviews (workspace_id, target_type, target_id, actor_id, action, from_status, to_status, comment)
      values (new.workspace_id, 'finding', new.id, auth.uid(), 'requested', 'verified', 'submitted',
              'Edited after verification, so it needs another review.');
    end if;
  end if;
  return new;
end $$;
create trigger resources_verified_edit after update on public.resources for each row execute function app.on_verified_edit();
create trigger findings_verified_edit after update on public.findings for each row execute function app.on_verified_edit();

-- Evidence is part of a finding: changing its sources after verification reopens review.
create or replace function app.on_source_change()
returns trigger language plpgsql security definer set search_path = '' as $$
declare
  v_finding uuid := coalesce(new.finding_id, old.finding_id);
  v_ws uuid;
begin
  select workspace_id into v_ws from public.findings where id = v_finding and status = 'verified';
  if v_ws is not null then
    perform set_config('app.review_rpc', 'on', true);
    update public.findings set status = 'submitted', verified_at = null where id = v_finding;
    perform set_config('app.review_rpc', 'off', true);
    insert into public.reviews (workspace_id, target_type, target_id, actor_id, action, from_status, to_status, comment)
    values (v_ws, 'finding', v_finding, auth.uid(), 'requested', 'verified', 'submitted',
            'Evidence changed after verification, so it needs another review.');
  end if;
  return coalesce(new, old);
end $$;
create trigger finding_sources_changed after insert or delete on public.finding_sources
  for each row execute function app.on_source_change();

-- Note sources must be notes the person adding them can see, in the same workspace.
drop policy "fs: insert" on public.finding_sources;
create policy "fs: insert" on public.finding_sources for insert to authenticated with check (
  app.can_edit(workspace_id)
  and exists (select 1 from public.findings f where f.id = finding_id and f.workspace_id = finding_sources.workspace_id)
  and (resource_id is null or exists (select 1 from public.resources r where r.id = resource_id and r.workspace_id = finding_sources.workspace_id))
  and (note_id is null or exists (select 1 from public.notes n where n.id = note_id and n.workspace_id = finding_sources.workspace_id)));

create or replace function app.notify_reviewers(p_ws uuid, p_title text, p_body text, p_link text, p_key text)
returns void language plpgsql security definer set search_path = '' as $$
declare
  v_user uuid;
begin
  for v_user in
    select user_id from public.workspace_members
    where workspace_id = p_ws and role in ('owner', 'team_leader', 'supervisor')
  loop
    perform app.notify(v_user, p_ws, 'review', p_title, p_body, p_link, p_key || ':' || v_user);
  end loop;
end $$;

create or replace function public.request_review(p_type text, p_id uuid, p_note text default null)
returns text language plpgsql security definer set search_path = '' as $$
declare
  v_ws uuid;
  v_owner uuid;
  v_title text;
  v_from text;
  v_to text;
  v_review_id uuid;
begin
  if p_type = 'resource' then
    select workspace_id, contributor_id, title, review_status::text into v_ws, v_owner, v_title, v_from
      from public.resources where id = p_id and deleted_at is null;
    if v_from not in ('collected', 'changes_requested', 'rejected') then
      raise exception 'This resource is already in review or verified' using errcode = '22023';
    end if;
    v_to := 'pending_review';
  elsif p_type = 'finding' then
    select workspace_id, contributor_id, title, status::text into v_ws, v_owner, v_title, v_from
      from public.findings where id = p_id;
    if v_from not in ('draft', 'changes_requested', 'rejected') then
      raise exception 'This finding is already submitted or verified' using errcode = '22023';
    end if;
    if not exists (select 1 from public.finding_sources where finding_id = p_id) then
      raise exception 'Add at least one source before sending a finding for review' using errcode = '22023';
    end if;
    v_to := 'submitted';
  elsif p_type = 'literature_review' then
    select l.workspace_id, l.reviewer_id, r.title, case when l.approved_at is null then 'unapproved' else 'approved' end
      into v_ws, v_owner, v_title, v_from
      from public.literature_reviews l join public.resources r on r.id = l.resource_id where l.id = p_id;
    v_to := v_from;
  elsif p_type = 'task' then
    select workspace_id, created_by, title, status::text into v_ws, v_owner, v_title, v_from
      from public.tasks where id = p_id;
    if v_from = 'completed' then
      raise exception 'This task is already completed' using errcode = '22023';
    end if;
    v_to := 'in_review';
  else
    raise exception 'Unknown review target' using errcode = '22023';
  end if;

  if v_ws is null then
    raise exception 'Not found' using errcode = 'P0002';
  end if;
  if not app.can_edit(v_ws) then
    raise exception 'You cannot request a review in this workspace' using errcode = '42501';
  end if;
  if p_type in ('resource', 'finding') and v_owner is distinct from auth.uid() and not app.can_manage(v_ws) then
    raise exception 'Only the contributor or a team leader can request this review' using errcode = '42501';
  end if;
  if p_type = 'task' and not (app.can_manage(v_ws) or v_owner = auth.uid() or app.is_task_assignee(p_id)) then
    raise exception 'Only assignees or leaders can send this task for review' using errcode = '42501';
  end if;

  perform set_config('app.review_rpc', 'on', true);
  if p_type = 'resource' then
    update public.resources set review_status = 'pending_review' where id = p_id;
  elsif p_type = 'finding' then
    update public.findings set status = 'submitted' where id = p_id;
  elsif p_type = 'task' then
    update public.tasks set status = 'in_review' where id = p_id;
  end if;
  perform set_config('app.review_rpc', 'off', true);

  insert into public.reviews (workspace_id, target_type, target_id, actor_id, action, from_status, to_status, comment)
  values (v_ws, p_type, p_id, auth.uid(), 'requested', v_from, v_to, nullif(trim(p_note), ''))
  returning id into v_review_id;

  perform app.notify_reviewers(v_ws, app.actor_name() || ' requested a review', v_title,
    app.target_link(v_ws, p_type, p_id), 'review-request:' || v_review_id);
  return v_to;
end $$;

create or replace function public.submit_review(
  p_type text, p_id uuid, p_action public.review_action, p_comment text default null, p_checks jsonb default '{}'::jsonb
) returns text language plpgsql security definer set search_path = '' as $$
declare
  v_ws uuid;
  v_owner uuid;
  v_title text;
  v_from text;
  v_to text;
  v_self_ok boolean;
begin
  if p_action = 'requested' then
    raise exception 'Use request_review to ask for a review' using errcode = '22023';
  end if;

  if p_type = 'resource' then
    select workspace_id, contributor_id, title, review_status::text into v_ws, v_owner, v_title, v_from
      from public.resources where id = p_id and deleted_at is null;
  elsif p_type = 'finding' then
    select workspace_id, contributor_id, title, status::text into v_ws, v_owner, v_title, v_from
      from public.findings where id = p_id;
  elsif p_type = 'literature_review' then
    select l.workspace_id, l.reviewer_id, r.title, case when l.approved_at is null then 'unapproved' else 'approved' end
      into v_ws, v_owner, v_title, v_from
      from public.literature_reviews l join public.resources r on r.id = l.resource_id where l.id = p_id;
  elsif p_type = 'task' then
    select workspace_id, created_by, title, status::text into v_ws, v_owner, v_title, v_from
      from public.tasks where id = p_id;
  else
    raise exception 'Unknown review target' using errcode = '22023';
  end if;

  if v_ws is null then
    raise exception 'Not found' using errcode = 'P0002';
  end if;
  if not app.can_review(v_ws) then
    raise exception 'Only owners, team leaders and supervisors can review' using errcode = '42501';
  end if;
  if p_action in ('changes_requested', 'rejected') and coalesce(trim(p_comment), '') = '' then
    raise exception 'Explain what needs to change so the contributor can act on it' using errcode = '22023';
  end if;

  select allow_self_review into v_self_ok from public.workspaces where id = v_ws;
  if p_action = 'approved' and v_owner = auth.uid() and not v_self_ok then
    raise exception 'You cannot verify your own work. Ask another reviewer.' using errcode = '42501';
  end if;

  v_to := v_from;
  perform set_config('app.review_rpc', 'on', true);
  if p_type = 'resource' then
    v_to := case p_action
      when 'started' then 'under_review' when 'approved' then 'verified'
      when 'changes_requested' then 'changes_requested' when 'rejected' then 'rejected' else v_from end;
    update public.resources set review_status = v_to::public.review_status where id = p_id;
  elsif p_type = 'finding' then
    v_to := case p_action
      when 'started' then 'in_review' when 'approved' then 'verified'
      when 'changes_requested' then 'changes_requested' when 'rejected' then 'rejected' else v_from end;
    if p_action = 'approved' and not exists (select 1 from public.finding_sources where finding_id = p_id) then
      raise exception 'A finding needs at least one source before it can be verified' using errcode = '22023';
    end if;
    update public.findings
       set status = v_to::public.finding_status,
           reviewer_id = case when p_action in ('approved', 'rejected', 'changes_requested', 'started') then auth.uid() else reviewer_id end,
           verified_at = case when p_action = 'approved' then now() when p_action in ('rejected', 'changes_requested') then null else verified_at end
     where id = p_id;
  elsif p_type = 'literature_review' then
    if p_action = 'approved' then
      update public.literature_reviews set approved_by = auth.uid(), approved_at = now() where id = p_id;
      v_to := 'approved';
    elsif p_action in ('changes_requested', 'rejected') then
      update public.literature_reviews set approved_by = null, approved_at = null where id = p_id;
      v_to := 'unapproved';
    end if;
  elsif p_type = 'task' then
    if p_action = 'approved' then
      update public.tasks set status = 'completed', approved_by = auth.uid(), approved_at = now(), completed_at = now() where id = p_id;
      v_to := 'completed';
    elsif p_action in ('changes_requested', 'rejected') then
      update public.tasks set status = 'in_progress', approved_by = null, approved_at = null, completed_at = null where id = p_id;
      v_to := 'in_progress';
    end if;
  end if;
  perform set_config('app.review_rpc', 'off', true);

  insert into public.reviews (workspace_id, target_type, target_id, actor_id, action, from_status, to_status, comment, checks)
  values (v_ws, p_type, p_id, auth.uid(), p_action, v_from, v_to, nullif(trim(p_comment), ''), coalesce(p_checks, '{}'::jsonb));

  perform app.log(v_ws, 'review.' || p_action, p_type, p_id, v_title, jsonb_build_object('from', v_from, 'to', v_to));

  if p_action <> 'started' then
    perform app.notify(v_owner, v_ws, 'review',
      app.actor_name() || case p_action
        when 'approved' then ' verified '
        when 'changes_requested' then ' requested changes on '
        when 'rejected' then ' rejected '
        else ' commented on ' end || coalesce(v_title, 'your work'),
      nullif(trim(p_comment), ''), app.target_link(v_ws, p_type, p_id),
      'review:' || p_type || ':' || p_id || ':' || p_action || ':' || extract(epoch from now())::bigint);
  end if;
  return v_to;
end $$;

-- ---------------------------------------------------------------------------
-- Deadline reminders (run daily by pg_cron when available)
-- ---------------------------------------------------------------------------
create or replace function app.notify_due_tasks()
returns int language plpgsql security definer set search_path = '' as $$
declare
  v_count int := 0;
  r record;
begin
  for r in
    select t.id, t.workspace_id, t.title, t.due_date, a.user_id
    from public.tasks t
    join public.task_assignees a on a.task_id = t.id
    join public.workspaces w on w.id = t.workspace_id and w.archived_at is null
    where t.status <> 'completed' and t.due_date is not null
      and t.due_date <= current_date + 2
  loop
    insert into public.notifications (user_id, workspace_id, type, title, body, link, dedupe_key)
    select r.user_id, r.workspace_id, 'deadline',
      case when r.due_date < current_date then 'Overdue: ' || r.title
           when r.due_date = current_date then 'Due today: ' || r.title
           else 'Due ' || to_char(r.due_date, 'Mon DD') || ': ' || r.title end,
      null, '/w/' || r.workspace_id || '/tasks?task=' || r.id,
      'due:' || r.id || ':' || current_date
    where coalesce((select notification_prefs ->> 'deadline' from public.profiles where id = r.user_id), 'true') <> 'false'
    on conflict (user_id, dedupe_key) do nothing;
    v_count := v_count + 1;
  end loop;
  return v_count;
end $$;

do $$
begin
  create extension if not exists pg_cron;
  perform cron.schedule('researchdesk-due-tasks', '0 7 * * *', 'select app.notify_due_tasks()');
exception when others then
  raise notice 'pg_cron unavailable; schedule app.notify_due_tasks() another way';
end $$;

-- ---------------------------------------------------------------------------
-- Statistics. SECURITY INVOKER: every count runs through RLS.
-- ---------------------------------------------------------------------------
create or replace function public.workspace_progress(p_workspace uuid)
returns table (progress numeric, method text)
language plpgsql stable security invoker set search_path = '' as $$
declare
  v_ms_signal boolean;
  v_total int;
  v_done int;
begin
  select exists (
    select 1 from public.milestones m where m.workspace_id = p_workspace and (
      m.completed_at is not null or exists (select 1 from public.tasks t where t.milestone_id = m.id)))
  into v_ms_signal;

  if v_ms_signal then
    return query
    select round(100 * sum(m.weight * case
        when m.completed_at is not null then 1
        else coalesce((select count(*) filter (where t.status = 'completed')::numeric / nullif(count(*), 0)
                       from public.tasks t where t.milestone_id = m.id and t.parent_id is null), 0)
      end) / nullif(sum(m.weight), 0), 0), 'milestones'::text
    from public.milestones m where m.workspace_id = p_workspace;
    return;
  end if;

  select count(*), count(*) filter (where status = 'completed') into v_total, v_done
  from public.tasks where workspace_id = p_workspace and parent_id is null;
  if v_total > 0 then
    return query select round(100.0 * v_done / v_total, 0), 'tasks'::text;
  else
    return query select null::numeric, 'none'::text;
  end if;
end $$;

create or replace function public.workspace_overview(p_workspace uuid)
returns jsonb language sql stable security invoker set search_path = '' as $$
  select jsonb_build_object(
    'resources', (select count(*) from public.resources r where r.workspace_id = p_workspace and r.deleted_at is null and r.archived_at is null),
    'resources_this_week', (select count(*) from public.resources r where r.workspace_id = p_workspace and r.deleted_at is null and r.created_at > now() - interval '7 days'),
    'pending_tasks', (select count(*) from public.tasks t where t.workspace_id = p_workspace and t.status <> 'completed' and t.parent_id is null),
    'overdue_tasks', (select count(*) from public.tasks t where t.workspace_id = p_workspace and t.status <> 'completed' and t.due_date < current_date),
    'verified_findings', (select count(*) from public.findings f where f.workspace_id = p_workspace and f.status = 'verified'),
    'findings', (select count(*) from public.findings f where f.workspace_id = p_workspace),
    'members', (select count(*) from public.workspace_members m where m.workspace_id = p_workspace),
    'pending_reviews', (
      (select count(*) from public.resources r where r.workspace_id = p_workspace and r.deleted_at is null and r.review_status in ('pending_review', 'under_review'))
      + (select count(*) from public.findings f where f.workspace_id = p_workspace and f.status in ('submitted', 'in_review'))),
    'notes', (select count(*) from public.notes n where n.workspace_id = p_workspace and n.deleted_at is null),
    'notes_this_week', (select count(*) from public.notes n where n.workspace_id = p_workspace and n.deleted_at is null and n.created_at > now() - interval '7 days'),
    'tasks_completed_this_week', (select count(*) from public.tasks t where t.workspace_id = p_workspace and t.completed_at > now() - interval '7 days'),
    'findings_this_week', (select count(*) from public.findings f where f.workspace_id = p_workspace and f.created_at > now() - interval '7 days'),
    'verified_this_week', (select count(*) from public.reviews v where v.workspace_id = p_workspace and v.action = 'approved' and v.created_at > now() - interval '7 days')
  )
  where app.is_member(p_workspace);
$$;

-- Contribution quantities and review outcomes are reported side by side, never
-- blended into a single score.
create or replace function public.member_contributions(
  p_workspace uuid, p_from timestamptz default '-infinity', p_to timestamptz default 'infinity'
) returns table (
  user_id uuid, full_name text, email text, role public.workspace_role, joined_at timestamptz,
  resources_collected bigint, resource_types jsonb, notes_created bigint, findings_submitted bigint,
  findings_verified bigint, reviews_completed bigint, tasks_completed bigint, pending_assignments bigint,
  feedback_given bigint, comments bigint, last_activity timestamptz
) language sql stable security invoker set search_path = '' as $$
  select m.user_id, p.full_name, p.email, m.role, m.joined_at,
    (select count(*) from public.resources r where r.workspace_id = p_workspace and r.contributor_id = m.user_id
       and r.deleted_at is null and r.created_at between p_from and p_to),
    coalesce((select jsonb_object_agg(t.type, t.n) from (
       select r.type, count(*) n from public.resources r where r.workspace_id = p_workspace and r.contributor_id = m.user_id
         and r.deleted_at is null and r.created_at between p_from and p_to group by r.type) t), '{}'::jsonb),
    (select count(*) from public.notes n where n.workspace_id = p_workspace and n.author_id = m.user_id
       and n.deleted_at is null and n.created_at between p_from and p_to),
    (select count(*) from public.findings f where f.workspace_id = p_workspace and f.contributor_id = m.user_id
       and f.status <> 'draft' and f.created_at between p_from and p_to),
    (select count(*) from public.findings f where f.workspace_id = p_workspace and f.contributor_id = m.user_id
       and f.status = 'verified' and f.created_at between p_from and p_to),
    (select count(*) from public.reviews v where v.workspace_id = p_workspace and v.actor_id = m.user_id
       and v.action in ('approved', 'changes_requested', 'rejected') and v.created_at between p_from and p_to),
    (select count(*) from public.tasks t join public.task_assignees a on a.task_id = t.id
       where t.workspace_id = p_workspace and a.user_id = m.user_id and t.status = 'completed'
       and t.completed_at between p_from and p_to),
    (select count(*) from public.tasks t join public.task_assignees a on a.task_id = t.id
       where t.workspace_id = p_workspace and a.user_id = m.user_id and t.status <> 'completed'),
    (select count(*) from public.comments c where c.workspace_id = p_workspace and c.author_id = m.user_id
       and c.is_feedback and c.created_at between p_from and p_to),
    (select count(*) from public.comments c where c.workspace_id = p_workspace and c.author_id = m.user_id
       and c.created_at between p_from and p_to),
    (select max(a.created_at) from public.activity_log a where a.workspace_id = p_workspace and a.actor_id = m.user_id)
  from public.workspace_members m
  join public.profiles p on p.id = m.user_id
  where m.workspace_id = p_workspace and app.is_member(p_workspace)
  order by m.joined_at;
$$;

create or replace function public.activity_by_week(p_workspace uuid, p_weeks int default 8, p_user uuid default null)
returns table (week date, resources bigint, notes bigint, findings bigint, tasks_completed bigint, reviews bigint)
language sql stable security invoker set search_path = '' as $$
  with weeks as (
    select generate_series(date_trunc('week', now()) - make_interval(weeks => greatest(p_weeks, 1) - 1),
                           date_trunc('week', now()), interval '1 week')::date as week
  ), a as (
    select date_trunc('week', created_at)::date as week, action
    from public.activity_log
    where workspace_id = p_workspace and (p_user is null or actor_id = p_user)
      and created_at >= date_trunc('week', now()) - make_interval(weeks => greatest(p_weeks, 1) - 1)
  )
  select w.week,
    count(*) filter (where a.action = 'resource.created'),
    count(*) filter (where a.action in ('note.created', 'note.shared')),
    count(*) filter (where a.action = 'finding.created'),
    count(*) filter (where a.action = 'task.completed'),
    count(*) filter (where a.action in ('review.approved', 'review.rejected', 'review.changes_requested'))
  from weeks w left join a on a.week = w.week
  group by w.week order by w.week;
$$;

-- ---------------------------------------------------------------------------
-- Global search (PostgreSQL full-text, RLS-filtered)
-- ---------------------------------------------------------------------------
create or replace function app.prefix_tsquery(p_query text)
returns tsquery language sql immutable as $$
  select case when count(*) = 0 then null else to_tsquery('simple', string_agg(quote_literal(w) || ':*', ' & ')) end
  from (
    select regexp_replace(w, '[&|!():*<>''\\]', '', 'g') as w
    from regexp_split_to_table(lower(trim(coalesce(p_query, ''))), '\s+') as w
  ) words
  where w <> '';
$$;

create or replace function public.search_workspace(
  p_workspace uuid, p_query text, p_types text[] default null, p_contributor uuid default null, p_limit int default 30
) returns table (
  kind text, id uuid, title text, snippet text, rank real, created_at timestamptz, actor_id uuid, parent_id uuid
) language plpgsql stable security invoker set search_path = '' as $$
declare
  q tsquery := app.prefix_tsquery(p_query);
  opts text := 'StartSel=[[, StopSel=]], MaxWords=24, MinWords=8, MaxFragments=1';
  lim int := least(greatest(coalesce(p_limit, 30), 1), 100);
begin
  if q is null or not app.is_member(p_workspace) then
    return;
  end if;
  return query
  select * from (
    select case when r.type in ('dataset', 'spreadsheet') then 'dataset' else 'resource' end,
      r.id, r.title,
      ts_headline('simple', coalesce(r.abstract, r.summary, r.description, r.journal, ''), q, opts),
      ts_rank(r.search, q), r.created_at, r.contributor_id, null::uuid
    from public.resources r
    where r.workspace_id = p_workspace and r.deleted_at is null and r.search @@ q
      and (p_types is null or 'resource' = any (p_types) or ('dataset' = any (p_types) and r.type in ('dataset', 'spreadsheet'))
           or ('citation' = any (p_types) and r.doi is not null))
      and (p_contributor is null or r.contributor_id = p_contributor)
    union all
    select 'note', n.id, n.title, ts_headline('simple', n.content_text, q, opts), ts_rank(n.search, q), n.created_at, n.author_id, null
    from public.notes n
    where n.workspace_id = p_workspace and n.deleted_at is null and n.search @@ q
      and (p_types is null or 'note' = any (p_types)) and (p_contributor is null or n.author_id = p_contributor)
    union all
    select 'task', t.id, t.title, ts_headline('simple', coalesce(t.description, ''), q, opts), ts_rank(t.search, q), t.created_at, t.created_by, null
    from public.tasks t
    where t.workspace_id = p_workspace and t.search @@ q
      and (p_types is null or 'task' = any (p_types)) and (p_contributor is null or t.created_by = p_contributor)
    union all
    select 'finding', f.id, f.title, ts_headline('simple', f.body, q, opts), ts_rank(f.search, q), f.created_at, f.contributor_id, null
    from public.findings f
    where f.workspace_id = p_workspace and f.search @@ q
      and (p_types is null or 'finding' = any (p_types)) and (p_contributor is null or f.contributor_id = p_contributor)
    union all
    select 'discussion', m.id, c.name, ts_headline('simple', m.body, q, opts), ts_rank(m.search, q), m.created_at, m.author_id, m.channel_id
    from public.messages m join public.channels c on c.id = m.channel_id
    where m.workspace_id = p_workspace and m.deleted_at is null and m.search @@ q
      and (p_types is null or 'discussion' = any (p_types)) and (p_contributor is null or m.author_id = p_contributor)
    union all
    select 'member', p.id, coalesce(nullif(p.full_name, ''), p.email), coalesce(p.institution, p.email, ''), 1::real, mb.joined_at, p.id, null
    from public.workspace_members mb join public.profiles p on p.id = mb.user_id
    where mb.workspace_id = p_workspace and (p_types is null or 'member' = any (p_types))
      and (p.full_name ilike '%' || trim(p_query) || '%' or p.email ilike '%' || trim(p_query) || '%')
  ) results
  order by 5 desc, 6 desc
  limit lim;
end $$;

-- ---------------------------------------------------------------------------
-- Storage: private bucket, paths are <workspace_id>/<resource_id>/<file>
-- ---------------------------------------------------------------------------
insert into storage.buckets (id, name, public, file_size_limit)
values ('resource-files', 'resource-files', false, 52428800)
on conflict (id) do nothing;

create policy "resource files: members read" on storage.objects for select to authenticated
  using (bucket_id = 'resource-files' and app.is_member(app.try_uuid((storage.foldername(name))[1])));
create policy "resource files: editors upload" on storage.objects for insert to authenticated
  with check (bucket_id = 'resource-files' and app.can_edit(app.try_uuid((storage.foldername(name))[1])));
create policy "resource files: managers or uploader delete" on storage.objects for delete to authenticated
  using (bucket_id = 'resource-files' and (
    app.can_manage(app.try_uuid((storage.foldername(name))[1])) or owner_id = auth.uid()::text));

-- ---------------------------------------------------------------------------
-- Realtime
-- ---------------------------------------------------------------------------
do $$
begin
  alter publication supabase_realtime add table public.messages, public.notifications, public.tasks, public.comments;
exception when undefined_object then
  raise notice 'supabase_realtime publication not found';
end $$;

-- ---------------------------------------------------------------------------
-- Function privileges
-- ---------------------------------------------------------------------------
revoke execute on function public.request_review, public.submit_review, public.my_invitations,
  public.respond_to_invitation, public.workspace_progress, public.workspace_overview,
  public.member_contributions, public.activity_by_week, public.search_workspace from anon, public;
grant execute on function public.request_review, public.submit_review, public.my_invitations,
  public.respond_to_invitation, public.workspace_progress, public.workspace_overview,
  public.member_contributions, public.activity_by_week, public.search_workspace to authenticated;
grant execute on all functions in schema app to authenticated, service_role;
revoke execute on function app.notify_due_tasks() from authenticated;
-- Internal writers are only reachable from triggers and SECURITY DEFINER functions.
revoke execute on function app.notify(uuid, uuid, text, text, text, text, text), app.log(uuid, text, text, uuid, text, jsonb),
  app.notify_reviewers(uuid, text, text, text, text) from authenticated, anon, public;
