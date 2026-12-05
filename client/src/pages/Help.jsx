import React, { useState } from 'react';
import { api } from '../api.js';

const STEPS = [
  {
    emoji: '💬',
    title: 'Pídeselo a tu pareja',
    text: 'Tu pareja tiene el código guardado en su móvil. Pídeselo por donde habléis normalmente: es la forma más rápida.',
  },
  {
    emoji: '📲',
    title: 'Que te lo mande desde la app',
    text: 'En su móvil: Ajustes → Vuestro código secreto → Compartir. Puede mandártelo por WhatsApp o por donde queráis.',
  },
  {
    emoji: '🌱',
    title: 'Si no hay manera, empezad de cero',
    text: 'Podéis crear un espacio nuevo: tú creas el espacio y le pasas tu código. Lo anterior no se podrá leer sin el código viejo, así que guardad las fotos que queráis conservar.',
  },
];

export default function Help({ onBack, onSignOut, canRequest = false, partnerName = 'tu pareja', code = null }) {
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState('');
  const [error, setError] = useState('');
  const [copied, setCopied] = useState(false);

  async function askPartner() {
    setBusy(true);
    setError('');
    setNotice('');
    try {
      const res = await api('/pair/request-code', { method: 'POST' });
      setNotice(
        res.sent
          ? `Aviso enviado a ${res.partnerName}. En cuanto lo vea, te manda el código. 💞`
          : `Se lo hemos pedido, pero ${res.partnerName} no tiene los avisos activados. Escríbele por otro medio.`,
      );
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  }

  async function shareCode() {
    if (!code) return;
    try {
      if (navigator.share) {
        await navigator.share({ title: 'Nuestro código de EntreDos', text: `Nuestro código secreto: ${code}` });
        return;
      }
      await navigator.clipboard.writeText(code);
      setCopied(true);
      setTimeout(() => setCopied(false), 2200);
    } catch {
      setError('No se pudo compartir el código desde este navegador.');
    }
  }

  return (
    <div className="stack">
      <section className="card card--glow">
        <div className="row row--between">
          <div>
            <p className="eyebrow">Sin agobios</p>
            <h2 className="h2">¿No tienes el código?</h2>
            <p className="muted small">
              El código es la llave de vuestro cifrado: sin él no se pueden leer los mensajes ni las fotos. Tranqui,
              tiene arreglo.
            </p>
          </div>
          {onBack ? (
            <button type="button" className="btn btn--ghost btn--sm" onClick={onBack}>
              ← Volver
            </button>
          ) : null}
        </div>
      </section>

      {STEPS.map((step, index) => (
        <section className="card" key={step.title}>
          <div className="row" style={{ alignItems: 'flex-start', gap: 12 }}>
            <span className="step-dot" aria-hidden="true">
              {index + 1}
            </span>
            <div>
              <h3 className="h3">
                <span aria-hidden="true">{step.emoji}</span> {step.title}
              </h3>
              <p className="muted small">{step.text}</p>
            </div>
          </div>
        </section>
      ))}

      <section className="card">
        <h3 className="h3">Atajos</h3>
        <div className="stack stack--sm">
          {canRequest ? (
            <button type="button" className="btn btn--primary btn--block" onClick={askPartner} disabled={busy}>
              {busy ? 'Enviando aviso…' : `🔔 Pedir el código a ${partnerName}`}
            </button>
          ) : null}
          {code ? (
            <button type="button" className="btn btn--block" onClick={shareCode}>
              {copied ? '✅ Copiado' : '📤 Compartir mi código'}
            </button>
          ) : null}
          <button type="button" className="btn btn--ghost btn--block" onClick={() => window.location.assign('/?help=0')}>
            🔁 Ya lo tengo, volver a escribirlo
          </button>
        </div>
        {notice ? <p className="note note--ok">{notice}</p> : null}
        {error ? <p className="note note--error">{error}</p> : null}
      </section>

      <section className="card">
        <h3 className="h3">Trucos para escribirlo bien</h3>
        <ul className="tips">
          <li>Son 5 grupos de 5 caracteres. Los guiones y los espacios dan igual.</li>
          <li>Las mayúsculas no importan: se puede escribir todo en minúsculas.</li>
          <li>Ojo con la <strong>O</strong> y el <strong>0</strong>, y con la <strong>I</strong>, la <strong>L</strong> y el <strong>1</strong>.</li>
          <li>Si usáis dos móviles, copiadlo y pegadlo: se evitan casi todos los errores.</li>
        </ul>
      </section>

      <section className="card">
        <h3 className="h3">Si tu pareja aún no tiene cuenta</h3>
        <p className="muted small">
          Que se registre con su correo, elija «Unirme con un código» y pegue el tuyo. En cuanto lo haga, apareceréis
          vinculados y podréis empezar.
        </p>
        {onSignOut ? (
          <button type="button" className="btn btn--ghost btn--block" onClick={onSignOut}>
            Cerrar sesión y probar con otra cuenta
          </button>
        ) : null}
      </section>
    </div>
  );
}
