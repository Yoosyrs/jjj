import React, { useEffect, useMemo, useRef, useState } from 'react';
import { api } from '../api.js';
import { useApp } from '../context.js';
import { decryptText, encryptText } from '../crypto.js';
import { FRAMES, fileToDataUrl, frameClass } from '../media.js';
import { formatDate } from '../utils.js';

const ICONS = ['💞', '🌙', '🎶', '✈️', '🎁', '🍕', '🌅', '😍', '🏖️', '📸', '🎬', '🌹'];

function monthLabel(value) {
  return new Date(value).toLocaleDateString('es', { month: 'long', year: 'numeric' });
}

export default function Memories() {
  const { me, partner, cryptoKey, subscribe } = useApp();
  const [items, setItems] = useState([]);
  const [loading, setLoading] = useState(true);
  const [form, setForm] = useState({ title: '', note: '', date: '', icon: '💞', photo: null, frame: 'amor' });
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [showForm, setShowForm] = useState(false);
  const photoRef = useRef(null);

  useEffect(() => {
    let alive = true;
    (async () => {
      try {
        const { memories } = await api('/memories');
        const decoded = await Promise.all(
          memories.map(async (item) => ({
            id: item.id,
            icon: item.icon,
            date: item.date,
            mine: item.authorId === me.id,
            title: await decryptText(cryptoKey, item.iv, item.ct),
            note: item.noteIv ? await decryptText(cryptoKey, item.noteIv, item.noteCt) : '',
            photo: item.photoIv ? await decryptText(cryptoKey, item.photoIv, item.photoCt) : null,
            frame: item.frame || null,
          })),
        );
        if (alive) setItems(decoded);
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
      if (event !== 'memory' || !data?.id) return;
      const decoded = {
        id: data.id,
        icon: data.icon,
        date: data.date,
        mine: false,
        title: await decryptText(cryptoKey, data.iv, data.ct),
        note: data.noteIv ? await decryptText(cryptoKey, data.noteIv, data.noteCt) : '',
        photo: data.photoIv ? await decryptText(cryptoKey, data.photoIv, data.photoCt) : null,
        frame: data.frame || null,
      };
      setItems((prev) => (prev.some((item) => item.id === decoded.id) ? prev : [decoded, ...prev]));
    });
  }, [subscribe, cryptoKey]);

  async function submit(event) {
    event.preventDefault();
    const title = form.title.trim();
    if (!title || busy) return;
    setBusy(true);
    setError('');
    try {
      const encryptedTitle = await encryptText(cryptoKey, title);
      const note = form.note.trim();
      const encryptedNote = note ? await encryptText(cryptoKey, note) : null;
      const encryptedPhoto = form.photo ? await encryptText(cryptoKey, form.photo) : null;
      const saved = await api('/memories', {
        method: 'POST',
        body: {
          icon: form.icon,
          date: form.date || new Date().toISOString().slice(0, 10),
          iv: encryptedTitle.iv,
          ct: encryptedTitle.ct,
          noteIv: encryptedNote?.iv,
          noteCt: encryptedNote?.ct,
          photoIv: encryptedPhoto?.iv,
          photoCt: encryptedPhoto?.ct,
          frame: encryptedPhoto ? form.frame : null,
        },
      });
      setItems((prev) => [
        {
          id: saved.id,
          icon: saved.icon,
          date: saved.date,
          mine: true,
          title,
          note,
          photo: form.photo,
          frame: form.frame,
        },
        ...prev,
      ]);
      setForm({ title: '', note: '', date: '', icon: '💞', photo: null, frame: 'amor' });
      setShowForm(false);
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  }

  async function pickPhoto(event) {
    const file = event.target.files?.[0];
    event.target.value = '';
    if (!file) return;
    try {
      const dataUrl = await fileToDataUrl(file, { max: 1200, quality: 0.82 });
      setForm((prev) => ({ ...prev, photo: dataUrl }));
    } catch (err) {
      setError(err.message);
    }
  }

  async function remove(id) {
    try {
      await api(`/memories/${id}`, { method: 'DELETE' });
      setItems((prev) => prev.filter((item) => item.id !== id));
    } catch (err) {
      setError(err.message);
    }
  }

  const timeline = useMemo(() => {
    const sorted = [...items].sort((a, b) => String(b.date).localeCompare(String(a.date)));
    const groups = [];
    for (const item of sorted) {
      const label = monthLabel(item.date);
      const last = groups[groups.length - 1];
      if (last && last.label === label) last.items.push(item);
      else groups.push({ label, items: [item] });
    }
    return groups;
  }, [items]);

  return (
    <div className="stack">
      <div className="hello">
        <p className="eyebrow">Vuestra historia</p>
        <h1>Recuerdos</h1>
        <p className="muted small">
          Todo lo que habéis vivido, también lo que está por venir.
          {partner ? ` ${items.length} ${items.length === 1 ? 'momento' : 'momentos'} guardados.` : ' Invita a tu pareja para compartirlos.'}
        </p>
      </div>

      <button
        type="button"
        className="btn btn--primary btn--block"
        onClick={() => setShowForm((value) => !value)}
      >
        {showForm ? 'Cerrar' : '＋ Nuevo recuerdo'}
      </button>

      {showForm ? (
        <form className="card stack" onSubmit={submit}>
          <p className="card__title">Guardar un momento</p>
          <div className="icon-picker">
            {ICONS.map((icon) => (
              <button
                key={icon}
                type="button"
                className={`icon-picker__btn ${form.icon === icon ? 'icon-picker__btn--active' : ''}`}
                onClick={() => setForm((prev) => ({ ...prev, icon }))}
                aria-label={`Icono ${icon}`}
              >
                {icon}
              </button>
            ))}
          </div>
          <label className="field">
            <span>Título</span>
            <input
              className="input"
              value={form.title}
              onChange={(event) => setForm((prev) => ({ ...prev, title: event.target.value }))}
              placeholder="Nuestra primera videollamada"
              maxLength={80}
              required
            />
          </label>
          <label className="field">
            <span>Fecha</span>
            <input
              className="input"
              type="date"
              value={form.date}
              onChange={(event) => setForm((prev) => ({ ...prev, date: event.target.value }))}
            />
          </label>
          <label className="field">
            <span>Nota (opcional)</span>
            <textarea
              className="textarea"
              value={form.note}
              onChange={(event) => setForm((prev) => ({ ...prev, note: event.target.value }))}
              placeholder="Lo que sentiste, lo que dijisteis…"
              maxLength={1000}
            />
          </label>

          <div className="field">
            <span>Foto (opcional)</span>
            <div className="row" style={{ gap: 10 }}>
              <button type="button" className="btn btn--ghost btn--sm" onClick={() => photoRef.current?.click()}>
                📷 {form.photo ? 'Cambiar foto' : 'Añadir foto'}
              </button>
              {form.photo ? (
                <button
                  type="button"
                  className="link-btn"
                  onClick={() => setForm((prev) => ({ ...prev, photo: null }))}
                >
                  Quitar
                </button>
              ) : null}
            </div>
            <input ref={photoRef} type="file" accept="image/*" className="sr-only" onChange={pickPhoto} />
          </div>

          {form.photo ? (
            <>
              <div className="frame-grid" role="radiogroup" aria-label="Marco de la foto">
                {FRAMES.map((item) => (
                  <button
                    key={item.id}
                    type="button"
                    role="radio"
                    aria-checked={form.frame === item.id}
                    className={`frame-chip ${form.frame === item.id ? 'frame-chip--active' : ''}`}
                    onClick={() => setForm((prev) => ({ ...prev, frame: item.id }))}
                  >
                    <span aria-hidden="true">{item.emoji}</span>
                    {item.name}
                  </button>
                ))}
              </div>
              <div className={`memory__photo memory__photo--preview ${frameClass(form.frame)}`}>
                <img src={form.photo} alt="Vista previa" />
              </div>
            </>
          ) : null}
          {error ? <div className="alert">{error}</div> : null}
          <button className="btn btn--primary btn--block" type="submit" disabled={busy || !form.title.trim()}>
            {busy ? 'Cifrando…' : 'Guardar cifrado'}
          </button>
        </form>
      ) : null}

      {error && !showForm ? <div className="alert">{error}</div> : null}

      {loading ? (
        <p className="muted small center">Abriendo el álbum…</p>
      ) : items.length === 0 ? (
        <div className="empty card">
          <span className="empty__mark" aria-hidden="true">
            📖
          </span>
          <p className="card__title">Aún no hay recuerdos</p>
          <p className="small muted">
            Empieza por el día en que os conocisteis, o por el próximo abrazo que os espera.
          </p>
        </div>
      ) : (
        <div className="timeline">
          {timeline.map((group) => (
            <section key={group.label} className="timeline__group">
              <h2 className="timeline__month">{group.label}</h2>
              <div className="timeline__items">
                {group.items.map((item) => (
                  <article key={item.id} className="timeline__item">
                    <span className="timeline__dot" aria-hidden="true">
                      {item.icon}
                    </span>
                    <div className="card memory">
                      <div className="memory__head">
                        <div style={{ flex: 1 }}>
                          <h3 className="memory__title">{item.title}</h3>
                          <p className="tiny muted">
                            {formatDate(item.date, { day: 'numeric', month: 'long', year: 'numeric' })}
                            {item.mine ? ' · lo guardaste tú' : ` · ${partner?.name || 'tu pareja'}`}
                          </p>
                        </div>
                        {item.mine ? (
                          <button
                            type="button"
                            className="link-btn"
                            onClick={() => remove(item.id)}
                            aria-label="Borrar recuerdo"
                          >
                            Borrar
                          </button>
                        ) : null}
                      </div>
                      {item.photo ? (
                        <div className={`memory__photo ${frameClass(item.frame)}`}>
                          <img src={item.photo} alt={item.title} loading="lazy" />
                        </div>
                      ) : null}
                      {item.note ? (
                        <p className="small" style={{ marginTop: 10 }}>
                          {item.note}
                        </p>
                      ) : null}
                    </div>
                  </article>
                ))}
              </div>
            </section>
          ))}
        </div>
      )}
    </div>
  );
}
