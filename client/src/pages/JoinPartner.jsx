import React, { useState } from 'react';
import { useApp } from '../context.js';
import { CODE_LENGTH } from '../crypto.js';
import { extractCode, formatCode } from '../share.js';

/**
 * Campo para introducir el código de la pareja desde dentro de la app.
 * Se usa en el inicio (cuando aún falta tu pareja), en Más y en la pestaña propia.
 */
export default function JoinPartner({ onDone }) {
  const { joinPartner, partner } = useApp();
  const [value, setValue] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  if (partner) {
    return (
      <p className="small muted">
        Ya estás vinculado con {partner.name}. Si quieres unirte a otro espacio, primero tendríais que desvincularos.
      </p>
    );
  }

  async function submit(event) {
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
      await joinPartner(normalized);
      onDone?.();
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <form className="stack stack--sm" onSubmit={submit}>
      <label className="field">
        <span>Código de tu pareja</span>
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
          autoComplete="off"
          spellCheck={false}
          aria-label="Código de tu pareja"
        />
      </label>
      {error ? <div className="alert">{error}</div> : null}
      <button className="btn btn--primary btn--block" type="submit" disabled={busy}>
        {busy ? 'Uniendo…' : 'Unirme a mi pareja'}
      </button>
      <p className="tiny muted">
        Pídele a tu pareja su código: lo tiene en su pantalla de inicio y en Nosotros. También puedes pegar el enlace
        completo de invitación.
      </p>
    </form>
  );
}
