import React, { useCallback, useEffect, useState } from 'react';
import {
  CheckCircle2,
  Lock,
  MessageCircle,
  Plus,
  RefreshCw,
  Shield,
  Trophy,
  Unlock,
  UserCheck,
  Users,
} from 'lucide-react';
import {
  approveSportGroupMember,
  ChallengeMetricType,
  CommunityChallengeParticipantRecord,
  CommunityChallengeRecord,
  createCommunityChallenge,
  createSportGroup,
  createSportGroupPost,
  getMySportGroupMembership,
  getMyTrainingPartnerProfile,
  joinAndSyncChallengeProgress,
  joinOrRequestSportGroup,
  leaveSportGroup,
  listChallengeParticipants,
  listCommunityChallenges,
  listEnabledTrainingPartners,
  listSportGroupMembers,
  listSportGroupPosts,
  listSportGroups,
  PartnerModality,
  saveMyTrainingPartnerProfile,
  SportGroupMemberRecord,
  SportGroupPostRecord,
  SportGroupRecord,
  SportGroupVisibility,
  TrainingPartnerProfileRecord,
} from '../../services/socialCommunityService';
import type { AttendanceLog, LiftLog, UserProfile } from '../../types';
import { GOAL_LABELS } from '../../utils/fitnessUtils';
import { SocialAvatar } from '../VerifiedBadge';

export interface AthleticCommunityHubProps {
  profile: UserProfile;
  logs: AttendanceLog[];
  liftLogs: LiftLog[];
  onOpenUserProfile: (uid: string) => void;
  onOpenChatWithUser: (uid: string) => void;
}

const DISCIPLINE_OPTIONS = [
  'Hipertrofia',
  'Fuerza y Powerlifting',
  'Calistenia y Skills',
  'Gimnasia y Anillas',
  'Resistencia y Running',
  'Movilidad y Salud',
];

const METRIC_LABELS: Record<ChallengeMetricType, string> = {
  sessions_count: 'Sesiones completadas',
  total_minutes: 'Minutos entrenados',
  lift_logs_count: 'Marcas registradas',
};

function todayDateKey(): string {
  return new Date().toISOString().slice(0, 10);
}

function plusDaysDateKey(days: number): string {
  const dt = new Date(Date.now() + days * 86_400_000);
  return dt.toISOString().slice(0, 10);
}

export const AthleticCommunityHub: React.FC<AthleticCommunityHubProps> = ({
  profile,
  logs,
  liftLogs,
  onOpenUserProfile,
  onOpenChatWithUser,
}) => {
  const [subTab, setSubTab] = useState<'groups' | 'challenges' | 'partners'>('groups');
  const [loading, setLoading] = useState(false);
  const [statusNotice, setStatusNotice] = useState('');
  const [errorMsg, setErrorMsg] = useState('');

  // Sport Groups state
  const [groups, setGroups] = useState<SportGroupRecord[]>([]);
  const [memberships, setMemberships] = useState<Record<string, SportGroupMemberRecord | null>>({});
  const [selectedGroup, setSelectedGroup] = useState<SportGroupRecord | null>(null);
  const [groupPosts, setGroupPosts] = useState<SportGroupPostRecord[]>([]);
  const [groupMembers, setGroupMembers] = useState<SportGroupMemberRecord[]>([]);
  const [showCreateGroup, setShowCreateGroup] = useState(false);
  const [newGroupName, setNewGroupName] = useState('');
  const [newGroupDiscipline, setNewGroupDiscipline] = useState(DISCIPLINE_OPTIONS[0]);
  const [newGroupDesc, setNewGroupDesc] = useState('');
  const [newGroupRules, setNewGroupRules] = useState(
    'Respeto deportivo, técnica antes que ego y aportes constructivos.'
  );
  const [newGroupVisibility, setNewGroupVisibility] = useState<SportGroupVisibility>('public');
  const [newGroupPostText, setNewGroupPostText] = useState('');

  // Verifiable Challenges state
  const [challenges, setChallenges] = useState<CommunityChallengeRecord[]>([]);
  const [selectedChallenge, setSelectedChallenge] = useState<CommunityChallengeRecord | null>(null);
  const [participants, setParticipants] = useState<CommunityChallengeParticipantRecord[]>([]);
  const [showCreateChallenge, setShowCreateChallenge] = useState(false);
  const [newChallengeTitle, setNewChallengeTitle] = useState('');
  const [newChallengeDesc, setNewChallengeDesc] = useState('');
  const [newChallengeDiscipline, setNewChallengeDiscipline] = useState(DISCIPLINE_OPTIONS[0]);
  const [newChallengeMetric, setNewChallengeMetric] =
    useState<ChallengeMetricType>('sessions_count');
  const [newChallengeTarget, setNewChallengeTarget] = useState(12);
  const [newChallengeStart, setNewChallengeStart] = useState(todayDateKey());
  const [newChallengeEnd, setNewChallengeEnd] = useState(plusDaysDateKey(30));

  // Opt-In Training Partners state
  const [myPartnerProfile, setMyPartnerProfile] = useState<TrainingPartnerProfileRecord | null>(
    null
  );
  const [partnerEnabled, setPartnerEnabled] = useState(false);
  const [partnerDiscipline, setPartnerDiscipline] = useState(DISCIPLINE_OPTIONS[0]);
  const [partnerModality, setPartnerModality] = useState<PartnerModality>('hibrido');
  const [partnerAvailability, setPartnerAvailability] = useState('Lunes a viernes · Tardes');
  const [partnerZone, setPartnerZone] = useState('');
  const [partnerBio, setPartnerBio] = useState('');
  const [enabledPartners, setEnabledPartners] = useState<TrainingPartnerProfileRecord[]>([]);
  const [partnerFilterDiscipline, setPartnerFilterDiscipline] = useState('all');

  const refreshActiveTab = useCallback(async () => {
    setLoading(true);
    setErrorMsg('');
    try {
      if (subTab === 'groups') {
        const list = await listSportGroups(25);
        setGroups(list);
        const memEntries = await Promise.all(
          list.slice(0, 12).map(async (g) => {
            try {
              const m = await getMySportGroupMembership(g.id, profile.uid);
              return [g.id, m] as const;
            } catch {
              return [g.id, null] as const;
            }
          })
        );
        setMemberships(Object.fromEntries(memEntries));
      } else if (subTab === 'challenges') {
        const list = await listCommunityChallenges(20);
        setChallenges(list);
      } else {
        const [mine, others] = await Promise.all([
          getMyTrainingPartnerProfile(profile.uid).catch(() => null),
          listEnabledTrainingPartners(30).catch(() => []),
        ]);
        if (mine) {
          setMyPartnerProfile(mine);
          setPartnerEnabled(mine.enabled);
          setPartnerDiscipline(mine.discipline);
          setPartnerModality(mine.modality);
          setPartnerAvailability(mine.availabilityLabel);
          setPartnerZone(mine.cityOrArea || '');
          setPartnerBio(mine.bioShort || '');
        }
        setEnabledPartners(others.filter((p) => p.userId !== profile.uid));
      }
    } catch {
      setErrorMsg('No pudimos cargar la comunidad deportiva ahora mismo. Verifica tu conexión.');
    } finally {
      setLoading(false);
    }
  }, [subTab, profile.uid]);

  useEffect(() => {
    void refreshActiveTab();
  }, [refreshActiveTab]);

  const openGroupDetail = async (group: SportGroupRecord) => {
    setSelectedGroup(group);
    setErrorMsg('');
    try {
      const [pList, mList] = await Promise.all([
        listSportGroupPosts(group.id, 20).catch(() => []),
        listSportGroupMembers(group.id, 30).catch(() => []),
      ]);
      setGroupPosts(pList);
      setGroupMembers(mList);
    } catch {
      setGroupPosts([]);
      setGroupMembers([]);
    }
  };

  const handleCreateGroup = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newGroupName.trim() || !newGroupDesc.trim()) return;
    setErrorMsg('');
    setStatusNotice('');
    try {
      const created = await createSportGroup({
        userId: profile.uid,
        creatorName: profile.displayName,
        creatorPhoto: profile.photoUrl,
        name: newGroupName,
        discipline: newGroupDiscipline,
        description: newGroupDesc,
        rules: newGroupRules,
        visibility: newGroupVisibility,
      });
      setGroups((prev) => [created, ...prev]);
      setMemberships((prev) => ({
        ...prev,
        [created.id]: {
          id: profile.uid,
          groupId: created.id,
          userId: profile.uid,
          displayName: profile.displayName,
          role: 'owner',
          status: 'active',
        },
      }));
      setNewGroupName('');
      setNewGroupDesc('');
      setShowCreateGroup(false);
      setStatusNotice(`Grupo «${created.name}» creado y listo para recibir atletas.`);
    } catch {
      setErrorMsg('No pudimos crear el grupo. Revisa que tu cuenta esté verificada.');
    }
  };

  const handleJoinOrLeaveGroup = async (group: SportGroupRecord) => {
    setErrorMsg('');
    setStatusNotice('');
    const current = memberships[group.id];
    try {
      if (current) {
        await leaveSportGroup(group.id, profile.uid);
        setMemberships((prev) => ({ ...prev, [group.id]: null }));
        setStatusNotice(`Saliste del grupo «${group.name}».`);
      } else {
        const status = await joinOrRequestSportGroup({
          group,
          userId: profile.uid,
          displayName: profile.displayName,
          photoUrl: profile.photoUrl,
        });
        setMemberships((prev) => ({
          ...prev,
          [group.id]: {
            id: profile.uid,
            groupId: group.id,
            userId: profile.uid,
            displayName: profile.displayName,
            role: 'member',
            status,
          },
        }));
        setStatusNotice(
          status === 'active'
            ? `Te uniste al grupo «${group.name}».`
            : `Solicitud enviada al grupo privado «${group.name}». Un moderador la revisará.`
        );
      }
    } catch {
      setErrorMsg('No pudimos actualizar tu membresía en este grupo.');
    }
  };

  const handleCreateGroupPost = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedGroup || !newGroupPostText.trim()) return;
    setErrorMsg('');
    try {
      const post = await createSportGroupPost({
        groupId: selectedGroup.id,
        authorId: profile.uid,
        authorName: profile.displayName,
        authorPhoto: profile.photoUrl,
        content: newGroupPostText,
      });
      setGroupPosts((prev) => [post, ...prev]);
      setNewGroupPostText('');
    } catch {
      setErrorMsg('Debes ser miembro activo de este grupo para publicar.');
    }
  };

  const handleCreateChallenge = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newChallengeTitle.trim() || !newChallengeDesc.trim()) return;
    setErrorMsg('');
    setStatusNotice('');
    try {
      const created = await createCommunityChallenge({
        userId: profile.uid,
        creatorName: profile.displayName,
        title: newChallengeTitle,
        description: newChallengeDesc,
        discipline: newChallengeDiscipline,
        metricType: newChallengeMetric,
        targetValue: newChallengeTarget,
        startDateKey: newChallengeStart,
        endDateKey: newChallengeEnd,
      });
      setChallenges((prev) => [created, ...prev]);
      setNewChallengeTitle('');
      setNewChallengeDesc('');
      setShowCreateChallenge(false);
      setStatusNotice(`Reto verificable «${created.title}» publicado.`);
    } catch {
      setErrorMsg('No pudimos crear el reto comunitario.');
    }
  };

  const openChallengeLeaderboard = async (challenge: CommunityChallengeRecord) => {
    setSelectedChallenge(challenge);
    try {
      const list = await listChallengeParticipants(challenge.id, 30);
      setParticipants(list);
    } catch {
      setParticipants([]);
    }
  };

  const handleSyncChallenge = async (challenge: CommunityChallengeRecord) => {
    setErrorMsg('');
    setStatusNotice('');
    try {
      const record = await joinAndSyncChallengeProgress({
        challenge,
        userId: profile.uid,
        displayName: profile.displayName,
        photoUrl: profile.photoUrl,
        attendanceLogs: logs,
        liftLogs,
      });
      setStatusNotice(
        `Progreso verificado en «${challenge.title}»: ${record.verifiedProgressValue}/${challenge.targetValue} (${record.verifiedLogsCount} registros reales).`
      );
      if (selectedChallenge?.id === challenge.id) {
        const updated = await listChallengeParticipants(challenge.id, 30);
        setParticipants(updated);
      }
    } catch {
      setErrorMsg('No pudimos sincronizar tu progreso verificado.');
    }
  };

  const handleSavePartnerProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg('');
    setStatusNotice('');
    try {
      const saved = await saveMyTrainingPartnerProfile({
        userId: profile.uid,
        enabled: partnerEnabled,
        displayName: profile.displayName,
        photoUrl: profile.photoUrl,
        discipline: partnerDiscipline,
        level: profile.level,
        goal: profile.goal,
        modality: partnerModality,
        availabilityLabel: partnerAvailability,
        cityOrArea: partnerZone,
        bioShort: partnerBio,
      });
      setMyPartnerProfile(saved);
      setStatusNotice(
        saved.enabled
          ? 'Tu perfil opt-in de compañero está visible (sin datos privados).'
          : 'Tu perfil de compañero está pausado y oculto para otros usuarios.'
      );
    } catch {
      setErrorMsg('No pudimos guardar tus preferencias de compañero.');
    }
  };

  const filteredPartners = enabledPartners.filter(
    (p) => partnerFilterDiscipline === 'all' || p.discipline === partnerFilterDiscipline
  );

  return (
    <section className="bg-[var(--alba-surface)] border border-[var(--alba-hairline)] shadow-[var(--alba-shadow-card)] rounded-[var(--alba-radius-lg)] p-4 sm:p-6 space-y-5">
      {/* Prototype-inspired Orange Athletic Banner */}
      <div
        data-testid="athletic-hub-banner"
        className="alba-social-accent-banner rounded-2xl p-5 text-white flex flex-col sm:flex-row sm:items-center justify-between gap-4"
      >
        <div className="space-y-1.5 min-w-0">
          <div className="flex flex-wrap items-center gap-2">
            <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full bg-white/15 text-xs font-bold text-white">
              Athletic Community Hub
            </span>
            <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full bg-emerald-500/25 border border-emerald-200/35 text-xs font-bold text-emerald-50">
              <span className="w-2 h-2 rounded-full bg-emerald-300" aria-hidden="true" />
              En vivo
            </span>
          </div>
          <h2 className="font-display text-lg sm:text-xl font-extrabold tracking-tight text-white">
            Comunidad deportiva verificada
          </h2>
          <p className="text-xs text-white/90 max-w-2xl leading-relaxed">
            Grupos públicos y privados, retos sincronizados con tu entrenamiento real y compañeros opt-in con privacidad estricta.
          </p>
        </div>
        <button
          type="button"
          onClick={() => void refreshActiveTab()}
          aria-label="Actualizar comunidad deportiva"
          className="min-h-[44px] min-w-[44px] self-start sm:self-center rounded-xl border border-white/25 bg-white/15 hover:bg-white/25 flex items-center justify-center text-white transition-colors shrink-0"
        >
          <RefreshCw className={`w-4 h-4 ${loading ? 'animate-spin' : ''}`} />
        </button>
      </div>

      {/* Sub-navigation */}
      <div className="flex items-center gap-2 overflow-x-auto no-scrollbar border-b border-[var(--alba-hairline)] pb-3">
        {(
          [
            ['groups', 'Grupos deportivos', Users],
            ['challenges', 'Retos verificables', Trophy],
            ['partners', 'Compañeros (Opt-in)', UserCheck],
          ] as const
        ).map(([id, label, Icon]) => {
          const active = subTab === id;
          return (
            <button
              key={id}
              type="button"
              onClick={() => {
                setSubTab(id);
                setStatusNotice('');
                setErrorMsg('');
              }}
              className={`min-h-[44px] px-4 rounded-full text-xs font-bold inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 transition-all ${
                active
                  ? 'bg-[#F04E23] bg-gradient-to-r from-[#F04E23] to-[#EA580C] text-white shadow-sm shadow-[#F04E23]/25'
                  : 'bg-[var(--alba-surface-subtle)] text-[var(--alba-ink-secondary)] hover:text-[#F04E23]'
              }`}
            >
              <Icon className="w-4 h-4" />
              {label}
            </button>
          );
        })}
      </div>

      {statusNotice && (
        <div
          role="status"
          className="rounded-xl border border-emerald-500/35 bg-emerald-500/10 px-3.5 py-2.5 text-xs font-semibold text-emerald-700 dark:text-emerald-300"
        >
          {statusNotice}
        </div>
      )}
      {errorMsg && (
        <div
          role="alert"
          className="rounded-xl border border-red-500/35 bg-red-500/10 px-3.5 py-2.5 text-xs font-semibold text-red-700 dark:text-red-300"
        >
          {errorMsg}
        </div>
      )}

      {/* TAB 1: SPORT GROUPS */}
      {subTab === 'groups' && (
        <div className="space-y-4">
          <div className="flex items-center justify-between gap-2">
            <p className="text-xs font-semibold text-[var(--alba-ink-muted)]">
              {groups.length} grupo{groups.length === 1 ? '' : 's'} activos en Firestore
            </p>
            <button
              type="button"
              onClick={() => setShowCreateGroup((v) => !v)}
              className="min-h-[40px] px-3.5 rounded-xl bg-[var(--alba-ink)] text-[var(--alba-surface)] text-xs font-bold inline-flex items-center gap-1.5"
            >
              <Plus className="w-4 h-4" />
              {showCreateGroup ? 'Cerrar' : 'Crear grupo'}
            </button>
          </div>

          {showCreateGroup && (
            <form
              onSubmit={handleCreateGroup}
              className="rounded-2xl border border-[#F04E23]/30 bg-[var(--alba-surface-subtle)]/70 p-4 space-y-3"
            >
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                <input
                  type="text"
                  required
                  maxLength={80}
                  value={newGroupName}
                  onChange={(e) => setNewGroupName(e.target.value)}
                  placeholder="Nombre del grupo (ej. Club Planche & Anillas)"
                  className="min-h-[42px] rounded-xl border border-[var(--alba-hairline-strong)] bg-[var(--alba-surface)] px-3 text-xs font-semibold"
                />
                <select
                  value={newGroupDiscipline}
                  onChange={(e) => setNewGroupDiscipline(e.target.value)}
                  className="min-h-[42px] rounded-xl border border-[var(--alba-hairline-strong)] bg-[var(--alba-surface)] px-3 text-xs font-semibold"
                >
                  {DISCIPLINE_OPTIONS.map((d) => (
                    <option key={d} value={d}>
                      {d}
                    </option>
                  ))}
                </select>
              </div>
              <textarea
                rows={2}
                required
                maxLength={400}
                value={newGroupDesc}
                onChange={(e) => setNewGroupDesc(e.target.value)}
                placeholder="Propósito del grupo, nivel sugerido y dinámica semanal..."
                className="w-full rounded-xl border border-[var(--alba-hairline-strong)] bg-[var(--alba-surface)] px-3 py-2 text-xs"
              />
              <input
                type="text"
                maxLength={600}
                value={newGroupRules}
                onChange={(e) => setNewGroupRules(e.target.value)}
                placeholder="Reglas de convivencia del grupo"
                className="w-full min-h-[40px] rounded-xl border border-[var(--alba-hairline-strong)] bg-[var(--alba-surface)] px-3 text-xs"
              />
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => setNewGroupVisibility('public')}
                    className={`min-h-[38px] px-3 rounded-xl border text-xs font-semibold inline-flex items-center gap-1 ${
                      newGroupVisibility === 'public'
                        ? 'border-[#F04E23] bg-[#F04E23]/12 text-[#F04E23]'
                        : 'border-[var(--alba-hairline-strong)]'
                    }`}
                  >
                    <Unlock className="w-3.5 h-3.5" />
                    Público
                  </button>
                  <button
                    type="button"
                    onClick={() => setNewGroupVisibility('private')}
                    className={`min-h-[38px] px-3 rounded-xl border text-xs font-semibold inline-flex items-center gap-1 ${
                      newGroupVisibility === 'private'
                        ? 'border-[#F04E23] bg-[#F04E23]/12 text-[#F04E23]'
                        : 'border-[var(--alba-hairline-strong)]'
                    }`}
                  >
                    <Lock className="w-3.5 h-3.5" />
                    Privado (con aprobación)
                  </button>
                </div>
                <button
                  type="submit"
                  className="min-h-[40px] px-4 rounded-xl bg-[#F04E23] text-white text-xs font-bold"
                >
                  Publicar grupo
                </button>
              </div>
            </form>
          )}

          {groups.length === 0 && !loading ? (
            <p className="text-xs text-[var(--alba-ink-muted)]">
              Aún no hay grupos creados. Crea el primer grupo deportivo para tu disciplina.
            </p>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
              {groups.map((g) => {
                const mem = memberships[g.id];
                return (
                  <article
                    key={g.id}
                    className="rounded-2xl border border-[var(--alba-hairline)] bg-[var(--alba-surface-subtle)]/50 p-4 space-y-2.5"
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0">
                        <p className="text-sm font-bold text-[var(--alba-ink)] truncate">
                          {g.name}
                        </p>
                        <p className="text-xs font-semibold text-[#F04E23]">
                          {g.discipline} · {g.visibility === 'private' ? 'Privado' : 'Público'} ·{' '}
                          <span className="font-mono-num">{g.memberCount} miembros</span>
                        </p>
                      </div>
                      {g.visibility === 'private' && (
                        <Lock className="w-4 h-4 text-zinc-400 shrink-0" />
                      )}
                    </div>
                    <p className="text-xs text-[var(--alba-ink-secondary)] leading-relaxed">
                      {g.description}
                    </p>
                    <div className="flex flex-wrap items-center gap-2 pt-1">
                      <button
                        type="button"
                        onClick={() => void openGroupDetail(g)}
                        className="min-h-[38px] px-3 rounded-xl border border-[var(--alba-hairline-strong)] text-xs font-semibold"
                      >
                        Abrir grupo
                      </button>
                      <button
                        type="button"
                        onClick={() => void handleJoinOrLeaveGroup(g)}
                        className={`min-h-[38px] px-3.5 rounded-xl text-xs font-bold ${
                          mem?.status === 'active'
                            ? 'bg-[var(--alba-ink)] text-[var(--alba-surface)]'
                            : mem?.status === 'pending'
                            ? 'bg-amber-500/15 text-amber-800 dark:text-amber-200'
                            : 'bg-[#F04E23] text-white'
                        }`}
                      >
                        {mem?.status === 'active'
                          ? 'Miembro ✓'
                          : mem?.status === 'pending'
                          ? 'Solicitud pendiente'
                          : g.visibility === 'private'
                          ? 'Solicitar acceso'
                          : 'Unirme'}
                      </button>
                    </div>
                  </article>
                );
              })}
            </div>
          )}

          {selectedGroup && (
            <div className="rounded-2xl border border-[#F04E23]/30 bg-[var(--alba-surface)] p-4 space-y-3">
              <div className="flex items-start justify-between gap-2">
                <div>
                  <h3 className="font-display text-base font-bold text-[var(--alba-ink)]">
                    {selectedGroup.name}
                  </h3>
                  {selectedGroup.rules && (
                    <p className="text-xs text-[var(--alba-ink-muted)] mt-0.5">
                      <strong className="text-[var(--alba-ink)]">Reglas:</strong>{' '}
                      {selectedGroup.rules}
                    </p>
                  )}
                </div>
                <button
                  type="button"
                  onClick={() => setSelectedGroup(null)}
                  className="text-xs font-semibold text-zinc-500"
                >
                  Cerrar
                </button>
              </div>

              {/* Pending approval queue for owner/moderator */}
              {(selectedGroup.creatorId === profile.uid ||
                memberships[selectedGroup.id]?.role === 'moderator') &&
                groupMembers.some((m) => m.status === 'pending') && (
                  <div className="rounded-xl border border-amber-500/35 bg-amber-500/10 p-3 space-y-2">
                    <p className="text-xs font-bold text-amber-800 dark:text-amber-200 inline-flex items-center gap-1.5">
                      <Shield className="w-3.5 h-3.5" />
                      Solicitudes pendientes de aprobación
                    </p>
                    {groupMembers
                      .filter((m) => m.status === 'pending')
                      .map((pending) => (
                        <div
                          key={pending.userId}
                          className="flex items-center justify-between gap-2 text-xs"
                        >
                          <span className="font-semibold">{pending.displayName}</span>
                          <button
                            type="button"
                            onClick={async () => {
                              await approveSportGroupMember(selectedGroup.id, pending.userId);
                              void openGroupDetail(selectedGroup);
                            }}
                            className="min-h-[34px] px-3 rounded-lg bg-[var(--alba-ink)] text-[var(--alba-surface)] font-bold"
                          >
                            Aprobar
                          </button>
                        </div>
                      ))}
                  </div>
                )}

              {memberships[selectedGroup.id]?.status === 'active' && (
                <form onSubmit={handleCreateGroupPost} className="flex gap-2">
                  <input
                    type="text"
                    maxLength={800}
                    value={newGroupPostText}
                    onChange={(e) => setNewGroupPostText(e.target.value)}
                    placeholder="Comparte una sesión, técnica o pregunta con este grupo..."
                    className="flex-1 min-h-[42px] rounded-xl border border-[var(--alba-hairline-strong)] bg-[var(--alba-surface-subtle)] px-3 text-xs"
                  />
                  <button
                    type="submit"
                    className="min-h-[42px] px-4 rounded-xl bg-[#F04E23] text-white text-xs font-bold shrink-0"
                  >
                    Publicar
                  </button>
                </form>
              )}

              <div className="space-y-2">
                {groupPosts.length === 0 ? (
                  <p className="text-xs text-[var(--alba-ink-muted)]">
                    Todavía no hay publicaciones en este grupo.
                  </p>
                ) : (
                  groupPosts.map((gp) => (
                    <div
                      key={gp.id}
                      className="rounded-xl border border-[var(--alba-hairline)] p-3 text-xs space-y-1"
                    >
                      <p className="font-bold text-[var(--alba-ink)]">{gp.authorName}</p>
                      <p className="text-[var(--alba-ink-secondary)] leading-relaxed">
                        {gp.content}
                      </p>
                    </div>
                  ))
                )}
              </div>
            </div>
          )}
        </div>
      )}

      {/* TAB 2: VERIFIABLE CHALLENGES */}
      {subTab === 'challenges' && (
        <div className="space-y-4">
          <div className="flex items-center justify-between gap-2">
            <p className="text-xs font-semibold text-[var(--alba-ink-muted)]">
              El progreso se calcula exclusivamente a partir de tus sesiones y marcas reales en Alba Fitness.
            </p>
            <button
              type="button"
              onClick={() => setShowCreateChallenge((v) => !v)}
              className="min-h-[40px] px-3.5 rounded-xl bg-[var(--alba-ink)] text-[var(--alba-surface)] text-xs font-bold inline-flex items-center gap-1.5 shrink-0"
            >
              <Plus className="w-4 h-4" />
              {showCreateChallenge ? 'Cerrar' : 'Crear reto'}
            </button>
          </div>

          {showCreateChallenge && (
            <form
              onSubmit={handleCreateChallenge}
              className="rounded-2xl border border-[#F04E23]/30 bg-[var(--alba-surface-subtle)]/70 p-4 space-y-3"
            >
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                <input
                  type="text"
                  required
                  maxLength={90}
                  value={newChallengeTitle}
                  onChange={(e) => setNewChallengeTitle(e.target.value)}
                  placeholder="Nombre del reto (ej. 12 sesiones en 30 días)"
                  className="min-h-[42px] rounded-xl border border-[var(--alba-hairline-strong)] bg-[var(--alba-surface)] px-3 text-xs font-semibold"
                />
                <select
                  value={newChallengeMetric}
                  onChange={(e) => setNewChallengeMetric(e.target.value as ChallengeMetricType)}
                  className="min-h-[42px] rounded-xl border border-[var(--alba-hairline-strong)] bg-[var(--alba-surface)] px-3 text-xs font-semibold"
                >
                  <option value="sessions_count">Sesiones completadas</option>
                  <option value="total_minutes">Minutos totales entrenados</option>
                  <option value="lift_logs_count">Marcas registradas</option>
                </select>
              </div>
              <textarea
                rows={2}
                required
                maxLength={400}
                value={newChallengeDesc}
                onChange={(e) => setNewChallengeDesc(e.target.value)}
                placeholder="Describe el criterio del reto y su propósito deportivo..."
                className="w-full rounded-xl border border-[var(--alba-hairline-strong)] bg-[var(--alba-surface)] px-3 py-2 text-xs"
              />
              <div className="grid grid-cols-1 sm:grid-cols-4 gap-2.5">
                <select
                  value={newChallengeDiscipline}
                  onChange={(e) => setNewChallengeDiscipline(e.target.value)}
                  className="min-h-[40px] rounded-xl border border-[var(--alba-hairline-strong)] bg-[var(--alba-surface)] px-2.5 text-xs"
                >
                  {DISCIPLINE_OPTIONS.map((d) => (
                    <option key={d} value={d}>
                      {d}
                    </option>
                  ))}
                </select>
                <input
                  type="number"
                  min={1}
                  max={10000}
                  value={newChallengeTarget}
                  onChange={(e) => setNewChallengeTarget(Math.max(1, Number(e.target.value) || 1))}
                  aria-label="Meta numérica del reto"
                  className="min-h-[40px] rounded-xl border border-[var(--alba-hairline-strong)] bg-[var(--alba-surface)] px-3 text-xs font-mono-num"
                />
                <input
                  type="date"
                  value={newChallengeStart}
                  onChange={(e) => setNewChallengeStart(e.target.value)}
                  aria-label="Fecha inicio reto"
                  className="min-h-[40px] rounded-xl border border-[var(--alba-hairline-strong)] bg-[var(--alba-surface)] px-2.5 text-xs font-mono-num"
                />
                <input
                  type="date"
                  value={newChallengeEnd}
                  onChange={(e) => setNewChallengeEnd(e.target.value)}
                  aria-label="Fecha fin reto"
                  className="min-h-[40px] rounded-xl border border-[var(--alba-hairline-strong)] bg-[var(--alba-surface)] px-2.5 text-xs font-mono-num"
                />
              </div>
              <button
                type="submit"
                className="min-h-[42px] px-4 rounded-xl bg-[#F04E23] text-white text-xs font-bold"
              >
                Publicar reto verificable
              </button>
            </form>
          )}

          {challenges.length === 0 && !loading ? (
            <p className="text-xs text-[var(--alba-ink-muted)]">
              No hay retos activos todavía. Crea uno para entrenar con constancia verificable.
            </p>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
              {challenges.map((ch) => (
                <article
                  key={ch.id}
                  className="rounded-2xl border border-[var(--alba-hairline)] bg-[var(--alba-surface-subtle)]/50 p-4 space-y-2.5"
                >
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <p className="text-sm font-bold text-[var(--alba-ink)]">{ch.title}</p>
                      <p className="text-xs font-mono-num text-[#F04E23] font-semibold">
                        Meta: {ch.targetValue} · {METRIC_LABELS[ch.metricType]}
                      </p>
                    </div>
                    <span className="text-xs font-mono-num text-zinc-500 shrink-0">
                      {ch.startDateKey} → {ch.endDateKey}
                    </span>
                  </div>
                  <p className="text-xs text-[var(--alba-ink-secondary)]">{ch.description}</p>
                  <div className="flex flex-wrap items-center gap-2 pt-1">
                    <button
                      type="button"
                      onClick={() => void handleSyncChallenge(ch)}
                      className="min-h-[38px] px-3.5 rounded-xl bg-[#F04E23] text-white text-xs font-bold inline-flex items-center gap-1"
                    >
                      <CheckCircle2 className="w-3.5 h-3.5" />
                      Unirme y sincronizar
                    </button>
                    <button
                      type="button"
                      onClick={() => void openChallengeLeaderboard(ch)}
                      className="min-h-[38px] px-3 rounded-xl border border-[var(--alba-hairline-strong)] text-xs font-semibold"
                    >
                      Ver participantes
                    </button>
                  </div>
                </article>
              ))}
            </div>
          )}

          {selectedChallenge && (
            <div className="rounded-2xl border border-[var(--alba-hairline)] bg-[var(--alba-surface)] p-4 space-y-2.5">
              <div className="flex items-center justify-between gap-2">
                <h3 className="text-sm font-bold text-[var(--alba-ink)]">
                  Progreso verificado · {selectedChallenge.title}
                </h3>
                <button
                  type="button"
                  onClick={() => setSelectedChallenge(null)}
                  className="text-xs font-semibold text-zinc-500"
                >
                  Cerrar
                </button>
              </div>
              {participants.length === 0 ? (
                <p className="text-xs text-zinc-500">
                  Aún nadie ha sincronizado registros en este reto.
                </p>
              ) : (
                <div className="space-y-1.5">
                  {participants.map((p, idx) => {
                    const pct = Math.min(
                      100,
                      Math.round((p.verifiedProgressValue / Math.max(1, selectedChallenge.targetValue)) * 100)
                    );
                    return (
                      <div
                        key={p.userId}
                        className="flex items-center justify-between gap-2 rounded-xl border border-[var(--alba-hairline)] px-3 py-2 text-xs"
                      >
                        <div className="flex items-center gap-2 min-w-0">
                          <span className="font-mono-num font-bold text-zinc-500">#{idx + 1}</span>
                          <span className="font-bold text-[var(--alba-ink)] truncate">
                            {p.displayName}
                          </span>
                        </div>
                        <span className="font-mono-num font-bold text-[#F04E23] shrink-0">
                          {p.verifiedProgressValue}/{selectedChallenge.targetValue} ({pct}%)
                        </span>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          )}
        </div>
      )}

      {/* TAB 3: OPT-IN TRAINING PARTNERS */}
      {subTab === 'partners' && (
        <div className="space-y-4">
          <form
            onSubmit={handleSavePartnerProfile}
            className="rounded-2xl border border-[var(--alba-hairline)] bg-[var(--alba-surface-subtle)]/60 p-4 space-y-3"
          >
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <p className="text-xs font-bold text-[var(--alba-ink)]">
                  Mi disponibilidad opt-in para entrenar en compañía
                </p>
                <p className="text-xs text-[var(--alba-ink-muted)]">
                  Privacidad primero: nunca se muestra tu correo, teléfono ni ubicación exacta. Puedes pausarlo cuando quieras.
                </p>
              </div>
              <label className="inline-flex items-center gap-2 text-xs font-bold cursor-pointer">
                <input
                  type="checkbox"
                  checked={partnerEnabled}
                  onChange={(e) => setPartnerEnabled(e.target.checked)}
                  className="accent-[#F04E23] w-4 h-4"
                />
                {partnerEnabled ? 'Visible (Opt-in activo)' : 'Oculto (Solo tú lo ves)'}
              </label>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
              <select
                value={partnerDiscipline}
                onChange={(e) => setPartnerDiscipline(e.target.value)}
                aria-label="Disciplina principal para compañero"
                className="min-h-[40px] rounded-xl border border-[var(--alba-hairline-strong)] bg-[var(--alba-surface)] px-3 text-xs font-semibold"
              >
                {DISCIPLINE_OPTIONS.map((d) => (
                  <option key={d} value={d}>
                    {d}
                  </option>
                ))}
              </select>
              <select
                value={partnerModality}
                onChange={(e) => setPartnerModality(e.target.value as PartnerModality)}
                aria-label="Modalidad preferida"
                className="min-h-[40px] rounded-xl border border-[var(--alba-hairline-strong)] bg-[var(--alba-surface)] px-3 text-xs font-semibold"
              >
                <option value="hibrido">Híbrido (presencial / online)</option>
                <option value="presencial">Presencial</option>
                <option value="online">Online / Seguimiento</option>
              </select>
              <input
                type="text"
                maxLength={80}
                value={partnerAvailability}
                onChange={(e) => setPartnerAvailability(e.target.value)}
                placeholder="Horario aproximado (ej. Mañanas 7–9h)"
                className="min-h-[40px] rounded-xl border border-[var(--alba-hairline-strong)] bg-[var(--alba-surface)] px-3 text-xs"
              />
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              <input
                type="text"
                maxLength={60}
                value={partnerZone}
                onChange={(e) => setPartnerZone(e.target.value)}
                placeholder="Ciudad o zona general (opcional, nunca dirección exacta)"
                className="min-h-[40px] rounded-xl border border-[var(--alba-hairline-strong)] bg-[var(--alba-surface)] px-3 text-xs"
              />
              <input
                type="text"
                maxLength={200}
                value={partnerBio}
                onChange={(e) => setPartnerBio(e.target.value)}
                placeholder="Qué entrenas o buscas (ej. Busco apoyo en banca y dominadas)"
                className="min-h-[40px] rounded-xl border border-[var(--alba-hairline-strong)] bg-[var(--alba-surface)] px-3 text-xs"
              />
            </div>

            <button
              type="submit"
              className="min-h-[40px] px-4 rounded-xl bg-[#F04E23] text-white text-xs font-bold"
            >
              {myPartnerProfile ? 'Actualizar disponibilidad' : 'Guardar disponibilidad'}
            </button>
          </form>

          <div className="flex flex-wrap items-center justify-between gap-2">
            <p className="text-xs font-bold text-[var(--alba-ink)]">
              Atletas disponibles ({filteredPartners.length})
            </p>
            <select
              value={partnerFilterDiscipline}
              onChange={(e) => setPartnerFilterDiscipline(e.target.value)}
              aria-label="Filtrar compañeros por disciplina"
              className="min-h-[38px] rounded-xl border border-[var(--alba-hairline-strong)] bg-[var(--alba-surface-subtle)] px-3 text-xs font-semibold"
            >
              <option value="all">Todas las disciplinas</option>
              {DISCIPLINE_OPTIONS.map((d) => (
                <option key={d} value={d}>
                  {d}
                </option>
              ))}
            </select>
          </div>

          {filteredPartners.length === 0 ? (
            <p className="text-xs text-[var(--alba-ink-muted)]">
              Aún no hay otros atletas con perfil opt-in activo en este filtro.
            </p>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
              {filteredPartners.map((partner) => (
                <div
                  key={partner.userId}
                  className="rounded-2xl border border-[var(--alba-hairline)] p-3.5 flex flex-col justify-between gap-2.5"
                >
                  <div className="flex items-center gap-3 min-w-0">
                    <SocialAvatar
                      src={partner.photoUrl}
                      name={partner.displayName}
                      sizeClass="w-10 h-10"
                    />
                    <div className="min-w-0">
                      <button
                        type="button"
                        onClick={() => onOpenUserProfile(partner.userId)}
                        className="text-sm font-bold text-[var(--alba-ink)] hover:text-[#F04E23] truncate block"
                      >
                        {partner.displayName}
                      </button>
                      <p className="text-xs text-[#F04E23] font-semibold truncate">
                        {partner.discipline} · {GOAL_LABELS[partner.goal]} · {partner.modality}
                      </p>
                    </div>
                  </div>
                  <p className="text-xs text-[var(--alba-ink-secondary)]">
                    Horario: {partner.availabilityLabel}
                    {partner.cityOrArea ? ` · ${partner.cityOrArea}` : ''}
                  </p>
                  {partner.bioShort && (
                    <p className="text-xs text-[var(--alba-ink-muted)]">{partner.bioShort}</p>
                  )}
                  <button
                    type="button"
                    onClick={() => onOpenChatWithUser(partner.userId)}
                    className="min-h-[38px] w-full rounded-xl border border-[var(--alba-hairline-strong)] text-xs font-bold inline-flex items-center justify-center gap-1.5 hover:border-[#F04E23] hover:text-[#F04E23]"
                  >
                    <MessageCircle className="w-3.5 h-3.5" />
                    Enviar mensaje
                  </button>
                </div>
              ))}
            </div>
          )}
        </div>
      )}
    </section>
  );
};
