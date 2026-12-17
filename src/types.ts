export type FitnessGoal = 'hypertrophy' | 'strength' | 'fat_loss' | 'endurance';
export type FitnessLevel = 'beginner' | 'intermediate' | 'advanced';
export type RoutineFocus = 'strength' | 'hypertrophy' | 'cardio' | 'mobility' | 'fullbody';
export type RoutineDiscipline =
  | 'hypertrophy'
  | 'strength'
  | 'cardio'
  | 'mobility'
  | 'fullbody'
  | 'calisthenics'
  | 'weighted_calisthenics'
  | 'gymnastics'
  | 'conditioning'
  | 'endurance'
  | 'hiit'
  | 'tabata'
  | 'emom'
  | 'speed_power'
  | 'sports';
export type RoutinePhase =
  | 'adaptacion'
  | 'acumulacion'
  | 'intensificacion'
  | 'pico'
  | 'descarga'
  | 'volumen'
  | 'fuerza'
  | 'mantenimiento';
export type PostWorkoutFeeling = 'ligero' | 'optimo' | 'exigente' | 'fatigado';
export type NotificationType =
  | 'inactivity_alert'
  | 'coach_nudge'
  | 'test_alert'
  | 'streak_milestone'
  | 'social_follow'
  | 'social_comment'
  | 'membership_alert'
  | 'creator_payout';
export type MembershipTier = 'promedio' | 'pro' | 'elite';
export type ProStatus = 'none' | 'pending' | 'active' | 'expired';
export type AppRole = 'admin' | 'coach' | 'staff' | 'user';
export type GymPassStatus = 'disponible' | 'utilizado' | 'expirado' | 'revocado';
export type BiologicalSex = 'male' | 'female';
export type VideoFormat = 'short' | 'long';
export type CallType = 'audio' | 'video';
export type CallStatus = 'ringing' | 'active' | 'ended' | 'declined' | 'missed';

export interface StaffPermissions {
  canManageMembers: boolean;
  canAssignRoutines: boolean;
  canScanQr: boolean;
  canGenerateQr?: boolean;
  canManageBilling: boolean;
}

export const DEFAULT_GYM_ID = 'alba-fitness-hq';

export const SCHEMA_BOUNDS = {
  MAX_DISPLAY_NAME: 80,
  MIN_USERNAME: 3,
  MAX_USERNAME: 30,
  MAX_BIO: 220,
  MAX_PHOTO_URL: 260000,
  MAX_COVER_URL: 320000,
  MAX_ROUTINE_TITLE: 80,
  MAX_ROUTINE_NAME_LOG: 100,
  MAX_NOTES: 300,
  MAX_EXERCISES: 20,
  MAX_EXERCISE_NAME: 80,
  MAX_NOTIF_TITLE: 120,
  MAX_NOTIF_MESSAGE: 400,
  MIN_WEEKLY_DAYS: 1,
  MAX_WEEKLY_DAYS: 7,
  MIN_INACTIVITY_DAYS: 1,
  MAX_INACTIVITY_DAYS: 14,
  MIN_DURATION_MIN: 1,
  MAX_DURATION_MIN: 300,
  MIN_ROUTINE_MIN: 5,
  MAX_ROUTINE_MIN: 180,
  MIN_WEIGHT_KG: 20,
  MAX_WEIGHT_KG: 350,
  MAX_WEIGHT_NOTES: 200,
  MIN_HEIGHT_CM: 100,
  MAX_HEIGHT_CM: 250,
  MIN_AGE: 13,
  MAX_AGE: 100,
  MAX_PASS_CODE: 64,
  MAX_PASS_LABEL: 80,
  MAX_PRO_REFERENCE: 120,
  MAX_AD_TITLE: 80,
  MAX_AD_DESC: 200,
  MAX_AD_CTA: 40,
  MAX_URL: 300,
  DEFAULT_PRO_PRICE_USD: 2.99,
  DEFAULT_ELITE_PRICE_USD: 18,
  PRO_MONTHLY_DURATION_DAYS: 30,
  DEFAULT_INTERSTITIAL_SKIP_SEC: 5,
  DEFAULT_INTERSTITIAL_COOLDOWN_SEC: 180,
  DEFAULT_PRO_PROMO_EVERY_N_ADS: 3,
  DEFAULT_AD_REWARD_HOURS: 24,
  DEFAULT_PLATFORM_COMMISSION_PCT: 20,
  DEFAULT_CREATOR_SHARE_PCT: 80,
  DEFAULT_MIN_VIDEO_WATCH_SECONDS: 8,
  MIN_VIDEO_WATCH_SECONDS: 3,
  MAX_VIDEO_WATCH_SECONDS: 60,
  DEFAULT_CREATOR_VIEWS_BLOCK_SIZE: 1000,
  MIN_CREATOR_VIEWS_BLOCK_SIZE: 100,
  MAX_CREATOR_VIEWS_BLOCK_SIZE: 10000,
  DEFAULT_CREATOR_GROSS_USD_PER_BLOCK: 1.5,
  MIN_CREATOR_GROSS_USD_PER_BLOCK: 0.25,
  MAX_CREATOR_GROSS_USD_PER_BLOCK: 100,
  DEFAULT_CREATOR_MIN_FOLLOWERS: 50,
  DEFAULT_CREATOR_MIN_ACCOUNT_DAYS: 14,
  DEFAULT_CREATOR_MIN_ACTIVITY: 5,
  DEFAULT_CREATOR_MIN_ENGAGEMENTS: 25,
  DEFAULT_CREATOR_MIN_PAYOUT_USD: 10,
  MAX_STORAGE_IMAGE_BYTES: 2 * 1024 * 1024,
  MAX_STORAGE_VIDEO_BYTES: 8 * 1024 * 1024,
  MAX_STORAGE_AUDIO_BYTES: 250 * 1024,
  MAX_CREATOR_LEDGER_NOTE: 160,
  MAX_PAYOUT_DESTINATION: 140,
  MAX_STAFF_EMAIL: 160,
  MAX_STAFF_LABEL: 80,
  MAX_GYM_NAME: 80,
  MAX_STORY_CAPTION: 200,
  MAX_HIGHLIGHT_TITLE: 40,
  MAX_MEDIA_URL: 550000,
  MAX_DM_TEXT: 600,
  MAX_DM_MEDIA_URL: 300000,
  CHAT_STREAK_ACTIVATION_DAYS: 3,
  MAX_LIFT_NOTES: 240,
  MIN_LIFT_SETS: 1,
  MAX_LIFT_SETS: 30,
  MIN_LIFT_REPS: 1,
  MAX_LIFT_REPS: 200,
  MIN_LIFT_WEIGHT_KG: 0,
  MAX_LIFT_WEIGHT_KG: 500,
  MAX_MFA_CIPHER: 512,
  MAX_MFA_BACKUP_CODES: 8,
  MAX_TEMPO_NOTES: 120,
  MAX_REPORT_DETAILS: 240,
  MAX_PACE_TARGET: 80,
  MAX_CALL_SDP: 16000,
  MAX_ICE_CANDIDATE: 1500,
  MAX_ROUTINE_NOTES: 500,
  MAX_FOLDER_NAME: 60,
} as const;

export const STREAK_CELEBRATION_MILESTONES = [3, 7, 14, 30, 50, 100] as const;

export const ADMIN_EMAIL = 'yersontorrealbayltc@gmail.com';

export const QR_GENERATOR_OWNER_EMAILS = [
  'yersontorrealbayltc@gmail.com',
  'yersonluiskeinertorrealba@gmail.com',
] as const;

export function isQrGeneratorOwnerEmail(email?: string | null): boolean {
  const clean = (email || '').trim().toLowerCase();
  if (!clean) return false;
  return (QR_GENERATOR_OWNER_EMAILS as readonly string[]).includes(clean);
}

export interface NotificationPreferences {
  workouts: boolean;
  streaks: boolean;
  social: boolean;
  messages: boolean;
  invites: boolean;
  renewals: boolean;
  creatorPayouts: boolean;
}

export interface IntervalConfig {
  workSeconds: number;
  restSeconds: number;
  rounds: number;
}

export type ExerciseLoadType =
  | 'external_load'
  | 'bodyweight'
  | 'weighted_bodyweight'
  | 'assisted_bodyweight'
  | 'isometric'
  | 'cardio_distance';

export interface ExecutedSetEntry {
  setIndex: number;
  setNumber?: number;
  reps: number;
  weightKg: number;
  addedLoadKg?: number;
  assistanceKg?: number;
  durationSeconds?: number;
  holdSeconds?: number;
  distanceMeters?: number;
  rpe?: number;
  rir?: number;
  completed: boolean;
}

export interface RoutineSetRow {
  setNumber: number;
  setType: string;
  repRange: string;
  targetLoadKg?: number;
  targetRpe?: number;
  targetRir?: number;
  restSeconds: number;
  tempo?: string;
  notes?: string;
}

export interface ExerciseItem {
  id: string;
  name: string;
  muscleGroup: string;
  sets: number;
  reps: string;
  weightKg: number;
  loadType?: ExerciseLoadType;
  addedLoadKg?: number;
  assistanceKg?: number;
  restSeconds: number;
  targetRpe?: number;
  targetRir?: number;
  tempoOrNotes?: string;
  holdSeconds?: number;
  distanceMeters?: number;
  paceOrTarget?: string;
  videoUrl?: string;
  targetCapability?: string;
  selectionReason?: string;
  techniqueId?: string;
  setType?: string;
  repRange?: string;
  supersetGroupId?: string;
  tempo?: string;
  customExerciseId?: string;
  setRows?: RoutineSetRow[];
}

export interface UserProfile {
  uid: string;
  displayName: string;
  username?: string;
  bio?: string;
  photoUrl?: string;
  coverUrl?: string;
  goal: FitnessGoal;
  level: FitnessLevel;
  weeklyTargetDays: number;
  inactivityThresholdDays: number;
  notificationsEnabled: boolean;
  socialNotificationsEnabled?: boolean;
  notificationPrefs?: NotificationPreferences;
  reminderHour: string;
  lastAttendanceDate: string;
  heightCm?: number;
  age?: number;
  sex?: BiologicalSex;
  membershipTier?: MembershipTier;
  role?: AppRole;
  homeGymId?: string;
  coachInviteCode?: string;
  elitePassCode?: string;
  proStatus?: ProStatus;
  subscriptionStatus?: 'inactive' | 'active' | 'canceled' | 'expired';
  canceledAt?: unknown;
  proReference?: string;
  proExpiresAt?: unknown;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface PublicProfile {
  uid: string;
  username: string;
  displayName: string;
  bio: string;
  photoUrl: string;
  coverUrl: string;
  goal: FitnessGoal;
  level: FitnessLevel;
  membershipTier: MembershipTier;
  isVerifiedPro: boolean;
  isCoach?: boolean;
  streakDays: number;
  updatedAt?: unknown;
}

export interface StoryHighlightItem {
  id: string;
  mediaType: 'image' | 'video' | 'text';
  mediaUrl: string;
  caption: string;
  bgGradient: string;
  createdAtMs: number;
}

export interface StoryHighlight {
  id: string;
  ownerId: string;
  title: string;
  coverUrl: string;
  items: StoryHighlightItem[];
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface UserFollow {
  id: string;
  followerId: string;
  targetId: string;
  createdAt?: unknown;
}

export type StoryMediaType = 'image' | 'video' | 'text';
export type StoryAudience = 'all' | 'best_friends';
export type StoryInteractionKind = 'view' | 'reaction' | 'reply' | 'poll_vote';

export interface StoryPollOption {
  id: string;
  text: string;
}

export interface UserStory {
  id: string;
  authorId: string;
  authorName: string;
  authorUsername: string;
  authorPhotoUrl: string;
  authorVerified: boolean;
  mediaType: StoryMediaType;
  mediaUrl: string;
  caption: string;
  bgGradient: string;
  audience?: StoryAudience;
  pollQuestion?: string;
  pollOptions?: StoryPollOption[];
  createdAt?: unknown;
  expiresAt?: unknown;
}

export interface StoryInteraction {
  id: string;
  storyId: string;
  authorId: string;
  viewerId: string;
  viewerName?: string;
  viewerPhotoUrl?: string;
  kind: StoryInteractionKind;
  emoji?: string;
  replyText?: string;
  pollOptionId?: string;
  createdAt?: unknown;
}

export interface DirectConversation {
  id: string;
  participants: string[];
  user1Id: string;
  user2Id: string;
  user1Name: string;
  user2Name: string;
  user1Username: string;
  user2Username: string;
  user1Photo: string;
  user2Photo: string;
  user1Verified: boolean;
  user2Verified: boolean;
  user1Days: string[];
  user2Days: string[];
  lastMessageText: string;
  lastSenderId: string;
  lastMessageAt?: unknown;
  streakCount: number;
  lastCelebratedStreak: number;
  updatedAt?: unknown;
}

export type DirectMessageMediaType = 'text' | 'image' | 'audio';

export interface DirectMessage {
  id: string;
  conversationId: string;
  participants: string[];
  senderId: string;
  text: string;
  mediaType: DirectMessageMediaType;
  mediaUrl: string;
  reactions?: Record<string, string[]>;
  replyToId?: string;
  replyToText?: string;
  createdAt?: unknown;
}

export interface GymPass {
  code: string;
  label: string;
  active: boolean;
  gymId?: string;
  singleUse?: boolean;
  status?: GymPassStatus;
  expiresAt?: unknown;
  createdBy?: string;
  usedBy?: string;
  usedAt?: unknown;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface MonetizationSettings {
  adsEnabled: boolean;
  adTitle: string;
  adDescription: string;
  adCtaText: string;
  adTargetUrl: string;
  proPriceUsd: number;
  eliteMonthlyPriceUsd?: number;
  proCheckoutUrl: string;
  interstitialEnabled?: boolean;
  interstitialSkipSeconds?: number;
  interstitialCooldownSeconds?: number;
  proPromoEveryNAds?: number;
  rewardedUnlockEnabled?: boolean;
  creatorProgramEnabled?: boolean;
  creatorMinFollowers?: number;
  creatorMinAccountDays?: number;
  creatorMinActivityCount?: number;
  creatorMinEngagements?: number;
  platformCommissionPct?: number;
  creatorMinPayoutUsd?: number;
  minVideoWatchSeconds?: number;
  creatorViewsBlockSize?: number;
  creatorGrossUsdPerBlock?: number;
  updatedAt?: unknown;
}

export interface AttendanceLog {
  id?: string;
  userId: string;
  dateKey: string;
  routineId?: string;
  routineName: string;
  durationMinutes: number;
  notes?: string;
  feeling?: PostWorkoutFeeling | '';
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface WorkoutRoutine {
  id: string;
  userId: string;
  title: string;
  focus: RoutineFocus;
  discipline?: RoutineDiscipline;
  phaseLabel?: RoutinePhase | '';
  level?: FitnessLevel;
  folderId?: string;
  notes?: string;
  archived?: boolean;
  methodologyId?: string;
  scheduledDays: string[];
  estimatedMinutes: number;
  intervals?: IntervalConfig;
  exercises: ExerciseItem[];
  assignedByCoach: boolean;
  programId?: string;
  sessionRole?: string;
  sessionPurpose?: string;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface RoutineFolder {
  id: string;
  userId: string;
  name: string;
  color?: string;
  order: number;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface CustomExerciseRecord {
  id: string;
  userId: string;
  name: string;
  muscleGroup: LiftMuscleGroup | string;
  secondaryMuscles: string[];
  equipment: string;
  loadType: ExerciseLoadType;
  difficulty: FitnessLevel;
  notes?: string;
  mediaUrl?: string;
  mediaType?: 'image' | 'video' | 'none';
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface ReminderNotification {
  id: string;
  userId: string;
  title: string;
  message: string;
  daysInactive: number;
  type: NotificationType;
  read: boolean;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface WeightLog {
  id?: string;
  userId: string;
  dateKey: string;
  weightKg: number;
  notes?: string;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export type CommunityCategory = 'entrenamiento' | 'logro' | 'pregunta' | 'anuncio';
export type CommunityAuthorTier = 'promedio' | 'pro' | 'elite' | 'coach';
export type PostMediaType = 'none' | 'image' | 'video';
export type ReactionKind = 'like' | 'dislike';
export type CommentMediaType = 'none' | 'image' | 'audio';

export const COMMUNITY_BOUNDS = {
  MAX_POST_CONTENT: 500,
  MAX_WORKOUT_SUMMARY: 120,
  MAX_COMMENT_CONTENT: 300,
  MAX_COMMENT_MEDIA_URL: 260000,
} as const;

export interface CommunityPost {
  id: string;
  authorId: string;
  authorName: string;
  authorUsername?: string;
  authorPhotoUrl?: string;
  authorTier: CommunityAuthorTier;
  authorVerified?: boolean;
  audience: 'pro_elite' | 'all_members';
  category: CommunityCategory;
  mediaType?: PostMediaType;
  videoFormat?: VideoFormat;
  mediaUrl?: string;
  content: string;
  workoutSummary?: string;
  isPinned: boolean;
  likesCount: number;
  dislikesCount?: number;
  commentsCount: number;
  syncCommentId?: string;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface CommunityComment {
  id: string;
  postId: string;
  authorId: string;
  authorName: string;
  authorUsername?: string;
  authorPhotoUrl?: string;
  authorTier: CommunityAuthorTier;
  authorVerified?: boolean;
  content: string;
  mediaType?: CommentMediaType;
  mediaUrl?: string;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export type StudyTopic = 'hipertrofia' | 'fuerza' | 'nutricion' | 'recuperacion' | 'tecnica';
export type StudyEvidenceLevel = 'meta_analisis' | 'ensayo_clinico' | 'revision_sistematica';

export const STUDY_BOUNDS = {
  MAX_TITLE: 180,
  MAX_AUTHORS: 140,
  MAX_JOURNAL: 120,
  MAX_SUMMARY: 500,
  MAX_TAKEAWAY: 350,
  MIN_YEAR: 1970,
  MAX_YEAR: 2035,
} as const;

export interface CommunityStudy {
  id: string;
  title: string;
  authors: string;
  journal: string;
  year: number;
  topic: StudyTopic;
  evidenceLevel: StudyEvidenceLevel;
  audience: 'pro_elite';
  summary: string;
  practicalTakeaway: string;
  sourceUrl?: string;
  isCuratedBase?: boolean;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface UserControlStaffMember {
  email: string;
  label: string;
  active: boolean;
  gymId?: string;
  permissions?: StaffPermissions;
  expiresAt?: unknown;
  status?: 'active' | 'revoked' | 'expired';
  grantedByEmail: string;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export type LiftMuscleGroup =
  | 'Pecho'
  | 'Espalda'
  | 'Piernas'
  | 'Hombros'
  | 'Brazos'
  | 'Core'
  | 'Full Body';

export const LIFT_MUSCLE_GROUPS: readonly LiftMuscleGroup[] = [
  'Pecho',
  'Espalda',
  'Piernas',
  'Hombros',
  'Brazos',
  'Core',
  'Full Body',
] as const;

export interface LiftLog {
  id: string;
  userId: string;
  exerciseName: string;
  muscleGroup: LiftMuscleGroup;
  weightKg: number;
  loadType?: ExerciseLoadType;
  addedLoadKg?: number;
  assistanceKg?: number;
  sets: number;
  reps: number;
  rpe?: number;
  rir?: number;
  durationSeconds?: number;
  setLogs?: ExecutedSetEntry[];
  notes?: string;
  dateKey: string;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface UserSecurityMfa {
  userId: string;
  enabled: boolean;
  totpEnabled: boolean;
  totpEnrolledAtMs?: number;
  biometricEnabled: boolean;
  biometricCredentialId?: string;
  biometricDeviceLabel?: string;
  biometricEnrolledAtMs?: number;
  recoveryCodesRemaining?: number;
  requireOnSensitiveActions: boolean;
  updatedAtMs?: number;
  updatedAt?: unknown;
}

export type ReportReason = 'spam' | 'contenido_inapropiado' | 'acoso';
export type ReportTargetType = 'post' | 'comment';

export interface ContentReport {
  id: string;
  reporterId: string;
  targetType: ReportTargetType;
  postId: string;
  commentId?: string;
  reportedUserId: string;
  reason: ReportReason;
  details?: string;
  status: 'open' | 'reviewed' | 'dismissed';
  createdAt?: unknown;
}

export interface BlockedUserRecord {
  id: string;
  userId: string;
  blockedId: string;
  blockedName?: string;
  blockedUsername?: string;
  createdAt?: unknown;
}

export interface WebRtcCallSession {
  id: string;
  conversationId: string;
  participants: string[];
  callerId: string;
  callerName?: string;
  callerPhoto?: string;
  calleeId: string;
  calleeName?: string;
  callType: CallType;
  status: CallStatus;
  offerSdp?: string;
  answerSdp?: string;
  audioOnlyFallback?: boolean;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface WebRtcIceCandidateDoc {
  id: string;
  conversationId: string;
  callId: string;
  participants: string[];
  senderId: string;
  candidateJson: string;
  createdAt?: unknown;
}

export type CreatorLedgerKind =
  | 'video_views'
  | 'sponsorship_pool'
  | 'bonus'
  | 'adjustment'
  | 'invalid_traffic_adjustment'
  | 'tax_withholding'
  | 'refund'
  | 'chargeback';
export type CreatorPayoutStatus =
  | 'pending'
  | 'pending_review'
  | 'in_review'
  | 'approved'
  | 'processing'
  | 'paid'
  | 'rejected';

export interface CreatorLedgerEntry {
  id: string;
  userId: string;
  kind: CreatorLedgerKind;
  grossUsd: number;
  platformCommissionPct: number;
  commissionUsd: number;
  netCreatorUsd: number;
  sourceSummary: string;
  blockNumber?: number;
  viewsCounted?: number;
  settledPeriod?: string;
  idempotencyKey?: string;
  createdByAdminEmail: string;
  createdAt?: unknown;
}

export interface CreatorPayoutRequest {
  id: string;
  userId: string;
  creatorName: string;
  creatorUsername: string;
  requestedUsd: number;
  payoutDestination: string;
  status: CreatorPayoutStatus;
  idempotencyKey?: string;
  adminNote?: string;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface GymEntity {
  id: string;
  name: string;
  city: string;
  country: string;
  active: boolean;
  eliteMonthlyPriceUsd: number;
  ownerEmail: string;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface CoachInvite {
  code: string;
  email: string;
  label: string;
  gymId: string;
  status: 'pending' | 'accepted' | 'revoked' | 'expired';
  invitedByEmail: string;
  acceptedByUid?: string;
  expiresAt?: unknown;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface CoachAthleteLink {
  id: string;
  coachUid: string;
  coachEmail: string;
  athleteUid: string;
  athleteName: string;
  gymId: string;
  active: boolean;
  assignedByEmail: string;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface SubscriptionRecord {
  id: string;
  userId: string;
  tier: MembershipTier;
  status: 'active' | 'canceled' | 'expired' | 'past_due';
  provider: 'stripe_webhook' | 'qr_gym_pass' | 'self_downgrade' | 'admin_manual';
  priceUsd: number;
  gymId?: string;
  passCode?: string;
  externalRef?: string;
  startedAtMs: number;
  expiresAtMs?: number;
  canceledAtMs?: number;
  updatedAt?: unknown;
}

export interface AuditLogEntry {
  id: string;
  actorUid: string;
  actorEmail: string;
  actorRole: AppRole;
  action: string;
  targetCollection: string;
  targetId: string;
  summary: string;
  metadata?: Record<string, string | number | boolean>;
  createdAt?: unknown;
}

export interface AdRewardClaim {
  id: string;
  userId: string;
  source: 'rewarded_video' | 'promo_trial';
  status?: 'pending' | 'completed';
  expiresAtMs: number;
  startedAt?: unknown;
  createdAt?: unknown;
}

export interface CreatorMonetizationStats {
  userId: string;
  unsettledValidViews: number;
  totalValidViews?: number;
  totalValidAdViews: number;
  totalOrganicViews: number;
  totalSettledBlocks?: number;
  settledBlocksCount: number;
  lastSettledBlockNumber?: number;
  lastSettledAt?: unknown;
  updatedAt?: unknown;
}

export interface CreatorVideoViewRecord {
  dedupeId: string;
  videoId: string;
  creatorId: string;
  viewerUid: string;
  dateKey: string;
  watchSeconds: number;
  adCompleted: boolean;
  viewerTier: MembershipTier;
  monetizable: boolean;
  settledInBlock?: boolean;
  blockNumber?: number;
  createdAt?: unknown;
}

export type VideoAdViewReceipt = CreatorVideoViewRecord;

export type FoodSourceType =
  | 'usda_fdc'
  | 'open_food_facts'
  | 'alba_catalog'
  | 'gemini_visual_estimate'
  | 'user_adjusted';

export type MealSlotType = 'desayuno' | 'almuerzo' | 'cena' | 'snack';

export interface FoodNutritionItem {
  id: string;
  name: string;
  brand?: string;
  barcode?: string;
  category?: string;
  grams: number;
  source: FoodSourceType;
  confidence?: 'alta' | 'media' | 'baja';
  quantity?: number;
  unit?: 'g' | 'ml' | 'unidad' | 'medida_casera';
  volumeMl?: number | null;
  preparationState?:
    | 'crudo'
    | 'cocido'
    | 'hervido'
    | 'al_vapor'
    | 'asado'
    | 'a_la_plancha'
    | 'frito'
    | 'horneado'
    | 'salteado'
    | 'seco'
    | 'deshidratado'
    | 'en_conserva'
    | 'escurrido'
    | null;
  estimationMethod?:
    | 'escala_calibrada_geometria_densidad'
    | 'escala_calibrada_area'
    | 'referencia_mano_aproximada'
    | 'profundidad_doble_foto_densidad'
    | 'tabla_porciones_auxiliar'
    | 'estimacion_visual_sin_escala'
    | 'ajuste_manual_usuario'
    | 'peso_real_bascula';
  plausibleRangeG?: [number, number];
  uncertaintyReason?: string;
  confidenceMissingCriteria?: string[];
  valueOrigin?: 'ia' | 'corregido' | 'medido';
  referenceNutritionId?: string;
  originalEstimatedGrams?: number;
  caloriesKcal: number;
  proteinG: number;
  carbsG: number;
  fatG: number;
  saturatedFatG?: number | null;
  /** null cuando el dato es n/d / no disponible (nunca 0 inventado). */
  fiberG: number | null;
  sodiumMg: number;
  sugarsG: number;
  micronutrients?: {
    ironMg: number | null;
    calciumMg: number | null;
    potassiumMg: number | null;
    vitaminDMcg: number | null;
    vitaminCMg: number | null;
  };
  plausibilityWarning?: string;
  selectionReason?: string;
  smallPortionNote?: string;
}

export interface NutritionLog {
  id: string;
  userId: string;
  dateKey: string;
  mealSlot: MealSlotType;
  dishTitle: string;
  entryMethod: 'photo_ai' | 'barcode' | 'text_search' | 'manual';
  photoUrl?: string;
  items: FoodNutritionItem[];
  totalCalories: number;
  totalProteinG: number;
  totalCarbsG: number;
  totalFatG: number;
  totalFiberG: number;
  totalSodiumMg: number;
  totalSugarsG: number;
  notes?: string;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export type MonetizationPeriodKey = 'today' | '7d' | '30d' | 'this_month' | 'last_month';

export interface CreatorVideoMetric {
  postId: string;
  creatorId: string;
  titleSnippet?: string;
  organicViews?: number;
  validAdViews?: number;
  suspiciousEvents?: number;
  estimatedNetUsd?: number;
  confirmedNetUsd?: number;
  platformCommissionUsd?: number;
  lastEventAtMs?: number;
}

export interface AdFraudAlert {
  id: string;
  creatorId: string;
  postId: string;
  viewerUid: string;
  reason: string;
  severity: 'low' | 'medium' | 'high';
  status: 'pending_review' | 'reviewed' | 'confirmed_fraud' | 'dismissed';
  createdAtMs: number;
  reviewedBy?: string;
  reviewNote?: string;
  reviewedAtMs?: number;
}

export interface CreatorDashboardPayload {
  creatorId: string;
  period: {
    key: MonetizationPeriodKey;
    label: string;
    startMs: number;
    endMs: number;
  };
  balances: {
    estimatedPendingUsd: number;
    confirmedAvailableUsd: number;
    reservedForPayoutUsd: number;
    lifetimeConfirmedUsd: number;
    lifetimePaidUsd: number;
    minPayoutUsd: number;
    canRequestPayout: boolean;
  };
  totals: {
    totalOrganicViews: number;
    totalValidAdViews: number;
    pendingReconciliationCount: number;
    activeFraudAlertsCount: number;
  };
  periodSummary: {
    validAdViews: number;
    invalidatedViews: number;
    estimatedPendingUsd: number;
    confirmedNetUsd: number;
    netRpmUsd: number;
  };
  videos: CreatorVideoMetric[];
  recentLedger: Array<Record<string, unknown>>;
  payouts: Array<Record<string, unknown>>;
}

export interface AdminMonetizationOverviewPayload {
  platformAdRevenueUsd: number;
  creatorGrossUsd: number;
  creatorNetUsd: number;
  albaCommissionFromCreatorsUsd: number;
  pendingReconciliationByCreator: Array<{
    creatorId: string;
    count: number;
    estimatedNetUsd: number;
  }>;
  payouts: Array<Record<string, unknown>>;
  fraudAlerts: AdFraudAlert[];
}

export interface AlbaCoachResponse {
  answer: string;
  groundedFactsUsed: string[];
  missingDataNotices: string[];
  modelUsed: string;
  usage?: {
    dailyUsed: number;
    dailyLimit: number;
    remainingToday: number;
  };
}

export type ChallengeCadence = 'daily' | 'weekly' | 'monthly' | 'seasonal';

export interface ChallengeItem {
  id: string;
  cadence: ChallengeCadence;
  title: string;
  description: string;
  targetValue: number;
  currentValue: number;
  unit: string;
  completed: boolean;
  verificationRule: string;
}

export type TrainingProgramStatus = 'active' | 'deload' | 'archived';

export interface TrainingProgramRecord {
  id: string;
  userId: string;
  title: string;
  disciplineId: RoutineDiscipline;
  subTrack?: string;
  objectiveId: string;
  objectiveLabel: string;
  methodologyId: string;
  methodologyLabel: string;
  evaluatedLevel: FitnessLevel;
  daysPerWeek: number;
  sessionDurationMin: number;
  status: TrainingProgramStatus;
  currentVersion: number;
  equipmentProfileJson: string;
  assessmentJson: string;
  periodizationJson: string;
  sessionsSummaryJson: string;
  versionsJson: string;
  aiExplanation?: string;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface AlbaCoachMemory {
  userId: string;
  preferredDiscipline?: string;
  preferredEquipment: string[];
  jointLimitations: string[];
  preferredExercises: string[];
  avoidedExercises: string[];
  weeklyDaysPreference?: number;
  sessionMinutesPreference?: number;
  coachingNotes: string;
  lastSummary: string;
  updatedAt?: unknown;
  createdAt?: unknown;
}

export type EvidenceTier =
  | 'evidencia_solida'
  | 'evidencia_moderada'
  | 'evidencia_limitada'
  | 'consenso_profesional'
  | 'hipotesis'
  | 'informacion_incierta'
  | 'criterio_tecnico';

export type TopicRiskLevel = 'bajo' | 'moderado' | 'alto' | 'urgencia_medica';

export interface ExternalSourceCitation {
  title: string;
  url: string;
  publisher: string;
  year?: string;
  doi?: string;
  kind: 'pubmed' | 'europe_pmc' | 'crossref' | 'web_grounding' | 'guideline';
}

export type AlbaTopicId =
  | 'hypertrophy'
  | 'strength'
  | 'calisthenics_basic'
  | 'calisthenics'
  | 'weighted_calisthenics'
  | 'gymnastics'
  | 'mobility'
  | 'cardio_endurance'
  | 'speed_power'
  | 'sports'
  | 'nutrition'
  | 'supplementation'
  | 'recovery_sleep'
  | 'challenges_stats'
  | 'exercise_technique'
  | 'routine_adjustment'
  | 'sexuality_performance'
  | 'masturbation_sexual_activity'
  | 'hormonal_health'
  | 'mens_health'
  | 'womens_health'
  | 'menstruation_exercise'
  | 'pregnancy_activity'
  | 'illness_training'
  | 'infections_recovery'
  | 'injuries_rehab'
  | 'pain_red_flags'
  | 'sports_psychology'
  | 'body_image_esteem'
  | 'substances_doping'
  | 'alcohol_nicotine_drugs'
  | 'sports_myths'
  | 'human_physiology'
  | 'anatomy_biomechanics'
  | 'general_science'
  | 'daily_habits'
  | 'curiosities_hypotheses'
  | 'general_unclassified'
  | 'general_planning';

export interface AlbaTopicShiftInfo {
  detected: boolean;
  previousTopicId: AlbaTopicId;
  previousTopicLabel: string;
  currentTopicId: AlbaTopicId;
  currentTopicLabel: string;
  confirmationPrompt: string;
  suggestedResumePrompt: string;
}

export interface AlbaCoachChatMessage {
  id: string;
  role: 'user' | 'assistant';
  content: string;
  createdAtIso: string;
  topicId?: AlbaTopicId;
  topicLabel?: string;
  guidanceMode?: 'exploratory' | 'personalized';
  isSportsRelated?: boolean;
  safetyLevel?: TopicRiskLevel;
  evidenceTierSummary?: EvidenceTier;
  memoryConsentRequired?: boolean;
  topicShift?: AlbaTopicShiftInfo | null;
  groundedFactsUsed?: string[];
  missingDataNotices?: string[];
  evidenceIds?: string[];
  externalSources?: ExternalSourceCitation[];
  suggestedActions?: AlbaCoachSuggestedAction[];
  sourceMode?: 'gemini_hybrid' | 'local_deterministic';
}

export interface AlbaCoachSuggestedAction {
  type:
    | 'create_program'
    | 'apply_adaptation'
    | 'swap_exercise'
    | 'open_scanner'
    | 'open_stats'
    | 'open_routines'
    | 'open_alba_form'
    | 'log_weight'
    | 'remember_preference';
  label: string;
  description?: string;
  payload?: Record<string, unknown>;
}

export interface AlbaCoachThread {
  id: string;
  userId: string;
  title: string;
  activeTopicId: AlbaTopicId;
  activeTopicLabel: string;
  pausedTopicIds: AlbaTopicId[];
  lastMessagePreview: string;
  messagesCount: number;
  messagesJson: string;
  createdAt?: unknown;
  updatedAt?: unknown;
  updatedAtMs?: number;
}

export type AlbaLibraryItemKind = 'coach_qa' | 'exercise_guide' | 'topic_note';

export interface AlbaLibraryItem {
  id: string;
  userId: string;
  kind: AlbaLibraryItemKind;
  title: string;
  topicId: AlbaTopicId;
  topicLabel: string;
  summary: string;
  content: string;
  exerciseName?: string;
  muscleGroup?: string;
  evidenceIds?: string[];
  pinned: boolean;
  createdAt?: unknown;
  updatedAt?: unknown;
  updatedAtMs?: number;
}

export type AppLanguageCode = 'es' | 'en' | 'pt' | 'fr' | 'de' | 'it';
export type WeightUnit = 'kg' | 'lb';
export type LengthUnit = 'cm' | 'in';
export type SocialVisibilitySetting = 'everyone' | 'following' | 'none';

export interface UserAppPreferences {
  userId: string;
  language: AppLanguageCode;
  weightUnit: WeightUnit;
  lengthUnit: LengthUnit;
  largeText: boolean;
  highContrast: boolean;
  reducedMotion: boolean;
  isPrivateAccount: boolean;
  hideLikeAndViewCounts: boolean;
  hideActivityStatus: boolean;
  allowDirectMessagesFrom: SocialVisibilitySetting;
  allowStoryRepliesFrom: SocialVisibilitySetting;
  teenSafeMode: boolean;
  hiddenWords: string[];
  mutedTags: string[];
  restrictedUserIds: string[];
  bestFriendIds: string[];
  savedPostIds: string[];
  interestTopics: string[];
  quickMoodNote?: string;
  quickMoodNoteExpiresAtMs?: number;
  restDaysPerWeek: number;
  restDayCodes: string[];
  streakProtectorMonthKey: string;
  streakProtectorsUsedThisMonth: number;
  streakProtectedDateKeys: string[];
  vacationModeEnabled?: boolean;
  vacationStartDateKey?: string;
  vacationEndDateKey?: string;
  targetWeightKg?: number;
  updatedAt?: unknown;
}

export interface DailyCheckInLog {
  id: string; // YYYY-MM-DD
  userId: string;
  dateKey: string; // YYYY-MM-DD
  energy: number; // 1..5
  sleepQuality: number; // 1..5
  sleepHours?: number; // 0..16
  soreness: number; // 1..5 (1 = sin dolor, 5 = dolor alto)
  stress: number; // 1..5 (1 = bajo, 5 = muy alto)
  notes?: string;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface HydrationLog {
  id: string; // YYYY-MM-DD
  userId: string;
  dateKey: string; // YYYY-MM-DD
  waterMl: number; // 0..12000
  targetMl: number; // 500..10000
  climate?: 'templado' | 'caluroso';
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface BodyMeasurementLog {
  id: string;
  userId: string;
  dateKey: string;
  waistCm?: number;
  chestCm?: number;
  hipsCm?: number;
  armLeftCm?: number;
  armRightCm?: number;
  thighLeftCm?: number;
  thighRightCm?: number;
  calfCm?: number;
  neckCm?: number;
  shouldersCm?: number;
  bodyFatPct?: number;
  notes?: string;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export type ProgressPhotoPose = 'front' | 'side' | 'back' | 'custom';

export interface ProgressPhotoRecord {
  id: string;
  userId: string;
  dateKey: string;
  pose: ProgressPhotoPose;
  photoUrl: string;
  visibility: 'private';
  weightKgSnapshot?: number;
  notes?: string;
  createdAt?: unknown;
}



