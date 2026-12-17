-- ResearchDesk core schema: profiles, workspaces, membership, roles, invitations.
-- Permission helpers live in the `app` schema so PostgREST does not expose them as RPCs.

create extension if not exists pg_trgm with schema extensions;
create extension if not exists pgcrypto with schema extensions;

create schema if not exists app;
grant usage on schema app to authenticated, anon, service_role;

-- ---------------------------------------------------------------------------
-- Enums
-- ---------------------------------------------------------------------------
create type public.workspace_role as enum ('owner', 'team_leader', 'researcher', 'supervisor', 'viewer');
create type public.workspace_type as enum (
  'thesis', 'academic', 'group_assignment', 'market', 'case_study', 'personal', 'custom'
);

-- ---------------------------------------------------------------------------
-- Generic helpers
-- ---------------------------------------------------------------------------
create or replace function app.touch_updated_at()
returns trigger language plpgsql as $$
begin
  new.updated_at := now();
  return new;
end $$;

create or replace function app.try_uuid(p text)
returns uuid language plpgsql immutable as $$
begin
  return p::uuid;
exception when others then
  return null;
end $$;

-- ---------------------------------------------------------------------------
-- Profiles
-- ---------------------------------------------------------------------------
create table public.profiles (
  id uuid primary key references auth.users (id) on delete cascade,
  email text,
  full_name text not null default '',
  avatar_url text,
  institution text,
  department text,
  research_interests text[] not null default '{}',
  bio text,
  locale text not null default 'en' check (locale in ('en', 'bn')),
  theme text not null default 'system' check (theme in ('light', 'dark', 'system')),
  notification_prefs jsonb not null default '{}'::jsonb,
  ai_consent boolean not null default false,
  last_workspace_id uuid,
  onboarded_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint full_name_len check (char_length(full_name) <= 120)
);

create trigger profiles_touch before update on public.profiles
  for each row execute function app.touch_updated_at();

create or replace function app.handle_new_user()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  insert into public.profiles (id, email, full_name, avatar_url)
  values (
    new.id,
    new.email,
    coalesce(new.raw_user_meta_data ->> 'full_name', new.raw_user_meta_data ->> 'name', ''),
    new.raw_user_meta_data ->> 'avatar_url'
  )
  on conflict (id) do nothing;
  return new;
end $$;

create trigger on_auth_user_created after insert on auth.users
  for each row execute function app.handle_new_user();

create or replace function app.handle_user_email_change()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if new.email is distinct from old.email then
    update public.profiles set email = new.email where id = new.id;
  end if;
  return new;
end $$;

create trigger on_auth_user_email_changed after update of email on auth.users
  for each row execute function app.handle_user_email_change();

-- ---------------------------------------------------------------------------
-- Workspaces and membership
-- ---------------------------------------------------------------------------
create table public.workspaces (
  id uuid primary key default gen_random_uuid(),
  name text not null check (char_length(name) between 1 and 120),
  description text,
  type public.workspace_type not null default 'academic',
  objectives text,
  institution text,
  supervisor_name text,
  category text,
  start_date date,
  deadline date,
  icon text not null default 'book-open',
  color text not null default 'sage' check (color in ('sage', 'peach', 'lavender', 'terracotta', 'sand')),
  tags text[] not null default '{}',
  -- Phase 1 supports private (members-only) workspaces. The column exists so wider
  -- visibility can be added later without a data migration.
  visibility text not null default 'private' check (visibility in ('private')),
  allow_self_review boolean not null default false,
  owner_id uuid not null references public.profiles (id) on delete restrict,
  -- Nullable so the creator can delete their account after handing the workspace over.
  created_by uuid default auth.uid() references public.profiles (id) on delete set null,
  archived_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create trigger workspaces_touch before update on public.workspaces
  for each row execute function app.touch_updated_at();

alter table public.profiles
  add constraint profiles_last_workspace_fk foreign key (last_workspace_id)
  references public.workspaces (id) on delete set null;

create table public.workspace_members (
  workspace_id uuid not null references public.workspaces (id) on delete cascade,
  user_id uuid not null references public.profiles (id) on delete cascade,
  role public.workspace_role not null default 'researcher',
  invited_by uuid references public.profiles (id) on delete set null,
  joined_at timestamptz not null default now(),
  primary key (workspace_id, user_id)
);

create index workspace_members_user_idx on public.workspace_members (user_id);

-- ---------------------------------------------------------------------------
-- Permission helpers. SECURITY DEFINER so they can read membership without
-- recursing through RLS; each one only answers questions about auth.uid().
-- ---------------------------------------------------------------------------
create or replace function app.member_role(p_workspace uuid)
returns public.workspace_role language sql stable security definer set search_path = '' as $$
  select m.role from public.workspace_members m
  where m.workspace_id = p_workspace and m.user_id = auth.uid();
$$;

create or replace function app.is_member(p_workspace uuid)
returns boolean language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from public.workspace_members m
    where m.workspace_id = p_workspace and m.user_id = auth.uid()
  );
$$;

create or replace function app.has_role(p_workspace uuid, p_roles public.workspace_role[])
returns boolean language sql stable security definer set search_path = '' as $$
  select coalesce((
    select m.role = any (p_roles) from public.workspace_members m
    where m.workspace_id = p_workspace and m.user_id = auth.uid()
  ), false);
$$;

create or replace function app.is_active(p_workspace uuid)
returns boolean language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.workspaces w where w.id = p_workspace and w.archived_at is null);
$$;

-- Create and edit research content.
create or replace function app.can_edit(p_workspace uuid)
returns boolean language sql stable as $$
  select app.has_role(p_workspace, array['owner', 'team_leader', 'researcher']::public.workspace_role[])
     and app.is_active(p_workspace);
$$;

-- Manage members, settings and everyone's content.
create or replace function app.can_manage(p_workspace uuid)
returns boolean language sql stable as $$
  select app.has_role(p_workspace, array['owner', 'team_leader']::public.workspace_role[]);
$$;

-- Verify evidence, approve work, give feedback.
create or replace function app.can_review(p_workspace uuid)
returns boolean language sql stable as $$
  select app.has_role(p_workspace, array['owner', 'team_leader', 'supervisor']::public.workspace_role[])
     and app.is_active(p_workspace);
$$;

-- Comment, discuss, write notes. Everyone except viewers.
create or replace function app.can_participate(p_workspace uuid)
returns boolean language sql stable as $$
  select app.has_role(p_workspace, array['owner', 'team_leader', 'researcher', 'supervisor']::public.workspace_role[])
     and app.is_active(p_workspace);
$$;

create or replace function app.shares_workspace(p_user uuid)
returns boolean language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from public.workspace_members a
    join public.workspace_members b on a.workspace_id = b.workspace_id
    where a.user_id = auth.uid() and b.user_id = p_user
  );
$$;

grant execute on all functions in schema app to authenticated, service_role;

-- ---------------------------------------------------------------------------
-- Owner bootstrap: the creator becomes the owner member.
-- ---------------------------------------------------------------------------
create or replace function app.on_workspace_created()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  insert into public.workspace_members (workspace_id, user_id, role)
  values (new.id, new.owner_id, 'owner')
  on conflict (workspace_id, user_id) do update set role = 'owner';
  return new;
end $$;

create trigger workspaces_after_insert after insert on public.workspaces
  for each row execute function app.on_workspace_created();

-- Only the owner may archive, restore or change ownership-related columns.
create or replace function app.guard_workspace_update()
returns trigger language plpgsql as $$
begin
  if current_setting('app.bypass_guard', true) = 'on' then
    return new;
  end if;
  if new.owner_id is distinct from old.owner_id then
    raise exception 'Use transfer_ownership to change the workspace owner' using errcode = '42501';
  end if;
  if new.archived_at is distinct from old.archived_at and not app.has_role(old.id, array['owner']::public.workspace_role[]) then
    raise exception 'Only the owner can archive or restore a workspace' using errcode = '42501';
  end if;
  -- Self-review lets people verify their own evidence, so only the owner decides it.
  if new.allow_self_review is distinct from old.allow_self_review and not app.has_role(old.id, array['owner']::public.workspace_role[]) then
    raise exception 'Only the owner can change the self-review policy' using errcode = '42501';
  end if;
  return new;
end $$;

create trigger workspaces_guard before update on public.workspaces
  for each row execute function app.guard_workspace_update();

-- ---------------------------------------------------------------------------
-- Invitations. Tokens are stored hashed; the plain token only exists in the link.
-- ---------------------------------------------------------------------------
create table public.invitations (
  id uuid primary key default gen_random_uuid(),
  workspace_id uuid not null references public.workspaces (id) on delete cascade,
  email text check (email is null or email = lower(email)),
  role public.workspace_role not null default 'researcher' check (role <> 'owner'),
  token_hash text not null unique,
  invited_by uuid references public.profiles (id) on delete set null default auth.uid(),
  expires_at timestamptz not null,
  use_count int not null default 0,
  accepted_at timestamptz,
  accepted_by uuid references public.profiles (id) on delete set null,
  declined_at timestamptz,
  revoked_at timestamptz,
  created_at timestamptz not null default now()
);

create index invitations_workspace_idx on public.invitations (workspace_id);
create index invitations_email_idx on public.invitations (email) where email is not null;

-- ---------------------------------------------------------------------------
-- RLS
-- ---------------------------------------------------------------------------
alter table public.profiles enable row level security;
alter table public.workspaces enable row level security;
alter table public.workspace_members enable row level security;
alter table public.invitations enable row level security;

create policy "profiles: read self and teammates" on public.profiles
  for select to authenticated using (id = auth.uid() or app.shares_workspace(id));
create policy "profiles: update self" on public.profiles
  for update to authenticated using (id = auth.uid()) with check (id = auth.uid());

create policy "workspaces: members read" on public.workspaces
  for select to authenticated using (app.is_member(id) or owner_id = auth.uid());
create policy "workspaces: create own" on public.workspaces
  for insert to authenticated with check (owner_id = auth.uid() and created_by = auth.uid());
create policy "workspaces: managers update" on public.workspaces
  for update to authenticated using (app.can_manage(id)) with check (app.can_manage(id));
create policy "workspaces: owner deletes" on public.workspaces
  for delete to authenticated using (owner_id = auth.uid());

create policy "members: members read" on public.workspace_members
  for select to authenticated using (app.is_member(workspace_id));
-- Inserts, role changes and removals go through SECURITY DEFINER functions below.

create policy "invitations: managers read" on public.invitations
  for select to authenticated using (app.can_manage(workspace_id));
create policy "invitations: managers revoke" on public.invitations
  for update to authenticated using (app.can_manage(workspace_id)) with check (app.can_manage(workspace_id));

-- ---------------------------------------------------------------------------
-- Membership RPCs
-- ---------------------------------------------------------------------------
create or replace function app.hash_token(p_token text)
returns text language sql immutable as $$
  select encode(extensions.digest(p_token, 'sha256'), 'hex');
$$;

create or replace function public.create_invitation(
  p_workspace uuid, p_email text, p_role public.workspace_role, p_days int default 7
) returns text language plpgsql security definer set search_path = '' as $$
declare
  v_token text;
  v_role public.workspace_role := app.member_role(p_workspace);
begin
  if v_role is null or v_role not in ('owner', 'team_leader') then
    raise exception 'Only owners and team leaders can invite members' using errcode = '42501';
  end if;
  if p_role = 'owner' then
    raise exception 'Ownership is transferred, not invited' using errcode = '22023';
  end if;
  if v_role = 'team_leader' and p_role = 'team_leader' then
    raise exception 'Only the owner can invite team leaders' using errcode = '42501';
  end if;
  if p_days not between 1 and 30 then
    raise exception 'Invitations expire within 1 to 30 days' using errcode = '22023';
  end if;
  if not app.is_active(p_workspace) then
    raise exception 'This workspace is archived' using errcode = '42501';
  end if;

  v_token := encode(extensions.gen_random_bytes(24), 'hex');
  insert into public.invitations (workspace_id, email, role, token_hash, invited_by, expires_at)
  values (p_workspace, nullif(lower(trim(p_email)), ''), p_role, app.hash_token(v_token), auth.uid(),
          now() + make_interval(days => p_days));
  return v_token;
end $$;

create or replace function public.get_invitation(p_token text)
returns table (
  workspace_id uuid, workspace_name text, role public.workspace_role, inviter_name text,
  email text, expires_at timestamptz, status text
) language sql stable security definer set search_path = '' as $$
  select i.workspace_id, w.name, i.role, p.full_name, i.email, i.expires_at,
    case
      when i.revoked_at is not null then 'revoked'
      when i.accepted_at is not null and i.email is not null then 'accepted'
      when i.declined_at is not null then 'declined'
      when i.expires_at < now() then 'expired'
      else 'pending'
    end
  from public.invitations i
  join public.workspaces w on w.id = i.workspace_id
  left join public.profiles p on p.id = i.invited_by
  where i.token_hash = app.hash_token(p_token) and auth.uid() is not null;
$$;

create or replace function public.accept_invitation(p_token text)
returns uuid language plpgsql security definer set search_path = '' as $$
declare
  v_inv public.invitations;
  v_email text := lower(coalesce(auth.jwt() ->> 'email', ''));
begin
  if auth.uid() is null then
    raise exception 'Sign in to accept this invitation' using errcode = '42501';
  end if;
  select * into v_inv from public.invitations where token_hash = app.hash_token(p_token) for update;
  if not found or v_inv.revoked_at is not null or v_inv.declined_at is not null then
    raise exception 'This invitation is no longer valid' using errcode = '22023';
  end if;
  if v_inv.expires_at < now() then
    raise exception 'This invitation has expired' using errcode = '22023';
  end if;
  if v_inv.email is not null then
    if v_inv.accepted_at is not null then
      raise exception 'This invitation was already used' using errcode = '22023';
    end if;
    if v_inv.email <> v_email then
      raise exception 'This invitation was sent to a different email address' using errcode = '42501';
    end if;
  end if;

  insert into public.workspace_members (workspace_id, user_id, role, invited_by)
  values (v_inv.workspace_id, auth.uid(), v_inv.role, v_inv.invited_by)
  on conflict (workspace_id, user_id) do nothing;

  update public.invitations
     set accepted_at = coalesce(accepted_at, now()),
         accepted_by = coalesce(accepted_by, auth.uid()),
         use_count = use_count + 1
   where id = v_inv.id;

  return v_inv.workspace_id;
end $$;

create or replace function public.decline_invitation(p_token text)
returns void language plpgsql security definer set search_path = '' as $$
begin
  update public.invitations
     set declined_at = now()
   where token_hash = app.hash_token(p_token)
     and email = lower(coalesce(auth.jwt() ->> 'email', ''))
     and accepted_at is null;
end $$;

create or replace function public.set_member_role(p_workspace uuid, p_user uuid, p_role public.workspace_role)
returns void language plpgsql security definer set search_path = '' as $$
declare
  v_actor public.workspace_role := app.member_role(p_workspace);
  v_target public.workspace_role;
begin
  select role into v_target from public.workspace_members where workspace_id = p_workspace and user_id = p_user;
  if v_target is null then
    raise exception 'That person is not a member of this workspace' using errcode = '22023';
  end if;
  if p_role = 'owner' or v_target = 'owner' then
    raise exception 'Use transfer_ownership to change the owner' using errcode = '42501';
  end if;
  if p_user = auth.uid() then
    raise exception 'You cannot change your own role' using errcode = '42501';
  end if;
  if v_actor = 'owner' then
    null;
  elsif v_actor = 'team_leader' and v_target <> 'team_leader' and p_role <> 'team_leader' then
    null;
  else
    raise exception 'You do not have permission to change this role' using errcode = '42501';
  end if;
  update public.workspace_members set role = p_role where workspace_id = p_workspace and user_id = p_user;
end $$;

create or replace function public.remove_member(p_workspace uuid, p_user uuid)
returns void language plpgsql security definer set search_path = '' as $$
declare
  v_actor public.workspace_role := app.member_role(p_workspace);
  v_target public.workspace_role;
begin
  select role into v_target from public.workspace_members where workspace_id = p_workspace and user_id = p_user;
  if v_target is null then
    return;
  end if;
  if v_target = 'owner' then
    raise exception 'The owner cannot be removed. Transfer ownership first.' using errcode = '42501';
  end if;
  if p_user <> auth.uid() then
    if not (v_actor = 'owner' or (v_actor = 'team_leader' and v_target <> 'team_leader')) then
      raise exception 'You do not have permission to remove this member' using errcode = '42501';
    end if;
  end if;
  delete from public.workspace_members where workspace_id = p_workspace and user_id = p_user;
  delete from public.task_assignees where workspace_id = p_workspace and user_id = p_user;
end $$;

create or replace function public.transfer_ownership(p_workspace uuid, p_new_owner uuid)
returns void language plpgsql security definer set search_path = '' as $$
begin
  if not app.has_role(p_workspace, array['owner']::public.workspace_role[]) then
    raise exception 'Only the owner can transfer ownership' using errcode = '42501';
  end if;
  if not exists (select 1 from public.workspace_members where workspace_id = p_workspace and user_id = p_new_owner) then
    raise exception 'The new owner must already be a member' using errcode = '22023';
  end if;
  if p_new_owner = auth.uid() then
    return;
  end if;
  perform set_config('app.bypass_guard', 'on', true);
  update public.workspace_members set role = 'team_leader' where workspace_id = p_workspace and user_id = auth.uid();
  update public.workspace_members set role = 'owner' where workspace_id = p_workspace and user_id = p_new_owner;
  update public.workspaces set owner_id = p_new_owner where id = p_workspace;
  perform set_config('app.bypass_guard', 'off', true);
end $$;

revoke execute on function public.create_invitation, public.get_invitation, public.accept_invitation,
  public.decline_invitation, public.set_member_role, public.remove_member, public.transfer_ownership from anon, public;
grant execute on function public.create_invitation, public.get_invitation, public.accept_invitation,
  public.decline_invitation, public.set_member_role, public.remove_member, public.transfer_ownership to authenticated;
