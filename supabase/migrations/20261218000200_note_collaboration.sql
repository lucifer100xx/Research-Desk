-- Live co-editing of notes.
--
-- Editors share a Yjs document over a private Realtime channel. The merged Yjs
-- state is saved next to the JSON content, so a save that clashes can be merged
-- instead of overwritten. `collab_epoch` changes whenever the content is
-- replaced from outside the shared document (restoring a version), so editors
-- still holding the old document can't merge it back in.

alter table public.notes
  add column ydoc text check (ydoc is null or char_length(ydoc) <= 4000000),
  add column collab_epoch integer not null default 0;

create or replace function app.on_note_update()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  new.author_id := old.author_id;
  new.collab_epoch := old.collab_epoch;
  -- Teammates can edit a shared note, but only its author decides who can see it.
  if new.visibility is distinct from old.visibility and old.author_id is distinct from auth.uid() then
    raise exception 'Only the author can change who sees this note' using errcode = '42501';
  end if;
  if new.content is distinct from old.content or new.title is distinct from old.title then
    new.version := old.version + 1;
    new.last_edited_by := auth.uid();
    new.updated_at := now();
    -- Content written without a new shared-document state (a restore) starts a new document.
    if new.ydoc is not distinct from old.ydoc then
      new.ydoc := null;
      new.collab_epoch := old.collab_epoch + 1;
    end if;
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

-- ---------------------------------------------------------------------------
-- Who may join a note's live channel. Topics look like `note:<uuid>:<epoch>`.
-- Anyone who can read the note may listen and show their presence; only
-- people who can edit it may broadcast changes.
-- ---------------------------------------------------------------------------
create or replace function app.note_channel_allowed(p_topic text, p_write boolean)
returns boolean language plpgsql stable security definer set search_path = '' as $$
declare
  v_id uuid;
  v_note record;
begin
  if p_topic !~ '^note:[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}:[0-9]+$' then
    return false;
  end if;
  v_id := split_part(p_topic, ':', 2)::uuid;
  select n.workspace_id, n.author_id, n.visibility, n.deleted_at into v_note from public.notes n where n.id = v_id;
  if not found or v_note.deleted_at is not null then
    return false;
  end if;
  if not (v_note.author_id = auth.uid() or v_note.visibility = 'shared') then
    return false;
  end if;
  if p_write then
    return app.can_participate(v_note.workspace_id);
  end if;
  return app.is_member(v_note.workspace_id);
end $$;

grant usage on schema app to authenticated;
grant execute on function app.note_channel_allowed(text, boolean) to authenticated;

drop policy if exists "notes live: receive" on realtime.messages;
create policy "notes live: receive" on realtime.messages for select to authenticated
  using (app.note_channel_allowed((select realtime.topic()), false));

drop policy if exists "notes live: send" on realtime.messages;
create policy "notes live: send" on realtime.messages for insert to authenticated
  with check (
    case when realtime.messages.extension = 'presence'
      then app.note_channel_allowed((select realtime.topic()), false)
      else app.note_channel_allowed((select realtime.topic()), true)
    end
  );
