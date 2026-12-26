import test from 'node:test';
import assert from 'node:assert/strict';
import {
  normalizeInviteCode,
  normalizeRoomName,
  roomStorageKey,
  readRoomState,
  makeRoomStatePayload,
  upsertRoomSummary,
  isMissingRpcError,
} from '../src/roomCollection.js';

test('normalizeInviteCode trims, removes internal spaces and uppercases', () => {
  assert.equal(normalizeInviteCode('  ab c1-23  '), 'ABC1-23');
  assert.equal(normalizeInviteCode('420-darts-shared'), '420-DARTS-SHARED');
  assert.equal(normalizeInviteCode(null), '');
});

test('normalizeRoomName trims and clamps to 40 chars', () => {
  assert.equal(normalizeRoomName('  Colleghi  '), 'Colleghi');
  assert.equal(normalizeRoomName('a'.repeat(60)).length, 40);
});

test('roomStorageKey scopes keys per room id', () => {
  assert.notEqual(
    roomStorageKey('room-a', 'playerStats'),
    roomStorageKey('room-b', 'playerStats'),
  );
  assert.equal(roomStorageKey('room-a', 'players'), 'darts.room.room-a.players');
});

test('readRoomState extracts isolated state and drops stale selected players', () => {
  const state = readRoomState({
    players: ['Marco', 'Giulia'],
    player_stats: { Marco: { wins: 3 } },
    match_history: [{ id: 'm1' }],
    active_match: { mode: 501 },
    preferences: {
      motion: false,
      tournaments: [{ id: 't1' }],
      selected_players: ['Marco', 'RemovedPlayer'],
    },
  });
  assert.deepEqual(state.players, ['Marco', 'Giulia']);
  assert.deepEqual(state.stats, { Marco: { wins: 3 } });
  assert.deepEqual(state.history, [{ id: 'm1' }]);
  assert.deepEqual(state.tournaments, [{ id: 't1' }]);
  assert.deepEqual(state.selectedPlayers, ['Marco']);
  assert.equal(state.activeMatch.mode, 501);
  assert.equal(state.motion, false);
});

test('makeRoomStatePayload round-trips cleanly without leaking nested rooms', () => {
  const payload = makeRoomStatePayload(
    {
      players: ['Luca'],
      stats: { Luca: { games: 1, wins: 1 } },
      history: [{ id: 'h1' }],
      tournaments: [],
      selectedPlayers: ['Luca'],
      activeMatch: null,
    },
    true,
  );
  assert.equal('rooms' in payload.preferences, false);
  const restored = readRoomState(payload);
  assert.deepEqual(restored.players, ['Luca']);
  assert.deepEqual(restored.stats, { Luca: { games: 1, wins: 1 } });
  assert.deepEqual(restored.history, [{ id: 'h1' }]);
  assert.deepEqual(restored.selectedPlayers, ['Luca']);
  assert.equal(restored.motion, true);
});

test('upsertRoomSummary adds or updates without mutating input', () => {
  const initial = [{ id: '1', room_name: 'Amici', players_count: 2 }];
  const added = upsertRoomSummary(initial, { id: '2', room_name: 'Ufficio', players_count: 0 });
  assert.equal(initial.length, 1);
  assert.equal(added.length, 2);
  const updated = upsertRoomSummary(added, { id: '2', room_name: 'Colleghi', players_count: 4 });
  assert.equal(updated[1].room_name, 'Colleghi');
  assert.equal(updated[1].players_count, 4);
});

test('isMissingRpcError recognizes PostgREST and Postgres missing function errors', () => {
  assert.equal(isMissingRpcError({ code: 'PGRST202' }), true);
  assert.equal(isMissingRpcError({ code: '42883' }), true);
  assert.equal(isMissingRpcError({ message: 'Could not find the function public.list_my_darts_rooms' }), true);
  assert.equal(isMissingRpcError({ code: '23505', message: 'duplicate key' }), false);
});
