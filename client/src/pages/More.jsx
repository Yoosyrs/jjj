import React, { useEffect, useState } from 'react';
import { api } from '../api.js';
import { useApp } from '../context.js';
import { countdown, daysSince, formatDate, initials } from '../utils.js';

const TILES = [
  { id: 'call-audio', label: 'Llamar', emoji: '📞', hint: 'Voz, sin cámara', tone: 'rosa' },
  { id: 'call-video', label: 'Videollamada', emoji: '📹', hint: 'Veros a la cara', tone: 'lavanda' },
  { id: 'goals', label: 'Metas', emoji: '🎯', hint: 'Lo que queréis lograr', tone: 'dorado' },
  { id: 'diary', label: 'Diario', emoji: '📔', hint: 'Solo para ti', tone: 'bosque' },
  { id: 'photos', label: 'Fotos', emoji: '🖼️', hint: 'Vuestra galería', tone: 'oceano' },
  { id: 'anniversaries', label: 'Fechas', emoji: '🎉', hint: 'Aniversarios', tone: 'cereza' },
  { id: 'memories', label: 'Recuerdos', emoji: '📸', hint: 'Momentos guardados', tone: 'amanecer' },
  { id: 'users', label: 'Usuarios', emoji: '👥', hint: 'Quién está en la app', tone: 'lavanda' },
  { id: 'join', label: 'Unirme', emoji: '🔑', hint: 'Con el código de tu pareja', tone: 'cereza' },
  { id: 'settings', label: 'Ajustes', emoji: '⚙️', hint: 'Temas y avisos', tone: 'medianoche' },
];

function nextOccurrence(dateString, yearly) {
  const now = new Date();
  const start = new Date(`${dateString}T00:00:00`);
  if (Number.isNaN(start.getTime())) return null;
  if (!yearly) return start;
  const next = new Date(now.getFullYear(), start.getMonth(), start.getDate());
  if (next < new Date(now.getFullYear(), now.getMonth(), now.getDate())) {
    next.setFullYear(next.getFullYear() + 1);
  }
  return next;
}

export default function More({ onGoTo, onCall }) {
  const { me, partner, pair, question } = useApp();
  const [goals, setGoals] = useState([]);
  const [dates, setDates] = useState([]);
  const [photos, setPhotos] = useState(0);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let alive = true;
    (async () => {
      try {
        const [goalRes, dateRes, photoRes] = await Promise.all([
          api('/goals').catch(() => ({ goals: [] })),
          api('/anniversaries').catch(() => ({ anniversaries: [] })),
          api('/photos').catch(() => ({ photos: [] })),
        ]);
        if (!alive) return;
        setGoals(goalRes.goals || []);
        setDates(dateRes.anniversaries || []);
        setPhotos((photoRes.photos || []).length);
      } finally {
        if (alive) setLoading(false);
      }
    })();
    return () => {
      alive = false;
    };
  }, []);

  const doneGoals = goals.filter((goal) => goal.done).length;
  const upcoming = [...dates]
    .map((item) => ({ ...item, next: nextOccurrence(item.date, item.yearly) }))
    .filter((item) => item.next)
    .sort((a, b) => a.next - b.next)[0];

  const together = pair?.createdAt ? daysSince(pair.createdAt) : null;

  function handleTile(tile) {
    if (tile.id === 'call-audio') onCall?.({ video: false });
    else if (tile.id === 'call-video') onCall?.({ video: true });
    else onGoTo(tile.id);
  }

  return (
    <div className="stack">
      <section className="card card--glow">
        <div className="row row--between">
          <div>
            <p className="eyebrow">Todo lo vuestro</p>
            <h2 className="h2">Más</h2>
          </div>
          <div className="pair-badge" aria-hidden="true">
            <span>{initials(me?.name)}</span>
            <i>💞</i>
            <span>{initials(partner?.name)}</span>
          </div>
        </div>
        <button type="button" className="widget widget--question" onClick={() => onGoTo('home')}>
          <span className="widget__label">Pregunta del día</span>
          <span className="widget__value widget__value--sm">
            {question ? question.text || question.question || 'Responded juntos' : 'Responded hoy y comparad'}
          </span>
          {question ? null : (
            <span className="widget__hint">{partner ? 'Pendiente de responder' : 'Invita a tu pareja'}</span>
          )}
        </button>
      </section>

      <div className="widgets">
        <button type="button" className="widget widget--days" onClick={() => onGoTo('anniversaries')}>
          <span className="widget__label">Juntos desde</span>
          <span className="widget__value">{together === null ? '—' : together}</span>
          <span className="widget__hint">{together === null ? 'Añade vuestra fecha' : 'días de vosotros'}</span>
        </button>

        <button type="button" className="widget" onClick={() => onGoTo('anniversaries')}>
          <span className="widget__label">Próxima fecha</span>
          <span className="widget__value widget__value--sm">
            {upcoming ? `${upcoming.emoji} ${upcoming.title}` : 'Sin fechas aún'}
          </span>
          <span className="widget__hint">{upcoming ? countdown(upcoming.next.toISOString()) : 'Añade un aniversario'}</span>
        </button>

        <button type="button" className="widget" onClick={() => onGoTo('goals')}>
          <span className="widget__label">Metas</span>
          <span className="widget__value">{loading ? '—' : `${doneGoals}/${goals.length}`}</span>
          <span className="widget__hint">
            {goals.length ? `${Math.round((doneGoals / goals.length) * 100)}% conseguido` : 'Crea la primera'}
          </span>
        </button>

        <button type="button" className="widget" onClick={() => onGoTo('photos')}>
          <span className="widget__label">Fotos</span>
          <span className="widget__value">{loading ? '—' : photos}</span>
          <span className="widget__hint">cifradas en la galería</span>
        </button>
      </div>

      <section className="card">
        <h3 className="h3">Todo en un toque</h3>
        <div className="tiles">
          {TILES.map((tile) => (
            <button
              type="button"
              key={tile.id}
              className={`tile tile--${tile.tone}`}
              onClick={() => handleTile(tile)}
            >
              <span className="tile__emoji" aria-hidden="true">
                {tile.emoji}
              </span>
              <span className="tile__label">{tile.label}</span>
              <span className="tile__hint">{tile.hint}</span>
            </button>
          ))}
        </div>
      </section>

      {pair?.createdAt ? (
        <section className="card">
          <h3 className="h3">Vuestro espacio</h3>
          <ul className="facts">
            <li>
              <span>Desde</span>
              <strong>{formatDate(pair.createdAt, { day: 'numeric', month: 'long', year: 'numeric' })}</strong>
            </li>
            <li>
              <span>Metas cumplidas</span>
              <strong>{doneGoals}</strong>
            </li>
            <li>
              <span>Fechas guardadas</span>
              <strong>{dates.length}</strong>
            </li>
            <li>
              <span>Fotos compartidas</span>
              <strong>{photos}</strong>
            </li>
          </ul>
        </section>
      ) : null}
    </div>
  );
}
