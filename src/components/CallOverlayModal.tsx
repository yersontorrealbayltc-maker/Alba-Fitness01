import React, { useEffect, useRef, useState } from 'react';
import {
  Mic,
  MicOff,
  Phone,
  PhoneOff,
  RefreshCw,
  SignalLow,
  Video,
  VideoOff,
  X,
} from 'lucide-react';
import { auth } from '../firebase';
import {
  acceptCallWithAnswer,
  addCallIceCandidate,
  createCallSession,
  endOrDeclineCallSession,
  subscribeCallIceCandidates,
  subscribeCallSession,
  updateCallAudioFallback,
} from '../services/gymService';
import { CallType, PublicProfile, UserProfile, WebRtcCallSession } from '../types';
import { SocialAvatar } from './VerifiedBadge';

interface CallOverlayModalProps {
  currentUser: UserProfile;
  partner: PublicProfile;
  convId: string;
  initialCallId?: string;
  direction: 'outgoing' | 'incoming';
  initialCallType: CallType;
  onClose: () => void;
}

const RTC_CONFIG: RTCConfiguration = {
  iceServers: [
    { urls: 'stun:stun.l.google.com:19302' },
    { urls: 'stun:stun1.l.google.com:19302' },
  ],
  iceCandidatePoolSize: 4,
};

async function resolveIceConfiguration(): Promise<RTCConfiguration> {
  try {
    const token = await auth.currentUser?.getIdToken();
    if (!token) return RTC_CONFIG;
    const res = await fetch('/api/webrtc/ice-config', {
      headers: { Authorization: `Bearer ${token}` },
      signal: AbortSignal.timeout(3500),
    });
    if (!res.ok) return RTC_CONFIG;
    const body = (await res.json()) as { iceServers?: RTCIceServer[] };
    if (Array.isArray(body.iceServers) && body.iceServers.length > 0) {
      return { iceServers: body.iceServers, iceCandidatePoolSize: 4 };
    }
  } catch {
    // Graceful fallback to STUN-only if offline or backend unavailable
  }
  return RTC_CONFIG;
}

export const CallOverlayModal: React.FC<CallOverlayModalProps> = ({
  currentUser,
  partner,
  convId,
  initialCallId,
  direction,
  initialCallType,
  onClose,
}) => {
  const [activeCallId, setActiveCallId] = useState<string>(initialCallId || '');
  const [session, setSession] = useState<WebRtcCallSession | null>(null);
  const [isMicMuted, setIsMicMuted] = useState(false);
  const [isVideoEnabled, setIsVideoEnabled] = useState(initialCallType === 'video');
  const [facingMode, setFacingMode] = useState<'user' | 'environment'>('user');
  const [audioOnlyFallback, setAudioOnlyFallback] = useState(initialCallType === 'audio');
  const [connectionLabel, setConnectionLabel] = useState(
    direction === 'outgoing' ? 'Preparando llamada...' : 'Llamada entrante'
  );
  const [errorMsg, setErrorMsg] = useState('');
  const [elapsedSeconds, setElapsedSeconds] = useState(0);
  const [hasAcceptedIncoming, setHasAcceptedIncoming] = useState(direction === 'outgoing');

  const localVideoRef = useRef<HTMLVideoElement | null>(null);
  const remoteVideoRef = useRef<HTMLVideoElement | null>(null);
  const remoteAudioRef = useRef<HTMLAudioElement | null>(null);

  const pcRef = useRef<RTCPeerConnection | null>(null);
  const localStreamRef = useRef<MediaStream | null>(null);
  const remoteStreamRef = useRef<MediaStream | null>(null);
  const activeCallIdRef = useRef<string>(initialCallId || '');
  const bufferedLocalIceRef = useRef<string[]>([]);
  const appliedRemoteSdpRef = useRef<string>('');
  const seenCandidateIdsRef = useRef<Set<string>>(new Set());
  const pendingIceCandidatesRef = useRef<RTCIceCandidateInit[]>([]);
  const mountedRef = useRef(true);

  const cleanupMedia = () => {
    try {
      pcRef.current?.close();
    } catch {
      // Ignore peer cleanup error
    }
    pcRef.current = null;
    if (localStreamRef.current) {
      localStreamRef.current.getTracks().forEach((t) => t.stop());
      localStreamRef.current = null;
    }
    remoteStreamRef.current = null;
  };

  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
      cleanupMedia();
    };
  }, []);

  useEffect(() => {
    if (session?.status !== 'active') return;
    const timer = window.setInterval(() => {
      setElapsedSeconds((prev) => prev + 1);
    }, 1000);
    return () => window.clearInterval(timer);
  }, [session?.status]);

  const attachLocalStream = (stream: MediaStream) => {
    localStreamRef.current = stream;
    if (localVideoRef.current) {
      localVideoRef.current.srcObject = stream;
    }
  };

  const setupPeerConnection = async (
    wantVideo: boolean,
    participants: string[]
  ): Promise<RTCPeerConnection> => {
    if (pcRef.current) return pcRef.current;

    if (!navigator.mediaDevices?.getUserMedia || typeof RTCPeerConnection === 'undefined') {
      throw new Error('Tu navegador o dispositivo no soporta llamadas WebRTC.');
    }

    const constraints: MediaStreamConstraints = {
      audio: {
        echoCancellation: true,
        noiseSuppression: true,
        autoGainControl: true,
      },
      video: wantVideo
        ? {
            facingMode,
            width: { ideal: 640, max: 854 },
            height: { ideal: 480, max: 480 },
            frameRate: { ideal: 24, max: 30 },
          }
        : false,
    };

    let stream: MediaStream;
    try {
      stream = await navigator.mediaDevices.getUserMedia(constraints);
    } catch {
      if (wantVideo) {
        stream = await navigator.mediaDevices.getUserMedia({ audio: true, video: false });
        setIsVideoEnabled(false);
        setAudioOnlyFallback(true);
      } else {
        throw new Error('No se pudo acceder al micrófono. Verifica los permisos.');
      }
    }

    attachLocalStream(stream);

    const dynamicRtcConfig = await resolveIceConfiguration();
    const pc = new RTCPeerConnection(dynamicRtcConfig);
    pcRef.current = pc;

    const remoteStream = new MediaStream();
    remoteStreamRef.current = remoteStream;

    stream.getTracks().forEach((track) => {
      pc.addTrack(track, stream);
    });

    pc.ontrack = (event) => {
      event.streams[0]?.getTracks().forEach((track) => {
        remoteStream.addTrack(track);
      });
      if (!event.streams[0]) {
        remoteStream.addTrack(event.track);
      }
      if (remoteVideoRef.current) {
        remoteVideoRef.current.srcObject = remoteStream;
      }
      if (remoteAudioRef.current) {
        remoteAudioRef.current.srcObject = remoteStream;
      }
    };

    pc.onicecandidate = (event) => {
      if (!event.candidate) return;
      const candJson = JSON.stringify(event.candidate.toJSON());
      const currentId = activeCallIdRef.current;
      if (currentId) {
        addCallIceCandidate({
          convId,
          callId: currentId,
          participants,
          senderId: currentUser.uid,
          candidateJson: candJson,
        }).catch(() => {});
      } else {
        bufferedLocalIceRef.current.push(candJson);
      }
    };

    pc.onconnectionstatechange = () => {
      if (!mountedRef.current) return;
      const state = pc.connectionState;
      if (state === 'connected') {
        setConnectionLabel('Conectado');
      } else if (state === 'connecting') {
        setConnectionLabel('Conectando...');
      } else if (state === 'disconnected') {
        setConnectionLabel('Red inestable · Audio prioritario');
        if (isVideoEnabled) {
          handleDowngradeToAudioOnly(true);
        }
      } else if (state === 'failed') {
        setConnectionLabel('Reconectando...');
      }
    };

    return pc;
  };

  // Outgoing caller creates offer & Firestore signaling doc
  useEffect(() => {
    if (direction !== 'outgoing') return;
    let cancelled = false;
    const initOutgoing = async () => {
      try {
        const participants =
          currentUser.uid < partner.uid
            ? [currentUser.uid, partner.uid]
            : [partner.uid, currentUser.uid];
        const pc = await setupPeerConnection(initialCallType === 'video', participants);
        if (cancelled) return;
        const offer = await pc.createOffer();
        await pc.setLocalDescription(offer);
        const created = await createCallSession({
          callerProfile: currentUser,
          callee: partner,
          callType: initialCallType,
          offerSdp: JSON.stringify(offer),
        });
        if (cancelled || !mountedRef.current) {
          await endOrDeclineCallSession(created.convId, created.callId, 'ended').catch(() => {});
          return;
        }
        activeCallIdRef.current = created.callId;
        setActiveCallId(created.callId);
        setConnectionLabel('Llamando...');

        // Flush any ICE candidates gathered before Firestore callId returned
        while (bufferedLocalIceRef.current.length > 0) {
          const candJson = bufferedLocalIceRef.current.shift();
          if (candJson) {
            await addCallIceCandidate({
              convId: created.convId,
              callId: created.callId,
              participants,
              senderId: currentUser.uid,
              candidateJson: candJson,
            }).catch(() => {});
          }
        }
      } catch (err) {
        if (!cancelled && mountedRef.current) {
          setErrorMsg(err instanceof Error ? err.message : 'No se pudo iniciar la llamada.');
        }
      }
    };
    initOutgoing();
    return () => {
      cancelled = true;
    };
  }, [direction]);

  // Subscribe to signaling call doc once activeCallId is set
  useEffect(() => {
    if (!activeCallId) return;
    const unsub = subscribeCallSession(convId, activeCallId, async (next) => {
      if (!mountedRef.current) return;
      setSession(next);
      if (!next) return;

      if (next.status === 'ended' || next.status === 'declined' || next.status === 'missed') {
        setConnectionLabel(
          next.status === 'declined'
            ? 'Llamada rechazada'
            : next.status === 'missed'
            ? 'Sin respuesta'
            : 'Llamada finalizada'
        );
        cleanupMedia();
        window.setTimeout(() => {
          if (mountedRef.current) onClose();
        }, 900);
        return;
      }

      if (next.audioOnlyFallback) {
        setAudioOnlyFallback(true);
      }

      if (
        direction === 'outgoing' &&
        next.answerSdp &&
        appliedRemoteSdpRef.current !== next.answerSdp &&
        pcRef.current
      ) {
        try {
          appliedRemoteSdpRef.current = next.answerSdp;
          const desc = JSON.parse(next.answerSdp) as RTCSessionDescriptionInit;
          await pcRef.current.setRemoteDescription(new RTCSessionDescription(desc));
          while (pendingIceCandidatesRef.current.length > 0) {
            const c = pendingIceCandidatesRef.current.shift();
            if (c) await pcRef.current.addIceCandidate(new RTCIceCandidate(c)).catch(() => {});
          }
          setConnectionLabel('Conectado');
        } catch (err) {
          setErrorMsg(err instanceof Error ? err.message : 'Error sincronizando respuesta WebRTC.');
        }
      }
    });
    return unsub;
  }, [convId, activeCallId, direction]);

  // Subscribe to ICE candidates from partner
  useEffect(() => {
    if (!activeCallId) return;
    const unsub = subscribeCallIceCandidates(convId, activeCallId, currentUser.uid, async (items) => {
      for (const item of items) {
        if (item.senderId === currentUser.uid || seenCandidateIdsRef.current.has(item.id)) {
          continue;
        }
        seenCandidateIdsRef.current.add(item.id);
        try {
          const parsed = JSON.parse(item.candidateJson) as RTCIceCandidateInit;
          if (pcRef.current && pcRef.current.remoteDescription) {
            await pcRef.current.addIceCandidate(new RTCIceCandidate(parsed)).catch(() => {});
          } else {
            pendingIceCandidatesRef.current.push(parsed);
          }
        } catch {
          // Ignore malformed candidate
        }
      }
    });
    return unsub;
  }, [convId, activeCallId, currentUser.uid]);

  const handleAcceptIncoming = async () => {
    if (!session?.offerSdp || !activeCallId) {
      setErrorMsg('Esperando señal de oferta de la llamada...');
      return;
    }
    try {
      setHasAcceptedIncoming(true);
      setConnectionLabel('Conectando...');
      const pc = await setupPeerConnection(
        session.callType === 'video',
        session.participants
      );
      const offer = JSON.parse(session.offerSdp) as RTCSessionDescriptionInit;
      appliedRemoteSdpRef.current = session.offerSdp;
      await pc.setRemoteDescription(new RTCSessionDescription(offer));
      while (pendingIceCandidatesRef.current.length > 0) {
        const c = pendingIceCandidatesRef.current.shift();
        if (c) await pc.addIceCandidate(new RTCIceCandidate(c)).catch(() => {});
      }
      const answer = await pc.createAnswer();
      await pc.setLocalDescription(answer);
      await acceptCallWithAnswer(convId, activeCallId, JSON.stringify(answer));
      setConnectionLabel('Conectado');
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'No se pudo aceptar la llamada.');
    }
  };

  const handleToggleMic = () => {
    const nextMuted = !isMicMuted;
    setIsMicMuted(nextMuted);
    localStreamRef.current?.getAudioTracks().forEach((track) => {
      track.enabled = !nextMuted;
    });
  };

  const handleDowngradeToAudioOnly = async (automatic = false) => {
    setAudioOnlyFallback(true);
    setIsVideoEnabled(false);
    localStreamRef.current?.getVideoTracks().forEach((track) => {
      track.enabled = false;
    });
    if (automatic) {
      setConnectionLabel('Modo solo audio activo (ahorro de datos)');
    }
    if (activeCallIdRef.current) {
      await updateCallAudioFallback(convId, activeCallIdRef.current, true).catch(() => {});
    }
  };

  const handleToggleVideo = async () => {
    if (audioOnlyFallback && !isVideoEnabled) {
      setAudioOnlyFallback(false);
      if (activeCallIdRef.current) {
        await updateCallAudioFallback(convId, activeCallIdRef.current, false).catch(() => {});
      }
    }
    const videoTracks = localStreamRef.current?.getVideoTracks() || [];
    if (videoTracks.length > 0) {
      const nextEnabled = !isVideoEnabled;
      videoTracks.forEach((t) => {
        t.enabled = nextEnabled;
      });
      setIsVideoEnabled(nextEnabled);
      return;
    }
    // Acquire camera track if started in audio mode
    if (!isVideoEnabled && pcRef.current) {
      try {
        const camStream = await navigator.mediaDevices.getUserMedia({
          video: {
            facingMode,
            width: { ideal: 640, max: 854 },
            height: { ideal: 480, max: 480 },
            frameRate: { ideal: 24, max: 30 },
          },
        });
        const camTrack = camStream.getVideoTracks()[0];
        if (camTrack && localStreamRef.current) {
          localStreamRef.current.addTrack(camTrack);
          pcRef.current.addTrack(camTrack, localStreamRef.current);
          if (localVideoRef.current) {
            localVideoRef.current.srcObject = localStreamRef.current;
          }
          setIsVideoEnabled(true);
        }
      } catch {
        setErrorMsg('No se pudo activar la cámara en este dispositivo.');
      }
    }
  };

  const handleFlipCamera = async () => {
    if (!isVideoEnabled || !pcRef.current || !localStreamRef.current) return;
    const nextFacing = facingMode === 'user' ? 'environment' : 'user';
    try {
      const nextStream = await navigator.mediaDevices.getUserMedia({
        video: {
          facingMode: nextFacing,
          width: { ideal: 640, max: 854 },
          height: { ideal: 480, max: 480 },
          frameRate: { ideal: 24, max: 30 },
        },
      });
      const newTrack = nextStream.getVideoTracks()[0];
      if (!newTrack) return;

      const sender = pcRef.current
        .getSenders()
        .find((s) => s.track && s.track.kind === 'video');
      if (sender) {
        await sender.replaceTrack(newTrack);
      }

      localStreamRef.current.getVideoTracks().forEach((oldTrack) => {
        oldTrack.stop();
        localStreamRef.current?.removeTrack(oldTrack);
      });
      localStreamRef.current.addTrack(newTrack);
      if (localVideoRef.current) {
        localVideoRef.current.srcObject = localStreamRef.current;
      }
      setFacingMode(nextFacing);
    } catch {
      setErrorMsg('Este dispositivo solo dispone de una cámara accesible.');
    }
  };

  const handleHangUp = async () => {
    const nextStatus =
      direction === 'incoming' && !hasAcceptedIncoming ? 'declined' : 'ended';
    cleanupMedia();
    if (activeCallIdRef.current) {
      await endOrDeclineCallSession(convId, activeCallIdRef.current, nextStatus).catch(() => {});
    }
    onClose();
  };

  const formatDuration = (totalSec: number) => {
    const mins = Math.floor(totalSec / 60);
    const secs = totalSec % 60;
    return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/90 md:backdrop-blur-md p-0 md:p-6"
      role="dialog"
      aria-modal="true"
      aria-label="Llamada en curso"
    >
      <div className="relative w-full h-full md:h-auto md:max-w-lg md:rounded-3xl bg-[#111315] text-white border border-white/10 overflow-hidden flex flex-col justify-between min-h-[520px] shadow-2xl">
        {/* Remote Audio Sink */}
        <audio ref={remoteAudioRef} autoPlay playsInline />

        {/* Header */}
        <div className="relative z-10 flex items-center justify-between px-5 pt-5 pb-3 bg-gradient-to-b from-black/70 to-transparent">
          <div>
            <p className="text-xs font-semibold text-[#F04E23] uppercase tracking-wide">
              {initialCallType === 'video' && !audioOnlyFallback
                ? 'Videollamada Alba'
                : 'Llamada de voz'}
            </p>
            <h3 className="font-display text-lg font-bold">{partner.displayName}</h3>
            <p className="text-xs text-zinc-300 font-mono-num">
              {session?.status === 'active' ? formatDuration(elapsedSeconds) : connectionLabel}
            </p>
          </div>
          <button
            type="button"
            onClick={handleHangUp}
            aria-label="Cerrar llamada"
            className="min-h-[44px] min-w-[44px] rounded-xl flex items-center justify-center text-zinc-300 hover:bg-white/10"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Video or Avatar Stage */}
        <div className="relative flex-1 flex items-center justify-center bg-[#0A0C0F]">
          {initialCallType === 'video' && !audioOnlyFallback ? (
            <video
              ref={remoteVideoRef}
              autoPlay
              playsInline
              className="w-full h-full max-h-[420px] object-cover"
            />
          ) : null}

          {(!isVideoEnabled || audioOnlyFallback || session?.status !== 'active') && (
            <div className="absolute inset-0 flex flex-col items-center justify-center gap-3 p-6 text-center pointer-events-none">
              <div className="rounded-full border-2 border-[#F04E23] p-0.5">
                <SocialAvatar
                  src={partner.photoUrl}
                  name={partner.displayName}
                  sizeClass="w-24 h-24 text-3xl"
                />
              </div>
              <p className="text-sm text-zinc-300">{connectionLabel}</p>
              {audioOnlyFallback && (
                <p className="text-xs text-amber-300 inline-flex items-center gap-1">
                  <SignalLow className="w-3.5 h-3.5" />
                  Modo solo audio optimizado para conexión móvil
                </p>
              )}
            </div>
          )}

          {/* Local PiP Camera */}
          {isVideoEnabled && !audioOnlyFallback && (
            <video
              ref={localVideoRef}
              autoPlay
              muted
              playsInline
              className="absolute bottom-3 right-3 w-28 h-36 rounded-2xl object-cover border border-white/25 bg-black shadow-lg"
            />
          )}
        </div>

        {errorMsg && (
          <div className="mx-4 mt-2 rounded-xl bg-red-500/20 border border-red-400/30 px-3 py-2 text-xs text-red-200">
            {errorMsg}
          </div>
        )}

        {/* Controls */}
        <div className="p-5 bg-[#13161B] border-t border-white/10">
          {direction === 'incoming' && !hasAcceptedIncoming ? (
            <div className="flex items-center justify-center gap-6">
              <button
                type="button"
                onClick={handleHangUp}
                className="min-h-[52px] px-6 rounded-2xl bg-red-600 hover:bg-red-500 text-white text-sm font-semibold inline-flex items-center gap-2"
              >
                <PhoneOff className="w-4 h-4" />
                Rechazar
              </button>
              <button
                type="button"
                onClick={handleAcceptIncoming}
                className="min-h-[52px] px-6 rounded-2xl bg-emerald-600 hover:bg-emerald-500 text-white text-sm font-semibold inline-flex items-center gap-2"
              >
                <Phone className="w-4 h-4" />
                Contestar
              </button>
            </div>
          ) : (
            <div className="flex flex-wrap items-center justify-center gap-3">
              <button
                type="button"
                onClick={handleToggleMic}
                aria-label={isMicMuted ? 'Activar micrófono' : 'Silenciar micrófono'}
                className={`min-h-[48px] min-w-[48px] px-3.5 rounded-2xl border text-xs font-semibold inline-flex items-center gap-1.5 transition-colors ${
                  isMicMuted
                    ? 'bg-red-500/20 border-red-400/40 text-red-200'
                    : 'bg-white/10 border-white/15 text-white hover:bg-white/15'
                }`}
              >
                {isMicMuted ? <MicOff className="w-4 h-4" /> : <Mic className="w-4 h-4" />}
                {isMicMuted ? 'Silenciado' : 'Micro'}
              </button>

              <button
                type="button"
                onClick={handleToggleVideo}
                aria-label={isVideoEnabled ? 'Apagar cámara' : 'Encender cámara'}
                className={`min-h-[48px] min-w-[48px] px-3.5 rounded-2xl border text-xs font-semibold inline-flex items-center gap-1.5 transition-colors ${
                  !isVideoEnabled
                    ? 'bg-white/5 border-white/10 text-zinc-400'
                    : 'bg-white/10 border-white/15 text-white hover:bg-white/15'
                }`}
              >
                {isVideoEnabled ? <Video className="w-4 h-4" /> : <VideoOff className="w-4 h-4" />}
                Cámara
              </button>

              {isVideoEnabled && !audioOnlyFallback && (
                <button
                  type="button"
                  onClick={handleFlipCamera}
                  aria-label="Cambiar cámara frontal o trasera"
                  className="min-h-[48px] min-w-[48px] px-3.5 rounded-2xl bg-white/10 border border-white/15 text-xs font-semibold inline-flex items-center gap-1.5 hover:bg-white/15"
                >
                  <RefreshCw className="w-4 h-4" />
                  Voltear
                </button>
              )}

              {!audioOnlyFallback && (
                <button
                  type="button"
                  onClick={() => handleDowngradeToAudioOnly(false)}
                  aria-label="Cambiar a solo audio para ahorrar datos"
                  className="min-h-[48px] px-3.5 rounded-2xl bg-white/10 border border-white/15 text-xs font-semibold inline-flex items-center gap-1.5 hover:bg-white/15"
                >
                  <SignalLow className="w-4 h-4 text-amber-300" />
                  Solo audio
                </button>
              )}

              <button
                type="button"
                onClick={handleHangUp}
                aria-label="Colgar llamada"
                className="min-h-[48px] px-5 rounded-2xl bg-red-600 hover:bg-red-500 text-white text-xs font-bold inline-flex items-center gap-2"
              >
                <PhoneOff className="w-4 h-4" />
                Colgar
              </button>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};

export default CallOverlayModal;
