import React, { useState } from 'react';
import { api } from '../api.js';
import { normalizeCode, sha256Hex, CODE_LENGTH } from '../crypto.js';
import Help from './Help.jsx';

export default function Unlock({ onUnlock, onSignOut, onStartFresh }) {
  const [value, setValue] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [showHelp, setShowHelp] = useState(false);

  async function submit(event) {
    event.preventDefault();
    if (busy) return;
    const normalized = normalizeCode(value);
    if (normalized.length !== CODE_LENGTH) {
      setError('El código tiene 25 caracteres en 5 grupos. Revísalo.');
      return;
    }
    setBusy(true);
    setError('');
    try {
      const { ok } = await api('/pair/verify', {
        method: 'POST',
        body: { codeHash: await sha256Hex(normalized) },
      });
      if (!ok) {
        setError('Ese código no abre este espacio. Pídeselo a tu pareja.');
        return;
      }
      await onUnlock(normalized);
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <>
      {showHelp ? (
        <Help onBack={() => setShowHelp(false)} onSignOut={onSignOut} />
      ) : (
        <>
      <div className="auth-hero">
        <div className="auth-hero__mark">🔐</div>
        <h1>Desbloquear</h1>
        <p className="muted small">
          Este dispositivo es nuevo. Introduce el código de pareja para descifrar vuestros mensajes y recuerdos.
        </p>
      </div>

      <form className="card stack" onSubmit={submit}>
        <label className="field">
          <span>Código de pareja</span>
          <input
            className="input input--code"
            value={value}
            onChange={(event) => setValue(event.target.value)}
            placeholder="XXXXX-XXXXX-XXXXX-XXXXX-XXXXX-"
            autoCapitalize="characters"
            autoCorrect="off"
            spellCheck={false}
            required
          />
        </label>
        {error ? <div className="alert">{error}</div> : null}
        <button className="btn btn--primary btn--block" type="submit" disabled={busy}>
          {busy ? 'Comprobando…' : 'Desbloquear mi espacio'}
        </button>
        <div className="secure-note">
          <span aria-hidden="true">🗝️</span>
          <span>
            <b>Tu código es la llave.</b> Nadie más lo tiene, ni siquiera el servidor. Guárdalo en un lugar
            seguro: sin él no se pueden leer los mensajes cifrados en un dispositivo nuevo.
          </span>
        </div>
      </form>

      <p className="center small muted" style={{ marginTop: 18 }}>
        <button type="button" className="link-btn" onClick={() => setShowHelp(true)}>
          ❓ No tengo el código / no me acuerdo
        </button>
      </p>

      <p className="center small muted" style={{ marginTop: 18 }}>
        <button type="button" className="link-btn" onClick={onStartFresh}>
          🆕 No tengo el código: empezar un espacio nuevo
        </button>
      </p>

      <p className="center small muted" style={{ marginTop: 18 }}>
        <button type="button" className="link-btn" onClick={onSignOut}>
          Cerrar sesión
        </button>
      </p>
        </>
      )}
    </>
  );
}
