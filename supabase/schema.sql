-- Shared darts rooms. Enable Anonymous Sign-Ins in Supabase Auth before using the app.
create table if not exists public.darts_rooms (
  id uuid primary key default gen_random_uuid(),
  room_name text not null default 'La nostra sala',
  invite_code text not null unique,
  created_by uuid not null references auth.users(id) on delete cascade,
  created_at timestamptz not null default now()
);

create table if not exists public.darts_room_members (
  room_id uuid not null references public.darts_rooms(id) on delete cascade,
  user_id uuid not null references auth.users(id) on delete cascade,
  joined_at timestamptz not null default now(),
  primary key(room_id,user_id)
);

create table if not exists public.darts_room_state (
  room_id uuid primary key references public.darts_rooms(id) on delete cascade,
  players jsonb not null default '["Giocatore 1"]'::jsonb,
  player_stats jsonb not null default '{}'::jsonb,
  match_history jsonb not null default '[]'::jsonb,
  active_match jsonb,
  preferences jsonb not null default '{}'::jsonb,
  updated_at timestamptz not null default now()
);

alter table public.darts_room_state add column if not exists active_match jsonb;
alter table public.darts_room_state add column if not exists preferences jsonb not null default '{}'::jsonb;

alter table public.darts_rooms enable row level security;
alter table public.darts_room_members enable row level security;
alter table public.darts_room_state enable row level security;

-- Make this setup safe to run again after a partial or completed first run.
drop policy if exists "Members can read their rooms" on public.darts_rooms;
drop policy if exists "Members can read room membership" on public.darts_room_members;
drop policy if exists "Members can read shared state" on public.darts_room_state;
drop policy if exists "Members can create shared state" on public.darts_room_state;
drop policy if exists "Members can update shared state" on public.darts_room_state;

create policy "Members can read their rooms" on public.darts_rooms for select to authenticated
using (exists(select 1 from public.darts_room_members m where m.room_id=id and m.user_id=auth.uid()));
create policy "Members can read room membership" on public.darts_room_members for select to authenticated
using (user_id=auth.uid());
create policy "Members can read shared state" on public.darts_room_state for select to authenticated
using (exists(select 1 from public.darts_room_members m where m.room_id=darts_room_state.room_id and m.user_id=auth.uid()));
create policy "Members can create shared state" on public.darts_room_state for insert to authenticated
with check (exists(select 1 from public.darts_room_members m where m.room_id=darts_room_state.room_id and m.user_id=auth.uid()));
create policy "Members can update shared state" on public.darts_room_state for update to authenticated
using (exists(select 1 from public.darts_room_members m where m.room_id=darts_room_state.room_id and m.user_id=auth.uid()))
with check (exists(select 1 from public.darts_room_members m where m.room_id=darts_room_state.room_id and m.user_id=auth.uid()));

grant select on public.darts_rooms, public.darts_room_members to authenticated;
grant select, insert, update on public.darts_room_state to authenticated;

create or replace function public.join_shared_darts_room()
returns jsonb language plpgsql security definer set search_path=public,pg_temp as $$
declare found_room uuid; fresh_room boolean := false;
begin
  if auth.uid() is null then raise exception 'Sign in anonymously before joining the shared room'; end if;
  select id into found_room from public.darts_rooms where invite_code='420-DARTS-SHARED';
  if found_room is null then
    insert into public.darts_rooms(room_name,invite_code,created_by)
      values('Sala amici','420-DARTS-SHARED',auth.uid())
      on conflict(invite_code) do nothing returning id into found_room;
    if found_room is not null then
      fresh_room := true;
    else
      select id into found_room from public.darts_rooms where invite_code='420-DARTS-SHARED';
    end if;
  end if;
  insert into public.darts_room_members(room_id,user_id) values(found_room,auth.uid()) on conflict do nothing;
  insert into public.darts_room_state(room_id) values(found_room) on conflict do nothing;
  return jsonb_build_object('room_id',found_room,'is_new',fresh_room);
end; $$;

revoke all on function public.join_shared_darts_room() from public;
grant execute on function public.join_shared_darts_room() to authenticated;
drop function if exists public.create_darts_room(text,text);
drop function if exists public.join_darts_room(text);

do $$ begin
  if not exists(select 1 from pg_publication_tables where pubname='supabase_realtime' and schemaname='public' and tablename='darts_room_state') then
    alter publication supabase_realtime add table public.darts_room_state;
  end if;
end $$;


-- Optimistic concurrency guard: reject writes based on an outdated room snapshot.
alter table public.darts_room_state add column if not exists revision bigint not null default 0;
create or replace function public.bump_darts_room_revision()
returns trigger language plpgsql as $$
begin
  new.revision := old.revision + 1;
  new.updated_at := now();
  return new;
end; $$;
drop trigger if exists bump_darts_room_revision on public.darts_room_state;
create trigger bump_darts_room_revision before update on public.darts_room_state
for each row execute function public.bump_darts_room_revision();

create or replace function public.save_darts_room_state(p_room_id uuid,p_expected_revision bigint,p_state jsonb)
returns jsonb language plpgsql security definer set search_path=public,pg_temp as $$
declare saved_row public.darts_room_state; current_row public.darts_room_state;
begin
  if auth.uid() is null or not exists(select 1 from public.darts_room_members m where m.room_id=p_room_id and m.user_id=auth.uid()) then raise exception 'You are not a member of this room'; end if;
  update public.darts_room_state s set players=coalesce(p_state->'players','[]'::jsonb),player_stats=coalesce(p_state->'player_stats','{}'::jsonb),match_history=coalesce(p_state->'match_history','[]'::jsonb),active_match=p_state->'active_match',preferences=coalesce(p_state->'preferences','{}'::jsonb)
  where s.room_id=p_room_id and s.revision=p_expected_revision returning s.* into saved_row;
  if found then return jsonb_build_object('saved',true,'row',to_jsonb(saved_row)); end if;
  select * into current_row from public.darts_room_state where room_id=p_room_id;
  if not found then raise exception 'Shared room state not found'; end if;
  return jsonb_build_object('saved',false,'row',to_jsonb(current_row));
end; $$;
revoke all on function public.save_darts_room_state(uuid,bigint,jsonb) from public;
grant execute on function public.save_darts_room_state(uuid,bigint,jsonb) to authenticated;

create or replace function public.remove_darts_room_player(p_room_id uuid,p_player_name text)
returns jsonb language plpgsql security definer set search_path=public,pg_temp as $$
declare saved_row public.darts_room_state;
begin
  if auth.uid() is null or not exists(select 1 from public.darts_room_members m where m.room_id=p_room_id and m.user_id=auth.uid()) then raise exception 'You are not a member of this room'; end if;
  update public.darts_room_state s set
    players=(select coalesce(jsonb_agg(e.value order by e.ordinality),'[]'::jsonb) from jsonb_array_elements(s.players) with ordinality e(value,ordinality) where e.value #>> '{}' <> p_player_name),
    preferences=jsonb_set(coalesce(s.preferences,'{}'::jsonb),'{selected_players}',(select coalesce(jsonb_agg(e.value order by e.ordinality),'[]'::jsonb) from jsonb_array_elements(coalesce(s.preferences->'selected_players',s.players)) with ordinality e(value,ordinality) where e.value #>> '{}' <> p_player_name),true)
  where s.room_id=p_room_id returning s.* into saved_row;
  if not found then raise exception 'Shared room state not found'; end if;
  return to_jsonb(saved_row);
end; $$;
revoke all on function public.remove_darts_room_player(uuid,text) from public;
grant execute on function public.remove_darts_room_player(uuid,text) to authenticated;
