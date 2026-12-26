-- Incremental migration: creator-only stats reset and is_creator flag on room listings.
-- Safe to run multiple times on an existing 420 DARTS Supabase database.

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
        'is_creator', (r.created_by = auth.uid()),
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
    'is_creator', true,
    'players_count', 0,
    'matches_count', 0
  );
end; $$;

revoke all on function public.create_darts_room(text) from public;
grant execute on function public.create_darts_room(text) to authenticated;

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
    'is_creator', (found_room.created_by = auth.uid()),
    'players_count', coalesce(p_count, 0),
    'matches_count', coalesce(m_count, 0)
  );
end; $$;

revoke all on function public.join_darts_room(text) from public;
grant execute on function public.join_darts_room(text) to authenticated;

-- Creator-only destructive reset for statistics and match history.
create or replace function public.reset_darts_room_stats(p_room_id uuid, p_expected_revision bigint)
returns jsonb language plpgsql security definer set search_path = public, pg_temp as $$
declare
  room_owner uuid;
  saved_row public.darts_room_state;
  current_row public.darts_room_state;
begin
  if auth.uid() is null then
    raise exception 'Autenticazione richiesta';
  end if;

  select created_by into room_owner
    from public.darts_rooms
    where id = p_room_id;

  if room_owner is null then
    raise exception 'Stanza non trovata';
  end if;

  if room_owner <> auth.uid() then
    raise exception 'Solo chi ha creato la stanza può eliminare statistiche e storico';
  end if;

  update public.darts_room_state s
    set player_stats = '{}'::jsonb,
        match_history = '[]'::jsonb
    where s.room_id = p_room_id
      and s.revision = p_expected_revision
    returning s.* into saved_row;

  if found then
    return jsonb_build_object('saved', true, 'row', to_jsonb(saved_row));
  end if;

  select * into current_row from public.darts_room_state where room_id = p_room_id;
  return jsonb_build_object('saved', false, 'row', to_jsonb(current_row));
end; $$;

revoke all on function public.reset_darts_room_stats(uuid, bigint) from public;
grant execute on function public.reset_darts_room_stats(uuid, bigint) to authenticated;
