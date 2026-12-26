import React, { useState } from 'react';
import { Check, Copy, LogIn, LogOut, Pencil, Plus, RefreshCw } from 'lucide-react';
import { normalizeInviteCode, normalizeRoomName } from './roomCollection.js';

export default function RoomsPanel({
  rooms,
  activeRoomId,
  activeStatsCount,
  activePlayersCount,
  multiRoomReady,
  busy,
  onSelect,
  onCreate,
  onJoin,
  onRename,
  onRotateCode,
  onLeave,
  hideIntro = false,
}) {
  const [newName, setNewName] = useState('');
  const [inviteCode, setInviteCode] = useState('');
  const [error, setError] = useState('');
  const [feedback, setFeedback] = useState('');
  const [copiedId, setCopiedId] = useState('');
  const [editingId, setEditingId] = useState('');
  const [renameDraft, setRenameDraft] = useState('');
  const [confirmLeaveId, setConfirmLeaveId] = useState('');
  const [confirmRotateId, setConfirmRotateId] = useState('');

  const activeRoom = rooms.find(r => r.id === activeRoomId) || null;
  const disabled = busy || !multiRoomReady;

  async function handleCreate(event) {
    event.preventDefault();
    const clean = normalizeRoomName(newName);
    if (!clean) return;
    setError('');
    setFeedback('');
    const result = await onCreate(clean);
    if (result?.ok) {
      setNewName('');
      setFeedback(`Stanza "${result.room.room_name}" creata. Codice invito: ${result.room.invite_code}`);
    } else if (result?.error) {
      setError(result.error);
    }
  }

  async function handleJoin(event) {
    event.preventDefault();
    const clean = normalizeInviteCode(inviteCode);
    if (!clean) return;
    setError('');
    setFeedback('');
    const result = await onJoin(clean);
    if (result?.ok) {
      setInviteCode('');
      setFeedback(`Sei entrato nella stanza "${result.room.room_name}".`);
    } else if (result?.error) {
      setError(result.error);
    }
  }

  async function handleCopyCode(room) {
    const code = room?.invite_code;
    if (!code) return;
    try {
      await navigator.clipboard.writeText(code);
      setCopiedId(room.id);
      setTimeout(() => setCopiedId(current => (current === room.id ? '' : current)), 2200);
    } catch {
      setFeedback(`Codice invito: ${code}`);
    }
  }

  async function handleRenameSubmit(event, roomId) {
    event.preventDefault();
    const clean = normalizeRoomName(renameDraft);
    if (!clean) return;
    setError('');
    const result = await onRename(roomId, clean);
    if (result?.ok) {
      setEditingId('');
      setRenameDraft('');
      setFeedback('Nome della stanza aggiornato.');
    } else if (result?.error) {
      setError(result.error);
    }
  }

  async function handleLeaveConfirm(roomId) {
    setError('');
    setFeedback('');
    const result = await onLeave(roomId);
    setConfirmLeaveId('');
    if (result?.ok) {
      setFeedback('Sei uscito dalla stanza su questo dispositivo. I dati del gruppo restano salvati.');
    } else if (result?.error) {
      setError(result.error);
    }
  }

  async function handleRotateConfirm(roomId) {
    if (!onRotateCode) return;
    setError('');
    setFeedback('');
    const result = await onRotateCode(roomId);
    setConfirmRotateId('');
    if (result?.ok) {
      setFeedback(`Nuovo codice invito generato: ${result.room.invite_code}. Il vecchio codice non funziona più.`);
    } else if (result?.error) {
      setError(result.error);
    }
  }

  return (
    <section className="rooms-panel">
      {!hideIntro && (
        <p className="rooms-intro">
          Ogni stanza ha giocatori, statistiche, storico partite e tornei completamente separati.
          Condividi il codice invito con il tuo gruppo per giocare senza mescolare i dati.
        </p>
      )}

      {!multiRoomReady && (
        <div className="rooms-migration-note" role="status">
          <b>Aggiornamento database richiesto</b>
          <p>
            Per creare nuove stanze isolate o entrare con codice invito, esegui la migrazione
            <code> supabase/migrations/20261226_isolated_rooms.sql </code>
            nell’editor SQL di Supabase. Nel frattempo continui a usare la tua stanza attuale in sicurezza.
          </p>
        </div>
      )}

      {activeRoom && (
        <article className="room-active-card">
          <div className="room-active-head">
            <div>
              <span className="room-badge">STANZA ATTIVA</span>
              {editingId === activeRoom.id ? (
                <form className="room-rename-form" onSubmit={e => handleRenameSubmit(e, activeRoom.id)}>
                  <input
                    aria-label="Nuovo nome stanza"
                    value={renameDraft}
                    onChange={e => setRenameDraft(e.target.value)}
                    maxLength={40}
                    autoFocus
                    required
                  />
                  <button type="submit" className="board-view-button" disabled={disabled || !renameDraft.trim()}>
                    Salva
                  </button>
                  <button
                    type="button"
                    className="room-icon-btn"
                    onClick={() => {
                      setEditingId('');
                      setRenameDraft('');
                    }}
                  >
                    Annulla
                  </button>
                </form>
              ) : (
                <h2>{activeRoom.room_name}</h2>
              )}
              <small>
                {activePlayersCount} giocatori · {activeStatsCount} partite
              </small>
            </div>
            {editingId !== activeRoom.id && multiRoomReady && (
              <button
                type="button"
                className="room-icon-btn"
                aria-label="Rinomina stanza attiva"
                disabled={disabled}
                onClick={() => {
                  setEditingId(activeRoom.id);
                  setRenameDraft(activeRoom.room_name);
                }}
              >
                <Pencil size={15} /> Rinomina
              </button>
            )}
          </div>

          {activeRoom.invite_code && (
            <div className="room-invite-row">
              <div>
                <span>CODICE INVITO</span>
                <strong className="room-invite-code">{activeRoom.invite_code}</strong>
              </div>
              <div className="room-invite-actions">
                <button
                  type="button"
                  className="board-view-button"
                  onClick={() => handleCopyCode(activeRoom)}
                >
                  {copiedId === activeRoom.id ? (
                    <>
                      <Check size={15} /> Copiato
                    </>
                  ) : (
                    <>
                      <Copy size={15} /> Copia
                    </>
                  )}
                </button>
                {multiRoomReady && onRotateCode && (
                  confirmRotateId === activeRoom.id ? (
                    <div className="room-leave-confirm">
                      <button
                        type="button"
                        className="room-leave-yes"
                        disabled={disabled}
                        onClick={() => handleRotateConfirm(activeRoom.id)}
                      >
                        Rigenera
                      </button>
                      <button
                        type="button"
                        className="room-icon-btn"
                        onClick={() => setConfirmRotateId('')}
                      >
                        No
                      </button>
                    </div>
                  ) : (
                    <button
                      type="button"
                      className="room-icon-btn"
                      aria-label="Cambia codice invito"
                      disabled={disabled}
                      onClick={() => setConfirmRotateId(activeRoom.id)}
                    >
                      <RefreshCw size={14} /> Cambia
                    </button>
                  )
                )}
              </div>
            </div>
          )}
        </article>
      )}

      {rooms.length > 0 && (
        <div className="rooms-list-block">
          <div className="setup-section-title">
            LE TUE STANZE <span>{rooms.length}</span>
          </div>
          <div className="rooms-list">
            {rooms.map(room => {
              const isActive = room.id === activeRoomId;
              const pCount = isActive ? activePlayersCount : (room.players_count ?? 0);
              const mCount = isActive ? activeStatsCount : (room.matches_count ?? 0);
              return (
                <div className={'room-card-row ' + (isActive ? 'room-card-active' : '')} key={room.id}>
                  <button
                    type="button"
                    className="room-card-main"
                    disabled={busy || isActive}
                    onClick={() => onSelect(room.id)}
                  >
                    <span>
                      <b>{room.room_name}</b>
                      <small>
                        {pCount} giocatori · {mCount} partite
                        {room.invite_code ? ` · ${room.invite_code}` : ''}
                      </small>
                    </span>
                    {isActive ? <Check size={18} /> : <span className="room-open-label">Apri</span>}
                  </button>
                  {multiRoomReady && rooms.length > 1 && (
                    confirmLeaveId === room.id ? (
                      <div className="room-leave-confirm">
                        <button
                          type="button"
                          className="room-leave-yes"
                          disabled={busy}
                          onClick={() => handleLeaveConfirm(room.id)}
                        >
                          Conferma
                        </button>
                        <button
                          type="button"
                          className="room-icon-btn"
                          onClick={() => setConfirmLeaveId('')}
                        >
                          No
                        </button>
                      </div>
                    ) : (
                      <button
                        type="button"
                        className="room-leave-btn"
                        aria-label={`Esci da ${room.room_name}`}
                        disabled={busy}
                        onClick={() => setConfirmLeaveId(room.id)}
                      >
                        <LogOut size={15} />
                      </button>
                    )
                  )}
                </div>
              );
            })}
          </div>
        </div>
      )}

      <div className="rooms-forms-grid">
        <form className="room-create" onSubmit={handleCreate}>
          <label htmlFor="room-name">Crea una nuova stanza</label>
          <p className="room-form-hint">Vuota, con un nuovo codice invito da condividere.</p>
          <div>
            <input
              id="room-name"
              value={newName}
              onChange={e => {
                setNewName(e.target.value);
                setError('');
              }}
              maxLength={40}
              placeholder="Es. Colleghi ufficio"
              disabled={disabled}
              required
            />
            <button type="submit" className="board-view-button" disabled={disabled || !newName.trim()}>
              <Plus size={16} /> Crea
            </button>
          </div>
        </form>

        <form className="room-create" onSubmit={handleJoin}>
          <label htmlFor="room-code">Entra con codice invito</label>
          <p className="room-form-hint">Inserisci il codice ricevuto da un amico.</p>
          <div>
            <input
              id="room-code"
              value={inviteCode}
              onChange={e => {
                setInviteCode(e.target.value.toUpperCase());
                setError('');
              }}
              maxLength={24}
              placeholder="Es. ABC234"
              autoCapitalize="characters"
              autoCorrect="off"
              spellCheck={false}
              disabled={disabled}
              required
            />
            <button type="submit" className="board-view-button" disabled={disabled || !inviteCode.trim()}>
              <LogIn size={16} /> Entra
            </button>
          </div>
        </form>
      </div>

      {feedback && (
        <p className="room-feedback" role="status">
          {feedback}
        </p>
      )}
      {error && (
        <p className="room-error" role="alert">
          {error}
        </p>
      )}
    </section>
  );
}
