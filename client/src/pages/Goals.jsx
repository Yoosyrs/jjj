import React, { useEffect, useState } from 'react';
import { api } from '../api.js';
import { useApp } from '../context.js';

const EMOJIS = ['🎯', '✈️', '🏠', '💍', '🎓', '🏖️', '🐶', '🎸', '🌍', '💪'];

export default function Goals() {
  const { me, partner, goTo } = useApp();
  const [goals, setGoals] = useState([]);
  const [title, setTitle] = useState('');
  const [emoji, setEmoji] = useState('🎯');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    let alive = true;
    (async () => {
      try {
        const { goals: list } = await api('/goals');
        if (alive) setGoals(list);
      } catch (err) {
        if (alive) setError(err.message);
      } finally {
        if (alive) setLoading(false);
      }
    })();
    return () => {
      alive = false;
    };
  }, []);

  async function addGoal(event) {
    event.preventDefault();
    if (title.trim().length < 2 || busy) return;
    setBusy(true);
    setError('');
    try {
      const { goal } = await api('/goals', { method: 'POST', body: { title: title.trim(), emoji } });
      setGoals((list) => [...list, goal]);
      setTitle('');
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  }

  async function toggle(goal) {
    setGoals((list) => list.map((item) => (item.id === goal.id ? { ...item, done: !item.done } : item)));
    try {
      const { goal: saved } = await api(`/goals/${goal.id}`, { method: 'PATCH', body: { done: !goal.done } });
      setGoals((list) => list.map((item) => (item.id === saved.id ? saved : item)));
    } catch (err) {
      setError(err.message);
      setGoals((list) => list.map((item) => (item.id === goal.id ? { ...item, done: goal.done } : item)));
    }
  }

  async function remove(goal) {
    setGoals((list) => list.filter((item) => item.id !== goal.id));
    try {
      await api(`/goals/${goal.id}`, { method: 'DELETE' });
    } catch (err) {
      setError(err.message);
    }
  }

  const done = goals.filter((goal) => goal.done).length;
  const percent = goals.length ? Math.round((done / goals.length) * 100) : 0;

  return (
    <div className="stack">
      <section className="card card--glow">
        <div className="row row--between">
          <div>
            <p className="eyebrow">Juntos</p>
            <h2 className="h2">Nuestras metas</h2>
            <p className="muted small">Cosas que queréis conseguir, cerca o a kilómetros.</p>
          </div>
          <button type="button" className="btn btn--ghost btn--sm" onClick={() => goTo('more')}>
            ← Más
          </button>
        </div>
        <div className="progress" role="progressbar" aria-valuenow={percent} aria-valuemin={0} aria-valuemax={100}>
          <span className="progress__bar" style={{ width: `${percent}%` }} />
        </div>
        <p className="small muted">
          {goals.length === 0 ? 'Aún no hay metas: crea la primera ✨' : `${done} de ${goals.length} conseguidas · ${percent}%`}
        </p>
      </section>

      <form className="card" onSubmit={addGoal}>
        <h3 className="h3">Nueva meta</h3>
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
        <div className="row" style={{ marginTop: 10 }}>
          <input
            className="input"
            value={title}
            maxLength={140}
            onChange={(event) => setTitle(event.target.value)}
            placeholder="Ahorrar para un viaje juntos…"
            aria-label="Título de la meta"
          />
          <button type="submit" className="btn btn--primary" disabled={busy || title.trim().length < 2}>
            Añadir
          </button>
        </div>
      </form>

      {error ? <p className="note note--error">{error}</p> : null}

      <section className="card">
        <h3 className="h3">La lista</h3>
        {loading ? <p className="muted small">Cargando…</p> : null}
        {!loading && goals.length === 0 ? <p className="muted small">Vacío por ahora. ¿Qué os apetece lograr?</p> : null}
        <ul className="goal-list">
          {goals.map((goal) => (
            <li key={goal.id} className={`goal ${goal.done ? 'goal--done' : ''}`}>
              <button type="button" className="goal__check" onClick={() => toggle(goal)} aria-pressed={goal.done}>
                {goal.done ? '✅' : '⬜'}
              </button>
              <span className="goal__emoji" aria-hidden="true">
                {goal.emoji}
              </span>
              <span className="goal__text">
                {goal.title}
                <span className="goal__by">
                  {goal.by === me?.id ? 'la propusiste tú' : `la propuso ${partner?.name || 'tu pareja'}`}
                </span>
              </span>
              <button type="button" className="icon-btn" onClick={() => remove(goal)} aria-label="Borrar meta">
                ✕
              </button>
            </li>
          ))}
        </ul>
      </section>
    </div>
  );
}
