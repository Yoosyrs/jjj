import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { api } from './api.js';
import { AppCtx } from './context.js';
import { deriveKey, normalizeCode } from './crypto.js';
import { secretStore } from './secret.js';
import { initials } from './utils.js';
import { applyTheme, applyWallpaper, DEFAULT_THEME } from './themes.js';
import { wallpaperStore } from './wallpaper.js';
import { registerServiceWorker } from './push.js';
import AuthScreen from './pages/AuthScreen.jsx';
import PairGate from './pages/PairGate.jsx';
import Unlock from './pages/Unlock.jsx';
import Home from './pages/Home.jsx';
import Chat from './pages/Chat.jsx';
import Memories from './pages/Memories.jsx';
import Settings from './pages/Settings.jsx';

const TABS = [
  { id: 'home', label: 'Inicio', icon: '💞' },
  { id: 'chat', label: 'Chat', icon: '💬' },
  { id: 'memories', label: 'Recuerdos', icon: '📸' },
  { id: 'settings', label: 'Nosotros', icon: '🫶' },
];

const VALID_TABS = new Set(TABS.map((tab) => tab.id));

function Splash() {
  return (
    <div className="splash">
      <div className="splash__mark" aria-hidden="true">
        <span>💞</span>
        <i className="splash__ring" />
      </div>
      <p className="splash__brand">EntreDos</p>
      <p className="muted small">Preparando vuestro espacio…</p>
    </div>
  );
}

function Decor() {
  return (
    <div className="decor" aria-hidden="true">
      <span className="decor__orb decor__orb--1" />
      <span className="decor__orb decor__orb--2" />
      <span className="decor__orb decor__orb--3" />
      <span className="decor__heart decor__heart--1">💗</span>
      <span className="decor__heart decor__heart--2">💞</span>
      <span className="decor__heart decor__heart--3">✨</span>
      <span className="decor__heart decor__heart--4">💕</span>
      <span className="decor__heart decor__heart--5">🤍</span>
    </div>
  );
}

export default function App() {
  const [booting, setBooting] = useState(true);
  const [state, setState] = useState(null);
  const [cryptoKey, setCryptoKey] = useState(null);
  const [code, setCode] = useState(null);
  const [tab, setTab] = useState(() => {
    const fromUrl = new URLSearchParams(window.location.search).get('tab');
    return VALID_TABS.has(fromUrl) ? fromUrl : 'home';
  });
  const [error, setError] = useState('');
  const [theme, setThemeState] = useState(DEFAULT_THEME);
  const [wallpaper, setWallpaperState] = useState(null);
  const [toasts, setToasts] = useState([]);
  const [unread, setUnread] = useState(0);
  const [installEvent, setInstallEvent] = useState(null);
  const listeners = useRef(new Set());
  const pairId = state?.pair?.id || null;
  const userId = state?.user?.id || null;
  const tabRef = useRef(tab);
  tabRef.current = tab;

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
    registerServiceWorker();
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

  // Tema y fondo guardados.
  useEffect(() => {
    setThemeState(state?.user?.theme || DEFAULT_THEME);
  }, [state?.user?.theme]);

  useEffect(() => {
    applyTheme(theme);
  }, [theme]);

  useEffect(() => {
    if (!userId) {
      setWallpaperState(null);
      applyWallpaper(null);
      return;
    }
    const stored = wallpaperStore.get(userId);
    setWallpaperState(stored);
    applyWallpaper(stored);
  }, [userId]);

  // Instalación como app (PWA).
  useEffect(() => {
    const onPrompt = (event) => {
      event.preventDefault();
      setInstallEvent(event);
    };
    const onInstalled = () => setInstallEvent(null);
    window.addEventListener('beforeinstallprompt', onPrompt);
    window.addEventListener('appinstalled', onInstalled);
    return () => {
      window.removeEventListener('beforeinstallprompt', onPrompt);
      window.removeEventListener('appinstalled', onInstalled);
    };
  }, []);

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
        if (name === 'message' && data && data.senderId !== userId) {
          if (tabRef.current !== 'chat') {
            setUnread((count) => count + 1);
            setToasts((list) => [
              ...list.slice(-2),
              {
                id: data.id,
                emoji: '💌',
                title: `${data.senderName || 'Tu pareja'} te ha escrito`,
                body: 'Mensaje cifrado listo para leer.',
                tab: 'chat',
              },
            ]);
          }
        }
        if (name === 'memory') {
          setToasts((list) => [
            ...list.slice(-2),
            { id: `m-${Date.now()}`, emoji: '📸', title: 'Nuevo recuerdo', body: 'Vuestra historia crece.', tab: 'memories' },
          ]);
        }
      };
      source.addEventListener(name, handler);
      return [name, handler];
    });
    return () => {
      handlers.forEach(([name, handler]) => source.removeEventListener(name, handler));
      source.close();
    };
  }, [userId, refresh]);

  // Si la notificación push abre la app, salta a la pestaña correcta.
  useEffect(() => {
    if (!('serviceWorker' in navigator)) return undefined;
    const onMessage = (event) => {
      if (event.data?.type !== 'entredos:navigate' || !event.data.url) return;
      try {
        const target = new URL(event.data.url, window.location.origin);
        const nextTab = target.searchParams.get('tab');
        if (VALID_TABS.has(nextTab)) setTab(nextTab);
      } catch {
        /* url no válida */
      }
    };
    navigator.serviceWorker.addEventListener('message', onMessage);
    return () => navigator.serviceWorker.removeEventListener('message', onMessage);
  }, []);

  useEffect(() => {
    if (tab === 'chat') setUnread(0);
  }, [tab]);

  useEffect(() => {
    if (!toasts.length) return undefined;
    const timer = setTimeout(() => setToasts((list) => list.slice(1)), 5200);
    return () => clearTimeout(timer);
  }, [toasts]);

  const subscribe = useCallback((fn) => {
    listeners.current.add(fn);
    return () => listeners.current.delete(fn);
  }, []);

  const setTheme = useCallback(
    async (id) => {
      setThemeState(id);
      applyTheme(id);
      try {
        const next = await api('/me', { method: 'PATCH', body: { theme: id } });
        setState(next);
      } catch {
        /* el tema se aplica igualmente en este dispositivo */
      }
    },
    [],
  );

  const setWallpaper = useCallback(
    (dataUrl) => {
      if (!userId) return false;
      const saved = wallpaperStore.set(userId, dataUrl);
      if (!saved) return false;
      setWallpaperState(dataUrl);
      applyWallpaper(dataUrl);
      return true;
    },
    [userId],
  );

  const clearWallpaper = useCallback(() => {
    if (!userId) return;
    wallpaperStore.clear(userId);
    setWallpaperState(null);
    applyWallpaper(null);
  }, [userId]);

  const installApp = useCallback(async () => {
    if (!installEvent) return false;
    installEvent.prompt();
    const choice = await installEvent.userChoice.catch(() => null);
    if (choice?.outcome === 'accepted') setInstallEvent(null);
    return choice?.outcome === 'accepted';
  }, [installEvent]);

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
      theme,
      setTheme,
      wallpaper,
      setWallpaper,
      clearWallpaper,
      installAvailable: Boolean(installEvent),
      installApp,
      goTo: setTab,
    }),
    [
      state,
      cryptoKey,
      code,
      refresh,
      subscribe,
      logout,
      unlockWithCode,
      theme,
      setTheme,
      wallpaper,
      setWallpaper,
      clearWallpaper,
      installEvent,
      installApp,
    ],
  );

  if (booting) {
    return (
      <>
        <Decor />
        <Splash />
      </>
    );
  }

  if (!state) {
    return (
      <>
        <Decor />
        <div className="app app--plain">
          <AuthScreen onAuth={applyState} />
        </div>
      </>
    );
  }

  if (!state.pair) {
    return (
      <>
        <Decor />
        <div className="app app--plain">
          <PairGate onReady={applyState} onSignOut={logout} />
        </div>
      </>
    );
  }

  if (!cryptoKey) {
    return (
      <>
        <Decor />
        <div className="app app--plain">
          <Unlock onUnlock={unlockWithCode} onSignOut={logout} />
        </div>
      </>
    );
  }

  return (
    <AppCtx.Provider value={value}>
      <Decor />
      <div className="app">
        <header className="topbar">
          <div className="brand">
            <span className="brand__mark" aria-hidden="true">
              💞
            </span>
            <span className="brand__text">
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

        {error ? (
          <div className="alert" style={{ marginBottom: 12 }}>
            {error}
          </div>
        ) : null}

        <main className="view" key={tab}>
          {tab === 'home' && <Home onGoTo={setTab} />}
          {tab === 'chat' && <Chat />}
          {tab === 'memories' && <Memories />}
          {tab === 'settings' && <Settings onGoTo={setTab} />}
        </main>

        <div className="toasts" aria-live="polite">
          {toasts.map((toast) => (
            <button
              key={toast.id}
              type="button"
              className="toast"
              onClick={() => {
                setTab(toast.tab);
                setToasts((list) => list.filter((item) => item.id !== toast.id));
              }}
            >
              <span className="toast__emoji" aria-hidden="true">
                {toast.emoji}
              </span>
              <span className="toast__text">
                <strong>{toast.title}</strong>
                <span className="tiny muted">{toast.body}</span>
              </span>
              <span className="toast__go" aria-hidden="true">
                →
              </span>
            </button>
          ))}
        </div>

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
                <span className="nav__icon" aria-hidden="true">
                  {item.icon}
                  {item.id === 'chat' && unread > 0 ? <i className="nav__badge">{unread > 9 ? '9+' : unread}</i> : null}
                </span>
                <span className="nav__label">{item.label}</span>
              </button>
            ))}
          </div>
        </nav>
      </div>
    </AppCtx.Provider>
  );
}
