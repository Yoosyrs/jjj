import React, { useEffect, useRef, useState } from 'react';
import { api } from '../api.js';
import { useApp } from '../context.js';
import { decryptText, encryptText } from '../crypto.js';
import { animClass, animEmoji } from '../animations.js';
import {
  addSticker,
  encodeSticker,
  listStickers,
  parseSticker,
  removeSticker,
  STICKER_COLORS,
  STICKER_EMOJI,
} from '../stickers.js';
import { fileToDataUrl } from '../media.js';
import { formatTime, initials } from '../utils.js';

const QUICK = ['💗', '😘', '🥺', '😂', '🥰', '🌙'];

function dayKey(value) {
  return new Date(value).toDateString();
}

function dayLabel(value) {
  const date = new Date(value);
  const today = new Date();
  const yesterday = new Date();
  yesterday.setDate(today.getDate() - 1);
  if (date.toDateString() === today.toDateString()) return 'Hoy';
  if (date.toDateString() === yesterday.toDateString()) return 'Ayer';
  return date.toLocaleDateString('es', { day: 'numeric', month: 'long' });
}

async function decodeMessage(item, key) {
  const raw = await decryptText(key, item.iv, item.ct);
  if (item.kind === 'photo') {
    try {
      const parsed = JSON.parse(raw);
      if (parsed && typeof parsed === 'object' && parsed.p) {
        return { text: parsed.t || '', photo: parsed.p, caption: parsed.t || '' };
      }
    } catch {
      /* foto antigua sin envoltorio */
    }
    return { text: '', photo: raw, caption: '' };
  }
  const sticker = parseSticker(raw);
  if (sticker) return { text: '', sticker };
  return { text: raw };
}

export default function Chat({ onCall }) {
  const { me, partner, pair, cryptoKey, subscribe } = useApp();
  const [messages, setMessages] = useState([]);
  const [draft, setDraft] = useState('');
  const [busy, setBusy] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [typing, setTyping] = useState('');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [jump, setJump] = useState(false);
  const [viewer, setViewer] = useState(null);
  const [stickersOpen, setStickersOpen] = useState(false);
  const [myStickers, setMyStickers] = useState(() => listStickers(me.id));
  const [newEmoji, setNewEmoji] = useState(STICKER_EMOJI[0]);
  const [newLabel, setNewLabel] = useState('');
  const [newColor, setNewColor] = useState(STICKER_COLORS[0]);
  const bodyRef = useRef(null);
  const bottomRef = useRef(null);
  const typingTimer = useRef(null);
  const lastPing = useRef(0);
  const fileRef = useRef(null);

  const anim = animClass(me?.anim);
  const floatEmoji = animEmoji(me?.anim);

  useEffect(() => {
    let alive = true;
    (async () => {
      try {
        const { messages: list } = await api('/messages');
        const decoded = await Promise.all(
          list.map(async (item) => ({
            id: item.id,
            mine: item.senderId === me.id,
            createdAt: item.createdAt,
            kind: item.kind || 'text',
            ...(await decodeMessage(item, cryptoKey)),
          })),
        );
        if (alive) setMessages(decoded);
      } catch (err) {
        if (alive) setError(err.message);
      } finally {
        if (alive) setLoading(false);
      }
    })();
    return () => {
      alive = false;
    };
  }, [cryptoKey, me.id]);

  useEffect(() => {
    if (!subscribe) return undefined;
    return subscribe(async (event, data) => {
      if (event === 'message' && data?.id) {
        const decoded = await decodeMessage({ ...data, kind: data.kind || 'text' }, cryptoKey);
        setMessages((prev) => {
          if (prev.some((item) => item.id === data.id)) return prev;
          return [
            ...prev,
            { id: data.id, mine: false, createdAt: data.createdAt, kind: data.kind || 'text', ...decoded },
          ];
        });
        setTyping('');
      }
      if (event === 'typing' && data?.userId !== me.id) {
        setTyping(data?.name || partner?.name || 'Tu pareja');
        clearTimeout(typingTimer.current);
        typingTimer.current = setTimeout(() => setTyping(''), 3500);
      }
    });
  }, [subscribe, cryptoKey, me.id, partner]);

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: 'smooth', block: 'end' });
  }, [messages.length, typing]);

  useEffect(() => () => clearTimeout(typingTimer.current), []);

  function onScroll() {
    const node = bodyRef.current;
    if (!node) return;
    const distance = node.scrollHeight - node.scrollTop - node.clientHeight;
    setJump(distance > 180);
  }

  function handleDraft(event) {
    setDraft(event.target.value);
    const now = Date.now();
    if (now - lastPing.current > 2500) {
      lastPing.current = now;
      api('/typing', { method: 'POST' }).catch(() => {});
    }
  }

  async function sendText(raw) {
    const text = String(raw || '').trim();
    if (!text || busy || !partner) return;
    setBusy(true);
    setError('');
    const localId = `local-${Date.now()}`;
    setMessages((prev) => [
      ...prev,
      { id: localId, mine: true, text, kind: 'text', createdAt: new Date().toISOString() },
    ]);
    try {
      const { iv, ct } = await encryptText(cryptoKey, text);
      const saved = await api('/messages', { method: 'POST', body: { iv, ct } });
      setMessages((prev) =>
        prev.map((item) => (item.id === localId ? { ...item, id: saved.id, createdAt: saved.createdAt } : item)),
      );
    } catch (err) {
      setMessages((prev) => prev.map((item) => (item.id === localId ? { ...item, failed: true } : item)));
      setError(err.message);
    } finally {
      setBusy(false);
    }
  }

  async function sendPhoto(event) {
    const file = event.target.files?.[0];
    event.target.value = '';
    if (!file || !partner) return;
    setUploading(true);
    setError('');
    const localId = `local-photo-${Date.now()}`;
    try {
      const dataUrl = await fileToDataUrl(file, { max: 1400, quality: 0.84 });
      setMessages((prev) => [
        ...prev,
        { id: localId, mine: true, photo: dataUrl, kind: 'photo', createdAt: new Date().toISOString(), sending: true },
      ]);
      const payload = JSON.stringify({ p: dataUrl, t: draft.trim() });
      const { iv, ct } = await encryptText(cryptoKey, payload);
      const saved = await api('/messages', { method: 'POST', body: { iv, ct, kind: 'photo' } });
      setMessages((prev) =>
        prev.map((item) =>
          item.id === localId ? { ...item, id: saved.id, sending: false, createdAt: saved.createdAt } : item,
        ),
      );
      setDraft('');
    } catch (err) {
      setMessages((prev) => prev.filter((item) => item.id !== localId));
      setError(err.message);
    } finally {
      setUploading(false);
    }
  }

  async function send(event) {
    event.preventDefault();
    const text = draft;
    setDraft('');
    await sendText(text);
  }

  async function sendSticker(sticker) {
    if (busy || !partner) return;
    setBusy(true);
    setError('');
    const localId = `local-sticker-${Date.now()}`;
    setMessages((prev) => [
      ...prev,
      { id: localId, mine: true, sticker, kind: 'text', createdAt: new Date().toISOString() },
    ]);
    try {
      const { iv, ct } = await encryptText(cryptoKey, encodeSticker(sticker));
      const saved = await api('/messages', { method: 'POST', body: { iv, ct } });
      setMessages((prev) =>
        prev.map((item) => (item.id === localId ? { ...item, id: saved.id, createdAt: saved.createdAt } : item)),
      );
    } catch (err) {
      setMessages((prev) => prev.map((item) => (item.id === localId ? { ...item, failed: true } : item)));
      setError(err.message);
    } finally {
      setBusy(false);
    }
  }

  function createSticker(event) {
    event.preventDefault();
    const emoji = newEmoji.trim();
    if (!emoji) {
      setError('Elige un emoji para tu sticker.');
      return;
    }
    setMyStickers(addSticker(me.id, { emoji, label: newLabel, color: newColor }));
    setNewLabel('');
    setError('');
  }

  const pendingInvite = pair?.pendingInvite;

  return (
    <div className="chat">
      <header className="chat__head">
        <div className="chat__who">
          <span className="avatar avatar--ring">
            {initials(partner?.name) || '💌'}
            <i className="avatar__pulse" aria-hidden="true" />
          </span>
          <div>
            <div className="chat__name">{partner?.name || 'Esperando a tu pareja'}</div>
            <div className={`tiny chat__status ${typing ? 'chat__status--typing' : ''}`}>
              {typing ? (
                <>
                  escribiendo
                  <span className="typing-dots" aria-hidden="true">
                    <i />
                    <i />
                    <i />
                  </span>
                </>
              ) : (
                <>🔐 cifrado de extremo a extremo</>
              )}
            </div>
          </div>
        </div>
        {partner && onCall ? (
          <div className="row" style={{ gap: 6 }}>
            <button
              type="button"
              className="icon-btn icon-btn--round"
              onClick={() => onCall({ video: false })}
              aria-label="Llamar"
              title="Llamada de voz"
            >
              📞
            </button>
            <button
              type="button"
              className="icon-btn icon-btn--round"
              onClick={() => onCall({ video: true })}
              aria-label="Videollamada"
              title="Videollamada"
            >
              📹
            </button>
          </div>
        ) : null}
      </header>

      <div className={`chat__body ${anim}`} ref={bodyRef} onScroll={onScroll}>
        {floatEmoji ? (
          <div className="chat__float" aria-hidden="true">
            {Array.from({ length: 6 }).map((_, index) => (
              <span key={index} style={{ animationDelay: `${index * 1.4}s`, left: `${8 + index * 15}%` }}>
                {floatEmoji}
              </span>
            ))}
          </div>
        ) : null}

        {loading ? (
          <p className="muted small center">Descifrando vuestros mensajes…</p>
        ) : messages.length === 0 ? (
          <div className="empty">
            <span className="empty__mark" aria-hidden="true">
              💌
            </span>
            <p className="card__title">Vuestra primera conversación</p>
            <p className="small muted">
              {pendingInvite
                ? 'Cuando tu pareja se una con el código, podréis hablar aquí. Cada mensaje se cifra antes de salir de tu teléfono.'
                : 'Di lo primero que se te venga: un “te extraño” siempre funciona.'}
            </p>
          </div>
        ) : (
          messages.map((message, index) => {
            const previous = messages[index - 1];
            const next = messages[index + 1];
            const newDay = !previous || dayKey(previous.createdAt) !== dayKey(message.createdAt);
            const firstOfGroup = newDay || !previous || previous.mine !== message.mine;
            const lastOfGroup = !next || next.mine !== message.mine || dayKey(next.createdAt) !== dayKey(message.createdAt);
            return (
              <React.Fragment key={message.id}>
                {newDay ? (
                  <div className="msg-day">
                    <span>{dayLabel(message.createdAt)}</span>
                  </div>
                ) : null}
                <div className={`msg-row ${message.mine ? 'msg-row--mine' : ''}`}>
                  {!message.mine && lastOfGroup ? (
                    <span className="msg-row__avatar" aria-hidden="true">
                      {initials(partner?.name)}
                    </span>
                  ) : null}
                  <div
                    className={[
                      'msg',
                      message.mine ? 'msg--mine' : 'msg--theirs',
                      message.photo ? 'msg--photo' : '',
                      firstOfGroup ? 'msg--first' : '',
                      lastOfGroup ? 'msg--last' : '',
                      message.failed ? 'msg--failed' : '',
                    ]
                      .filter(Boolean)
                      .join(' ')}
                  >
                    {message.photo ? (
                      <button
                        type="button"
                        className="msg__photo"
                        onClick={() => setViewer(message.photo)}
                        aria-label="Ampliar foto"
                      >
                        <img src={message.photo} alt={message.caption || 'Foto enviada'} loading="lazy" />
                      </button>
                    ) : null}
                    {message.sticker ? (
                      <span
                        className="msg__sticker"
                        style={message.sticker.color ? { background: message.sticker.color } : undefined}
                      >
                        <span className="msg__sticker-emoji" aria-hidden="true">
                          {message.sticker.emoji}
                        </span>
                        {message.sticker.label ? (
                          <span className="msg__sticker-label">{message.sticker.label}</span>
                        ) : null}
                      </span>
                    ) : null}
                    {message.text ? <p className="msg__text">{message.text}</p> : null}
                    <span className="msg__time">
                      {formatTime(message.createdAt)}
                      {message.failed ? ' · no enviado' : message.sending ? ' · enviando…' : message.mine ? ' · ✓✓' : ''}
                    </span>
                  </div>
                </div>
              </React.Fragment>
            );
          })
        )}
        {typing ? (
          <div className="msg-row">
            <div className="msg msg--theirs msg--typing" aria-live="polite">
              <span className="dot" />
              <span className="dot" />
              <span className="dot" />
            </div>
          </div>
        ) : null}
        <div ref={bottomRef} />
      </div>

      {jump ? (
        <button
          type="button"
          className="chat__jump"
          onClick={() => bottomRef.current?.scrollIntoView({ behavior: 'smooth' })}
          aria-label="Ir al último mensaje"
        >
          ↓
        </button>
      ) : null}

      {error ? (
        <div className="alert" style={{ margin: '0 16px 8px' }}>
          {error}
        </div>
      ) : null}

      {partner ? (
        <div className="quick-emoji">
          {QUICK.map((emoji) => (
            <button
              key={emoji}
              type="button"
              className="quick-emoji__btn"
              onClick={() => sendText(emoji)}
              aria-label={`Enviar ${emoji}`}
            >
              {emoji}
            </button>
          ))}
        </div>
      ) : null}

      {stickersOpen ? (
        <section className="sticker-panel" aria-label="Stickers personalizados">
          <div className="sticker-panel__head">
            <b>Stickers personalizados</b>
            <button
              type="button"
              className="icon-btn icon-btn--round"
              onClick={() => setStickersOpen(false)}
              aria-label="Cerrar stickers"
            >
              ✕
            </button>
          </div>
          {myStickers.length ? (
            <div className="sticker-grid">
              {myStickers.map((sticker) => (
                <div className="sticker-chip" key={sticker.id}>
                  <button
                    type="button"
                    className="sticker-chip__send"
                    style={sticker.color ? { background: sticker.color } : undefined}
                    onClick={() => sendSticker(sticker)}
                    disabled={!partner || busy}
                    aria-label={`Enviar sticker ${sticker.label || sticker.emoji}`}
                  >
                    <span className="sticker-chip__emoji" aria-hidden="true">
                      {sticker.emoji}
                    </span>
                    {sticker.label ? <span className="sticker-chip__label">{sticker.label}</span> : null}
                  </button>
                  <button
                    type="button"
                    className="sticker-chip__del"
                    onClick={() => setMyStickers(removeSticker(me.id, sticker.id))}
                    aria-label={`Borrar sticker ${sticker.label || sticker.emoji}`}
                  >
                    ✕
                  </button>
                </div>
              ))}
            </div>
          ) : (
            <p className="small muted">
              Todavía no tienes stickers. Crea el primero: elige un emoji, ponle un texto y un color.
            </p>
          )}
          <form className="sticker-form" onSubmit={createSticker}>
            <div className="sticker-form__row">
              <input
                className="sticker-form__emoji"
                value={newEmoji}
                onChange={(event) => setNewEmoji(event.target.value)}
                maxLength={8}
                aria-label="Emoji del sticker"
              />
              <input
                className="sticker-form__text"
                value={newLabel}
                onChange={(event) => setNewLabel(event.target.value)}
                maxLength={24}
                placeholder="Texto del sticker (opcional)"
                aria-label="Texto del sticker"
              />
            </div>
            <div className="sticker-form__row">
              {STICKER_EMOJI.slice(0, 8).map((emoji) => (
                <button
                  key={emoji}
                  type="button"
                  className="sticker-emoji-opt"
                  onClick={() => setNewEmoji(emoji)}
                  aria-label={`Usar ${emoji}`}
                >
                  {emoji}
                </button>
              ))}
            </div>
            <div className="sticker-form__row">
              {STICKER_COLORS.map((color) => (
                <button
                  key={color}
                  type="button"
                  className={`sticker-color ${newColor === color ? 'sticker-color--active' : ''}`}
                  style={{ background: color }}
                  onClick={() => setNewColor(color)}
                  aria-label={`Color ${color}`}
                />
              ))}
            </div>
            <div className="sticker-form__row">
              <button className="btn btn--primary" type="submit">
                Guardar sticker
              </button>
              <span className="tiny muted">Se queda guardado en este dispositivo.</span>
            </div>
          </form>
        </section>
      ) : null}

      <form className="composer" onSubmit={send}>
        <button
          type="button"
          className={`composer__icon ${stickersOpen ? 'composer__icon--on' : ''}`}
          onClick={() => setStickersOpen((open) => !open)}
          aria-label="Stickers personalizados"
          aria-expanded={stickersOpen}
        >
          🎨
        </button>
        <button
          type="button"
          className="composer__icon"
          onClick={() => fileRef.current?.click()}
          disabled={!partner || uploading}
          aria-label="Enviar una foto"
        >
          {uploading ? '⏳' : '📷'}
        </button>
        <input ref={fileRef} type="file" accept="image/*" hidden onChange={sendPhoto} />
        <input
          className="composer__input"
          value={draft}
          onChange={handleDraft}
          placeholder={pendingInvite ? 'Tu pareja aún no se ha unido…' : 'Escribe algo bonito…'}
          maxLength={2000}
          aria-label="Mensaje"
          disabled={!partner}
        />
        <button
          className="composer__send"
          type="submit"
          disabled={busy || !draft.trim() || !partner}
          aria-label="Enviar mensaje"
        >
          {busy ? '…' : '➤'}
        </button>
      </form>

      {viewer ? (
        <div className="lightbox" role="dialog" aria-modal="true" onClick={() => setViewer(null)}>
          <img src={viewer} alt="Foto ampliada" />
          <button type="button" className="lightbox__close" aria-label="Cerrar">
            ✕
          </button>
        </div>
      ) : null}
    </div>
  );
}
