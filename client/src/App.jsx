import React, { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import { api } from './api.js';
import { deriveKey, normalizeCode } from './crypto.js';
import { secretStore } from './secret.js';
import { initials } from './utils.js';
import AuthScreen from './pages/AuthScreen.jsx';
import PairGate from './pages/PairGate.jsx';
import Unlock from './pages/Unlock.jsx';
import Home from './pages/Home.jsx';
import Chat from './pages/Chat.jsx';
import Memories from './pages/Memories.jsx';
import Settings from './pages/Settings.jsx';

export const AppCtx = createContext(null);
export const useApp = () => useContext(AppCtx);

const TABS = [
  { id: 'home', label: 'Inicio', icon: '💞' },
  { id: 'chat', label: 'Chat', icon: '💬' },
  { id: 'memories', label: 'Recuerdos', icon: '📸' },
  { id: 'settings', label: 'Nosotros', icon: '🫶' },
];

function Splash() {
  return (
    <div className="splash">
      <div className="splash__mark">💞</div>
      <p className="muted small">Preparando vuestro espacio…</p>
    </div>
  );
}

export default function App() {
  const [booting, setBooting] = useState(true);
  const [state, setState] = useState(null);
  const [cryptoKey, setCryptoKey] = useState(null);
  const [code, setCode] = useState(null);
  const [tab, setTab] = useState('home');
  const [error, setError] = useState('');
  const listeners = useRef(new Set());
  const pairId = state?.pair?.id || null;
  const userId = state?.user?.id || null;

  const refresh = useCallback(async () => {
    try {
      const next = await api('/state');
      setState(next);
      setError('');
      return next;
    } catch (err) {
      if (err.status === 401) {
        setState(null);
        setCryptoKey(null);
        setCode(null);
      } else {
        setError(err.message);
      }
      return null;
    }
  }, []);

  useEffect(() => {
    let alive = true;
    (async () => {
      await refresh();
      if (alive) setBooting(false);
    })();
    return () => {
      alive = false;
    };
  }, [refresh]);

  // Desbloquea el cifrado si este dispositivo ya guardó el código de pareja.
  useEffect(() => {
    let alive = true;
    if (!pairId) {
      setCryptoKey(null);
      setCode(null);
      return undefined;
    }
    const stored = secretStore.get(pairId);
    if (!stored) return undefined;
    (async () => {
      const derived = await deriveKey(stored, pairId);
      if (alive) {
        setCryptoKey(derived);
        setCode(stored);
      }
    })();
    return () => {
      alive = false;
    };
  }, [pairId]);

  // Eventos en tiempo real (mensajes, "escribiendo…", cambios compartidos).
  useEffect(() => {
    if (!userId) return undefined;
    const source = new EventSource('/api/events');
    const names = ['message', 'typing', 'state', 'memory'];
    const handlers = names.map((name) => {
      const handler = (event) => {
        let data = null;
        try {
          data = JSON.parse(event.data);
        } catch {
          data = null;
        }
        listeners.current.forEach((fn) => fn(name, data));
        if (name === 'state') refresh();
      };
      source.addEventListener(name, handler);
      return [name, handler];
    });
    return () => {
      handlers.forEach(([name, handler]) => source.removeEventListener(name, handler));
      source.close();
    };
  }, [userId, refresh]);

  const subscribe = useCallback((fn) => {
    listeners.current.add(fn);
    return () => listeners.current.delete(fn);
  }, []);

  const applyState = useCallback(async (next, rawCode) => {
    setState(next);
    if (rawCode && next?.pair?.id) {
      const normalized = normalizeCode(rawCode);
      const derived = await deriveKey(normalized, next.pair.id);
      secretStore.set(next.pair.id, normalized);
      setCryptoKey(derived);
      setCode(normalized);
      setTab('home');
    }
  }, []);

  const unlockWithCode = useCallback(
    async (rawCode) => {
      if (!pairId) throw new Error('Todavía no tienes una pareja vinculada.');
      const normalized = normalizeCode(rawCode);
      const derived = await deriveKey(normalized, pairId);
      secretStore.set(pairId, normalized);
      setCryptoKey(derived);
      setCode(normalized);
    },
    [pairId],
  );

  const logout = useCallback(async () => {
    try {
      await api('/auth/logout', { method: 'POST' });
    } catch {
      /* la sesión se limpia igualmente en el cliente */
    }
    setState(null);
    setCryptoKey(null);
    setCode(null);
    setTab('home');
  }, []);

  const value = useMemo(
    () => ({
      state,
      me: state?.user || null,
      partner: state?.partner || null,
      pair: state?.pair || null,
      question: state?.question || null,
      cryptoKey,
      code,
      refresh,
      subscribe,
      logout,
      unlockWithCode,
      setState,
    }),
    [state, cryptoKey, code, refresh, subscribe, logout, unlockWithCode],
  );

  if (booting) return <Splash />;

  if (!state) {
    return (
      <div className="app app--plain">
        <AuthScreen onAuth={applyState} />
      </div>
    );
  }

  if (!state.pair) {
    return (
      <div className="app app--plain">
        <PairGate onReady={applyState} onSignOut={logout} />
      </div>
    );
  }

  if (!cryptoKey) {
    return (
      <div className="app app--plain">
        <Unlock onUnlock={unlockWithCode} onSignOut={logout} />
      </div>
    );
  }

  return (
    <AppCtx.Provider value={value}>
      <div className="app">
        <header className="topbar">
          <div className="brand">
            <span className="brand__mark">💞</span>
            <span>
              EntreDos
              <span className="brand__sub">
                {value.partner ? `Tú y ${value.partner.name}` : 'Tu espacio privado'}
              </span>
            </span>
          </div>
          <div className="row">
            <span className="pill pill--ok" title="Los mensajes se cifran en tu dispositivo">
              🔒 cifrado
            </span>
            <button
              type="button"
              className="avatar"
              onClick={() => setTab('settings')}
              aria-label="Ir a mi perfil"
            >
              {initials(value.me?.name)}
            </button>
          </div>
        </header>

        {error ? <div className="alert" style={{ marginBottom: 12 }}>{error}</div> : null}

        {tab === 'home' && <Home onGoTo={setTab} />}
        {tab === 'chat' && <Chat />}
        {tab === 'memories' && <Memories />}
        {tab === 'settings' && <Settings />}

        <nav className="nav">
          <div className="nav__inner">
            {TABS.map((item) => (
              <button
                key={item.id}
                type="button"
                className={`nav__btn ${tab === item.id ? 'nav__btn--active' : ''}`}
                onClick={() => setTab(item.id)}
                aria-current={tab === item.id ? 'page' : undefined}
              >
                <span aria-hidden="true">{item.icon}</span>
                <span>{item.label}</span>
              </button>
            ))}
          </div>
        </nav>
      </div>
    </AppCtx.Provider>
  );
}
