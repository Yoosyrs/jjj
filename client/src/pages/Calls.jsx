import React, { useCallback, useEffect, useRef, useState } from 'react';
import { api } from '../api.js';
import { useApp } from '../context.js';
import { initials } from '../utils.js';

const ICE = {
  iceServers: [
    { urls: ['stun:stun.l.google.com:19302', 'stun:stun1.l.google.com:19302'] },
  ],
};

function mmss(total) {
  const m = Math.floor(total / 60);
  const s = total % 60;
  return `${m}:${String(s).padStart(2, '0')}`;
}

export default function Calls({ session, onEnd }) {
  const { me, partner, subscribe } = useApp();
  const video = Boolean(session?.video);
  const role = session?.role || 'caller';
  const [status, setStatus] = useState(role === 'caller' ? 'Llamando…' : 'Conectando…');
  const [error, setError] = useState('');
  const [seconds, setSeconds] = useState(0);
  const [muted, setMuted] = useState(false);
  const [camOn, setCamOn] = useState(video);
  const [attempt, setAttempt] = useState(0);

  const localRef = useRef(null);
  const remoteRef = useRef(null);
  const pcRef = useRef(null);
  const streamRef = useRef(null);
  const pendingIce = useRef([]);
  const endedRef = useRef(false);
  const roleRef = useRef(role);

  const send = useCallback(async (type, payload = {}) => {
    try {
      await api('/call/signal', { method: 'POST', body: { type, payload } });
    } catch {
      /* si falla la señalización, la llamada se cerrará sola */
    }
  }, []);

  const finish = useCallback(
    (notify = true) => {
      if (endedRef.current) return;
      endedRef.current = true;
      if (notify) send('hangup');
      streamRef.current?.getTracks().forEach((track) => track.stop());
      pcRef.current?.close();
      pcRef.current = null;
      onEnd?.();
    },
    [onEnd, send],
  );

  useEffect(() => {
    let cancelled = false;
    let pc = null;
    let off = () => {};

    async function flushIce() {
      const queue = pendingIce.current;
      pendingIce.current = [];
      for (const candidate of queue) {
        try {
          await pc.addIceCandidate(candidate);
        } catch {
          /* candidato antiguo */
        }
      }
    }

    async function makeOffer() {
      const offer = await pc.createOffer();
      await pc.setLocalDescription(offer);
      setStatus('Conectando…');
      await send('offer', { sdp: pc.localDescription });
    }

    async function start() {
      try {
        const stream = await navigator.mediaDevices.getUserMedia({
          audio: true,
          video: video ? { facingMode: 'user', width: { ideal: 1280 }, height: { ideal: 720 } } : false,
        });
        if (cancelled) {
          stream.getTracks().forEach((track) => track.stop());
          return;
        }
        streamRef.current = stream;
        if (localRef.current) localRef.current.srcObject = stream;

        pc = new RTCPeerConnection(ICE);
        pcRef.current = pc;
        stream.getTracks().forEach((track) => pc.addTrack(track, stream));

        pc.ontrack = (event) => {
          if (remoteRef.current) remoteRef.current.srcObject = event.streams[0];
        };
        pc.onicecandidate = (event) => {
          if (event.candidate) send('ice', { candidate: event.candidate });
        };
        pc.onconnectionstatechange = () => {
          if (pc.connectionState === 'connected') setStatus('En llamada');
          if (pc.connectionState === 'failed') {
            setError('La conexión se ha cortado. Probad a llamar otra vez, mejor con buena cobertura.');
          }
        };

        off = subscribe(async (name, data) => {
          if (name !== 'call' || !data || data.from === me?.id) return;
          try {
            if (data.type === 'accept' && roleRef.current === 'caller') {
              await makeOffer();
            } else if (data.type === 'offer' && roleRef.current === 'callee') {
              await pc.setRemoteDescription(data.payload.sdp);
              await flushIce();
              const answer = await pc.createAnswer();
              await pc.setLocalDescription(answer);
              await send('answer', { sdp: pc.localDescription });
              setStatus('Conectando…');
            } else if (data.type === 'answer' && roleRef.current === 'caller') {
              await pc.setRemoteDescription(data.payload.sdp);
              await flushIce();
            } else if (data.type === 'ice') {
              const candidate = data.payload?.candidate;
              if (!candidate) return;
              if (pc.remoteDescription) {
                await pc.addIceCandidate(candidate).catch(() => {});
              } else {
                pendingIce.current.push(candidate);
              }
            } else if (data.type === 'hangup' || data.type === 'decline') {
              setStatus(data.type === 'decline' ? 'Llamada rechazada' : 'Llamada terminada');
              finish(false);
            }
          } catch {
            setError('No se pudo completar la llamada.');
          }
        });

        if (roleRef.current === 'caller') {
          await send('invite', { video });
        } else {
          await send('accept', { video });
        }
      } catch (err) {
        if (cancelled) return;
        const reason =
          err?.name === 'NotAllowedError'
            ? 'Has bloqueado la cámara o el micrófono. Actívalos en los permisos del navegador y vuelve a intentarlo.'
            : err?.name === 'NotFoundError'
              ? 'No encontramos cámara o micrófono en este dispositivo.'
              : 'No pudimos abrir la cámara o el micrófono.';
        setError(reason);
        setStatus('Sin conexión');
      }
    }

    start();

    return () => {
      cancelled = true;
      off();
      streamRef.current?.getTracks().forEach((track) => track.stop());
      pc?.close();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [attempt]);

  useEffect(() => {
    if (status !== 'En llamada') return undefined;
    const timer = setInterval(() => setSeconds((value) => value + 1), 1000);
    return () => clearInterval(timer);
  }, [status]);

  function toggleMute() {
    const tracks = streamRef.current?.getAudioTracks() || [];
    const next = !muted;
    tracks.forEach((track) => {
      track.enabled = !next;
    });
    setMuted(next);
  }

  function toggleCam() {
    const tracks = streamRef.current?.getVideoTracks() || [];
    const next = !camOn;
    tracks.forEach((track) => {
      track.enabled = next;
    });
    setCamOn(next);
  }

  return (
    <div className="call" role="dialog" aria-modal="true" aria-label={video ? 'Videollamada' : 'Llamada de voz'}>
      <div className="call__stage">
        <video ref={remoteRef} className="call__remote" autoPlay playsInline />
        {!video ? (
          <div className="call__avatar" aria-hidden="true">
            {initials(partner?.name)}
          </div>
        ) : null}
        {video ? <video ref={localRef} className="call__local" autoPlay playsInline muted /> : <video ref={localRef} hidden muted />}
        <div className="call__top">
          <p className="call__name">{partner?.name || 'Tu pareja'}</p>
          <p className="call__status">{status === 'En llamada' ? mmss(seconds) : status}</p>
        </div>
        {error ? (
          <div className="call__error">
            <p>{error}</p>
            <div className="row">
              <button type="button" className="btn btn--sm" onClick={() => setAttempt((n) => n + 1)}>
                Reintentar
              </button>
            </div>
          </div>
        ) : null}
      </div>

      <div className="call__bar">
        <button
          type="button"
          className={`call__btn ${muted ? 'call__btn--on' : ''}`}
          onClick={toggleMute}
          aria-label={muted ? 'Activar micrófono' : 'Silenciar micrófono'}
        >
          {muted ? '🔇' : '🎙️'}
        </button>
        {video ? (
          <button
            type="button"
            className={`call__btn ${camOn ? '' : 'call__btn--on'}`}
            onClick={toggleCam}
            aria-label={camOn ? 'Apagar cámara' : 'Encender cámara'}
          >
            {camOn ? '📹' : '🚫'}
          </button>
        ) : null}
        <button type="button" className="call__btn call__btn--end" onClick={() => finish(true)} aria-label="Colgar">
          📞
        </button>
      </div>
    </div>
  );
}
