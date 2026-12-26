// Pure helpers for isolated Supabase darts rooms.
// Each room is a separate darts_rooms + darts_room_state row protected by RLS.

export function normalizeInviteCode(value) {
  return String(value ?? '').replace(/\s+/g, '').toUpperCase();
}

export function normalizeRoomName(value) {
  return String(value ?? '').trim().slice(0, 40);
}

export function roomStorageKey(roomId, key) {
  return `darts.room.${roomId || 'default'}.${key}`;
}

export function readRoomState(row) {
  const prefs = row?.preferences && typeof row.preferences === 'object' ? row.preferences : {};
  const players = Array.isArray(row?.players) ? row.players : [];
  const selectedRaw = Array.isArray(prefs.selected_players) ? prefs.selected_players : [];
  const selectedPlayers = selectedRaw.filter(name => players.includes(name));
  return {
    players,
    stats: row?.player_stats && typeof row.player_stats === 'object' ? row.player_stats : {},
    history: Array.isArray(row?.match_history) ? row.match_history : [],
    tournaments: Array.isArray(prefs.tournaments) ? prefs.tournaments : [],
    selectedPlayers,
    activeMatch: row?.active_match || null,
    motion: prefs.motion ?? true,
    pinHash: typeof prefs.pin_hash === 'string' && prefs.pin_hash ? prefs.pin_hash : null,
  };
}

export function makeRoomStatePayload(snapshot, motion = true) {
  return {
    players: Array.isArray(snapshot?.players) ? snapshot.players : [],
    player_stats: snapshot?.stats && typeof snapshot.stats === 'object' ? snapshot.stats : {},
    match_history: Array.isArray(snapshot?.history) ? snapshot.history : [],
    active_match: snapshot?.activeMatch || null,
    preferences: {
      motion,
      tournaments: Array.isArray(snapshot?.tournaments) ? snapshot.tournaments : [],
      selected_players: Array.isArray(snapshot?.selectedPlayers) ? snapshot.selectedPlayers : [],
      pin_hash: typeof snapshot?.pinHash === 'string' && snapshot.pinHash ? snapshot.pinHash : null,
    },
  };
}

export function upsertRoomSummary(rooms, room) {
  if (!room?.id) return rooms;
  const list = Array.isArray(rooms) ? rooms : [];
  const exists = list.some(item => item.id === room.id);
  if (!exists) return [...list, room];
  return list.map(item => (item.id === room.id ? { ...item, ...room } : item));
}

export function isMissingRpcError(error) {
  if (!error) return false;
  const code = String(error.code || '');
  const msg = String(error.message || '').toLowerCase();
  return code === 'PGRST202' || code === '42883' || msg.includes('could not find the function');
}
