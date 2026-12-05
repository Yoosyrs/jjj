import React, { useEffect, useRef, useState } from 'react';
import { api } from '../api.js';
import { useApp } from '../context.js';
import { decryptText, encryptText } from '../crypto.js';
import { formatTime } from '../utils.js';

export default function Chat() {
  const { me, partner, pair, cryptoKey, subscribe } = useApp();
  const [messages, setMessages] = useState([]);
  const [draft, setDraft] = useState('');
  const [busy, setBusy] = useState(false);
  const [typing, setTyping] = useState('');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const bottomRef = useRef(null);
  const typingTimer = useRef(null);
  const lastPing = useRef(0);

  useEffect(() => {
    let alive = true;
    (async () => {
      try {
        const { messages: list } = await api('/messages');
        const decoded = await Promise.all(
          list.map(async (item) => ({
            id: item.id,
            mine: item.senderId === me.id,
            text: await decryptText(cryptoKey, item.iv, item.ct),
            createdAt: item.createdAt,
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
        const text = await decryptText(cryptoKey, data.iv, data.ct);
        setMessages((prev) => {
          if (prev.some((item) => item.id === data.id)) return prev;
          return [...prev, { id: data.id, mine: false, text, createdAt: data.createdAt }];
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

  function handleDraft(event) {
    setDraft(event.target.value);
    const now = Date.now();
    if (now - lastPing.current > 2500) {
      lastPing.current = now;
      api('/typing', { method: 'POST' }).catch(() => {});
    }
  }

  async function send(event) {
    event.preventDefault();
    const text = draft.trim();
    if (!text || busy) return;
    setBusy(true);
    setError('');
    setDraft('');
    const localId = `local-${Date.now()}`;
    setMessages((prev) => [
      ...prev,
      { id: localId, mine: true, text, createdAt: new Date().toISOString() },
    ]);
    try {
      const { iv, ct } = await encryptText(cryptoKey, text);
      const saved = await api('/messages', { method: 'POST', body: { iv, ct } });
      setMessages((prev) =>
        prev.map((item) =>
          item.id === localId ? { ...item, id: saved.id, createdAt: saved.createdAt } : item,
        ),
      );
    } catch (err) {
      setMessages((prev) => prev.map((item) => (item.id === localId ? { ...item, failed: true } : item)));
      setError(err.message);
    } finally {
      setBusy(false);
    }
  }

  const pendingInvite = pair.pendingInvite;

  return (
    <div className="chat">
      <header className="chat__head">
        <div className="chat__who">
          <span className="avatar">{partner?.name?.[0]?.toUpperCase() || '💌'}</span>
          <div>
            <div className="chat__name">{partner?.name || 'Esperando a tu pareja'}</div>
            <div className="tiny muted">
              {typing ? 'escribiendo…' : '🔐 cifrado de extremo a extremo'}
            </div>
          </div>
        </div>
      </header>

      <div className="chat__body">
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
            const gap = !previous || previous.mine !== message.mine;
            return (
              <div key={message.id} className={`msg-row ${message.mine ? 'msg-row--mine' : ''}`}>
                <div
                  className={`msg ${message.mine ? 'msg--mine' : ''} ${message.failed ? 'msg--failed' : ''}`}
                >
                  <p className="msg__text">{message.text}</p>
                  <span className="msg__time">
                    {formatTime(message.createdAt)}
                    {message.failed ? ' · no enviado' : ''}
                  </span>
                </div>
                {gap ? null : <span className="sr-only">.</span>}
              </div>
            );
          })
        )}
        {typing ? (
          <div className="msg-row">
            <div className="msg msg--typing" aria-live="polite">
              <span className="dot" />
              <span className="dot" />
              <span className="dot" />
            </div>
          </div>
        ) : null}
        <div ref={bottomRef} />
      </div>

      {error ? (
        <div className="alert" style={{ margin: '0 16px 8px' }}>
          {error}
        </div>
      ) : null}

      <form className="composer" onSubmit={send}>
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
    </div>
  );
}
