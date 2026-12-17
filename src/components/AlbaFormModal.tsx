import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Camera,
  CheckCircle2,
  Eye,
  Film,
  Gauge,
  Info,
  Pause,
  Play,
  RotateCcw,
  StepBack,
  StepForward,
  Upload,
  X,
} from 'lucide-react';
import { EXERCISE_CATALOG } from '../data/exerciseCatalog';

interface AlbaFormModalProps {
  onClose: () => void;
  initialExerciseName?: string;
}

const DEFAULT_CHECKLIST = [
  'Torso estable y columna neutra sin arqueo lumbar excesivo',
  'Rodillas alineadas con la dirección de los pies en flexión',
  'Cadera y hombros suben de forma coordinada (sin compensar)',
  'Escápulas y codos controlados en trayectoria repetible',
  'Cuello neutro alineado con la columna torácica',
];

export const AlbaFormModal: React.FC<AlbaFormModalProps> = ({
  onClose,
  initialExerciseName = '',
}) => {
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const videoRef = useRef<HTMLVideoElement | null>(null);

  const [videoObjectUrl, setVideoObjectUrl] = useState<string>('');
  const [fileName, setFileName] = useState<string>('');
  const [selectedCatalogId, setSelectedCatalogId] = useState<string>(() => {
    const match = EXERCISE_CATALOG.find(
      (item) =>
        initialExerciseName &&
        item.canonicalName.toLowerCase().includes(initialExerciseName.toLowerCase())
    );
    return match?.id || EXERCISE_CATALOG[0]?.id || '';
  });
  const [playing, setPlaying] = useState(false);
  const [playbackRate, setPlaybackRate] = useState<0.25 | 0.5 | 0.75 | 1>(0.5);
  const [durationSec, setDurationSec] = useState(0);
  const [currentTimeSec, setCurrentTimeSec] = useState(0);
  const [checkedCues, setCheckedCues] = useState<Record<string, boolean>>({});
  const [framingAngle, setFramingAngle] = useState<'lateral' | 'diagonal_45'>('diagonal_45');

  const selectedEntry = useMemo(
    () => EXERCISE_CATALOG.find((e) => e.id === selectedCatalogId) || EXERCISE_CATALOG[0],
    [selectedCatalogId]
  );

  // Revoke object URL on replacement or unmount to keep memory clean
  useEffect(() => {
    return () => {
      if (videoObjectUrl) {
        URL.revokeObjectURL(videoObjectUrl);
      }
    };
  }, [videoObjectUrl]);

  useEffect(() => {
    if (videoRef.current) {
      videoRef.current.playbackRate = playbackRate;
    }
  }, [playbackRate]);

  const handleVideoPick = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    if (videoObjectUrl) {
      URL.revokeObjectURL(videoObjectUrl);
    }
    const nextUrl = URL.createObjectURL(file);
    setVideoObjectUrl(nextUrl);
    setFileName(file.name);
    setPlaying(false);
    setCurrentTimeSec(0);
  };

  const togglePlay = () => {
    const v = videoRef.current;
    if (!v) return;
    if (v.paused) {
      void v.play();
      setPlaying(true);
    } else {
      v.pause();
      setPlaying(false);
    }
  };

  const stepSeconds = (delta: number) => {
    const v = videoRef.current;
    if (!v) return;
    v.pause();
    setPlaying(false);
    const next = Math.max(0, Math.min(v.duration || 0, v.currentTime + delta));
    v.currentTime = next;
    setCurrentTimeSec(next);
  };

  const resetPlayback = () => {
    const v = videoRef.current;
    if (!v) return;
    v.pause();
    v.currentTime = 0;
    setPlaying(false);
    setCurrentTimeSec(0);
  };

  const checklistItems = useMemo(() => {
    if (!selectedEntry) return DEFAULT_CHECKLIST;
    return [
      ...selectedEntry.technicalCues.slice(0, 3),
      ...selectedEntry.jointSafetyCues.slice(0, 2),
      ...DEFAULT_CHECKLIST.slice(0, 2),
    ];
  }, [selectedEntry]);

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Alba Form — Revisión técnica local en cámara lenta"
      className="fixed inset-0 z-50 flex items-end md:items-center justify-center bg-black/75 md:backdrop-blur-sm p-0 md:p-4"
    >
      <div className="w-full max-w-4xl rounded-t-3xl md:rounded-3xl bg-[var(--alba-surface)] border border-[var(--alba-hairline)] shadow-2xl max-h-[94vh] flex flex-col overflow-hidden">
        <div className="w-10 h-1.5 bg-zinc-300 dark:bg-zinc-700 rounded-full mx-auto mt-3 md:hidden" />

        <div className="p-5 sm:p-6 border-b border-[var(--alba-hairline)] flex items-start justify-between gap-4">
          <div className="space-y-1 min-w-0">
            <p className="text-xs font-semibold text-[#F04E23] inline-flex items-center gap-1.5">
              <Eye className="w-4 h-4 shrink-0" />
              Alba Form · Revisión técnica guiada local (sin subida automática)
            </p>
            <h2 className="font-display text-xl sm:text-2xl font-bold text-[var(--alba-ink)]">
              Analiza tu ejecución cuadro por cuadro
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Cerrar Alba Form"
            className="min-h-[44px] min-w-[44px] rounded-xl flex items-center justify-center text-zinc-500 hover:bg-black/[0.05] dark:hover:bg-white/[0.05] shrink-0"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto p-5 sm:p-6 space-y-5">
          {/* Honest non-CV disclosure */}
          <div className="rounded-2xl border border-amber-500/30 bg-amber-500/[0.08] p-3.5 flex items-start gap-2.5 text-xs text-zinc-700 dark:text-zinc-200">
            <Info className="w-4 h-4 text-amber-600 dark:text-amber-400 shrink-0 mt-0.5" />
            <p className="leading-relaxed">
              <strong>Revisión local privada:</strong> tu video se reproduce directamente desde tu dispositivo sin subirse a servidores ni usar visión artificial automática. Usa velocidad lenta (0.25× / 0.5×) y el checklist biomecánico del ejercicio para auditar tu postura.
            </p>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
            {/* Left: Video Player & Slow-mo Controls */}
            <div className="lg:col-span-7 space-y-3">
              <input
                ref={fileInputRef}
                type="file"
                accept="video/*"
                onChange={handleVideoPick}
                className="sr-only"
              />

              {!videoObjectUrl ? (
                <button
                  type="button"
                  onClick={() => fileInputRef.current?.click()}
                  className="w-full min-h-[260px] rounded-2xl border-2 border-dashed border-[var(--alba-hairline-strong)] bg-[#F4F4F2]/70 dark:bg-[#0A0C0F]/70 p-6 flex flex-col items-center justify-center text-center gap-3 hover:border-[#F04E23] transition-colors"
                >
                  <div className="w-12 h-12 rounded-2xl bg-[#F04E23]/12 text-[#F04E23] flex items-center justify-center">
                    <Upload className="w-6 h-6" />
                  </div>
                  <div className="space-y-1">
                    <p className="text-sm font-bold text-[var(--alba-ink)]">
                      Selecciona un video de tu galería
                    </p>
                    <p className="text-xs text-zinc-500 dark:text-zinc-400 max-w-sm">
                      Ideal: toma {framingAngle === 'lateral' ? 'lateral a 90°' : 'diagonal a 45°'} mostrando cuerpo completo, barra o mancuernas.
                    </p>
                  </div>
                </button>
              ) : (
                <div className="space-y-3">
                  <div className="relative rounded-2xl overflow-hidden bg-black border border-[var(--alba-hairline-strong)]">
                    <video
                      ref={videoRef}
                      src={videoObjectUrl}
                      playsInline
                      onLoadedMetadata={(e) => {
                        const dur = e.currentTarget.duration || 0;
                        setDurationSec(dur);
                        e.currentTarget.playbackRate = playbackRate;
                      }}
                      onTimeUpdate={(e) => setCurrentTimeSec(e.currentTarget.currentTime)}
                      onEnded={() => setPlaying(false)}
                      className="w-full max-h-[340px] object-contain mx-auto"
                    />
                  </div>

                  {/* Frame scrubber */}
                  <div className="space-y-1">
                    <input
                      type="range"
                      min={0}
                      max={durationSec || 0.01}
                      step={0.03}
                      value={currentTimeSec}
                      onChange={(e) => {
                        const t = Number(e.target.value);
                        if (videoRef.current) videoRef.current.currentTime = t;
                        setCurrentTimeSec(t);
                      }}
                      aria-label="Posición del video"
                      className="w-full accent-[#F04E23]"
                    />
                    <div className="flex items-center justify-between text-xs font-mono-num text-zinc-500">
                      <span className="truncate max-w-[200px]">{fileName}</span>
                      <span>
                        {currentTimeSec.toFixed(2)}s / {durationSec.toFixed(2)}s
                      </span>
                    </div>
                  </div>

                  {/* Playback & Speed controls */}
                  <div className="flex flex-wrap items-center justify-between gap-2 p-3 rounded-2xl bg-[var(--alba-surface-subtle)]">
                    <div className="flex items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() => stepSeconds(-0.1)}
                        aria-label="Retroceder 0.1s"
                        className="min-h-[44px] min-w-[44px] rounded-xl bg-white dark:bg-[#14171C] border border-[var(--alba-hairline)] flex items-center justify-center text-[var(--alba-ink)]"
                      >
                        <StepBack className="w-4 h-4" />
                      </button>
                      <button
                        type="button"
                        onClick={togglePlay}
                        className="min-h-[44px] px-4 rounded-xl bg-[#F04E23] text-white text-xs font-semibold inline-flex items-center gap-1.5 hover:bg-[#D94017]"
                      >
                        {playing ? <Pause className="w-4 h-4" /> : <Play className="w-4 h-4" />}
                        {playing ? 'Pausar' : 'Reproducir'}
                      </button>
                      <button
                        type="button"
                        onClick={() => stepSeconds(0.1)}
                        aria-label="Avanzar 0.1s"
                        className="min-h-[44px] min-w-[44px] rounded-xl bg-white dark:bg-[#14171C] border border-[var(--alba-hairline)] flex items-center justify-center text-[var(--alba-ink)]"
                      >
                        <StepForward className="w-4 h-4" />
                      </button>
                      <button
                        type="button"
                        onClick={resetPlayback}
                        aria-label="Reiniciar video"
                        className="min-h-[44px] min-w-[44px] rounded-xl bg-white dark:bg-[#14171C] border border-[var(--alba-hairline)] flex items-center justify-center text-zinc-600 dark:text-zinc-300"
                      >
                        <RotateCcw className="w-4 h-4" />
                      </button>
                    </div>

                    <div className="flex items-center gap-1">
                      <Gauge className="w-3.5 h-3.5 text-zinc-400 mr-1" />
                      {([0.25, 0.5, 0.75, 1] as const).map((rate) => (
                        <button
                          key={rate}
                          type="button"
                          onClick={() => setPlaybackRate(rate)}
                          className={`min-h-[36px] px-2.5 rounded-lg text-xs font-mono-num font-bold transition-colors ${
                            playbackRate === rate
                              ? 'bg-[#111315] dark:bg-white text-white dark:text-[#111315]'
                              : 'bg-white dark:bg-[#14171C] text-zinc-600 dark:text-zinc-300'
                          }`}
                        >
                          {rate}×
                        </button>
                      ))}
                    </div>
                  </div>

                  <button
                    type="button"
                    onClick={() => fileInputRef.current?.click()}
                    className="min-h-[40px] px-3.5 rounded-xl border border-[var(--alba-hairline-strong)] text-xs font-semibold inline-flex items-center gap-1.5 hover:bg-black/[0.04] dark:hover:bg-white/[0.04]"
                  >
                    <Film className="w-3.5 h-3.5" />
                    Cambiar video local
                  </button>
                </div>
              )}

              {/* Camera angle guide */}
              <div className="rounded-2xl border border-[var(--alba-hairline)] p-4 space-y-2.5">
                <div className="flex items-center justify-between gap-2">
                  <p className="text-xs font-bold text-[var(--alba-ink)] inline-flex items-center gap-1.5">
                    <Camera className="w-4 h-4 text-[#F04E23]" />
                    Guía de encuadre de cámara
                  </p>
                  <div className="flex items-center gap-1">
                    <button
                      type="button"
                      onClick={() => setFramingAngle('diagonal_45')}
                      className={`px-2.5 py-1 rounded-lg text-xs font-semibold ${
                        framingAngle === 'diagonal_45'
                          ? 'bg-[#F04E23] text-white'
                          : 'bg-[var(--alba-surface-subtle)] text-zinc-600 dark:text-zinc-300'
                      }`}
                    >
                      Diagonal 45°
                    </button>
                    <button
                      type="button"
                      onClick={() => setFramingAngle('lateral')}
                      className={`px-2.5 py-1 rounded-lg text-xs font-semibold ${
                        framingAngle === 'lateral'
                          ? 'bg-[#F04E23] text-white'
                          : 'bg-[var(--alba-surface-subtle)] text-zinc-600 dark:text-zinc-300'
                      }`}
                    >
                      Lateral 90°
                    </button>
                  </div>
                </div>
                <p className="text-xs text-zinc-600 dark:text-zinc-300 leading-relaxed">
                  {framingAngle === 'diagonal_45'
                    ? 'Coloca el teléfono a la altura de la cadera en ángulo 45° frontal-lateral. Permite observar alineación de rodillas, profundidad de sentadilla, simetría de empuje y trayectoria de barra.'
                    : 'Coloca el teléfono a 2–3 metros totalmente de perfil a la altura de la cintura. Ideal para comprobar barra vertical sobre medio pie, curvatura lumbar en peso muerto o bloqueo en press militar.'}
                </p>
              </div>
            </div>

            {/* Right: Biomechanical Pattern Checklist */}
            <div className="lg:col-span-5 rounded-2xl border border-[var(--alba-hairline)] bg-[#F4F4F2]/55 dark:bg-[#0A0C0F]/65 p-4 space-y-4">
              <div>
                <label className="block text-xs font-semibold text-zinc-500 mb-1">
                  Patrón / ejercicio a auditar
                </label>
                <select
                  value={selectedCatalogId}
                  onChange={(e) => {
                    setSelectedCatalogId(e.target.value);
                    setCheckedCues({});
                  }}
                  className="w-full min-h-[42px] rounded-xl border border-[var(--alba-hairline-strong)] bg-white dark:bg-[#14171C] px-3 text-xs font-semibold text-[var(--alba-ink)]"
                >
                  {EXERCISE_CATALOG.map((item) => (
                    <option key={item.id} value={item.id}>
                      {item.canonicalName}
                    </option>
                  ))}
                </select>
              </div>

              {selectedEntry && (
                <div className="space-y-1 text-xs text-zinc-600 dark:text-zinc-300">
                  <p className="font-bold text-[var(--alba-ink)]">
                    {selectedEntry.patternName}
                  </p>
                  <p className="text-xs text-zinc-500 dark:text-zinc-400">
                    Músculos primarios: {selectedEntry.primaryMusclesList.join(', ')}
                  </p>
                </div>
              )}

              <div className="space-y-2">
                <p className="text-xs font-bold text-[var(--alba-ink)]">
                  Checklist de puntos clave
                </p>
                {checklistItems.map((cue, idx) => {
                  const key = `${selectedCatalogId}:${idx}`;
                  const checked = Boolean(checkedCues[key]);
                  return (
                    <button
                      key={key}
                      type="button"
                      onClick={() =>
                        setCheckedCues((prev) => ({ ...prev, [key]: !prev[key] }))
                      }
                      className={`w-full min-h-[42px] p-2.5 rounded-xl border text-left text-xs flex items-start gap-2.5 transition-colors ${
                        checked
                          ? 'border-emerald-500/40 bg-emerald-500/10 text-emerald-800 dark:text-emerald-200'
                          : 'border-[var(--alba-hairline)] bg-white dark:bg-[#14171C] text-zinc-700 dark:text-zinc-200'
                      }`}
                    >
                      <CheckCircle2
                        className={`w-4 h-4 shrink-0 mt-0.5 ${
                          checked ? 'text-emerald-600' : 'text-zinc-400'
                        }`}
                      />
                      <span>{cue}</span>
                    </button>
                  );
                })}
              </div>

              {selectedEntry && selectedEntry.mistakes.length > 0 && (
                <div className="pt-2 border-t border-[var(--alba-hairline)] space-y-1">
                  <p className="text-xs font-bold text-red-600 dark:text-red-400">
                    Señales de alerta en tu video:
                  </p>
                  <ul className="space-y-1 text-xs text-zinc-600 dark:text-zinc-300">
                    {selectedEntry.mistakes.map((m) => (
                      <li key={m}>• {m}</li>
                    ))}
                  </ul>
                </div>
              )}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
