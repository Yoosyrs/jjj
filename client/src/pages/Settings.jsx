import React, { useEffect, useMemo, useRef, useState } from 'react';
import { api } from '../api.js';
import { useApp } from '../context.js';
import { formatCode } from '../crypto.js';
import { CITIES, cityLabel } from '../cities.js';
import { formatDate } from '../utils.js';
import { THEMES } from '../themes.js';
import { TONES, playTone } from '../sound.js';
import { ANIMS } from '../animations.js';
import { compressImage } from '../wallpaper.js';
import { shareInvite, copyInvite, whatsappInviteUrl, whatsappAskUrl, buildPairLink } from '../share.js';
import {
  pushSupported,
  pushStatus,
  enablePush,
  disablePush,
  sendTestPush,
  isIos,
  isStandalone,
} from '../push.js';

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
  const {
    me,
    partner,
    pair,
    code,
    setState,
    logout,
    theme,
    setTheme,
    wallpaper,
    setWallpaper,
    clearWallpaper,
    installAvailable,
    installApp,
  } = useApp();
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
  const [push, setPush] = useState({ supported: true, permission: 'default', subscribed: false });
  const [pushBusy, setPushBusy] = useState(false);
  const [pushNote, setPushNote] = useState('');
  const [installNote, setInstallNote] = useState('');
  const [sound, setSound] = useState(me.sound || 'campanilla');
  const [anim, setAnim] = useState(me.anim || 'suave');
  const [codeNote, setCodeNote] = useState('');
  const [codeBusy, setCodeBusy] = useState(false);
  const [linkNote, setLinkNote] = useState('');
  const fileInput = useRef(null);

  const cityOptions = useMemo(() => CITIES.map((city) => `${city.name}, ${city.country}`), []);

  useEffect(() => {
    let alive = true;
    (async () => {
      const status = await pushStatus();
      if (alive) setPush(status);
    })();
    return () => {
      alive = false;
    };
  }, []);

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

  async function togglePush() {
    setPushBusy(true);
    setPushNote('');
    setError('');
    try {
      if (push.subscribed) {
        await disablePush();
        setPushNote('Notificaciones desactivadas en este dispositivo.');
      } else {
        await enablePush();
        setPushNote('Notificaciones activadas. Te avisaremos cuando te escriba.');
      }
      setPush(await pushStatus());
    } catch (err) {
      setError(err.message);
    } finally {
      setPushBusy(false);
    }
  }

  async function testPush() {
    setPushBusy(true);
    setError('');
    setPushNote('');
    try {
      const result = await sendTestPush();
      setPushNote(
        result.sent > 0
          ? 'Prueba enviada: debería aparecer en unos segundos.'
          : 'No hay dispositivos suscritos. Activa primero las notificaciones.',
      );
    } catch (err) {
      setError(err.message);
    } finally {
      setPushBusy(false);
    }
  }

  async function pickSound(next) {
    setSound(next);
    playTone(next);
    try {
      const updated = await api('/me', { method: 'PATCH', body: { sound: next } });
      setState(updated);
    } catch (err) {
      setError(err.message);
    }
  }

  async function pickAnim(next) {
    setAnim(next);
    try {
      const updated = await api('/me', { method: 'PATCH', body: { anim: next } });
      setState(updated);
    } catch (err) {
      setError(err.message);
    }
  }

  async function requestCode() {
    setError('');
    setCodeNote('');
    const partnerName = partner?.name || '';
    if (!partner) {
      setCodeNote('Aún no estáis vinculados: te abrimos WhatsApp para que le pidas el enlace o el código.');
      window.open(whatsappAskUrl(''), '_blank', 'noopener');
      return;
    }
    setCodeBusy(true);
    try {
      const result = await api('/pair/request-code', { method: 'POST' });
      if (result.sent > 0) {
        setCodeNote(`Le hemos avisado a ${result.partnerName}. En cuanto lo vea, te lo manda.`);
      } else {
        setCodeNote(`Aviso enviado a ${result.partnerName} dentro de la app. Si no lo ve, te abrimos WhatsApp.`);
        window.open(whatsappAskUrl(result.partnerName), '_blank', 'noopener');
      }
    } catch (err) {
      setCodeNote(`No pudimos avisar por la app. Te abrimos WhatsApp para pedírselo a ${partnerName || 'tu pareja'}.`);
      window.open(whatsappAskUrl(partnerName), '_blank', 'noopener');
    } finally {
      setCodeBusy(false);
    }
  }

  async function shareLink() {
    if (!code) return;
    setLinkNote('');
    const result = await shareInvite(code);
    if (result === 'copied') setLinkNote('Enlace copiado. Pégalo donde habléis con tu pareja. 💞');
    else if (result === 'shared') setLinkNote('Enlace compartido. 💞');
    else if (result === 'failed') setLinkNote('No se pudo compartir. Copia el enlace de abajo a mano.');
  }

  async function copyLink() {
    if (!code) return;
    const result = await copyInvite(code);
    setLinkNote(result === 'copied' ? 'Enlace copiado. 💞' : 'Copia el enlace de abajo a mano.');
  }

  async function pickWallpaper(event) {
    const file = event.target.files?.[0];
    if (!file) return;
    setError('');
    setMessage('');
    try {
      const dataUrl = await compressImage(file);
      if (!setWallpaper(dataUrl)) {
        setError('La imagen es demasiado grande para guardarla en este dispositivo. Prueba con otra.');
        return;
      }
      setMessage('Fondo actualizado.');
    } catch (err) {
      setError(err.message);
    } finally {
      if (fileInput.current) fileInput.current.value = '';
    }
  }

  async function requestInstall() {
    if (installAvailable) {
      const accepted = await installApp();
      setInstallNote(accepted ? 'Instalando…' : 'Puedes instalarla más tarde desde el menú del navegador.');
      return;
    }
    setInstallNote(
      isIos()
        ? 'En iPhone: toca Compartir y luego «Añadir a pantalla de inicio».'
        : 'Abre el menú del navegador (⋮) y elige «Instalar aplicación» o «Añadir a pantalla de inicio».',
    );
  }

  async function unlink() {
    setBusy(true);
    setError('');
    try {
      const next = await api('/pair/unlink', { method: 'POST' });
      setState(next);
      onGoTo?.('home');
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
        <p className="muted small">Vuestro estilo, vuestros avisos y la llave de vuestro cifrado.</p>
      </div>

      <section className="card">
        <p className="card__title">Apariencia</p>
        <p className="tiny muted">Elige el ambiente de vuestro espacio.</p>
        <div className="themes" role="radiogroup" aria-label="Temas">
          {THEMES.map((item) => (
            <button
              key={item.id}
              type="button"
              role="radio"
              aria-checked={theme === item.id}
              className={`theme ${theme === item.id ? 'theme--active' : ''}`}
              onClick={() => setTheme(item.id)}
            >
              <span
                className="theme__swatch"
                style={{
                  background: `linear-gradient(140deg, ${item.vars['--accent']}, ${item.vars['--accent-2']})`,
                }}
                aria-hidden="true"
              >
                {item.emoji}
              </span>
              <span className="theme__name">{item.name}</span>
            </button>
          ))}
        </div>

        <div className="divider" style={{ margin: '16px 0' }} />

        <p className="tiny muted">
          Fondo de pantalla: usa una foto vuestra. Se guarda solo en este dispositivo, no en el servidor.
        </p>
        <div className="row" style={{ gap: 10, marginTop: 10 }}>
          <button
            type="button"
            className="btn btn--ghost btn--sm"
            onClick={() => fileInput.current?.click()}
          >
            🖼️ {wallpaper ? 'Cambiar fondo' : 'Elegir foto'}
          </button>
          {wallpaper ? (
            <button type="button" className="btn btn--ghost btn--sm" onClick={clearWallpaper}>
              Quitar fondo
            </button>
          ) : null}
          <input
            ref={fileInput}
            type="file"
            accept="image/*"
            className="sr-only"
            onChange={pickWallpaper}
            aria-label="Subir foto de fondo"
          />
        </div>
        {wallpaper ? <div className="wallpaper-preview" style={{ backgroundImage: `url(${wallpaper})` }} /> : null}
      </section>

      <section className="card">
        <p className="card__title">Tonos y animaciones</p>
        <p className="tiny muted">Toca un tono para escucharlo. Se usa cuando llega un mensaje con la app abierta.</p>
        <div className="sound-grid" role="radiogroup" aria-label="Tono de aviso">
          {TONES.map((tone) => (
            <button
              key={tone.id}
              type="button"
              role="radio"
              aria-checked={sound === tone.id}
              className={`sound ${sound === tone.id ? 'sound--active' : ''}`}
              onClick={() => pickSound(tone.id)}
            >
              <span className="sound__emoji" aria-hidden="true">
                {tone.emoji}
              </span>
              <span className="sound__name">{tone.name}</span>
              <span className="sound__play" aria-hidden="true">
                ▶
              </span>
            </button>
          ))}
        </div>

        <div className="divider" style={{ margin: '16px 0' }} />

        <p className="tiny muted">Animaciones de los mensajes. Elige el estilo que más os guste.</p>
        <div className="anim-grid" role="radiogroup" aria-label="Animaciones">
          {ANIMS.map((item) => (
            <button
              key={item.id}
              type="button"
              role="radio"
              aria-checked={anim === item.id}
              className={`anim-chip anim-chip--${item.id} ${anim === item.id ? 'anim-chip--active' : ''}`}
              onClick={() => pickAnim(item.id)}
            >
              <span aria-hidden="true">{item.emoji}</span>
              <span>{item.name}</span>
            </button>
          ))}
        </div>
      </section>

      <section className="card">
        <div className="row" style={{ justifyContent: 'space-between', alignItems: 'center' }}>
          <div>
            <p className="card__title" style={{ marginBottom: 2 }}>
              Notificaciones
            </p>
            <p className="tiny muted">Avisos cuando te escribe o guarda un recuerdo.</p>
          </div>
          <span className={`pill ${push.subscribed ? 'pill--ok' : ''}`}>
            {push.subscribed ? 'activas' : 'apagadas'}
          </span>
        </div>

        {!push.supported ? (
          <p className="tiny muted" style={{ marginTop: 12 }}>
            {isIos() && !isStandalone()
              ? 'En iPhone, añade EntreDos a la pantalla de inicio y ábrela desde ahí para poder activar los avisos.'
              : 'Este navegador no admite notificaciones push.'}
          </p>
        ) : (
          <>
            <div className="row" style={{ gap: 10, marginTop: 14, flexWrap: 'wrap' }}>
              <button
                type="button"
                className={`btn btn--sm ${push.subscribed ? 'btn--ghost' : 'btn--primary'}`}
                onClick={togglePush}
                disabled={pushBusy}
              >
                {pushBusy ? '…' : push.subscribed ? 'Desactivar avisos' : 'Activar avisos'}
              </button>
              {push.subscribed ? (
                <button type="button" className="btn btn--ghost btn--sm" onClick={testPush} disabled={pushBusy}>
                  Enviar prueba
                </button>
              ) : null}
            </div>
            {push.permission === 'denied' ? (
              <p className="tiny muted" style={{ marginTop: 10 }}>
                Has bloqueado los avisos para este sitio. Actívalos en los ajustes del navegador y vuelve a intentarlo.
              </p>
            ) : null}
            <p className="tiny muted" style={{ marginTop: 10 }}>
              Los avisos nunca muestran el contenido del mensaje: viaja cifrado y solo se lee dentro de la app.
            </p>
          </>
        )}
        {pushNote ? <div className="pill pill--ok" style={{ marginTop: 10 }}>{pushNote}</div> : null}
      </section>

      <section className="card">
        <p className="card__title">Instalar en el móvil</p>
        <p className="small muted">
          Añade EntreDos a tu pantalla de inicio para abrirla a pantalla completa, como cualquier app, y recibir
          avisos.
        </p>
        <button type="button" className="btn btn--primary btn--sm" style={{ marginTop: 12 }} onClick={requestInstall}>
          📲 Instalar EntreDos
        </button>
        {installNote ? <p className="tiny muted" style={{ marginTop: 10 }}>{installNote}</p> : null}
      </section>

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
        {me.city ? <p className="tiny muted">{cityLabel(me.city)}</p> : null}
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
          <div className="row" style={{ gap: 10, marginTop: 12, flexWrap: 'wrap' }}>
            <button
              type="button"
              className="btn btn--ghost btn--sm"
              onClick={() => onGoTo?.('help')}
            >
              ❓ Ayuda con el código
            </button>
            <button type="button" className="btn btn--ghost btn--sm" onClick={() => onGoTo?.('users')}>
              👥 Ver usuarios
            </button>
            <button type="button" className="btn btn--ghost btn--sm" onClick={requestCode} disabled={codeBusy}>
              {codeBusy ? '…' : '📨 Pedírselo a mi pareja'}
            </button>
          </div>
          {codeNote ? (
            <p className="tiny muted" style={{ marginTop: 10 }}>
              {codeNote}
            </p>
          ) : null}
          <p className="tiny muted" style={{ marginTop: 10 }}>
            Guárdalo en un lugar seguro y no lo compartas con nadie más que con tu pareja.
          </p>
        </section>
      ) : null}

      {code ? (
        <section className="card card--glow">
          <p className="card__title">Código y enlace para invitar</p>
          <p className="small muted">
            Lo más fácil: mándale el <b>enlace de invitación</b>. Al abrirlo, su móvil entra ya vinculado y con el
            código puesto, sin escribirlo a mano.
          </p>
          <div className="share-grid">
            <button type="button" className="btn btn--primary btn--sm" onClick={shareLink}>
              🔗 Compartir enlace
            </button>
            <button type="button" className="btn btn--ghost btn--sm" onClick={copyLink}>
              📋 Copiar enlace
            </button>
            <a
              className="btn btn--ghost btn--sm"
              href={whatsappInviteUrl(code)}
              target="_blank"
              rel="noopener noreferrer"
            >
              💬 Enviar por WhatsApp
            </a>
          </div>
          <p className="link-preview">{buildPairLink(code)}</p>
          {linkNote ? <p className="tiny muted">{linkNote}</p> : null}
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

      <p className="tiny muted center">EntreDos · hecho para cualquier pareja que se elige 💞</p>
    </div>
  );
}
