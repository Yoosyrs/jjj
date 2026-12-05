import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { api } from '../api.js';
import { useApp } from '../context.js';
import { formatDate, initials } from '../utils.js';

const MOODS = ['', '😊', '🥰', '😴', '😔', '🔥', '🌙'];

function presence(iso) {
  if (!iso) return { text: 'Sin actividad', online: false };
  const when = new Date(iso);
  if (Number.isNaN(when.getTime())) return { text: 'Sin actividad', online: false };
  const minutes = Math.floor((Date.now() - when.getTime()) / 60000);
  if (minutes < 5) return { text: 'En línea', online: true };
  if (minutes < 60) return { text: `Hace ${minutes} min`, online: false };
  const hours = Math.floor(minutes / 60);
  if (hours < 24) return { text: `Hace ${hours} h`, online: false };
  const days = Math.floor(hours / 24);
  if (days === 1) return { text: 'Ayer', online: false };
  if (days < 30) return { text: `Hace ${days} días`, online: false };
  return { text: formatDate(iso, { day: 'numeric', month: 'short' }), online: false };
}

function labelFor(person) {
  if (person.isMe) return 'Tú';
  if (person.isPartner) return 'Tu pareja';
  if (person.paired) return 'Vinculado';
  return 'Busca pareja';
}

export default function Users({ onGoTo }) {
  const { me, partner, refresh } = useApp();
  const [data, setData] = useState({ users: [], total: 0, pairedCount: 0, waitingCount: 0 });
  const [query, setQuery] = useState('');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const load = useCallback(async () => {
    setError('');
    try {
      const next = await api('/users');
      setData({
        users: next.users || [],
        total: next.total || 0,
        pairedCount: next.pairedCount || 0,
        waitingCount: next.waitingCount || 0,
      });
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  const visible = useMemo(() => {
    const needle = query.trim().toLowerCase();
    if (!needle) return data.users;
    return data.users.filter((person) => {
      const haystack = `${person.name || ''} ${person.city || ''}`.toLowerCase();
      return haystack.includes(needle);
    });
  }, [data.users, query]);

  return (
    <div className="stack">
      <section className="card card--glow">
        <p className="eyebrow">Comunidad</p>
        <h2 className="h2">Usuarios de la app</h2>
        <p className="small muted">
          {loading ? 'Cargando…' : `${data.total} ${data.total === 1 ? 'persona registrada' : 'personas registradas'}`}
        </p>
        <div className="row" style={{ gap: 8, flexWrap: 'wrap', marginTop: 10 }}>
          <span className="pill pill--ok">{data.pairedCount} con pareja</span>
          <span className="pill">{data.waitingCount} sin vincular</span>
          <button type="button" className="btn btn--ghost btn--sm" onClick={load} disabled={loading}>
            Actualizar
          </button>
        </div>
      </section>

      <section className="card">
        <label className="field">
          <span>Buscar por nombre o ciudad</span>
          <input
            className="input"
            type="search"
            placeholder="Escribe un nombre…"
            value={query}
            onChange={(event) => setQuery(event.target.value)}
          />
        </label>

        {error ? (
          <div className="alert" style={{ marginTop: 12 }}>
            {error}
          </div>
        ) : null}

        {loading ? (
          <p className="small muted" style={{ marginTop: 12 }}>
            Cargando la lista…
          </p>
        ) : visible.length === 0 ? (
          <p className="small muted" style={{ marginTop: 12 }}>
            {query ? 'Nadie coincide con esa búsqueda.' : 'Todavía no hay nadie más registrado.'}
          </p>
        ) : (
          <ul className="people" style={{ marginTop: 14 }}>
            {visible.map((person) => {
              const state = presence(person.lastSeenAt);
              return (
                <li key={person.id} className={`person ${person.isMe ? 'person--me' : ''}`}>
                  <span className="person__avatar" aria-hidden="true">
                    {initials(person.name)}
                    {state.online ? <i className="person__dot" /> : null}
                  </span>
                  <span className="person__body">
                    <strong className="person__name">
                      {person.name}
                      {person.mood ? <span className="person__mood"> {person.mood}</span> : null}
                    </strong>
                    <span className="tiny muted">
                      {[person.city, state.text, person.joinedAt ? `Desde ${formatDate(person.joinedAt, { month: 'short', year: 'numeric' })}` : null]
                        .filter(Boolean)
                        .join(' · ')}
                    </span>
                  </span>
                  <span
                    className={`person__badge ${person.isPartner || person.isMe ? 'person__badge--on' : ''}`}
                  >
                    {labelFor(person)}
                  </span>
                </li>
              );
            })}
          </ul>
        )}
      </section>

      {!partner ? (
        <section className="card">
          <h3 className="h3">¿Aún sin pareja?</h3>
          <p className="small muted">
            Comparte tu enlace desde Ajustes o pídele el código a la persona con la que quieras vincular tu espacio.
          </p>
          <button type="button" className="btn btn--primary btn--sm" onClick={() => onGoTo?.('settings')}>
            Ir a mi código
          </button>
        </section>
      ) : null}

      <section className="card">
        <h3 className="h3">Solo lo público</h3>
        <p className="small muted">
          Aquí se ve el perfil público de cada persona: nombre, ciudad, estado y cuándo entró por última vez. Nunca se
          muestran correos, contraseñas, códigos de pareja ni mensajes: el contenido va cifrado de extremo a extremo.
        </p>
      </section>

      {me ? null : (
        <p className="tiny muted" style={{ textAlign: 'center' }}>
          Inicia sesión para ver la lista.
        </p>
      )}

      <button type="button" className="btn btn--ghost btn--sm" onClick={() => { load(); refresh?.(); }}>
        Recargar todo
      </button>
    </div>
  );
}
