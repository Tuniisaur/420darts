-- Correzione delle prime due partite di Tuni nel torneo 420 World of Darts.
-- Eseguire una sola volta nel SQL Editor di Supabase.
-- La transazione si interrompe se lo stato salvato non corrisponde ai dati attesi.

do $fix$
declare
  v_room_id uuid := '39c60150-7fba-4254-9422-041c59f61e2d';
  v_tournament_id text := '22eadbdf-682b-4c29-9584-1e1076d2023d';
  v_first_match_id text := 'be6e07b1-193c-49cb-a639-878afd0f329a';
  v_second_match_id text := 'cd0f4647-8833-48c6-ad0d-d6ff95ebd407';
  v_state public.darts_room_state%rowtype;
  v_history jsonb;
  v_preferences jsonb;
  v_tournaments jsonb;
  v_tournament jsonb;
  v_rounds jsonb;
  v_round jsonb;
  v_match jsonb;
  v_players jsonb;
  v_results jsonb;
  v_dart_log jsonb;
  v_stats jsonb;
  v_player_stats jsonb;
  v_player text;
  v_index integer;
  v_round_index integer;
  v_match_index integer;
  v_first_found boolean := false;
  v_second_found boolean := false;
  v_tournament_found boolean := false;
  v_games integer;
  v_wins integer;
  v_scored numeric;
  v_darts integer;
  v_best_checkout numeric;
begin
  select * into v_state
  from public.darts_room_state
  where room_id = v_room_id
  for update;

  if not found then
    raise exception 'Stanza non trovata: %', v_room_id;
  end if;

  v_history := v_state.match_history;
  v_player_stats := v_state.player_stats;

  for v_index in 0..jsonb_array_length(v_history) - 1 loop
    v_match := v_history -> v_index;

    if v_match->>'id' = v_first_match_id then
      if v_match->>'winner' <> 'Tuni'
         or not (v_match->'players' @> '["Tuni","Pasche"]'::jsonb) then
        raise exception 'La partita Tuni-Pasche non corrisponde ai dati attesi.';
      end if;
      v_match := jsonb_set(v_match, '{winner}', '"Pasche"'::jsonb, true);
      v_match := jsonb_set(v_match, '{winners}', '["Pasche"]'::jsonb, true);
      v_first_found := true;

    elsif v_match->>'id' = v_second_match_id then
      if v_match->>'winner' <> 'Luca'
         or not (v_match->'players' @> '["Tuni","Luca"]'::jsonb)
         or v_match->'results'->'Tuni' is null then
        raise exception 'La partita Tuni-Luca non corrisponde ai dati attesi.';
      end if;

      select coalesce(jsonb_agg(
        case when p.value #>> '{}' = 'Tuni' then '"Pasche"'::jsonb else p.value end
        order by p.ordinality
      ), '[]'::jsonb)
      into v_players
      from jsonb_array_elements(v_match->'players') with ordinality as p(value, ordinality);
      v_match := jsonb_set(v_match, '{players}', v_players, true);

      v_results := ((v_match->'results') - 'Tuni'::text)
        || jsonb_build_object('Pasche', (v_match->'results')->'Tuni');
      v_match := jsonb_set(v_match, '{results}', v_results, true);

      select coalesce(jsonb_agg(
        case when d.value->>'player' = 'Tuni'
          then jsonb_set(d.value, '{player}', '"Pasche"'::jsonb, true)
          else d.value end
        order by d.ordinality
      ), '[]'::jsonb)
      into v_dart_log
      from jsonb_array_elements(coalesce(v_match->'dartLog', '[]'::jsonb))
        with ordinality as d(value, ordinality);
      v_match := jsonb_set(v_match, '{dartLog}', v_dart_log, true);
      v_second_found := true;
    end if;

    v_history := jsonb_set(v_history, array[v_index::text], v_match, true);
  end loop;

  if not v_first_found or not v_second_found then
    raise exception 'Una o entrambe le partite richieste non sono state trovate.';
  end if;

  v_preferences := coalesce(v_state.preferences, '{}'::jsonb);
  v_tournaments := coalesce(v_preferences->'tournaments', '[]'::jsonb);

  for v_index in 0..jsonb_array_length(v_tournaments) - 1 loop
    v_tournament := v_tournaments -> v_index;
    if v_tournament->>'id' = v_tournament_id then
      v_rounds := v_tournament->'rounds';
      for v_round_index in 0..jsonb_array_length(v_rounds) - 1 loop
        v_round := v_rounds -> v_round_index;
        for v_match_index in 0..jsonb_array_length(v_round) - 1 loop
          v_match := v_round -> v_match_index;

          if v_match->>'id' = '0-2' then
            if v_match->>'a' <> 'Tuni' or v_match->>'b' <> 'Pasche'
               or v_match->>'winner' <> 'Tuni' then
              raise exception 'La partita 0-2 del tabellone non corrisponde ai dati attesi.';
            end if;
            v_match := jsonb_set(v_match, '{winner}', '"Pasche"'::jsonb, true);

          elsif v_match->>'id' = '1-1' then
            if v_match->>'a' <> 'Tuni' or v_match->>'b' <> 'Luca'
               or v_match->>'winner' <> 'Luca' then
              raise exception 'La partita 1-1 del tabellone non corrisponde ai dati attesi.';
            end if;
            v_match := jsonb_set(v_match, '{a}', '"Pasche"'::jsonb, true);
          end if;

          v_round := jsonb_set(v_round, array[v_match_index::text], v_match, true);
        end loop;
        v_rounds := jsonb_set(v_rounds, array[v_round_index::text], v_round, true);
      end loop;

      v_tournament := jsonb_set(v_tournament, '{rounds}', v_rounds, true);
      v_tournaments := jsonb_set(v_tournaments, array[v_index::text], v_tournament, true);
      v_tournament_found := true;
    end if;
  end loop;

  if not v_tournament_found then
    raise exception 'Torneo non trovato: %', v_tournament_id;
  end if;

  v_preferences := jsonb_set(v_preferences, '{tournaments}', v_tournaments, true);

  -- Rebuild aggregates for the two affected players from the corrected history.
  foreach v_player in array array['Tuni', 'Pasche'] loop
    select count(*)::integer
    into v_games
    from jsonb_array_elements(v_history) as h(value)
    where h.value->'players' @> jsonb_build_array(v_player);

    select count(*)::integer
    into v_wins
    from jsonb_array_elements(v_history) as h(value)
    where coalesce(h.value->'winners', jsonb_build_array(h.value->>'winner'))
      @> jsonb_build_array(v_player);

    select coalesce(sum(coalesce((h.value->'results'->v_player->>'points')::numeric, 0)), 0),
           coalesce(sum(coalesce((h.value->'results'->v_player->>'darts')::integer, 0)), 0)
    into v_scored, v_darts
    from jsonb_array_elements(v_history) as h(value)
    where h.value->'players' @> jsonb_build_array(v_player);

    select coalesce(max((h.value->>'checkout')::numeric), 0)
    into v_best_checkout
    from jsonb_array_elements(v_history) as h(value)
    where h.value->>'winner' = v_player;

    v_stats := jsonb_build_object(
      'games', v_games,
      'wins', v_wins,
      'scored', v_scored,
      'darts', v_darts,
      'bestCheckout', v_best_checkout
    );
    v_player_stats := jsonb_set(v_player_stats, array[v_player], v_stats, true);
  end loop;

  update public.darts_room_state
  set match_history = v_history,
      player_stats = v_player_stats,
      preferences = v_preferences,
      updated_at = now()
  where room_id = v_room_id;
end;
$fix$;

select
  h.value->>'id' as match_id,
  h.value->>'date' as data_partita,
  h.value->'players' as giocatori,
  h.value->'winners' as vincitori,
  h.value->>'winner' as vincitore,
  h.value->'results' as risultati
from public.darts_room_state s
cross join lateral jsonb_array_elements(s.match_history) as h(value)
where s.room_id = '39c60150-7fba-4254-9422-041c59f61e2d'
  and h.value->>'id' in (
    'be6e07b1-193c-49cb-a639-878afd0f329a',
    'cd0f4647-8833-48c6-ad0d-d6ff95ebd407'
  )
order by h.value->>'date';
