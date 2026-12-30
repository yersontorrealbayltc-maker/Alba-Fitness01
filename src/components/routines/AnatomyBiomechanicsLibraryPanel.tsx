import React, { useMemo, useState } from 'react';
import { BookOpen, GitCompare, Search, ShieldCheck } from 'lucide-react';
import {
  ANATOMICAL_REGION_LABELS,
  ANATOMICAL_BONES,
  ANATOMICAL_JOINTS,
  ANATOMICAL_LIGAMENTS,
  ANATOMICAL_MUSCLES,
  ANATOMICAL_TENDONS,
  findAnatomicalStructures,
  getAnatomyCoverageReport,
} from '../../anatomyEngine';
import {
  BIOMECHANICS_EXERCISE_PROFILES,
  compareExerciseVariants,
} from '../../biomechanicsEngine';

export const AnatomyBiomechanicsLibraryPanel: React.FC = () => {
  const [section, setSection] = useState<'anatomy' | 'biomechanics' | 'compare'>('anatomy');
  const [query, setQuery] = useState('');
  const [anatomyFilter, setAnatomyFilter] = useState<
    'muscles' | 'joints' | 'bones' | 'tendons' | 'ligaments'
  >('muscles');
  const [variantAId, setVariantAId] = useState('squat_high_bar');
  const [variantBId, setVariantBId] = useState('squat_low_bar');

  const coverage = useMemo(() => getAnatomyCoverageReport(), []);
  const results = useMemo(() => findAnatomicalStructures(query), [query]);

  const filteredBiomechanics = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return BIOMECHANICS_EXERCISE_PROFILES;
    return BIOMECHANICS_EXERCISE_PROFILES.filter(
      (p) =>
        p.variantName.toLowerCase().includes(q) ||
        p.exerciseFamily.toLowerCase().includes(q) ||
        p.momentArmSummary.toLowerCase().includes(q)
    );
  }, [query]);

  const comparison = useMemo(
    () => compareExerciseVariants(variantAId, variantBId),
    [variantAId, variantBId]
  );

  return (
    <section
      aria-label="Atlas Anatómico y Laboratorio Biomecánico de Alba"
      className="bg-[var(--alba-surface)] border border-[var(--alba-hairline)] shadow-[var(--alba-shadow-card)] rounded-[var(--alba-radius-lg)] p-4 sm:p-6 space-y-4"
    >
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
        <div className="space-y-1">
          <p className="text-xs font-semibold text-[var(--alba-accent)] inline-flex items-center gap-1.5">
            <BookOpen className="w-4 h-4" />
            Atlas Anatómico y Laboratorio Biomecánico Verificado
          </p>
          <h3 className="font-display text-lg sm:text-xl font-extrabold text-[var(--alba-ink)]">
            Anatomía humana, palancas y comparación de variantes
          </h3>
          <p className="text-xs font-mono-num text-[var(--alba-ink-muted)]">
            {coverage.validatedStructuresCount}/{coverage.totalStructures} estructuras validadas ·{' '}
            {coverage.musclesCount} músculos ({coverage.superficialMusclesCount} sup /{' '}
            {coverage.deepMusclesCount} prof) · {coverage.coveredRegions.length}/16 regiones (
            {coverage.regionCoveragePct}%) · {coverage.tendonsCount} tendones ·{' '}
            {coverage.ligamentsCount} ligamentos
          </p>
        </div>

        <div className="inline-flex rounded-xl border border-[var(--alba-hairline-strong)] p-1 bg-[var(--alba-surface-subtle)] shrink-0">
          {(
            [
              { id: 'anatomy', label: 'Anatomía' },
              { id: 'biomechanics', label: 'Biomecánica' },
              { id: 'compare', label: 'Comparar' },
            ] as const
          ).map((tab) => (
            <button
              key={tab.id}
              type="button"
              onClick={() => setSection(tab.id)}
              className={`min-h-[44px] px-3 rounded-lg text-xs font-semibold transition-colors ${
                section === tab.id
                  ? 'bg-[var(--alba-accent)] text-white'
                  : 'text-[var(--alba-ink-muted)] hover:text-[var(--alba-ink)]'
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>
      </div>

      {section !== 'compare' && (
        <div className="relative">
          <Search className="w-4 h-4 text-[var(--alba-ink-muted)] absolute left-3.5 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder={
              section === 'anatomy'
                ? 'Buscar músculo, tendón, ligamento, articulación o ejercicio (ej. dorsal, LCA, planche)...'
                : 'Buscar ejercicio o mecánica (ej. sentadilla, front lever, anillas, peso muerto)...'
            }
            className="w-full min-h-[44px] pl-10 pr-3.5 rounded-xl border border-[var(--alba-hairline-strong)] bg-[var(--alba-surface-subtle)] text-xs sm:text-sm text-[var(--alba-ink)]"
          />
        </div>
      )}

      {section === 'anatomy' && (
        <div className="space-y-3">
          <div className="flex flex-wrap gap-2">
            {(
              [
                { id: 'muscles', label: `Músculos (${ANATOMICAL_MUSCLES.length})` },
                { id: 'joints', label: `Articulaciones (${ANATOMICAL_JOINTS.length})` },
                { id: 'tendons', label: `Tendones (${ANATOMICAL_TENDONS.length})` },
                { id: 'ligaments', label: `Ligamentos (${ANATOMICAL_LIGAMENTS.length})` },
                { id: 'bones', label: `Huesos (${ANATOMICAL_BONES.length})` },
              ] as const
            ).map((f) => (
              <button
                key={f.id}
                type="button"
                onClick={() => setAnatomyFilter(f.id)}
                className={`min-h-[44px] px-3 rounded-xl border text-xs font-semibold transition-colors ${
                  anatomyFilter === f.id
                    ? 'border-[var(--alba-accent)] bg-[var(--alba-accent)]/10 text-[var(--alba-accent)]'
                    : 'border-[var(--alba-hairline-strong)] text-[var(--alba-ink-secondary)]'
                }`}
              >
                {f.label}
              </button>
            ))}
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-3 max-h-[420px] overflow-y-auto pr-1">
            {anatomyFilter === 'muscles' &&
              results.muscles.slice(0, 12).map((m) => (
                <article
                  key={m.id}
                  className="rounded-2xl border border-[var(--alba-hairline)] bg-[var(--alba-surface-subtle)]/50 p-3.5 space-y-1.5 text-xs"
                >
                  <div className="flex items-center justify-between gap-2">
                    <h4 className="font-bold text-[var(--alba-ink)]">{m.anatomicalName}</h4>
                    <span className="font-mono-num text-[var(--alba-ink-muted)] shrink-0">
                      {ANATOMICAL_REGION_LABELS[m.region]} · {m.layer === 'deep' ? 'Profundo' : 'Superficial'}
                    </span>
                  </div>
                  <p className="text-[var(--alba-ink-secondary)]">
                    <strong>Acción:</strong> {m.primaryAction}
                  </p>
                  <p className="text-[var(--alba-ink-muted)]">
                    <strong>Origen / Inserción:</strong> {m.origin} {'->'} {m.insertion}
                  </p>
                  <p className="text-[var(--alba-ink-muted)]">
                    <strong>Seguridad:</strong> {m.safetyConsiderations}
                  </p>
                </article>
              ))}

            {anatomyFilter === 'joints' &&
              results.joints.map((j) => (
                <article
                  key={j.id}
                  className="rounded-2xl border border-[var(--alba-hairline)] bg-[var(--alba-surface-subtle)]/50 p-3.5 space-y-1.5 text-xs"
                >
                  <h4 className="font-bold text-[var(--alba-ink)]">{j.anatomicalName}</h4>
                  <p className="text-[var(--alba-ink-secondary)]">
                    <strong>Tipo:</strong> {j.jointType}
                  </p>
                  <p className="text-[var(--alba-ink-muted)]">
                    <strong>Demandas:</strong> {j.biomechanicalDemands}
                  </p>
                </article>
              ))}

            {anatomyFilter === 'tendons' &&
              results.tendons.map((t) => (
                <article
                  key={t.id}
                  className="rounded-2xl border border-[var(--alba-hairline)] bg-[var(--alba-surface-subtle)]/50 p-3.5 space-y-1.5 text-xs"
                >
                  <h4 className="font-bold text-[var(--alba-ink)]">{t.anatomicalName}</h4>
                  <p className="text-[var(--alba-ink-secondary)]">{t.forceTransmission}</p>
                  <p className="text-[var(--alba-ink-muted)]">
                    <strong>Adaptación:</strong> {t.loadAdaptationNotes}
                  </p>
                  <p className="text-[var(--alba-ink-muted)]">
                    <strong>Recuperación:</strong> {t.recoveryConsiderations}
                  </p>
                </article>
              ))}

            {anatomyFilter === 'ligaments' &&
              results.ligaments.map((l) => (
                <article
                  key={l.id}
                  className="rounded-2xl border border-[var(--alba-hairline)] bg-[var(--alba-surface-subtle)]/50 p-3.5 space-y-1.5 text-xs"
                >
                  <h4 className="font-bold text-[var(--alba-ink)]">{l.anatomicalName}</h4>
                  <p className="text-[var(--alba-ink-secondary)]">{l.stabilizingFunction}</p>
                  <p className="text-[var(--alba-ink-muted)]">
                    <strong>Protección:</strong> {l.protectionConsiderations}
                  </p>
                  <p className="text-amber-700 dark:text-amber-300 font-medium">
                    Tejido pasivo no contráctil: se protege fortaleciendo estabilizadores musculares.
                  </p>
                </article>
              ))}

            {anatomyFilter === 'bones' &&
              results.bones.map((b) => (
                <article
                  key={b.id}
                  className="rounded-2xl border border-[var(--alba-hairline)] bg-[var(--alba-surface-subtle)]/50 p-3.5 space-y-1.5 text-xs"
                >
                  <h4 className="font-bold text-[var(--alba-ink)]">{b.anatomicalName}</h4>
                  <p className="text-[var(--alba-ink-secondary)]">{b.forceTransmissionRole}</p>
                  <p className="text-[var(--alba-ink-muted)]">{b.exerciseAdaptations}</p>
                </article>
              ))}
          </div>
        </div>
      )}

      {section === 'biomechanics' && (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-3 max-h-[420px] overflow-y-auto pr-1">
          {filteredBiomechanics.map((p) => (
            <article
              key={p.id}
              className="rounded-2xl border border-[var(--alba-hairline)] bg-[var(--alba-surface-subtle)]/50 p-3.5 space-y-1.5 text-xs"
            >
              <div className="flex items-center justify-between gap-2">
                <h4 className="font-bold text-[var(--alba-ink)]">{p.variantName}</h4>
                <span className="font-mono-num text-[var(--alba-accent)] shrink-0">
                  Cadena {p.kineticChain === 'closed' ? 'cerrada' : 'abierta'}
                </span>
              </div>
              <p className="text-[var(--alba-ink-secondary)]">
                <strong>Palanca / Brazos de momento:</strong> {p.momentArmSummary}
              </p>
              <p className="text-[var(--alba-ink-muted)]">
                <strong>Perfil de resistencia:</strong> {p.resistanceProfileExplanation}
              </p>
              <p className="font-mono-num text-[var(--alba-ink-muted)]">
                Fatiga local: {p.localFatigue} · Sistémica: {p.systemicFatigue} · Tendón: {p.tendonLoadRisk}
              </p>
            </article>
          ))}
        </div>
      )}

      {section === 'compare' && (
        <div className="space-y-3">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <label className="space-y-1 text-xs font-semibold text-[var(--alba-ink-secondary)]">
              Variante A
              <select
                value={variantAId}
                onChange={(e) => setVariantAId(e.target.value)}
                className="w-full min-h-[44px] rounded-xl border border-[var(--alba-hairline-strong)] bg-[var(--alba-surface-subtle)] px-3 text-xs sm:text-sm text-[var(--alba-ink)]"
              >
                {BIOMECHANICS_EXERCISE_PROFILES.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.variantName}
                  </option>
                ))}
              </select>
            </label>
            <label className="space-y-1 text-xs font-semibold text-[var(--alba-ink-secondary)]">
              Variante B
              <select
                value={variantBId}
                onChange={(e) => setVariantBId(e.target.value)}
                className="w-full min-h-[44px] rounded-xl border border-[var(--alba-hairline-strong)] bg-[var(--alba-surface-subtle)] px-3 text-xs sm:text-sm text-[var(--alba-ink)]"
              >
                {BIOMECHANICS_EXERCISE_PROFILES.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.variantName}
                  </option>
                ))}
              </select>
            </label>
          </div>

          {comparison ? (
            <div className="space-y-2.5">
              <p className="text-xs sm:text-sm font-semibold text-[var(--alba-ink)] flex items-start gap-2">
                <GitCompare className="w-4 h-4 text-[var(--alba-accent)] shrink-0 mt-0.5" />
                <span>{comparison.summary}</span>
              </p>
              <div className="space-y-2">
                {comparison.dimensions.map((d) => (
                  <div
                    key={d.dimension}
                    className="rounded-xl border border-[var(--alba-hairline)] bg-[var(--alba-surface-subtle)]/50 p-3 text-xs space-y-1"
                  >
                    <p className="font-bold text-[var(--alba-ink)]">{d.dimension}</p>
                    <p className="text-[var(--alba-ink-secondary)]">
                      <strong>{comparison.variantA.variantName}:</strong> {d.variantA}
                    </p>
                    <p className="text-[var(--alba-ink-secondary)]">
                      <strong>{comparison.variantB.variantName}:</strong> {d.variantB}
                    </p>
                    <p className="text-[var(--alba-accent)] font-medium">{d.practicalTakeaway}</p>
                  </div>
                ))}
              </div>
              <p className="text-xs text-[var(--alba-ink-muted)] inline-flex items-center gap-1.5">
                <ShieldCheck className="w-3.5 h-3.5 text-emerald-500 shrink-0" />
                {comparison.scientificCaveat}
              </p>
            </div>
          ) : (
            <p className="text-xs text-[var(--alba-ink-muted)]">
              Selecciona dos variantes distintas para comparar brazos de momento, perfil de resistencia y fatiga.
            </p>
          )}
        </div>
      )}
    </section>
  );
};
