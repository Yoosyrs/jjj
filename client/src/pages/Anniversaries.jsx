import React, { useEffect, useMemo, useState } from 'react';
import { api } from '../api.js';
import { useApp } from '../context.js';
import { countdown, daysSince, formatDate } from '../utils.js';

const EMOJIS = ['💗', '💍', '🎂', '🌸', '🎉', '🥂', '🏖️', '✨'];

function nextDate(dateString, yearly) {
  const now = new Date();
  const base = new Date(`${dateString}T00:00:00`);
  if (Number.isNaN(base.getTime())) return null;
  const today = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  if (!yearly) return base >= today ? base : null;
  const next = new Date(today.getFullYear(), base.getMonth(), base.getDate());
  if (next < today) next.setFullYear(next.getFullYear() + 1);
  return next;
}

export default function Anniversaries() {
  const { pair, goTo } = useApp();
  const [items, setItems] = useState([]);
  const [title, setTitle] = useState('');
  const [date, setDate] = useState(new Date().toISOString().slice(0, 10));
  const [emoji, setEmoji] = useState('💗');
  const [yearly, setYearly] = useState(true);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    let alive = true;
    (async () => {
      try {
        const { anniversaries } = await api('/anniversaries');
        if (alive) setItems(anniversaries);
      } catch (err) {
        if (alive) setError(err.message);
      }
    })();
    return () => {
      alive = false;
    };
  }, []);

  const withNext = useMemo(
    () =>
      items
        .map((item) => ({ ...item, next: nextDate(item.date, item.yearly) }))
        .sort((a, b) => {
          if (!a.next && !b.next) return 0;
          if (!a.next) return 1;
          if (!b.next) return -1;
          return a.next - b.next;
        }),
    [items],
  );

  async function addItem(event) {
    event.preventDefault();
    if (title.trim().length < 2 || busy) return;
    setBusy(true);
    setError('');
    try {
      const { anniversary } = await api('/anniversaries', {
        method: 'POST',
        body: { title: title.trim(), date, emoji, yearly },
      });
      setItems((list) => [...list, anniversary]);
      setTitle('');
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  }

  async function remove(item) {
    setItems((list) => list.filter((entry) => entry.id !== item.id));
    try {
      await api(`/anniversaries/${item.id}`, { method: 'DELETE' });
    } catch (err) {
      setError(err.message);
    }
  }

  const next = withNext.find((item) => item.next);

  return (
    <div className="stack">
      <section className="card card--glow">
        <div className="row row--between">
          <div>
            <p className="eyebrow">Para no olvidar</p>
            <h2 className="h2">Nuestras fechas</h2>
            <p className="muted small">
              {pair?.createdAt
                ? `Juntos desde ${formatDate(pair.createdAt, { day: 'numeric', month: 'long', year: 'numeric' })} · ${daysSince(pair.createdAt)} días`
                : 'Añadid vuestros aniversarios y os avisamos.'}
            </p>
          </div>
          <button type="button" className="btn btn--ghost btn--sm" onClick={() => goTo('more')}>
            ← Más
          </button>
        </div>
        {next ? (
          <div className="next-date">
            <span className="next-date__emoji" aria-hidden="true">
              {next.emoji}
            </span>
            <div>
              <p className="next-date__label">{next.title}</p>
              <p className="next-date__value">{countdown(next.next.toISOString())}</p>
            </div>
          </div>
        ) : null}
      </section>

      <form className="card" onSubmit={addItem}>
        <h3 className="h3">Nueva fecha</h3>
        <div className="emoji-row">
          {EMOJIS.map((option) => (
            <button
              type="button"
              key={option}
              className={`emoji-chip ${emoji === option ? 'emoji-chip--on' : ''}`}
              onClick={() => setEmoji(option)}
              aria-label={`Emoji ${option}`}
            >
              {option}
            </button>
          ))}
        </div>
        <label className="field">
          <span>Nombre</span>
          <input
            className="input"
            value={title}
            maxLength={80}
            onChange={(event) => setTitle(event.target.value)}
            placeholder="Nuestro primer beso"
          />
        </label>
        <label className="field">
          <span>Fecha</span>
          <input className="input" type="date" value={date} onChange={(event) => setDate(event.target.value)} />
        </label>
        <label className="check">
          <input type="checkbox" checked={yearly} onChange={(event) => setYearly(event.target.checked)} />
          <span>Se repite cada año</span>
        </label>
        <button type="submit" className="btn btn--primary btn--block" disabled={busy || title.trim().length < 2}>
          {busy ? 'Guardando…' : 'Guardar fecha'}
        </button>
      </form>

      {error ? <p className="note note--error">{error}</p> : null}

      <section className="card">
        <h3 className="h3">Guardadas</h3>
        {withNext.length === 0 ? <p className="muted small">Todavía no hay fechas. La primera, vuestro día 💞</p> : null}
        <ul className="date-list">
          {withNext.map((item) => (
            <li key={item.id} className="date-item">
              <span className="date-item__emoji" aria-hidden="true">
                {item.emoji}
              </span>
              <div className="date-item__body">
                <strong>{item.title}</strong>
                <span className="muted small">
                  {formatDate(`${item.date}T00:00:00`, { day: 'numeric', month: 'long', year: 'numeric' })}
                  {item.yearly ? ' · cada año' : ''}
                </span>
              </div>
              <span className="date-item__when">{item.next ? countdown(item.next.toISOString()) : 'pasada'}</span>
              <button type="button" className="icon-btn" onClick={() => remove(item)} aria-label={`Borrar ${item.title}`}>
                ✕
              </button>
            </li>
          ))}
        </ul>
      </section>
    </div>
  );
}
