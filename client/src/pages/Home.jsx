import React, { useEffect, useState } from 'react';
import { api } from '../api.js';
import { useApp } from '../context.js';
import { decryptText, encryptText, formatCode } from '../crypto.js';
import { cityLabel, distanceKm, hourOffset } from '../cities.js';
import { countdown, daysSince, formatDate, formatTime } from '../utils.js';
import JoinPartner from './JoinPartner.jsx';

const MOODS = [
  { emoji: '🥰', label: 'Enamorado/a' },
  { emoji: '😍', label: 'Muy feliz' },
  { emoji: '🙂', label: 'Tranquilo/a' },
  { emoji: '🥺', label: 'Te extraño' },
  { emoji: '😔', label: 'Con la distancia' },
  { emoji: '😴', label: 'Cansado/a' },
  { emoji: '🤒', label: 'Pachucho/a' },
  { emoji: '😤', label: 'Molesto/a' },
];

function greeting() {
  const hour = new Date().getHours();
  if (hour < 6) return 'Buenas noches';
  if (hour < 13) return 'Buenos días';
  if (hour < 20) return 'Buenas tardes';
  return 'Buenas noches';
}

export default function Home({ onGoTo }) {
  const { me, partner, pair, question, cryptoKey, code, setState } = useApp();
  const [myAnswer, setMyAnswer] = useState(null);
  const [partnerAnswer, setPartnerAnswer] = useState(null);
  const [draft, setDraft] = useState('');
  const [busy, setBusy] = useState(false);
  const [copied, setCopied] = useState(false);
  const [error, setError] = useState('');
  const [showJoin, setShowJoin] = useState(false);
  const [now, setNow] = useState(() => Date.now());

  const together = pair.anniversary || pair.createdAt;
  const days = daysSince(together);
  const next = countdown(pair.nextMeetAt);
  const km = distanceKm(me.city, partner?.city);
  const offset = hourOffset(me.city?.tz, partner?.city?.tz);
  const firstName = me.name.split(' ')[0];

  // Reloj vivo: la hora de tu pareja y la cuenta atrás se actualizan solas.
  useEffect(() => {
    const timer = setInterval(() => setNow(Date.now()), 30000);
    return () => clearInterval(timer);
  }, []);

  useEffect(() => {
    let alive = true;
    (async () => {
      const answers = question?.answers || [];
      const mineEntry = answers.find((a) => a && a.userId === me.id);
      const theirEntry = answers.find((a) => a && a.userId !== me.id);
      const mineText = mineEntry ? await decryptText(cryptoKey, mineEntry.iv, mineEntry.ct) : null;
      const theirText = theirEntry ? await decryptText(cryptoKey, theirEntry.iv, theirEntry.ct) : null;
      if (alive) {
        setMyAnswer(mineText);
        setPartnerAnswer(theirText);
      }
    })();
    return () => {
      alive = false;
    };
  }, [question, cryptoKey, me.id]);

  async function pickMood(mood) {
    try {
      const nextState = await api('/me', { method: 'PATCH', body: { mood } });
      setState(nextState);
    } catch (err) {
      setError(err.message);
    }
  }

  async function answerQuestion(event) {
    event.preventDefault();
    const text = draft.trim();
    if (!text || busy) return;
    setBusy(true);
    setError('');
    try {
      const { iv, ct } = await encryptText(cryptoKey, text);
      const nextState = await api('/daily/answer', { method: 'POST', body: { iv, ct } });
      setState(nextState);
      setDraft('');
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  }

  async function copyCode() {
    if (!code) return;
    try {
      await navigator.clipboard.writeText(formatCode(code));
      setCopied(true);
      setTimeout(() => setCopied(false), 2400);
    } catch {
      setError('No se pudo copiar automáticamente. Mantén pulsado el código para copiarlo.');
    }
  }

  const partnerTime = partner?.city
    ? new Date(now).toLocaleTimeString('es', {
        timeZone: partner.city.tz || undefined,
        hour: '2-digit',
        minute: '2-digit',
      })
    : null;

  return (
    <div className="stack">
      <div className="hello">
        <p className="eyebrow">
          {new Date(now).toLocaleDateString('es', { weekday: 'long', day: 'numeric', month: 'long' })}
        </p>
        <h1>
          {greeting()}, {firstName} <span className="wave">💗</span>
        </h1>
        <p className="muted small">
          {partner
            ? `${partner.name} está aquí contigo${partner.mood ? ` · ${partner.mood.emoji} ${partner.mood.label}` : ''}`
            : 'Tu espacio está listo. Solo falta tu pareja.'}
        </p>
      </div>

      <section className="card card--hero">
        <div className="hero-glow" aria-hidden="true" />
        <div className="row" style={{ justifyContent: 'space-between', alignItems: 'flex-start' }}>
          <p className="card__title" style={{ marginBottom: 0 }}>
            Juntos desde {formatDate(together)}
          </p>
          <span className="heartbeat" aria-hidden="true">
            💞
          </span>
        </div>

        <div className="counter">
          <span className="counter__num">{days}</span>
          <span className="counter__label">
            {days === 1 ? 'día' : 'días'}
            <br />
            de vosotros
          </span>
        </div>

        <div className="divider" style={{ margin: '16px 0 14px' }} />

        {pair.nextMeetAt ? (
          next?.past ? (
            <p className="small muted">
              La fecha del reencuentro ya pasó.{' '}
              <button type="button" className="link-btn" onClick={() => onGoTo('settings')}>
                Poner la siguiente
              </button>
            </p>
          ) : (
            <div className="row" style={{ gap: 20 }}>
              <div className="stat stat--live">
                <span className="stat__value">{next.days}</span>
                <span className="stat__label">días</span>
              </div>
              <div className="stat stat--live">
                <span className="stat__value">{next.hours}</span>
                <span className="stat__label">horas</span>
              </div>
              <div className="stat stat--live">
                <span className="stat__value">{next.minutes}</span>
                <span className="stat__label">min</span>
              </div>
              <span className="small muted" style={{ marginLeft: 'auto', textAlign: 'right' }}>
                para
                <br />
                abrazaros
              </span>
            </div>
          )
        ) : (
          <button type="button" className="btn btn--ghost btn--sm" onClick={() => onGoTo('settings')}>
            🗓️ Añadir fecha del próximo encuentro
          </button>
        )}
      </section>

      {pair.pendingInvite ? (
        <section className="card card--invite">
          <p className="card__title">Falta tu pareja</p>
          <p className="small muted">
            Comparte este código secreto con la persona que quieres. Cuando lo introduzca, estaréis conectados y
            podréis cifrar juntos.
          </p>
          <div className="code-box" style={{ marginTop: 12 }}>
            <span className="code-value">{formatCode(code)}</span>
            <button type="button" className="btn btn--primary btn--sm" onClick={copyCode}>
              {copied ? '¡Copiado!' : 'Copiar código'}
            </button>
          </div>
          <button
            type="button"
            className="btn btn--ghost btn--block"
            style={{ marginTop: 12 }}
            onClick={() => setShowJoin((open) => !open)}
          >
            {showJoin ? 'Ocultar' : '🔑 Tengo el código de mi pareja'}
          </button>
          {showJoin ? (
            <div style={{ marginTop: 12 }}>
              <JoinPartner />
            </div>
          ) : null}
        </section>
      ) : null}

      <section className="card">
        <p className="card__title">La distancia de hoy</p>
        {km === null ? (
          <div className="stack stack--sm">
            <p className="small muted">Elegid vuestra ciudad para ver los kilómetros y la diferencia de hora.</p>
            <button type="button" className="btn btn--ghost btn--sm" onClick={() => onGoTo('settings')}>
              Elegir mi ciudad
            </button>
          </div>
        ) : (
          <>
            <div className="cities">
              <div>
                <div className="cities__name">{me.city.name}</div>
                <div className="tiny muted">tú</div>
              </div>
              <div className="cities__line">
                <span className="cities__plane" aria-hidden="true">
                  ✈️
                </span>
              </div>
              <div style={{ textAlign: 'right' }}>
                <div className="cities__name">{partner.city.name}</div>
                <div className="tiny muted">{partner.name}</div>
              </div>
            </div>
            <div className="row" style={{ marginTop: 16, gap: 20 }}>
              <div className="stat">
                <span className="stat__value">{km.toLocaleString('es')} km</span>
                <span className="stat__label">entre vosotros</span>
              </div>
              <div className="stat">
                <span className="stat__value">
                  {offset === null ? '—' : offset === 0 ? 'misma hora' : `${offset > 0 ? '+' : ''}${offset} h`}
                </span>
                <span className="stat__label">de diferencia</span>
              </div>
            </div>
            <p className="tiny muted" style={{ marginTop: 12 }}>
              {partner.city.name}: {cityLabel(partner.city)} · ahora son las{' '}
              <strong className="live-time">{partnerTime}</strong>
            </p>
          </>
        )}
      </section>

      <section className="card">
        <p className="card__title">Cómo estamos hoy</p>
        <div className="row" style={{ gap: 10, marginBottom: 14, flexWrap: 'wrap' }}>
          <span className="pill pill--rose">
            {me.mood ? `${me.mood.emoji} ${me.mood.label}` : 'Sin estado'}
            <span className="tiny muted"> · tú</span>
          </span>
          <span className="pill">
            {partner?.mood ? `${partner.mood.emoji} ${partner.mood.label}` : 'Sin estado'}
            <span className="tiny muted"> · {partner ? partner.name : 'pareja'}</span>
          </span>
        </div>
        <div className="moods">
          {MOODS.map((mood) => (
            <button
              key={mood.emoji}
              type="button"
              className={`mood ${me.mood?.emoji === mood.emoji ? 'mood--active' : ''}`}
              onClick={() => pickMood(mood)}
            >
              <span className="mood__emoji" aria-hidden="true">
                {mood.emoji}
              </span>
              {mood.label}
            </button>
          ))}
        </div>
        {error ? (
          <div className="alert" style={{ marginTop: 12 }}>
            {error}
          </div>
        ) : null}
      </section>

      {question ? (
        <section className="card">
          <p className="card__title">Pregunta del día</p>
          <h2 style={{ marginBottom: 12 }}>{question.text}</h2>

          {partnerAnswer ? (
            <div className="answer" style={{ marginBottom: 10 }}>
              <div className="answer__head">
                <span className="avatar avatar--sm">{partner?.name?.[0]?.toUpperCase() || '?'}</span>
                {partner?.name || 'Tu pareja'}
              </div>
              <p className="small">{partnerAnswer}</p>
            </div>
          ) : null}

          {myAnswer ? (
            <div className="answer answer--mine">
              <div className="answer__head">
                <span className="avatar avatar--sm">{me.name[0]?.toUpperCase()}</span>
                Tú
              </div>
              <p className="small">{myAnswer}</p>
            </div>
          ) : (
            <form className="stack stack--sm" onSubmit={answerQuestion}>
              <textarea
                className="textarea"
                value={draft}
                onChange={(event) => setDraft(event.target.value)}
                placeholder="Escribe tu respuesta… solo la verá tu pareja"
                maxLength={1200}
              />
              <button className="btn btn--primary btn--sm" type="submit" disabled={busy || !draft.trim()}>
                {busy ? 'Guardando…' : 'Guardar respuesta cifrada'}
              </button>
            </form>
          )}

          {myAnswer && !partnerAnswer && partner ? (
            <p className="tiny muted" style={{ marginTop: 10 }}>
              {partner.name} verá tu respuesta cuando escriba la suya. Así nadie copia.
            </p>
          ) : null}
          {!partner ? (
            <p className="tiny muted" style={{ marginTop: 10 }}>
              Cuando tu pareja se una, veréis la misma pregunta cada día.
            </p>
          ) : null}
        </section>
      ) : null}

      <div className="grid-2">
        <button type="button" className="btn btn--ghost" onClick={() => onGoTo('chat')}>
          💬 Escribir
        </button>
        <button type="button" className="btn btn--ghost" onClick={() => onGoTo('memories')}>
          📸 Recuerdos
        </button>
      </div>

      <p className="tiny muted center" style={{ marginTop: 4 }}>
        Última conexión de {partner?.name || 'tu pareja'}:{' '}
        {partner?.lastSeenAt ? formatTime(partner.lastSeenAt) : '—'}
      </p>
    </div>
  );
}
