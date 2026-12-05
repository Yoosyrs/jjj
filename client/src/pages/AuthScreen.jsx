import React, { useState } from 'react';
import { api } from '../api.js';
import { cryptoAvailable } from '../crypto.js';
import { extractCode, formatCode, hasInviteParam } from '../share.js';

export default function AuthScreen({ onAuth, inviteCode = '', notice = '' }) {
  const invited = extractCode(inviteCode);
  const [brokenLink] = useState(() => !invited && hasInviteParam());
  const [mode, setMode] = useState('register');
  const [form, setForm] = useState({ name: '', email: '', password: '' });
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const secure = cryptoAvailable();

  const update = (key) => (event) => setForm((prev) => ({ ...prev, [key]: event.target.value }));

  async function submit(event) {
    event.preventDefault();
    if (busy) return;
    setBusy(true);
    setError('');
    try {
      const body =
        mode === 'register'
          ? { name: form.name, email: form.email, password: form.password }
          : { email: form.email, password: form.password };
      const next = await api(mode === 'register' ? '/auth/register' : '/auth/login', { method: 'POST', body });
      await onAuth(next);
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <>
      {notice ? (
        <div className="invite-banner">
          <span aria-hidden="true">🔑</span>
          <span>
            <b>Vuelve a entrar.</b> {notice}
          </span>
        </div>
      ) : null}

      {invited ? (
        <div className="invite-banner">
          <span aria-hidden="true">💞</span>
          <span>
            <b>Te han invitado a su espacio.</b> Crea tu cuenta (o entra si ya tienes) y te vinculamos solos con el
            código <b>{formatCode(invited)}</b>.
          </span>
        </div>
      ) : null}

      {brokenLink ? (
        <div className="invite-banner">
          <span aria-hidden="true">⚠️</span>
          <span>
            <b>El enlace de invitación llegó incompleto.</b> Pídele a tu pareja que te lo mande otra vez desde
            Ajustes → Código y enlace para invitar, o que te pase el código a mano.
          </span>
        </div>
      ) : null}

      <div className="auth-hero">
        <div className="auth-hero__mark">💞</div>
        <h1>EntreDos</h1>
        <p className="muted small">
          El espacio privado de tu pareja. Cerca, aunque estén lejos.
        </p>
      </div>

      <div className="card">
        <div className="tabs" role="tablist">
          <button
            type="button"
            className={`tabs__btn ${mode === 'register' ? 'tabs__btn--active' : ''}`}
            onClick={() => {
              setMode('register');
              setError('');
            }}
          >
            Crear cuenta
          </button>
          <button
            type="button"
            className={`tabs__btn ${mode === 'login' ? 'tabs__btn--active' : ''}`}
            onClick={() => {
              setMode('login');
              setError('');
            }}
          >
            Entrar
          </button>
        </div>

        <form className="stack" onSubmit={submit}>
          {mode === 'register' ? (
            <label className="field">
              <span>Tu nombre</span>
              <input
                className="input"
                value={form.name}
                onChange={update('name')}
                placeholder="Como te llama tu pareja"
                autoComplete="given-name"
                maxLength={40}
                required
              />
            </label>
          ) : null}

          <label className="field">
            <span>Correo</span>
            <input
              className="input"
              type="email"
              value={form.email}
              onChange={update('email')}
              placeholder="tu@correo.com"
              autoComplete="email"
              required
            />
          </label>

          <label className="field">
            <span>Contraseña</span>
            <input
              className="input"
              type="password"
              value={form.password}
              onChange={update('password')}
              placeholder="Mínimo 8 caracteres"
              autoComplete={mode === 'register' ? 'new-password' : 'current-password'}
              minLength={8}
              required
            />
          </label>

          {error ? <div className="alert">{error}</div> : null}
          {error && mode === 'login' ? (
            <div className="stack" style={{ gap: 8 }}>
              <p className="tiny muted">
                ¿Tu cuenta desapareció tras una actualización? Créala otra vez con este mismo correo y te devolvemos a
                tu espacio de siempre.
              </p>
              <button
                type="button"
                className="btn btn--ghost btn--block"
                onClick={() => {
                  setMode('register');
                  setError('');
                }}
              >
                Crear mi cuenta con este correo
              </button>
            </div>
          ) : null}
          {!secure ? (
            <div className="alert">
              Tu navegador no permite cifrar mensajes aquí. Abre la app en un navegador actualizado con HTTPS.
            </div>
          ) : null}

          <button className="btn btn--primary btn--block" type="submit" disabled={busy || !secure}>
            {busy ? 'Un momento…' : mode === 'register' ? 'Crear nuestra cuenta' : 'Entrar'}
          </button>
        </form>
      </div>

      <div className="card">
        <p className="card__title">Pensada para los dos</p>
        <div className="feature-list">
          <div className="feature">
            <span aria-hidden="true">🔐</span>
            <span>
              <b>Chat cifrado de extremo a extremo.</b> El servidor guarda solo texto cifrado: ni nosotros podemos leerlo.
            </span>
          </div>
          <div className="feature">
            <span aria-hidden="true">🌍</span>
            <span>
              <b>Hecha para la distancia.</b> Cuenta atrás para volver a verse, kilómetros y diferencia de hora.
            </span>
          </div>
          <div className="feature">
            <span aria-hidden="true">💗</span>
            <span>
              <b>Para cualquier pareja.</b> Dos personas que se eligen, sin etiquetas ni plantillas.
            </span>
          </div>
          <div className="feature">
            <span aria-hidden="true">🎁</span>
            <span>
              <b>Recuerdos y pregunta diaria.</b> Pequeños rituales que mantienen la conexión viva.
            </span>
          </div>
        </div>
      </div>
    </>
  );
}
