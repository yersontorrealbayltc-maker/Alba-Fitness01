import React, { useEffect, useRef, useState } from 'react';
import { Mic, Square } from 'lucide-react';
import { blobToDataUrl } from '../utils/mediaUtils';

interface VoiceRecorderButtonProps {
  disabled?: boolean;
  maxBytes?: number;
  maxSeconds?: number;
  onRecorded: (audioDataUrl: string) => void;
  onError?: (message: string) => void;
}

export const VoiceRecorderButton: React.FC<VoiceRecorderButtonProps> = ({
  disabled = false,
  maxBytes = 250_000,
  maxSeconds = 15,
  onRecorded,
  onError,
}) => {
  const [recording, setRecording] = useState(false);
  const [elapsedSec, setElapsedSec] = useState(0);
  const recorderRef = useRef<MediaRecorder | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const timerRef = useRef<number | null>(null);
  const chunksRef = useRef<BlobPart[]>([]);

  const cleanup = () => {
    if (timerRef.current !== null) {
      window.clearInterval(timerRef.current);
      timerRef.current = null;
    }
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((t) => t.stop());
      streamRef.current = null;
    }
    recorderRef.current = null;
    setRecording(false);
    setElapsedSec(0);
  };

  useEffect(() => {
    return () => {
      if (recorderRef.current && recorderRef.current.state !== 'inactive') {
        recorderRef.current.stop();
      }
      cleanup();
    };
  }, []);

  const stopRecording = () => {
    if (recorderRef.current && recorderRef.current.state !== 'inactive') {
      recorderRef.current.stop();
    }
  };

  const startRecording = async () => {
    if (disabled || recording) return;
    if (!navigator.mediaDevices?.getUserMedia || typeof MediaRecorder === 'undefined') {
      onError?.('Tu navegador no soporta grabación de audio con micrófono.');
      return;
    }

    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      streamRef.current = stream;

      const mimeType = MediaRecorder.isTypeSupported('audio/webm;codecs=opus')
        ? 'audio/webm;codecs=opus'
        : MediaRecorder.isTypeSupported('audio/webm')
        ? 'audio/webm'
        : MediaRecorder.isTypeSupported('audio/mp4')
        ? 'audio/mp4'
        : '';

      const recorder = new MediaRecorder(stream, {
        ...(mimeType ? { mimeType } : {}),
        audioBitsPerSecond: 24_000,
      });

      chunksRef.current = [];
      recorder.ondataavailable = (ev) => {
        if (ev.data.size > 0) chunksRef.current.push(ev.data);
      };
      recorder.onstop = async () => {
        const blob = new Blob(chunksRef.current, {
          type: mimeType || 'audio/webm',
        });
        cleanup();
        if (blob.size < 200) return;
        try {
          const dataUrl = await blobToDataUrl(blob, maxBytes);
          onRecorded(dataUrl);
        } catch (err) {
          onError?.(
            err instanceof Error
              ? err.message
              : 'El audio superó el tamaño máximo. Graba una nota más corta.'
          );
        }
      };

      recorderRef.current = recorder;
      setRecording(true);
      setElapsedSec(0);
      recorder.start(250);

      const startedAt = Date.now();
      timerRef.current = window.setInterval(() => {
        const secs = Math.floor((Date.now() - startedAt) / 1000);
        setElapsedSec(secs);
        if (secs >= maxSeconds) {
          stopRecording();
        }
      }, 250);
    } catch {
      cleanup();
      onError?.('Permite el acceso al micrófono para grabar una nota de voz.');
    }
  };

  if (recording) {
    return (
      <button
        type="button"
        onClick={stopRecording}
        aria-label="Detener grabación de voz"
        className="min-h-[40px] px-3 rounded-xl bg-red-600 text-white text-xs font-semibold inline-flex items-center gap-1.5 animate-pulse shrink-0"
      >
        <Square className="w-3.5 h-3.5 fill-current" />
        <span className="font-mono-num">
          {elapsedSec}s / {maxSeconds}s
        </span>
      </button>
    );
  }

  return (
    <button
      type="button"
      disabled={disabled}
      onClick={() => void startRecording()}
      title="Grabar nota de voz"
      aria-label="Grabar nota de voz"
      className="min-h-[40px] min-w-[40px] px-2.5 rounded-xl border border-[var(--alba-hairline-strong)] text-zinc-600 dark:text-zinc-300 hover:text-[#F04E23] hover:border-[#F04E23]/40 inline-flex items-center justify-center gap-1 text-xs font-semibold disabled:opacity-40 shrink-0 transition-colors"
    >
      <Mic className="w-4 h-4" />
    </button>
  );
};
