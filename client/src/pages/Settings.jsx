import React, { useMemo, useState } from 'react';
import { api } from '../api.js';
import { useApp } from '../context.js';
import { formatCode } from '../crypto.js';
import { CITIES, cityLabel } from '../cities.js';
import { formatDate } from '../utils.js';

function findCity(value) {
  const needle = String(value || '').trim().toLowerCase();
  if (!needle) return null;
  return (
    CITIES.find((city) => `${city.name}, ${city.country}`.toLowerCase() === needle) ||
    CITIES.find((city) => city.name.toLowerCase() === needle) ||
    null
  );
}

function toLocalInput(iso) {
  if (!iso) return '';
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return '';
  const pad = (n) => String(n).padStart(2, '0');
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}T${pad(
    date.getHours(),
  )}:${pad(date.getMinutes())}`;
}

export default function Settings({ onGoTo }) {
  const { me, partner, pair, code, setState, logout } = useApp();
  const [profile, setProfile] = useState({
    name: me.name,
    city: me.city ? `${me.city.name}, ${me.city.country || ''}`.replace(/, $/, '') : '',
  });
  const [dates, setDates] = useState({
    anniversary: pair.anniversary ? pair.anniversary.slice(0, 10) : '',
    nextMeetAt: toLocalInput(pair.nextMeetAt),
  });
  const [message, setMessage] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [confirmUnlink, setConfirmUnlink] = useState(false);
  const [copied, setCopied] = useState(false);

  const cityOptions = useMemo(() => CITIES.map((city) => `${city.name}, ${city.country}`), []);

  async function saveProfile(event) {
    event.preventDefault();
    setBusy(true);
    setError('');
    setMessage('');
    try {
      const body = { name: profile.name };
      if (profile.city.trim()) {
        const city = findCity(profile.city);
        if (!city) {
          setError('Esa ciudad no está en la lista. Empieza a escribir y elige una sugerencia.');
          setBusy(false);
          return;
        }
        body.city = city;
      } else {
        body.city = null;
      }
      const next = await api('/me', { method: 'PATCH', body });
      setState(next);
      setMessage('Perfil actualizado.');
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  }

  async function saveDates(event) {
    event.preventDefault();
    setBusy(true);
    setError('');
    setMessage('');
    try {
      const body = {};
      if (dates.anniversary) body.anniversary = new Date(`${dates.anniversary}T12:00:00`).toISOString();
      else body.anniversary = null;
      if (dates.nextMeetAt) body.nextMeetAt = new Date(dates.nextMeetAt).toISOString();
      else body.nextMeetAt = null;
      const next = await api('/pair', { method: 'PATCH', body });
      setState(next);
      setMessage('Fechas guardadas.');
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  }

  async function copyCode() {
    try {
      await navigator.clipboard.writeText(formatCode(code));
      setCopied(true);
      setTimeout(() => setCopied(false), 2400);
    } catch {
      setError('No se pudo copiar. Mantén pulsado el código para copiarlo a mano.');
    }
  }

  async function unlink() {
    setBusy(true);
    setError('');
    try {
      const next = await api('/pair/unlink', { method: 'POST' });
      setState(next);
      onGoTo('home');
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
      setConfirmUnlink(false);
    }
  }

  async function signOut() {
    await logout();
  }

  return (
    <div className="stack">
      <div className="hello">
        <p className="eyebrow">Lo vuestro</p>
        <h1>Ajustes</h1>
        <p className="muted small">Tu perfil, vuestras fechas y la llave de vuestro cifrado.</p>
      </div>

      <form className="card stack" onSubmit={saveProfile}>
        <p className="card__title">Tu perfil</p>
        <label className="field">
          <span>Nombre</span>
          <input
            className="input"
            value={profile.name}
            onChange={(event) => setProfile((prev) => ({ ...prev, name: event.target.value }))}
            maxLength={40}
            required
          />
        </label>
        <label className="field">
          <span>Tu ciudad</span>
          <input
            className="input"
            list="city-options"
            value={profile.city}
            onChange={(event) => setProfile((prev) => ({ ...prev, city: event.target.value }))}
            placeholder="Escribe y elige una ciudad"
          />
          <datalist id="city-options">
            {cityOptions.map((option) => (
              <option key={option} value={option} />
            ))}
          </datalist>
        </label>
        <button className="btn btn--primary btn--sm" type="submit" disabled={busy}>
          Guardar perfil
        </button>
      </form>

      {pair ? (
        <form className="card stack" onSubmit={saveDates}>
          <p className="card__title">Vuestras fechas</p>
          <label className="field">
            <span>Juntos desde</span>
            <input
              className="input"
              type="date"
              value={dates.anniversary}
              onChange={(event) => setDates((prev) => ({ ...prev, anniversary: event.target.value }))}
            />
          </label>
          <label className="field">
            <span>Próximo reencuentro</span>
            <input
              className="input"
              type="datetime-local"
              value={dates.nextMeetAt}
              onChange={(event) => setDates((prev) => ({ ...prev, nextMeetAt: event.target.value }))}
            />
          </label>
          <button className="btn btn--primary btn--sm" type="submit" disabled={busy}>
            Guardar fechas
          </button>
          {pair.anniversary ? (
            <p className="tiny muted">Contando desde el {formatDate(pair.anniversary)}.</p>
          ) : null}
        </form>
      ) : null}

      {code ? (
        <section className="card">
          <p className="card__title">Vuestro código secreto</p>
          <p className="small muted">
            Es la llave que cifra los mensajes y los recuerdos. Solo existe en vuestros dispositivos: no se guarda
            en el servidor. Necesitas este código para abrir el espacio en un móvil nuevo.
          </p>
          <div className="code-box" style={{ marginTop: 12 }}>
            <span className="code-value">{formatCode(code)}</span>
            <button type="button" className="btn btn--primary btn--sm" onClick={copyCode}>
              {copied ? '¡Copiado!' : 'Copiar'}
            </button>
          </div>
          <p className="tiny muted" style={{ marginTop: 10 }}>
            Guárdalo en un lugar seguro y no lo compartas con nadie más que con tu pareja.
          </p>
        </section>
      ) : null}

      <section className="card">
        <p className="card__title">Cómo protegemos lo vuestro</p>
        <div className="feature-list">
          <div className="feature">
            <span aria-hidden="true">🔐</span>
            <span>Cada mensaje se cifra con AES-256-GCM en tu navegador antes de enviarse.</span>
          </div>
          <div className="feature">
            <span aria-hidden="true">🧂</span>
            <span>La clave se deriva de vuestro código con PBKDF2 (250 000 iteraciones) y una sal única.</span>
          </div>
          <div className="feature">
            <span aria-hidden="true">🙈</span>
            <span>El servidor solo guarda texto cifrado y el hash del código: no puede leer nada.</span>
          </div>
          <div className="feature">
            <span aria-hidden="true">💞</span>
            <span>Sin etiquetas: la app funciona igual para cualquier pareja que se elige.</span>
          </div>
        </div>
      </section>

      {message ? <div className="pill pill--ok">{message}</div> : null}
      {error ? <div className="alert">{error}</div> : null}

      <section className="card">
        <p className="card__title">Cuenta</p>
        <div className="stack stack--sm">
          <button type="button" className="btn btn--ghost btn--block" onClick={signOut}>
            Cerrar sesión
          </button>
          {pair ? (
            confirmUnlink ? (
              <div className="stack stack--sm">
                <div className="alert alert--danger">
                  Se borrarán los mensajes y recuerdos compartidos de este espacio. Esta acción no se puede
                  deshacer.
                </div>
                <button type="button" className="btn btn--danger btn--block" onClick={unlink} disabled={busy}>
                  Sí, desvincular y borrar
                </button>
                <button type="button" className="btn btn--ghost btn--block" onClick={() => setConfirmUnlink(false)}>
                  Cancelar
                </button>
              </div>
            ) : (
              <button type="button" className="btn btn--danger btn--block" onClick={() => setConfirmUnlink(true)}>
                Desvincular de {partner?.name || 'mi pareja'}
              </button>
            )
          ) : null}
        </div>
      </section>
    </div>
  );
}
