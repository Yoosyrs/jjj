import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { api } from './api.js';
import { AppCtx } from './context.js';
import { deriveKey, normalizeCode, sha256Hex } from './crypto.js';
import { secretStore } from './secret.js';
import { initials } from './utils.js';
import { applyTheme, applyWallpaper, DEFAULT_THEME } from './themes.js';
import { wallpaperStore } from './wallpaper.js';
import { registerServiceWorker } from './push.js';
import { readPairLink, clearPairLink, rememberInvite, rememberedInvite, rememberLastCode, lastCode, forgetCodes } from './share.js';
import AuthScreen from './pages/AuthScreen.jsx';
import PairGate from './pages/PairGate.jsx';
import Unlock from './pages/Unlock.jsx';
import Home from './pages/Home.jsx';
import Chat from './pages/Chat.jsx';
import Memories from './pages/Memories.jsx';
import Settings from './pages/Settings.jsx';
import More from './pages/More.jsx';
import Goals from './pages/Goals.jsx';
import Anniversaries from './pages/Anniversaries.jsx';
import Diary from './pages/Diary.jsx';
import Photos from './pages/Photos.jsx';
import Calls from './pages/Calls.jsx';
import Help from './pages/Help.jsx';
import Users from './pages/Users.jsx';
import JoinPartner from './pages/JoinPartner.jsx';
import { playRing, playTone } from './sound.js';

const TABS = [
  { id: 'home', label: 'Inicio', icon: '💞' },
  { id: 'chat', label: 'Chat', icon: '💬' },
  { id: 'memories', label: 'Recuerdos', icon: '📸' },
  { id: 'more', label: 'Más', icon: '✨' },
  { id: 'settings', label: 'Nosotros', icon: '🫶' },
];

const EXTRA_TABS = ['goals', 'diary', 'anniversaries', 'photos', 'calls', 'help', 'users', 'join'];
const TAB_KEY = 'entredos:tab';
const VALID_TABS = new Set([...TABS.map((tab) => tab.id), ...EXTRA_TABS]);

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
  const [tab, setTabState] = useState(() => {
    const fromUrl = new URLSearchParams(window.location.search).get('tab');
    if (VALID_TABS.has(fromUrl)) return fromUrl;
    try {
      const saved = window.localStorage.getItem(TAB_KEY);
      if (VALID_TABS.has(saved)) return saved;
    } catch {
      /* almacenamiento no disponible */
    }
    return 'home';
  });
  // Recuerda la sección abierta: al recargar o volver a la app sigues donde estabas.
  const setTab = useCallback((next) => {
    if (!VALID_TABS.has(next)) return;
    setTabState(next);
    try {
      window.localStorage.setItem(TAB_KEY, next);
      const url = new URL(window.location.href);
      if (next === 'home') url.searchParams.delete('tab');
      else url.searchParams.set('tab', next);
      window.history.replaceState({}, '', url);
    } catch {
      /* almacenamiento no disponible */
    }
  }, []);
  const [error, setError] = useState('');
  const [sessionNotice, setSessionNotice] = useState('');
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

  const [call, setCall] = useState(null);
  const [recovered, setRecovered] = useState('');
  const [incoming, setIncoming] = useState(null);
  const soundRef = useRef('campanilla');
  const [inviteCode, setInviteCode] = useState(() => {
    const fromLink = readPairLink();
    if (fromLink) {
      rememberInvite(fromLink);
      clearPairLink();
      return fromLink;
    }
    return rememberedInvite();
  });

  // Si la sesión caduca con un código a medias, lo recuperamos al volver a entrar.
  useEffect(() => {
    if (!state) setInviteCode(rememberedInvite());
  }, [state]);

  const subscribe = useCallback((fn) => {
    listeners.current.add(fn);
    return () => listeners.current.delete(fn);
  }, []);

  useEffect(() => {
    soundRef.current = state?.user?.sound || 'campanilla';
  }, [state?.user?.sound]);

  // Llamadas entrantes: aviso para contestar desde cualquier pantalla.
  useEffect(() => {
    if (!userId) return undefined;
    return subscribe((name, data) => {
      if (name !== 'call' || !data || data.from === userId) return;
      if (data.type === 'invite') {
        setIncoming({ video: Boolean(data.payload?.video), name: data.name || 'Tu pareja' });
        playRing();
      }
      if (data.type === 'decline' || data.type === 'hangup') setIncoming(null);
    });
  }, [userId, subscribe]);

  const startCall = useCallback(
    ({ video } = {}) => {
      if (!state?.partner) return;
      setIncoming(null);
      setCall({ role: 'caller', video: Boolean(video) });
    },
    [state?.partner],
  );

  const acceptCall = useCallback(() => {
    const video = Boolean(incoming?.video);
    setIncoming(null);
    setCall({ role: 'callee', video });
  }, [incoming]);

  const declineCall = useCallback(async () => {
    setIncoming(null);
    try {
      await api('/call/signal', { method: 'POST', body: { type: 'decline', payload: {} } });
    } catch {
      /* si falla, el aviso desaparece igualmente */
    }
  }, []);

  // Eventos en tiempo real (mensajes, "escribiendo…", cambios compartidos).
  useEffect(() => {
    if (!userId) return undefined;
    const source = new EventSource('/api/events');
    const names = ['message', 'typing', 'state', 'memory', 'call', 'goals', 'anniversaries', 'code', 'diary'];
    const handlers = names.map((name) => {
      const handler = (event) => {
        let data = null;
        try {
          data = JSON.parse(event.data);
        } catch {
          data = null;
        }
        listeners.current.forEach((fn) => fn(name, data));
        if (name === 'message' && data && data.senderId !== userId) playTone(soundRef.current);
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

  const finishPairing = useCallback(async (next, rawCode) => {
    const normalized = normalizeCode(rawCode);
    const derived = await deriveKey(normalized, next.pair.id);
    secretStore.set(next.pair.id, normalized);
    rememberLastCode(normalized);
    setState(next);
    setSessionNotice('');
    setCryptoKey(derived);
    setCode(normalized);
    setTab('home');
    setInviteCode('');
    rememberInvite('');
  }, []);

  // Si vuelve sin espacio (por ejemplo tras una actualización del servidor) y
  // este dispositivo ya conoce su código, le devolvemos a su espacio anterior
  // sin obligarle a escribirlo otra vez.
  const applyState = useCallback(async (next, rawCode) => {
    if (rawCode && next?.pair?.id) {
      await finishPairing(next, rawCode);
      return;
    }
    setState(next);
    setSessionNotice('');
    if (!next || next.pair) return;
    const saved = lastCode() || rememberedInvite();
    if (!saved) return;
    try {
      const joined = await api('/pair/join', {
        method: 'POST',
        body: { codeHash: await sha256Hex(normalizeCode(saved)) },
      });
      if (joined?.pair?.id) {
        await finishPairing(joined, saved);
        setRecovered('Te hemos devuelto a tu espacio de siempre con el código que ya conocías.');
      }
    } catch {
      /* si no se puede, se queda en la pantalla de emparejar */
    }
  }, [finishPairing]);

  // Unirse al espacio de la pareja con su código, desde cualquier pantalla.
  const joinPartner = useCallback(
    async (rawCode) => {
      const normalized = normalizeCode(rawCode);
      let next;
      try {
        next = await api('/pair/join', {
          method: 'POST',
          body: { codeHash: await sha256Hex(normalized) },
        });
      } catch (err) {
        if (err.status === 401) {
          // La sesión caducó: guardamos el código y volvemos a la pantalla de entrada.
          rememberInvite(normalized);
          setInviteCode(normalized);
          setSessionNotice(
            'Tu sesión había caducado. Entra con tu correo y te unimos con ese código sin volver a escribirlo.',
          );
          setState(null);
          setCryptoKey(null);
          setCode(null);
        }
        throw err;
      }
      await applyState(next, normalized);
      return next;
    },
    [applyState],
  );

  const unlockWithCode = useCallback(
    async (rawCode) => {
      if (!pairId) throw new Error('Todavía no tienes una pareja vinculada.');
      const normalized = normalizeCode(rawCode);
      const derived = await deriveKey(normalized, pairId);
      secretStore.set(pairId, normalized);
      rememberLastCode(normalized);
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

  // Salida si ya no recuerda el código: olvida los códigos guardados en este
  // dispositivo para poder empezar un espacio nuevo sin quedarse atrapado.
  const startFresh = useCallback(async () => {
    forgetCodes();
    setInviteCode('');
    setRecovered('');
    await logout();
  }, [logout]);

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
      startFresh,
      joinPartner,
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
      startFresh,
      joinPartner,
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
          <AuthScreen onAuth={applyState} inviteCode={inviteCode} notice={sessionNotice} />
        </div>
      </>
    );
  }

  if (!state.pair) {
    return (
      <>
        <Decor />
        <div className="app app--plain">
          <PairGate onReady={applyState} onSignOut={logout} inviteCode={inviteCode} />
        </div>
      </>
    );
  }

  if (!cryptoKey) {
    return (
      <>
        <Decor />
        <div className="app app--plain">
          <Unlock onUnlock={unlockWithCode} onSignOut={logout} onStartFresh={startFresh} />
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

        {recovered ? (
          <div className="invite-banner" role="status">
            <span aria-hidden="true">💞</span>
            <span>{recovered}</span>
          </div>
        ) : null}

        <main className="view" key={tab}>
          {tab === 'home' && <Home onGoTo={setTab} onCall={startCall} />}
          {tab === 'chat' && <Chat onCall={startCall} />}
          {tab === 'more' && <More onGoTo={setTab} onCall={startCall} />}
          {tab === 'goals' && <Goals />}
          {tab === 'diary' && <Diary />}
          {tab === 'anniversaries' && <Anniversaries />}
          {tab === 'photos' && <Photos />}
          {tab === 'help' && <Help />}
          {tab === 'memories' && <Memories />}
          {tab === 'settings' && <Settings onGoTo={setTab} />}
          {tab === 'users' && <Users onGoTo={setTab} />}
          {tab === 'join' && (
            <section className="card">
              <p className="card__title">Unirme al espacio de mi pareja</p>
              <p className="small muted" style={{ marginBottom: 14 }}>
                Pega el código de 25 caracteres que te ha enviado tu pareja, o el enlace completo de invitación. Tu
                espacio propio vacío se sustituye por el suyo para que estéis los dos juntos.
              </p>
              <JoinPartner />
            </section>
          )}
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

        {incoming && !call ? (
          <div className="incoming" role="dialog" aria-modal="true" aria-label="Llamada entrante">
            <span className="incoming__ring" aria-hidden="true">
              {incoming.video ? '📹' : '📞'}
            </span>
            <div className="incoming__text">
              <strong>{incoming.name} te está llamando</strong>
              <span className="tiny muted">{incoming.video ? 'Videollamada' : 'Llamada de voz'}</span>
            </div>
            <div className="row" style={{ gap: 8 }}>
              <button type="button" className="btn btn--danger btn--sm" onClick={declineCall}>
                Rechazar
              </button>
              <button type="button" className="btn btn--primary btn--sm" onClick={acceptCall}>
                Contestar
              </button>
            </div>
          </div>
        ) : null}

        {call ? <Calls session={call} onEnd={() => setCall(null)} /> : null}
      </div>
    </AppCtx.Provider>
  );
}
