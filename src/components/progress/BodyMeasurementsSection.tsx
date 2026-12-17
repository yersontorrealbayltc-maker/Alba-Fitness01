import React, { useEffect, useMemo, useState } from 'react';
import {
  Activity,
  Camera,
  Download,
  Lock,
  Plus,
  Ruler,
  Trash2,
} from 'lucide-react';
import {
  deleteBodyMeasurementLog,
  deleteProgressPhotoRecord,
  saveBodyMeasurementLog,
  saveProgressPhotoRecord,
  subscribeBodyMeasurements,
  subscribeProgressPhotos,
} from '../../services/gymService';
import {
  AttendanceLog,
  BodyMeasurementLog,
  LengthUnit,
  NutritionLog,
  ProgressPhotoPose,
  ProgressPhotoRecord,
  UserProfile,
  WeightLog,
} from '../../types';
import { getTodayKey } from '../../utils/fitnessUtils';
import {
  convertCmToDisplay,
  convertDisplayToCm,
  formatLengthUnit,
} from '../../utils/i18n';
import {
  buildProgressCsvExport,
  computeAdaptiveTdeeAndCalorieTarget,
  computeMeasurementTrends,
} from '../../utils/measurementsAndTdee';
import { triggerTextFileDownload } from '../../utils/progressExport';
import { uploadMediaWithFallback } from '../../utils/storageUpload';

export interface BodyMeasurementsSectionProps {
  profile: UserProfile;
  weights: WeightLog[];
  nutritionLogs: NutritionLog[];
  attendanceLogs: AttendanceLog[];
  lengthUnit?: LengthUnit;
}

const POSE_LABELS: Record<ProgressPhotoPose, string> = {
  front: 'Frente',
  side: 'Perfil',
  back: 'Espalda',
  custom: 'Libre',
};

export const BodyMeasurementsSection: React.FC<BodyMeasurementsSectionProps> = ({
  profile,
  weights,
  nutritionLogs,
  attendanceLogs,
  lengthUnit = 'cm',
}) => {
  const [measurements, setMeasurements] = useState<BodyMeasurementLog[]>([]);
  const [photos, setPhotos] = useState<ProgressPhotoRecord[]>([]);
  const [dateKey, setDateKey] = useState(getTodayKey());
  const [waistInput, setWaistInput] = useState('');
  const [chestInput, setChestInput] = useState('');
  const [hipsInput, setHipsInput] = useState('');
  const [armInput, setArmInput] = useState('');
  const [thighInput, setThighInput] = useState('');
  const [neckInput, setNeckInput] = useState('');
  const [notesInput, setNotesInput] = useState('');
  const [savingMeasurement, setSavingMeasurement] = useState(false);
  const [measurementError, setMeasurementError] = useState('');

  const [photoPose, setPhotoPose] = useState<ProgressPhotoPose>('front');
  const [photoNotes, setPhotoNotes] = useState('');
  const [uploadingPhoto, setUploadingPhoto] = useState(false);
  const [photoError, setPhotoError] = useState('');

  // Before / After Comparison Slider state
  const [beforePhotoId, setBeforePhotoId] = useState<string>('');
  const [afterPhotoId, setAfterPhotoId] = useState<string>('');
  const [compareSliderPct, setCompareSliderPct] = useState(50);

  useEffect(() => {
    const unsubM = subscribeBodyMeasurements(profile.uid, setMeasurements);
    const unsubP = subscribeProgressPhotos(profile.uid, (list) => {
      setPhotos(list);
      if (list.length >= 2) {
        setAfterPhotoId((curr) => curr || list[0].id);
        setBeforePhotoId((curr) => curr || list[list.length - 1].id);
      }
    });
    return () => {
      unsubM();
      unsubP();
    };
  }, [profile.uid]);

  const latestWeightKg = useMemo(() => {
    if (weights.length === 0) return undefined;
    return [...weights].sort((a, b) => b.dateKey.localeCompare(a.dateKey))[0]?.weightKg;
  }, [weights]);

  const trends = useMemo(
    () => computeMeasurementTrends(measurements, profile, latestWeightKg),
    [measurements, profile, latestWeightKg]
  );

  const adaptiveTdee = useMemo(
    () => computeAdaptiveTdeeAndCalorieTarget(profile, weights, nutritionLogs, attendanceLogs),
    [profile, weights, nutritionLogs, attendanceLogs]
  );

  const handleSaveMeasurement = async (e: React.FormEvent) => {
    e.preventDefault();
    if (savingMeasurement) return;
    setMeasurementError('');

    const parseCm = (raw: string): number | undefined => {
      const n = Number(raw.replace(',', '.'));
      if (!raw.trim() || !Number.isFinite(n) || n <= 0) return undefined;
      return convertDisplayToCm(n, lengthUnit);
    };

    const waistCm = parseCm(waistInput);
    const chestCm = parseCm(chestInput);
    const hipsCm = parseCm(hipsInput);
    const armCm = parseCm(armInput);
    const thighCm = parseCm(thighInput);
    const neckCm = parseCm(neckInput);

    if (!waistCm && !chestCm && !hipsCm && !armCm && !thighCm && !neckCm) {
      setMeasurementError('Ingresa al menos una medida corporal.');
      return;
    }

    setSavingMeasurement(true);
    try {
      await saveBodyMeasurementLog(
        profile.uid,
        {
          id: `bm-${dateKey}-${Date.now().toString(36)}`,
          dateKey,
          waistCm,
          chestCm,
          hipsCm,
          armLeftCm: armCm,
          armRightCm: armCm,
          thighLeftCm: thighCm,
          thighRightCm: thighCm,
          neckCm,
          notes: notesInput.trim() || undefined,
        },
        true
      );
      setWaistInput('');
      setChestInput('');
      setHipsInput('');
      setArmInput('');
      setThighInput('');
      setNeckInput('');
      setNotesInput('');
    } catch (err) {
      setMeasurementError(
        err instanceof Error ? err.message : 'No se pudo guardar las medidas.'
      );
    } finally {
      setSavingMeasurement(false);
    }
  };

  const handleUploadPrivatePhoto = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file || uploadingPhoto) return;
    setPhotoError('');
    setUploadingPhoto(true);
    try {
      const url = await uploadMediaWithFallback({
        uid: profile.uid,
        category: 'private_photo',
        mediaSource: file,
        fallbackMaxLen: 240000,
      });
      await saveProgressPhotoRecord(profile.uid, {
        dateKey: getTodayKey(),
        pose: photoPose,
        photoUrl: url,
        weightKgSnapshot: latestWeightKg,
        notes: photoNotes.trim() || undefined,
      });
      setPhotoNotes('');
    } catch (err) {
      setPhotoError(
        err instanceof Error
          ? err.message
          : 'No se pudo guardar la fotografía privada.'
      );
    } finally {
      setUploadingPhoto(false);
    }
  };

  const handleExportMeasurementsCsv = () => {
    const csv = buildProgressCsvExport(measurements, weights);
    triggerTextFileDownload(
      csv,
      `alba-medidas-progreso-${getTodayKey()}.csv`,
      'text/csv;charset=utf-8'
    );
  };

  const beforePhoto = photos.find((p) => p.id === beforePhotoId) ?? photos[photos.length - 1];
  const afterPhoto = photos.find((p) => p.id === afterPhotoId) ?? photos[0];

  return (
    <div className="space-y-6">
      {/* 1. Adaptive Closed-Loop TDEE Card */}
      <section className="perf-section bg-[var(--alba-surface)] border border-[var(--alba-hairline)] shadow-[var(--alba-shadow-card)] rounded-[var(--alba-radius-lg)] p-5 sm:p-7 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <p className="text-xs font-semibold text-[#F04E23] inline-flex items-center gap-1.5">
              <Activity className="w-3.5 h-3.5" />
              Gasto Energético Adaptativo
            </p>
            <h2 className="font-display text-lg font-bold text-[var(--alba-ink)]">
              TDEE de Lazo Cerrado
            </h2>
          </div>
          <span
            className={`px-3 py-1 rounded-xl text-xs font-bold ${
              adaptiveTdee.status === 'calibrated'
                ? 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300'
                : 'bg-zinc-500/12 text-zinc-600 dark:text-zinc-300'
            }`}
          >
            {adaptiveTdee.status === 'calibrated'
              ? 'Calibrado con datos reales'
              : 'Estimación base'}
          </span>
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
          <div className="rounded-2xl bg-[var(--alba-surface-subtle)] p-3.5">
            <p className="text-xs text-zinc-500 dark:text-zinc-400">TDEE Estimado</p>
            <p className="font-mono-num text-lg font-extrabold text-[var(--alba-ink)]">
              {adaptiveTdee.estimatedTdeeKcal} kcal
            </p>
          </div>
          <div className="rounded-2xl bg-[#F04E23]/10 border border-[#F04E23]/25 p-3.5">
            <p className="text-xs text-[#F04E23] font-semibold">Meta diaria</p>
            <p className="font-mono-num text-lg font-extrabold text-[#F04E23]">
              {adaptiveTdee.recommendedTargetKcal} kcal
            </p>
          </div>
          <div className="rounded-2xl bg-[var(--alba-surface-subtle)] p-3.5">
            <p className="text-xs text-zinc-500 dark:text-zinc-400">Tendencia semanal</p>
            <p className="font-mono-num text-lg font-extrabold text-[var(--alba-ink)]">
              {adaptiveTdee.weeklyWeightTrendKg !== null
                ? `${adaptiveTdee.weeklyWeightTrendKg >= 0 ? '+' : ''}${adaptiveTdee.weeklyWeightTrendKg} kg/sem`
                : '—'}
            </p>
          </div>
          <div className="rounded-2xl bg-[var(--alba-surface-subtle)] p-3.5">
            <p className="text-xs text-zinc-500 dark:text-zinc-400">Días nutrición</p>
            <p className="font-mono-num text-lg font-extrabold text-[var(--alba-ink)]">
              {adaptiveTdee.adherenceDays} d
            </p>
          </div>
        </div>
        <p className="text-xs text-zinc-500 dark:text-zinc-400">{adaptiveTdee.note}</p>
      </section>

      {/* 2. Body Measurements CRUD + Metrics */}
      <section className="perf-section bg-[var(--alba-surface)] border border-[var(--alba-hairline)] shadow-[var(--alba-shadow-card)] rounded-[var(--alba-radius-lg)] p-5 sm:p-7 space-y-5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <p className="text-xs font-semibold text-[#F04E23] inline-flex items-center gap-1.5">
              <Ruler className="w-3.5 h-3.5" />
              Antropometría y Composición
            </p>
            <h2 className="font-display text-lg font-bold text-[var(--alba-ink)]">
              Medidas Corporales ({lengthUnit})
            </h2>
          </div>
          <button
            type="button"
            onClick={handleExportMeasurementsCsv}
            className="min-h-[40px] px-3.5 rounded-xl border border-[var(--alba-hairline-strong)] text-xs font-semibold inline-flex items-center gap-1.5"
          >
            <Download className="w-3.5 h-3.5 text-[#F04E23]" />
            Exportar Medidas CSV
          </button>
        </div>

        {/* Summary KPIs */}
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
          <div className="rounded-2xl bg-[var(--alba-surface-subtle)] p-3.5">
            <p className="text-xs text-zinc-500 dark:text-zinc-400">
              Índice Cintura / Estatura
            </p>
            <p className="font-mono-num text-lg font-extrabold text-[var(--alba-ink)]">
              {trends.waistToHeightRatio !== null ? trends.waistToHeightRatio : '—'}
            </p>
            <p className="text-xs text-zinc-500 dark:text-zinc-400">
              {trends.waistToHeightLabel}
            </p>
          </div>
          <div className="rounded-2xl bg-[var(--alba-surface-subtle)] p-3.5">
            <p className="text-xs text-zinc-500 dark:text-zinc-400">
              Masa Magra Estimada
            </p>
            <p className="font-mono-num text-lg font-extrabold text-[var(--alba-ink)]">
              {trends.estimatedLeanMassKg !== null ? `${trends.estimatedLeanMassKg} kg` : '—'}
            </p>
            <p className="text-xs text-zinc-500 dark:text-zinc-400">
              {trends.bodyFatEstimatePct !== null
                ? `Grasa est.: ${trends.bodyFatEstimatePct}%`
                : 'Añade cintura y cuello'}
            </p>
          </div>
          <div className="rounded-2xl bg-[var(--alba-surface-subtle)] p-3.5">
            <p className="text-xs text-zinc-500 dark:text-zinc-400">
              Cambio reciente de cintura
            </p>
            <p className="font-mono-num text-lg font-extrabold text-[var(--alba-ink)]">
              {trends.waistDeltaCm !== null
                ? `${trends.waistDeltaCm >= 0 ? '+' : ''}${convertCmToDisplay(
                    trends.waistDeltaCm,
                    lengthUnit
                  )} ${lengthUnit}`
                : '—'}
            </p>
            <p className="text-xs text-zinc-500 dark:text-zinc-400">
              Última:{' '}
              {trends.latest?.waistCm
                ? formatLengthUnit(trends.latest.waistCm, lengthUnit)
                : 'Sin registros'}
            </p>
          </div>
        </div>

        {/* Add Measurement Form */}
        <form onSubmit={handleSaveMeasurement} className="space-y-3">
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
            <label className="text-xs font-semibold text-zinc-600 dark:text-zinc-400 space-y-1">
              <span>Fecha</span>
              <input
                type="date"
                value={dateKey}
                onChange={(e) => setDateKey(e.target.value)}
                className="w-full min-h-[42px] px-3 rounded-xl border border-[var(--alba-hairline-strong)] bg-[var(--alba-surface-subtle)] text-xs font-mono-num"
              />
            </label>
            <label className="text-xs font-semibold text-zinc-600 dark:text-zinc-400 space-y-1">
              <span>Cintura ({lengthUnit})</span>
              <input
                type="number"
                step="0.1"
                placeholder="80.5"
                value={waistInput}
                onChange={(e) => setWaistInput(e.target.value)}
                className="w-full min-h-[42px] px-3 rounded-xl border border-[var(--alba-hairline-strong)] bg-[var(--alba-surface-subtle)] text-xs font-mono-num"
              />
            </label>
            <label className="text-xs font-semibold text-zinc-600 dark:text-zinc-400 space-y-1">
              <span>Pecho ({lengthUnit})</span>
              <input
                type="number"
                step="0.1"
                placeholder="102.0"
                value={chestInput}
                onChange={(e) => setChestInput(e.target.value)}
                className="w-full min-h-[42px] px-3 rounded-xl border border-[var(--alba-hairline-strong)] bg-[var(--alba-surface-subtle)] text-xs font-mono-num"
              />
            </label>
            <label className="text-xs font-semibold text-zinc-600 dark:text-zinc-400 space-y-1">
              <span>Cadera ({lengthUnit})</span>
              <input
                type="number"
                step="0.1"
                placeholder="96.0"
                value={hipsInput}
                onChange={(e) => setHipsInput(e.target.value)}
                className="w-full min-h-[42px] px-3 rounded-xl border border-[var(--alba-hairline-strong)] bg-[var(--alba-surface-subtle)] text-xs font-mono-num"
              />
            </label>
            <label className="text-xs font-semibold text-zinc-600 dark:text-zinc-400 space-y-1">
              <span>Brazos ({lengthUnit})</span>
              <input
                type="number"
                step="0.1"
                placeholder="36.5"
                value={armInput}
                onChange={(e) => setArmInput(e.target.value)}
                className="w-full min-h-[42px] px-3 rounded-xl border border-[var(--alba-hairline-strong)] bg-[var(--alba-surface-subtle)] text-xs font-mono-num"
              />
            </label>
            <label className="text-xs font-semibold text-zinc-600 dark:text-zinc-400 space-y-1">
              <span>Muslos ({lengthUnit})</span>
              <input
                type="number"
                step="0.1"
                placeholder="58.0"
                value={thighInput}
                onChange={(e) => setThighInput(e.target.value)}
                className="w-full min-h-[42px] px-3 rounded-xl border border-[var(--alba-hairline-strong)] bg-[var(--alba-surface-subtle)] text-xs font-mono-num"
              />
            </label>
            <label className="text-xs font-semibold text-zinc-600 dark:text-zinc-400 space-y-1">
              <span>Cuello ({lengthUnit})</span>
              <input
                type="number"
                step="0.1"
                placeholder="38.5"
                value={neckInput}
                onChange={(e) => setNeckInput(e.target.value)}
                className="w-full min-h-[42px] px-3 rounded-xl border border-[var(--alba-hairline-strong)] bg-[var(--alba-surface-subtle)] text-xs font-mono-num"
              />
            </label>
            <label className="text-xs font-semibold text-zinc-600 dark:text-zinc-400 space-y-1">
              <span>Notas</span>
              <input
                type="text"
                maxLength={120}
                placeholder="En ayunas"
                value={notesInput}
                onChange={(e) => setNotesInput(e.target.value)}
                className="w-full min-h-[42px] px-3 rounded-xl border border-[var(--alba-hairline-strong)] bg-[var(--alba-surface-subtle)] text-xs"
              />
            </label>
          </div>
          {measurementError && (
            <p className="text-xs font-semibold text-red-500">{measurementError}</p>
          )}
          <button
            type="submit"
            disabled={savingMeasurement}
            className="min-h-[44px] px-4 rounded-xl bg-[#F04E23] text-white text-xs font-extrabold inline-flex items-center gap-1.5 disabled:opacity-50"
          >
            <Plus className="w-4 h-4" />
            {savingMeasurement ? 'Guardando...' : 'Guardar medida'}
          </button>
        </form>

        {/* Measurements History */}
        {measurements.length > 0 && (
          <div className="space-y-2 pt-2 border-t border-[var(--alba-hairline)]">
            {measurements.slice(0, 6).map((m) => (
              <div
                key={m.id}
                className="flex flex-wrap items-center justify-between gap-2 rounded-xl bg-[#F4F4F2]/70 dark:bg-[#0A0C0F]/70 px-3.5 py-2.5 text-xs"
              >
                <div className="flex flex-wrap items-center gap-x-3 gap-y-1 font-mono-num">
                  <span className="font-bold text-[var(--alba-ink)]">{m.dateKey}</span>
                  {m.waistCm && (
                    <span>Cintura: {formatLengthUnit(m.waistCm, lengthUnit)}</span>
                  )}
                  {m.chestCm && (
                    <span>Pecho: {formatLengthUnit(m.chestCm, lengthUnit)}</span>
                  )}
                  {m.armLeftCm && (
                    <span>Brazo: {formatLengthUnit(m.armLeftCm, lengthUnit)}</span>
                  )}
                  {m.thighLeftCm && (
                    <span>Muslo: {formatLengthUnit(m.thighLeftCm, lengthUnit)}</span>
                  )}
                </div>
                <button
                  type="button"
                  aria-label={`Eliminar registro ${m.dateKey}`}
                  onClick={() => void deleteBodyMeasurementLog(profile.uid, m.id)}
                  className="min-h-[36px] min-w-[36px] rounded-lg text-zinc-400 hover:text-red-500 flex items-center justify-center"
                >
                  <Trash2 className="w-4 h-4" />
                </button>
              </div>
            ))}
          </div>
        )}
      </section>

      {/* 3. Strictly Private Progress Photos (ZERO AI evaluation) */}
      <section className="perf-section bg-[var(--alba-surface)] border border-[var(--alba-hairline)] shadow-[var(--alba-shadow-card)] rounded-[var(--alba-radius-lg)] p-5 sm:p-7 space-y-5">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <p className="text-xs font-semibold text-emerald-600 dark:text-emerald-400 inline-flex items-center gap-1.5">
              <Lock className="w-3.5 h-3.5" />
              Bóveda estrictamente privada · Sin análisis de IA
            </p>
            <h2 className="font-display text-lg font-bold text-[var(--alba-ink)]">
              Fotos de Progreso Privadas
            </h2>
            <p className="text-xs text-zinc-500 dark:text-zinc-400">
              Solo tú puedes ver o eliminar estas imágenes (`visibility: private`). Nunca se comparten ni se envían a modelos externos.
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-end gap-3">
          <label className="text-xs font-semibold text-zinc-600 dark:text-zinc-400 space-y-1">
            <span>Pose</span>
            <select
              value={photoPose}
              onChange={(e) => setPhotoPose(e.target.value as ProgressPhotoPose)}
              className="block min-h-[44px] px-3 rounded-xl border border-[var(--alba-hairline-strong)] bg-[var(--alba-surface-subtle)] text-xs font-bold"
            >
              {Object.entries(POSE_LABELS).map(([k, label]) => (
                <option key={k} value={k}>
                  {label}
                </option>
              ))}
            </select>
          </label>
          <label className="flex-1 min-w-[160px] text-xs font-semibold text-zinc-600 dark:text-zinc-400 space-y-1">
            <span>Nota (opcional)</span>
            <input
              type="text"
              maxLength={120}
              placeholder="Ej. Inicio de volumen"
              value={photoNotes}
              onChange={(e) => setPhotoNotes(e.target.value)}
              className="w-full min-h-[44px] px-3 rounded-xl border border-[var(--alba-hairline-strong)] bg-[var(--alba-surface-subtle)] text-xs"
            />
          </label>
          <label className="min-h-[44px] px-4 rounded-xl bg-[#111315] dark:bg-white text-white dark:text-[#111315] text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer hover:opacity-90">
            <Camera className="w-4 h-4 text-[#F04E23]" />
            {uploadingPhoto ? 'Subiendo...' : 'Subir foto privada'}
            <input
              type="file"
              accept="image/*"
              className="sr-only"
              disabled={uploadingPhoto}
              onChange={handleUploadPrivatePhoto}
            />
          </label>
        </div>

        {photoError && <p className="text-xs font-semibold text-red-500">{photoError}</p>}

        {/* Before / After Interactive Comparison Slider */}
        {photos.length >= 2 && beforePhoto && afterPhoto && (
          <div className="rounded-2xl border border-[var(--alba-hairline)] p-4 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
              <span className="font-bold text-[var(--alba-ink)]">
                Comparador Antes / Después
              </span>
              <div className="flex items-center gap-2">
                <select
                  aria-label="Foto Antes"
                  value={beforePhoto.id}
                  onChange={(e) => setBeforePhotoId(e.target.value)}
                  className="min-h-[36px] px-2 rounded-lg border border-[var(--alba-hairline-strong)] bg-transparent text-xs font-mono-num"
                >
                  {photos.map((p) => (
                    <option key={p.id} value={p.id}>
                      Antes: {p.dateKey} ({POSE_LABELS[p.pose]})
                    </option>
                  ))}
                </select>
                <select
                  aria-label="Foto Después"
                  value={afterPhoto.id}
                  onChange={(e) => setAfterPhotoId(e.target.value)}
                  className="min-h-[36px] px-2 rounded-lg border border-[var(--alba-hairline-strong)] bg-transparent text-xs font-mono-num"
                >
                  {photos.map((p) => (
                    <option key={p.id} value={p.id}>
                      Después: {p.dateKey} ({POSE_LABELS[p.pose]})
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <div className="relative w-full max-w-md mx-auto aspect-[3/4] rounded-2xl overflow-hidden bg-black">
              <img
                  decoding="async"
                  loading="lazy"
                src={afterPhoto.photoUrl}
                alt={`Después ${afterPhoto.dateKey}`}
                className="absolute inset-0 w-full h-full object-cover"
              />
              <div
                className="absolute inset-0 overflow-hidden"
                style={{ clipPath: `inset(0 ${100 - compareSliderPct}% 0 0)` }}
              >
                <img
                  decoding="async"
                  loading="lazy"
                  src={beforePhoto.photoUrl}
                  alt={`Antes ${beforePhoto.dateKey}`}
                  className="w-full h-full object-cover"
                />
              </div>
              <div
                className="absolute top-0 bottom-0 w-0.5 bg-white shadow"
                style={{ left: `${compareSliderPct}%` }}
              />
              <span className="absolute top-2 left-2 px-2 py-0.5 rounded bg-black/70 text-white text-xs font-mono-num">
                Antes · {beforePhoto.dateKey}
              </span>
              <span className="absolute top-2 right-2 px-2 py-0.5 rounded bg-[#F04E23] text-white text-xs font-mono-num">
                Después · {afterPhoto.dateKey}
              </span>
            </div>

            <input
              type="range"
              min={0}
              max={100}
              value={compareSliderPct}
              aria-label="Deslizador de comparación antes y después"
              onChange={(e) => setCompareSliderPct(Number(e.target.value))}
              className="w-full max-w-md mx-auto block accent-[#F04E23]"
            />
          </div>
        )}

        {/* Photo Gallery with 1-Click Delete */}
        {photos.length === 0 ? (
          <p className="text-xs text-zinc-500 dark:text-zinc-400">
            Aún no has guardado fotos privadas. Solo tú tendrás acceso desde esta cuenta.
          </p>
        ) : (
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
            {photos.map((photo) => (
              <div
                key={photo.id}
                className="rounded-2xl overflow-hidden border border-[var(--alba-hairline)] bg-[var(--alba-surface-subtle)]"
              >
                <div className="relative aspect-[3/4]">
                  <img
                  decoding="async"
                  loading="lazy"
                    src={photo.photoUrl}
                    alt={`Progreso ${photo.dateKey}`}
                    className="w-full h-full object-cover"
                  />
                  <button
                    type="button"
                    aria-label={`Eliminar foto privada del ${photo.dateKey}`}
                    onClick={() => void deleteProgressPhotoRecord(profile.uid, photo.id)}
                    className="absolute top-2 right-2 min-h-[36px] min-w-[36px] rounded-xl bg-black/75 text-white hover:bg-red-600 flex items-center justify-center transition-colors"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                </div>
                <div className="p-2.5 text-xs space-y-0.5">
                  <p className="font-mono-num font-bold text-[var(--alba-ink)]">
                    {photo.dateKey} · {POSE_LABELS[photo.pose]}
                  </p>
                  {photo.notes && (
                    <p className="text-zinc-500 dark:text-zinc-400 truncate">{photo.notes}</p>
                  )}
                </div>
              </div>
            ))}
          </div>
        )}
      </section>
    </div>
  );
};
