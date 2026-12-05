import React, { useEffect, useState } from 'react';
import { api } from '../api.js';
import { useApp } from '../context.js';
import { decryptText, encryptText } from '../crypto.js';
import { formatDate } from '../utils.js';

const MOODS = ['🥰', '😊', '😐', '😔', '😤', '🥺', '🤩', '😴'];

export default function Diary() {
  const { cryptoKey, goTo } = useApp();
  const [entries, setEntries] = useState([]);
  const [text, setText] = useState('');
  const [mood, setMood] = useState('🥰');
  const [date, setDate] = useState(new Date().toISOString().slice(0, 10));
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [open, setOpen] = useState(null);

  useEffect(() => {
    let alive = true;
    (async () => {
      try {
        const { entries: list } = await api('/diary');
        const decoded = await Promise.all(
          list.map(async (entry) => ({
            ...entry,
            text: await decryptText(cryptoKey, entry.iv, entry.ct),
          })),
        );
        if (alive) setEntries(decoded);
      } catch (err) {
        if (alive) setError(err.message);
      } finally {
        if (alive) setLoading(false);
      }
    })();
    return () => {
      alive = false;
    };
  }, [cryptoKey]);

  async function save(event) {
    event.preventDefault();
    if (text.trim().length < 2 || busy) return;
    setBusy(true);
    setError('');
    try {
      const { iv, ct } = await encryptText(cryptoKey, text.trim());
      const { entry } = await api('/diary', { method: 'POST', body: { iv, ct, mood, date } });
      setEntries((list) => [{ ...entry, text: text.trim() }, ...list]);
      setText('');
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  }

  async function remove(entry) {
    setEntries((list) => list.filter((item) => item.id !== entry.id));
    try {
      await api(`/diary/${entry.id}`, { method: 'DELETE' });
    } catch (err) {
      setError(err.message);
    }
  }

  return (
    <div className="stack">
      <section className="card card--glow">
        <div className="row row--between">
          <div>
            <p className="eyebrow">Solo para ti</p>
            <h2 className="h2">Mi diario</h2>
            <p className="muted small">
              Se cifra con vuestra llave antes de salir del móvil. Ni siquiera tu pareja lo ve: solo tú.
            </p>
          </div>
          <button type="button" className="btn btn--ghost btn--sm" onClick={() => goTo('more')}>
            ← Más
          </button>
        </div>
      </section>

      <form className="card" onSubmit={save}>
        <h3 className="h3">¿Cómo va el día?</h3>
        <div className="emoji-row">
          {MOODS.map((option) => (
            <button
              type="button"
              key={option}
              className={`emoji-chip ${mood === option ? 'emoji-chip--on' : ''}`}
              onClick={() => setMood(option)}
              aria-label={`Ánimo ${option}`}
            >
              {option}
            </button>
          ))}
        </div>
        <textarea
          className="input textarea"
          rows={5}
          maxLength={4000}
          value={text}
          onChange={(event) => setText(event.target.value)}
          placeholder="Hoy he pensado en ti cuando…"
          aria-label="Texto del diario"
        />
        <div className="row row--between" style={{ marginTop: 10 }}>
          <input className="input input--date" type="date" value={date} onChange={(event) => setDate(event.target.value)} />
          <button type="submit" className="btn btn--primary" disabled={busy || text.trim().length < 2}>
            {busy ? 'Guardando…' : 'Guardar 🔒'}
          </button>
        </div>
      </form>

      {error ? <p className="note note--error">{error}</p> : null}

      <section className="card">
        <h3 className="h3">Tus páginas</h3>
        {loading ? <p className="muted small">Abriendo el diario…</p> : null}
        {!loading && entries.length === 0 ? <p className="muted small">Todavía en blanco. Empieza por hoy ✍️</p> : null}
        <ul className="diary-list">
          {entries.map((entry) => (
            <li key={entry.id} className={`diary ${open === entry.id ? 'diary--open' : ''}`}>
              <button type="button" className="diary__head" onClick={() => setOpen(open === entry.id ? null : entry.id)}>
                <span className="diary__mood" aria-hidden="true">
                  {entry.mood || '📔'}
                </span>
                <span className="diary__date">
                  {formatDate(`${entry.date}T00:00:00`, { day: 'numeric', month: 'long', year: 'numeric' })}
                </span>
                <span className="diary__preview">
                  {open === entry.id ? 'Cerrar' : entry.text.slice(0, 40)}
                  {open === entry.id || entry.text.length <= 40 ? '' : '…'}
                </span>
              </button>
              {open === entry.id ? (
                <div className="diary__body">
                  <p className="diary__text">{entry.text}</p>
                  <button type="button" className="btn btn--ghost btn--sm" onClick={() => remove(entry)}>
                    Borrar página
                  </button>
                </div>
              ) : null}
            </li>
          ))}
        </ul>
      </section>
    </div>
  );
}
