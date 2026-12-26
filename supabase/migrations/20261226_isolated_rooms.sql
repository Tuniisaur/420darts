-- Incremental migration: isolated multi-room support with invite codes.
-- Safe to run multiple times on an existing 420 DARTS Supabase database.
-- Existing data in the shared room (420-DARTS-SHARED) is NOT modified.

create index if not exists idx_darts_room_members_user
  on public.darts_room_members (user_id);

-- Helper: generate a short, readable, unique invite code (no 0/O/1/I ambiguity).
create or replace function public.generate_darts_invite_code()
returns text language plpgsql set search_path = public, pg_temp as $$
declare
  alphabet text := 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  code text;
  i integer;
  attempts integer := 0;
begin
  loop
    attempts := attempts + 1;
    code := '';
    for i in 1..6 loop
      code := code || substr(alphabet, floor(random() * length(alphabet) + 1)::integer, 1);
    end loop;
    exit when not exists (select 1 from public.darts_rooms where invite_code = code);
    if attempts > 30 then
      raise exception 'Impossibile generare un codice stanza univoco';
    end if;
  end loop;
  return code;
end; $$;

revoke all on function public.generate_darts_invite_code() from public;

-- Create a brand-new isolated room with its own empty state.
create or replace function public.create_darts_room(p_room_name text)
returns jsonb language plpgsql security definer set search_path = public, pg_temp as $$
declare
  clean_name text := btrim(coalesce(p_room_name, ''));
  new_room public.darts_rooms;
  new_code text;
begin
  if auth.uid() is null then
    raise exception 'Autenticazione richiesta prima di creare una stanza';
  end if;
  if length(clean_name) < 1 or length(clean_name) > 40 then
    raise exception 'Il nome della stanza deve essere tra 1 e 40 caratteri';
  end if;

  new_code := public.generate_darts_invite_code();

  insert into public.darts_rooms (room_name, invite_code, created_by)
    values (clean_name, new_code, auth.uid())
    returning * into new_room;

  insert into public.darts_room_members (room_id, user_id)
    values (new_room.id, auth.uid())
    on conflict do nothing;

  insert into public.darts_room_state (room_id, players, player_stats, match_history, active_match, preferences)
    values (
      new_room.id,
      '[]'::jsonb,
      '{}'::jsonb,
      '[]'::jsonb,
      null,
      '{"motion":true,"tournaments":[],"selected_players":[]}'::jsonb
    )
    on conflict do nothing;

  return jsonb_build_object(
    'id', new_room.id,
    'room_name', new_room.room_name,
    'invite_code', new_room.invite_code,
    'created_at', new_room.created_at,
    'players_count', 0,
    'matches_count', 0
  );
end; $$;

revoke all on function public.create_darts_room(text) from public;
grant execute on function public.create_darts_room(text) to authenticated;

-- Join an existing room using its invite code (case-insensitive).
create or replace function public.join_darts_room(p_invite_code text)
returns jsonb language plpgsql security definer set search_path = public, pg_temp as $$
declare
  clean_code text := upper(regexp_replace(coalesce(p_invite_code, ''), '\s+', '', 'g'));
  found_room public.darts_rooms;
  p_count integer := 0;
  m_count integer := 0;
begin
  if auth.uid() is null then
    raise exception 'Autenticazione richiesta prima di entrare in una stanza';
  end if;
  if clean_code = '' then
    raise exception 'Inserisci un codice stanza valido';
  end if;

  select * into found_room
    from public.darts_rooms
    where upper(invite_code) = clean_code;

  if not found then
    raise exception 'Codice stanza non trovato';
  end if;

  insert into public.darts_room_members (room_id, user_id)
    values (found_room.id, auth.uid())
    on conflict do nothing;

  insert into public.darts_room_state (room_id)
    values (found_room.id)
    on conflict do nothing;

  select
    case when jsonb_typeof(s.players) = 'array' then jsonb_array_length(s.players) else 0 end,
    case when jsonb_typeof(s.match_history) = 'array' then jsonb_array_length(s.match_history) else 0 end
  into p_count, m_count
  from public.darts_room_state s
  where s.room_id = found_room.id;

  return jsonb_build_object(
    'id', found_room.id,
    'room_name', found_room.room_name,
    'invite_code', found_room.invite_code,
    'created_at', found_room.created_at,
    'players_count', coalesce(p_count, 0),
    'matches_count', coalesce(m_count, 0)
  );
end; $$;

revoke all on function public.join_darts_room(text) from public;
grant execute on function public.join_darts_room(text) to authenticated;

-- List all rooms the current authenticated user is a member of.
create or replace function public.list_my_darts_rooms()
returns jsonb language plpgsql security definer set search_path = public, pg_temp as $$
declare
  result jsonb;
begin
  if auth.uid() is null then
    raise exception 'Autenticazione richiesta';
  end if;

  select coalesce(jsonb_agg(item order by item_created_at asc), '[]'::jsonb)
  into result
  from (
    select
      r.created_at as item_created_at,
      jsonb_build_object(
        'id', r.id,
        'room_name', r.room_name,
        'invite_code', r.invite_code,
        'created_at', r.created_at,
        'players_count', case when jsonb_typeof(s.players) = 'array' then jsonb_array_length(s.players) else 0 end,
        'matches_count', case when jsonb_typeof(s.match_history) = 'array' then jsonb_array_length(s.match_history) else 0 end
      ) as item
    from public.darts_room_members m
    join public.darts_rooms r on r.id = m.room_id
    left join public.darts_room_state s on s.room_id = r.id
    where m.user_id = auth.uid()
  ) sub;

  return result;
end; $$;

revoke all on function public.list_my_darts_rooms() from public;
grant execute on function public.list_my_darts_rooms() to authenticated;

-- Rename a room (members only).
create or replace function public.rename_darts_room(p_room_id uuid, p_room_name text)
returns jsonb language plpgsql security definer set search_path = public, pg_temp as $$
declare
  clean_name text := btrim(coalesce(p_room_name, ''));
  updated_room public.darts_rooms;
begin
  if auth.uid() is null or not exists (
    select 1 from public.darts_room_members m
    where m.room_id = p_room_id and m.user_id = auth.uid()
  ) then
    raise exception 'Non sei membro di questa stanza';
  end if;
  if length(clean_name) < 1 or length(clean_name) > 40 then
    raise exception 'Il nome della stanza deve essere tra 1 e 40 caratteri';
  end if;

  update public.darts_rooms
    set room_name = clean_name
    where id = p_room_id
    returning * into updated_room;

  return jsonb_build_object(
    'id', updated_room.id,
    'room_name', updated_room.room_name,
    'invite_code', updated_room.invite_code,
    'created_at', updated_room.created_at
  );
end; $$;

revoke all on function public.rename_darts_room(uuid, text) from public;
grant execute on function public.rename_darts_room(uuid, text) to authenticated;

-- Leave a room (removes only this device's membership; room data is preserved for other members).
create or replace function public.leave_darts_room(p_room_id uuid)
returns jsonb language plpgsql security definer set search_path = public, pg_temp as $$
begin
  if auth.uid() is null then
    raise exception 'Autenticazione richiesta';
  end if;

  delete from public.darts_room_members
    where room_id = p_room_id and user_id = auth.uid();

  return jsonb_build_object('left', found, 'room_id', p_room_id);
end; $$;

revoke all on function public.leave_darts_room(uuid) from public;
grant execute on function public.leave_darts_room(uuid) to authenticated;

-- Regenerate a room's invite code (members only). Use this to replace a known code like 420-DARTS-SHARED.
create or replace function public.rotate_darts_invite_code(p_room_id uuid)
returns jsonb language plpgsql security definer set search_path = public, pg_temp as $$
declare
  updated_room public.darts_rooms;
  new_code text;
begin
  if auth.uid() is null or not exists (
    select 1 from public.darts_room_members m
    where m.room_id = p_room_id and m.user_id = auth.uid()
  ) then
    raise exception 'Non sei membro di questa stanza';
  end if;

  new_code := public.generate_darts_invite_code();

  update public.darts_rooms
    set invite_code = new_code
    where id = p_room_id
    returning * into updated_room;

  return jsonb_build_object(
    'id', updated_room.id,
    'room_name', updated_room.room_name,
    'invite_code', updated_room.invite_code,
    'created_at', updated_room.created_at
  );
end; $$;

revoke all on function public.rotate_darts_invite_code(uuid) from public;
grant execute on function public.rotate_darts_invite_code(uuid) to authenticated;

-- Privacy lock: prevent new devices from auto-joining the original friends room without its invite code.
revoke all on function public.join_shared_darts_room() from public;
revoke all on function public.join_shared_darts_room() from authenticated;
