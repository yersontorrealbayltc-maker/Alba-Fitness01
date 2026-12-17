import React, { useEffect, useMemo, useState } from 'react';
import {
  BookOpen,
  ExternalLink,
  FlaskConical,
  Lightbulb,
  MessageSquarePlus,
  Plus,
  Search,
  Trash2,
  X,
} from 'lucide-react';
import {
  createCommunityStudy,
  deleteCommunityStudy,
  sanitizeHttpsUrl,
  subscribeCommunityStudies,
} from '../services/gymService';
import {
  CommunityStudy,
  STUDY_BOUNDS,
  StudyEvidenceLevel,
  StudyTopic,
} from '../types';
import { CURATED_SCIENCE_STUDIES } from '../utils/scienceStudies';
import { buildStudySharePayload } from '../utils/shareUtils';
import { ShareActionMenu } from './ShareActionMenu';

interface ScienceStudiesSectionProps {
  isAdmin: boolean;
  onDiscussStudyInWall: (study: CommunityStudy) => void;
}

const TOPIC_LABELS: Record<StudyTopic, string> = {
  hipertrofia: 'Hipertrofia',
  fuerza: 'Fuerza',
  nutricion: 'Nutrición',
  recuperacion: 'Recuperación',
  tecnica: 'Técnica y RIR',
};

const EVIDENCE_LABELS: Record<StudyEvidenceLevel, string> = {
  meta_analisis: 'Meta-análisis',
  ensayo_clinico: 'Ensayo clínico',
  revision_sistematica: 'Revisión sistemática',
};

export const ScienceStudiesSection: React.FC<ScienceStudiesSectionProps> = ({
  isAdmin,
  onDiscussStudyInWall,
}) => {
  const [customStudies, setCustomStudies] = useState<CommunityStudy[]>([]);
  const [topicFilter, setTopicFilter] = useState<'all' | StudyTopic>('all');
  const [searchTerm, setSearchTerm] = useState('');
  const [showAddForm, setShowAddForm] = useState(false);

  // Admin study publisher state
  const [title, setTitle] = useState('');
  const [authors, setAuthors] = useState('');
  const [journal, setJournal] = useState('');
  const [yearInput, setYearInput] = useState(String(new Date().getFullYear()));
  const [topic, setTopic] = useState<StudyTopic>('hipertrofia');
  const [evidenceLevel, setEvidenceLevel] = useState<StudyEvidenceLevel>('meta_analisis');
  const [summary, setSummary] = useState('');
  const [practicalTakeaway, setPracticalTakeaway] = useState('');
  const [sourceUrl, setSourceUrl] = useState('');
  const [saving, setSaving] = useState(false);
  const [formMsg, setFormMsg] = useState('');
  const [studyError, setStudyError] = useState('');

  useEffect(() => {
    const unsub = subscribeCommunityStudies(setCustomStudies);
    return () => unsub();
  }, []);

  const allStudies = useMemo(
    () => [...customStudies, ...CURATED_SCIENCE_STUDIES],
    [customStudies]
  );

  const filteredStudies = useMemo(() => {
    const q = searchTerm.trim().toLowerCase();
    return allStudies.filter((s) => {
      if (topicFilter !== 'all' && s.topic !== topicFilter) return false;
      if (!q) return true;
      return (
        s.title.toLowerCase().includes(q) ||
        s.authors.toLowerCase().includes(q) ||
        s.journal.toLowerCase().includes(q) ||
        s.summary.toLowerCase().includes(q) ||
        s.practicalTakeaway.toLowerCase().includes(q)
      );
    });
  }, [allStudies, topicFilter, searchTerm]);

  const handlePublishStudy = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormMsg('');
    const parsedYear = Number(yearInput);
    if (
      !Number.isFinite(parsedYear) ||
      parsedYear < STUDY_BOUNDS.MIN_YEAR ||
      parsedYear > STUDY_BOUNDS.MAX_YEAR
    ) {
      setFormMsg(
        `Ingresa un año válido entre ${STUDY_BOUNDS.MIN_YEAR} y ${STUDY_BOUNDS.MAX_YEAR}.`
      );
      return;
    }
    setSaving(true);
    try {
      await createCommunityStudy({
        title,
        authors,
        journal,
        year: Math.round(parsedYear),
        topic,
        evidenceLevel,
        summary,
        practicalTakeaway,
        sourceUrl,
      });
      setTitle('');
      setAuthors('');
      setJournal('');
      setSummary('');
      setPracticalTakeaway('');
      setSourceUrl('');
      setShowAddForm(false);
    } catch (err) {
      setFormMsg(
        err instanceof Error ? err.message : 'No se pudo publicar el estudio científico.'
      );
    } finally {
      setSaving(false);
    }
  };

  const handleDeleteStudy = async (studyId: string) => {
    setStudyError('');
    try {
      await deleteCommunityStudy(studyId);
    } catch {
      setStudyError('No se pudo eliminar el estudio seleccionado.');
    }
  };

  return (
    <div className="space-y-5">
      {/* Intro & Controls */}
      <section className="bg-[var(--alba-surface)] border border-[var(--alba-hairline)] shadow-[var(--alba-shadow-card)] rounded-[var(--alba-radius-lg)] p-5 sm:p-6 space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="flex items-start gap-3">
            <FlaskConical className="w-5 h-5 text-[#F04E23] shrink-0 mt-1" />
            <div>
              <h2 className="font-display text-lg sm:text-xl font-bold text-[var(--alba-ink)]">
                Estudios científicos del entrenamiento
              </h2>
              <p className="text-xs sm:text-sm text-zinc-600 dark:text-zinc-400">
                Evidencia revisada por pares traducida a decisiones prácticas para tus rutinas en Alba Fitness.
              </p>
            </div>
          </div>

          {isAdmin && (
            <button
              type="button"
              onClick={() => setShowAddForm((v) => !v)}
              className="min-h-[44px] px-4 rounded-xl bg-[#F04E23] text-white text-xs font-semibold inline-flex items-center justify-center gap-1.5 hover:bg-[#D94017] transition-colors whitespace-nowrap shrink-0"
            >
              {showAddForm ? <X className="w-4 h-4" /> : <Plus className="w-4 h-4" />}
              {showAddForm ? 'Cerrar formulario' : 'Publicar estudio'}
            </button>
          )}
        </div>

        {/* Search + Topic Filter */}
        <div className="flex flex-col md:flex-row items-stretch md:items-center gap-3">
          <div className="relative flex-1">
            <Search className="w-4 h-4 text-zinc-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="search"
              maxLength={80}
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              placeholder="Buscar por tema, autor (ej. Schoenfeld), proteína, RIR..."
              className="w-full min-h-[44px] rounded-xl border border-[var(--alba-hairline-strong)] bg-[var(--alba-surface-subtle)] pl-10 pr-3.5 text-xs sm:text-sm text-[var(--alba-ink)] placeholder:text-zinc-400"
            />
          </div>

          <div className="flex items-center gap-1 p-1 rounded-xl bg-[var(--alba-surface-subtle)] overflow-x-auto no-scrollbar">
            {(
              [
                ['all', 'Todos'],
                ['hipertrofia', 'Hipertrofia'],
                ['fuerza', 'Fuerza'],
                ['tecnica', 'Técnica'],
                ['nutricion', 'Nutrición'],
                ['recuperacion', 'Recuperación'],
              ] as const
            ).map(([key, label]) => (
              <button
                key={key}
                type="button"
                onClick={() => setTopicFilter(key)}
                className={`min-h-[38px] px-3 rounded-lg text-xs font-semibold whitespace-nowrap shrink-0 transition-colors ${
                  topicFilter === key
                    ? 'bg-white dark:bg-[#1F242C] text-[var(--alba-ink)] shadow-sm'
                    : 'text-zinc-600 dark:text-zinc-400 hover:text-[#111315] dark:hover:text-zinc-200'
                }`}
              >
                {label}
              </button>
            ))}
          </div>
        </div>

        {/* Admin Publisher Drawer */}
        {isAdmin && showAddForm && (
          <form
            onSubmit={handlePublishStudy}
            className="pt-4 border-t border-[var(--alba-hairline)] space-y-3"
          >
            <p className="text-xs font-bold text-[var(--alba-ink)]">
              Agregar nuevo estudio científico para miembros Pro y Elite
            </p>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <input
                type="text"
                required
                maxLength={STUDY_BOUNDS.MAX_TITLE}
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder="Título en español del estudio"
                className="sm:col-span-2 min-h-[44px] rounded-xl border border-[var(--alba-hairline-strong)] bg-[var(--alba-surface-subtle)] px-3.5 text-xs sm:text-sm"
              />
              <input
                type="text"
                required
                maxLength={STUDY_BOUNDS.MAX_AUTHORS}
                value={authors}
                onChange={(e) => setAuthors(e.target.value)}
                placeholder="Autores (ej. Helms, E., et al.)"
                className="min-h-[44px] rounded-xl border border-[var(--alba-hairline-strong)] bg-[var(--alba-surface-subtle)] px-3.5 text-xs sm:text-sm"
              />
              <input
                type="text"
                required
                maxLength={STUDY_BOUNDS.MAX_JOURNAL}
                value={journal}
                onChange={(e) => setJournal(e.target.value)}
                placeholder="Revista científica (ej. Sports Medicine)"
                className="min-h-[44px] rounded-xl border border-[var(--alba-hairline-strong)] bg-[var(--alba-surface-subtle)] px-3.5 text-xs sm:text-sm"
              />
              <input
                type="number"
                required
                min={STUDY_BOUNDS.MIN_YEAR}
                max={STUDY_BOUNDS.MAX_YEAR}
                value={yearInput}
                onChange={(e) => setYearInput(e.target.value)}
                placeholder="Año"
                className="min-h-[44px] rounded-xl border border-[var(--alba-hairline-strong)] bg-[var(--alba-surface-subtle)] px-3.5 text-xs sm:text-sm font-mono-num"
              />
              <select
                value={topic}
                onChange={(e) => setTopic(e.target.value as StudyTopic)}
                className="min-h-[44px] rounded-xl border border-[var(--alba-hairline-strong)] bg-[var(--alba-surface-subtle)] px-3 text-xs sm:text-sm"
              >
                {Object.entries(TOPIC_LABELS).map(([k, label]) => (
                  <option key={k} value={k}>
                    Tema: {label}
                  </option>
                ))}
              </select>
              <select
                value={evidenceLevel}
                onChange={(e) => setEvidenceLevel(e.target.value as StudyEvidenceLevel)}
                className="min-h-[44px] rounded-xl border border-[var(--alba-hairline-strong)] bg-[var(--alba-surface-subtle)] px-3 text-xs sm:text-sm"
              >
                {Object.entries(EVIDENCE_LABELS).map(([k, label]) => (
                  <option key={k} value={k}>
                    Tipo: {label}
                  </option>
                ))}
              </select>
              <input
                type="url"
                maxLength={300}
                value={sourceUrl}
                onChange={(e) => setSourceUrl(e.target.value)}
                placeholder="Enlace PubMed / DOI (opcional, https://...)"
                className="min-h-[44px] rounded-xl border border-[var(--alba-hairline-strong)] bg-[var(--alba-surface-subtle)] px-3.5 text-xs sm:text-sm"
              />
            </div>

            <textarea
              rows={2}
              required
              maxLength={STUDY_BOUNDS.MAX_SUMMARY}
              value={summary}
              onChange={(e) => setSummary(e.target.value)}
              placeholder="Resumen de los hallazgos científicos..."
              className="w-full rounded-xl border border-[var(--alba-hairline-strong)] bg-[var(--alba-surface-subtle)] px-3.5 py-2.5 text-xs sm:text-sm"
            />

            <textarea
              rows={2}
              required
              maxLength={STUDY_BOUNDS.MAX_TAKEAWAY}
              value={practicalTakeaway}
              onChange={(e) => setPracticalTakeaway(e.target.value)}
              placeholder="Cómo aplicarlo hoy en el gimnasio..."
              className="w-full rounded-xl border border-[var(--alba-hairline-strong)] bg-[var(--alba-surface-subtle)] px-3.5 py-2.5 text-xs sm:text-sm"
            />

            {formMsg && <p className="text-xs font-semibold text-red-500">{formMsg}</p>}

            <button
              type="submit"
              disabled={saving}
              className="min-h-[44px] px-5 rounded-xl bg-[#111315] dark:bg-white text-white dark:text-[#111315] text-xs font-semibold hover:opacity-90 disabled:opacity-60"
            >
              {saving ? 'Publicando...' : 'Guardar y publicar estudio'}
            </button>
          </form>
        )}
      </section>

      {studyError && (
        <div className="rounded-2xl bg-red-500/10 border border-red-500/30 px-4 py-3 flex items-center justify-between gap-3 text-xs font-semibold text-red-600 dark:text-red-400">
          <span>{studyError}</span>
          <button type="button" onClick={() => setStudyError('')} className="underline shrink-0">
            Cerrar
          </button>
        </div>
      )}

      {/* Studies List */}
      {filteredStudies.length === 0 ? (
        <div className="bg-[var(--alba-surface)] border border-[var(--alba-hairline)] shadow-[var(--alba-shadow-card)] rounded-[var(--alba-radius-lg)] p-10 text-center space-y-2">
          <BookOpen className="w-8 h-8 mx-auto text-zinc-300 dark:text-zinc-700" />
          <p className="text-sm font-semibold text-[#111315] dark:text-zinc-200">
            No encontramos estudios con ese filtro
          </p>
          <p className="text-xs text-zinc-500 dark:text-zinc-400">
            Prueba otro término o selecciona "Todos".
          </p>
        </div>
      ) : (
        <div className="perf-section grid grid-cols-1 lg:grid-cols-2 gap-5">
          {filteredStudies.map((study) => {
            const safeUrl = sanitizeHttpsUrl(study.sourceUrl || '');
            return (
              <article
                key={study.id}
                className="bg-[var(--alba-surface)] border border-[var(--alba-hairline)] shadow-[var(--alba-shadow-card)] rounded-[var(--alba-radius-lg)] p-5 sm:p-6 flex flex-col justify-between gap-4"
              >
                <div className="space-y-3">
                  <div className="flex items-start justify-between gap-3">
                    <p className="text-xs text-zinc-500 dark:text-zinc-400 font-medium">
                      <span className="text-[#F04E23] font-semibold">
                        {TOPIC_LABELS[study.topic]}
                      </span>{' '}
                      · {EVIDENCE_LABELS[study.evidenceLevel]} ·{' '}
                      <span className="font-mono-num">{study.year}</span>
                    </p>
                    {isAdmin && !study.isCuratedBase && (
                      <button
                        type="button"
                        onClick={() => void handleDeleteStudy(study.id)}
                        aria-label="Eliminar estudio publicado"
                        className="min-h-[36px] min-w-[36px] rounded-lg flex items-center justify-center text-zinc-400 hover:text-red-500 hover:bg-red-500/10 shrink-0"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    )}
                  </div>

                  <div>
                    <h3
                      className="font-display text-base sm:text-lg font-bold text-[var(--alba-ink)] leading-snug"
                      style={{ textWrap: 'balance' }}
                    >
                      {study.title}
                    </h3>
                    <p className="mt-1 text-xs text-zinc-500 dark:text-zinc-400">
                      {study.authors} · <em>{study.journal}</em>
                    </p>
                  </div>

                  <p className="text-xs sm:text-sm leading-relaxed text-zinc-700 dark:text-zinc-300">
                    {study.summary}
                  </p>

                  <div className="pt-3 border-t border-[var(--alba-hairline)] flex items-start gap-2.5">
                    <Lightbulb className="w-4 h-4 text-emerald-500 shrink-0 mt-0.5" />
                    <div>
                      <p className="text-xs font-bold text-[var(--alba-ink)]">
                        Aplicación práctica en el gym
                      </p>
                      <p className="mt-0.5 text-xs leading-relaxed text-zinc-600 dark:text-zinc-300">
                        {study.practicalTakeaway}
                      </p>
                    </div>
                  </div>
                </div>

                <div className="pt-3 border-t border-[var(--alba-hairline)] flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => onDiscussStudyInWall(study)}
                      className="min-h-[40px] px-3.5 rounded-xl bg-[#F4F4F2] dark:bg-[#1A1E25] text-xs font-semibold text-[#111315] dark:text-zinc-200 inline-flex items-center gap-1.5 hover:bg-black/[0.06] dark:hover:bg-white/[0.08] transition-colors"
                    >
                      <MessageSquarePlus className="w-3.5 h-3.5 text-[#F04E23]" />
                      Debatir en el muro
                    </button>
                    <ShareActionMenu
                      payload={buildStudySharePayload(study)}
                      compact
                      label="Compartir estudio"
                      onShareToCommunity={() => onDiscussStudyInWall(study)}
                    />
                  </div>

                  {safeUrl && (
                    <a
                      href={safeUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="min-h-[40px] px-3 rounded-xl text-xs font-semibold text-zinc-600 dark:text-zinc-300 inline-flex items-center gap-1.5 hover:text-[#F04E23] transition-colors"
                    >
                      Ver en PubMed
                      <ExternalLink className="w-3.5 h-3.5" />
                    </a>
                  )}
                </div>
              </article>
            );
          })}
        </div>
      )}
    </div>
  );
};
