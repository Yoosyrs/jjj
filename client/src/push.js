import { api } from './api.js';

export const pushSupported = () =>
  typeof window !== 'undefined' &&
  'serviceWorker' in navigator &&
  'PushManager' in window &&
  'Notification' in window;

export const isIos = () =>
  typeof navigator !== 'undefined' && /iphone|ipad|ipod/i.test(navigator.userAgent);

export const isStandalone = () =>
  typeof window !== 'undefined' &&
  (window.matchMedia?.('(display-mode: standalone)').matches || window.navigator.standalone === true);

export function urlBase64ToUint8Array(base64String) {
  const padding = '='.repeat((4 - (base64String.length % 4)) % 4);
  const base64 = (base64String + padding).replace(/-/g, '+').replace(/_/g, '/');
  const raw = atob(base64);
  const output = new Uint8Array(raw.length);
  for (let i = 0; i < raw.length; i += 1) output[i] = raw.charCodeAt(i);
  return output;
}

export async function registerServiceWorker() {
  if (!('serviceWorker' in navigator)) return null;
  try {
    return await navigator.serviceWorker.register('/sw.js', { scope: '/' });
  } catch {
    return null;
  }
}

async function activeRegistration() {
  if (!('serviceWorker' in navigator)) return null;
  const existing = await navigator.serviceWorker.getRegistration('/');
  if (existing) return existing;
  const created = await registerServiceWorker();
  if (!created) return null;
  await navigator.serviceWorker.ready;
  return created;
}

export async function pushStatus() {
  if (!pushSupported()) {
    return { supported: false, permission: 'unsupported', subscribed: false, endpoint: null };
  }
  const registration = await activeRegistration();
  const subscription = registration ? await registration.pushManager.getSubscription() : null;
  return {
    supported: true,
    permission: Notification.permission,
    subscribed: Boolean(subscription),
    endpoint: subscription?.endpoint || null,
  };
}

export async function enablePush() {
  if (!pushSupported()) {
    throw new Error(
      isIos()
        ? 'En iPhone, primero añade EntreDos a la pantalla de inicio (Compartir → Añadir a inicio) y ábrela desde ahí.'
        : 'Este navegador no admite notificaciones push.',
    );
  }
  const registration = await activeRegistration();
  if (!registration) throw new Error('No se pudo preparar el servicio de notificaciones.');

  const permission = await Notification.requestPermission();
  if (permission !== 'granted') {
    throw new Error('Permiso denegado. Activa las notificaciones de este sitio en los ajustes del navegador.');
  }

  const { publicKey } = await api('/push/key');
  const existing = await registration.pushManager.getSubscription();
  const subscription =
    existing ||
    (await registration.pushManager.subscribe({
      userVisibleOnly: true,
      applicationServerKey: urlBase64ToUint8Array(publicKey),
    }));

  const json = subscription.toJSON();
  await api('/push/subscribe', {
    method: 'POST',
    body: { endpoint: json.endpoint, keys: json.keys },
  });
  return true;
}

export async function disablePush() {
  const registration = await activeRegistration();
  const subscription = registration ? await registration.pushManager.getSubscription() : null;
  if (!subscription) return true;
  try {
    await api('/push/unsubscribe', { method: 'POST', body: { endpoint: subscription.endpoint } });
  } catch {
    /* se desactiva igualmente en el dispositivo */
  }
  await subscription.unsubscribe().catch(() => {});
  return true;
}

export const sendTestPush = () => api('/push/test', { method: 'POST' });
