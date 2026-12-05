import React, { useEffect, useRef, useState } from 'react';
import { api } from '../api.js';
import { useApp } from '../context.js';
import { decryptText, encryptText } from '../crypto.js';
import { fileToDataUrl } from '../media.js';
import { formatDate } from '../utils.js';

export default function Photos() {
  const { me, cryptoKey, goTo, partner } = useApp();
  const [photos, setPhotos] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [viewer, setViewer] = useState(null);
  const fileRef = useRef(null);

  async function load() {
    const { photos: list } = await api('/photos');
    const decoded = await Promise.all(
      list.map(async (item) => {
        const raw = await decryptText(cryptoKey, item.iv, item.ct);
        let data = { p: raw, t: '' };
        try {
          const parsed = JSON.parse(raw);
          if (parsed && typeof parsed === 'object') data = { p: parsed.p || '', t: parsed.t || '' };
        } catch {
          /* foto antigua sin datos extra */
        }
        return { id: item.id, mine: item.senderId === me.id, createdAt: item.createdAt, ...data };
      }),
    );
    return decoded.filter((item) => item.p).reverse();
  }

  useEffect(() => {
    let alive = true;
    (async () => {
      try {
        const decoded = await load();
        if (alive) setPhotos(decoded);
      } catch (err) {
        if (alive) setError(err.message);
      } finally {
        if (alive) setLoading(false);
      }
    })();
    return () => {
      alive = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [cryptoKey]);

  async function upload(event) {
    const file = event.target.files?.[0];
    event.target.value = '';
    if (!file) return;
    setBusy(true);
    setError('');
    try {
      const dataUrl = await fileToDataUrl(file, { max: 1400, quality: 0.84 });
      const payload = JSON.stringify({ p: dataUrl, t: '' });
      const { iv, ct } = await encryptText(cryptoKey, payload);
      await api('/messages', { method: 'POST', body: { iv, ct, kind: 'photo' } });
      const decoded = await load();
      setPhotos(decoded);
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="stack">
      <section className="card card--glow">
        <div className="row row--between">
          <div>
            <p className="eyebrow">Vuestra galería</p>
            <h2 className="h2">Fotos</h2>
            <p className="muted small">Cifradas de extremo a extremo: viajan como texto ilegible.</p>
          </div>
          <button type="button" className="btn btn--ghost btn--sm" onClick={() => goTo('more')}>
            ← Más
          </button>
        </div>
        <button type="button" className="btn btn--primary btn--block" onClick={() => fileRef.current?.click()} disabled={busy}>
          {busy ? 'Cifrando y subiendo…' : '📷 Subir una foto'}
        </button>
        <input ref={fileRef} type="file" accept="image/*" hidden onChange={upload} />
      </section>

      {error ? <p className="note note--error">{error}</p> : null}

      {loading ? <p className="muted small">Descifrando vuestras fotos…</p> : null}

      {!loading && photos.length === 0 ? (
        <section className="card empty">
          <span aria-hidden="true">🖼️</span>
          <p className="muted small">
            Aún no hay fotos. Sube la primera, o mándala desde el chat con {partner?.name || 'tu pareja'}.
          </p>
        </section>
      ) : null}

      <div className="photo-grid">
        {photos.map((photo) => (
          <button type="button" key={photo.id} className="photo-tile" onClick={() => setViewer(photo)}>
            <img src={photo.p} alt={photo.t || 'Foto compartida'} loading="lazy" />
            <span className="photo-tile__meta">
              {photo.mine ? 'Tú' : partner?.name || 'Tu pareja'} · {formatDate(photo.createdAt, { day: 'numeric', month: 'short' })}
            </span>
          </button>
        ))}
      </div>

      {viewer ? (
        <div className="lightbox" role="dialog" aria-modal="true" onClick={() => setViewer(null)}>
          <img src={viewer.p} alt={viewer.t || 'Foto ampliada'} />
          <button type="button" className="lightbox__close" aria-label="Cerrar">
            ✕
          </button>
        </div>
      ) : null}
    </div>
  );
}
