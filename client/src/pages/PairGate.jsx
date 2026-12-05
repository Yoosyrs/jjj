import React, { useState } from 'react';
import { api } from '../api.js';
import { generateCode, normalizeCode, sha256Hex, CODE_LENGTH } from '../crypto.js';
import { extractCode, formatCode } from '../share.js';
import Help from './Help.jsx';

export default function PairGate({ onReady, onSignOut, inviteCode = '' }) {
  const invited = extractCode(inviteCode);
  const [mode, setMode] = useState(invited ? 'join' : 'choose');
  const [value, setValue] = useState(invited ? formatCode(invited) : '');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [showHelp, setShowHelp] = useState(false);

  async function createPair() {
    if (busy) return;
    setBusy(true);
    setError('');
    try {
      const generated = generateCode();
      const codeHash = await sha256Hex(normalizeCode(generated));
      const next = await api('/pair/create', { method: 'POST', body: { codeHash } });
      await onReady(next, generated);
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  }

  async function joinPair(event) {
    event.preventDefault();
    if (busy) return;
    const normalized = extractCode(value);
    if (normalized.length !== CODE_LENGTH) {
      setError('El código tiene 25 caracteres (5 grupos). Revísalo e inténtalo otra vez.');
      return;
    }
    setBusy(true);
    setError('');
    try {
      const next = await api('/pair/join', { method: 'POST', body: { codeHash: await sha256Hex(normalized) } });
      await onReady(next, normalized);
    } catch (err) {
      if (err.status === 401) {
        setError('Tu sesión ha caducado. Pulsa «Cerrar sesión», entra con tu correo y vuelve a intentarlo.');
        return;
      }
      setError(err.message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <>
      {showHelp ? (
        <Help onBack={() => setShowHelp(false)} onSignOut={onSignOut} inviteCode={invited} />
      ) : (
        <>
      <div className="auth-hero">
        <div className="auth-hero__mark">💌</div>
        <h1>Vuestro espacio</h1>
        <p className="muted small">Une tu cuenta con la de tu pareja usando un código secreto.</p>
      </div>

      {mode === 'choose' ? (
        <div className="stack">
          <div className="card">
            <p className="card__title">Empezar de cero</p>
            <p className="small muted" style={{ marginBottom: 14 }}>
              Creamos el espacio y te damos un código para que tu pareja se una. Ese código es también la llave
              de vuestro cifrado: guárdalo en un lugar seguro.
            </p>
            <button className="btn btn--primary btn--block" type="button" onClick={createPair} disabled={busy}>
              {busy ? 'Creando…' : 'Crear nuestro espacio'}
            </button>
          </div>

          <div className="card">
            <p className="card__title">Ya tengo un código</p>
            <p className="small muted" style={{ marginBottom: 14 }}>
              Si tu pareja ya creó el espacio, introduce el código que te envió.
            </p>
            <button className="btn btn--ghost btn--block" type="button" onClick={() => setMode('join')}>
              Unirme con un código
            </button>
            <p className="tiny muted" style={{ marginTop: 10 }}>
              ¿Te ha mandado un <b>enlace de invitación</b>? Pégalo tal cual en la siguiente pantalla: lo reconocemos
              solo y rellenamos el código por ti.
            </p>
          </div>

          <div className="secure-note">
            <span aria-hidden="true">🔐</span>
            <span>
              <b>Privacidad real.</b> Tu código nunca viaja al servidor: solo se envía un hash para poder
              emparejaros, y los mensajes se cifran en tu teléfono.
            </span>
          </div>

          <p className="center small muted">
            <button type="button" className="link-btn" onClick={onSignOut}>
              Cerrar sesión
            </button>
          </p>
          <p className="center small muted">
            <button type="button" className="link-btn" onClick={() => setShowHelp(true)}>
              ❓ No tengo el código / no me acuerdo
            </button>
          </p>
        </div>
      ) : (
        <div className="stack">
          {invited ? (
            <div className="invite-banner">
              <span aria-hidden="true">💞</span>
              <span>
                <b>Te han invitado a su espacio.</b> Tu código ya está puesto: pulsa «Unirme a mi pareja» y listo.
              </span>
            </div>
          ) : null}
          <form className="card stack" onSubmit={joinPair}>
            <p className="card__title">Código de pareja</p>
            <input
              className="input input--code"
              value={value}
              onChange={(event) => {
                const raw = event.target.value;
                const fromLink = /^https?:/i.test(raw.trim()) ? extractCode(raw) : '';
                setValue(fromLink ? formatCode(fromLink) : raw);
                setError('');
              }}
              placeholder="Código o enlace de invitación"
              autoCapitalize="characters"
              autoCorrect="off"
              spellCheck={false}
              aria-label="Código de pareja"
            />
            {error ? <div className="alert">{error}</div> : null}
            <button className="btn btn--primary btn--block" type="submit" disabled={busy}>
              {busy ? 'Uniendo…' : 'Unirme a mi pareja'}
            </button>
            <button className="btn btn--ghost btn--block" type="button" onClick={() => setMode('choose')}>
              Volver
            </button>
            <button className="link-btn center" type="button" onClick={() => setShowHelp(true)}>
              ❓ No tengo el código / no me acuerdo
            </button>
          </form>
        </div>
      )}
        </>
      )}
    </>
  );
}
