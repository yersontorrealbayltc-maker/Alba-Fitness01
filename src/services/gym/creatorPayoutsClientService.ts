import {
  collection,
  doc,
  limit,
  onSnapshot,
  query,
  serverTimestamp,
  setDoc,
  where,
} from 'firebase/firestore';
import { db, handleFirestoreError, OperationType, requireVerifiedSession } from '../../firebase';
import {
  CreatorLedgerEntry,
  CreatorLedgerKind,
  CreatorPayoutRequest,
  CreatorPayoutStatus,
  SCHEMA_BOUNDS,
} from '../../types';
import { mfaApiRequest } from './accountAndMfaClientService';
import {
  assertAllowedEnum,
  assertValidDocId,
  generateShortId,
  sanitizeSafeId,
  sanitizeSingleLineText,
  toTimestampMs,
} from './validatorsAndNormalizers';

const VALID_CREATOR_LEDGER_KINDS = new Set<CreatorLedgerKind>([
  'video_views',
  'sponsorship_pool',
  'bonus',
  'adjustment',
  'invalid_traffic_adjustment',
  'tax_withholding',
  'refund',
  'chargeback',
]);

const VALID_PAYOUT_STATUSES = new Set<CreatorPayoutStatus>([
  'pending',
  'pending_review',
  'in_review',
  'approved',
  'processing',
  'paid',
  'rejected',
]);

export function subscribeCreatorLedger(
  userId: string,
  onData: (entries: CreatorLedgerEntry[]) => void
): () => void {
  const safeUid = assertValidDocId(userId, 'usuario');
  const q = query(collection(db, 'users', safeUid, 'creatorLedger'), limit(60));
  return onSnapshot(
    q,
    (snap) => {
      const list: CreatorLedgerEntry[] = snap.docs
        .map((d) => {
          const raw = d.data() as Record<string, unknown>;
          return {
            id: d.id,
            userId: typeof raw.userId === 'string' ? raw.userId : safeUid,
            kind: VALID_CREATOR_LEDGER_KINDS.has(raw.kind as CreatorLedgerKind)
              ? (raw.kind as CreatorLedgerKind)
              : 'video_views',
            grossUsd: typeof raw.grossUsd === 'number' && Number.isFinite(raw.grossUsd) ? raw.grossUsd : 0,
            platformCommissionPct:
              typeof raw.platformCommissionPct === 'number' && Number.isFinite(raw.platformCommissionPct)
                ? raw.platformCommissionPct
                : SCHEMA_BOUNDS.DEFAULT_PLATFORM_COMMISSION_PCT,
            commissionUsd:
              typeof raw.commissionUsd === 'number' && Number.isFinite(raw.commissionUsd)
                ? raw.commissionUsd
                : 0,
            netCreatorUsd:
              typeof raw.netCreatorUsd === 'number' && Number.isFinite(raw.netCreatorUsd)
                ? raw.netCreatorUsd
                : 0,
            sourceSummary: typeof raw.sourceSummary === 'string' ? raw.sourceSummary : '',
            blockNumber:
              typeof raw.blockNumber === 'number' && Number.isFinite(raw.blockNumber)
                ? Math.round(raw.blockNumber)
                : undefined,
            viewsCounted:
              typeof raw.viewsCounted === 'number' && Number.isFinite(raw.viewsCounted)
                ? Math.round(raw.viewsCounted)
                : undefined,
            settledPeriod: typeof raw.settledPeriod === 'string' ? raw.settledPeriod : undefined,
            idempotencyKey: typeof raw.idempotencyKey === 'string' ? raw.idempotencyKey : undefined,
            createdByAdminEmail:
              typeof raw.createdByAdminEmail === 'string' ? raw.createdByAdminEmail : '',
            createdAt: raw.createdAt,
          };
        })
        .sort((a, b) => (toTimestampMs(b.createdAt) ?? 0) - (toTimestampMs(a.createdAt) ?? 0));
      onData(list);
    },
    () => {
      onData([]);
    }
  );
}

export function subscribeUserPayoutRequests(
  userId: string,
  onData: (requests: CreatorPayoutRequest[]) => void
): () => void {
  const safeUid = assertValidDocId(userId, 'usuario');
  const q = query(
    collection(db, 'creatorPayoutRequests'),
    where('userId', '==', safeUid),
    limit(30)
  );
  return onSnapshot(
    q,
    (snap) => {
      const list: CreatorPayoutRequest[] = snap.docs
        .map((d) => {
          const raw = d.data() as Record<string, unknown>;
          return {
            id: d.id,
            userId: typeof raw.userId === 'string' ? raw.userId : safeUid,
            creatorName: typeof raw.creatorName === 'string' ? raw.creatorName : 'Atleta',
            creatorUsername:
              typeof raw.creatorUsername === 'string' ? raw.creatorUsername : 'atleta',
            requestedUsd:
              typeof raw.requestedUsd === 'number' && Number.isFinite(raw.requestedUsd)
                ? raw.requestedUsd
                : 0,
            payoutDestination:
              typeof raw.payoutDestination === 'string' ? raw.payoutDestination : '',
            status: VALID_PAYOUT_STATUSES.has(raw.status as CreatorPayoutStatus)
              ? (raw.status as CreatorPayoutStatus)
              : 'pending_review',
            idempotencyKey: typeof raw.idempotencyKey === 'string' ? raw.idempotencyKey : undefined,
            adminNote: typeof raw.adminNote === 'string' ? raw.adminNote : '',
            createdAt: raw.createdAt,
            updatedAt: raw.updatedAt,
          };
        })
        .sort((a, b) => (toTimestampMs(b.createdAt) ?? 0) - (toTimestampMs(a.createdAt) ?? 0));
      onData(list);
    },
    () => {
      onData([]);
    }
  );
}

export async function requestCreatorPayout(payload: {
  userId: string;
  creatorName: string;
  creatorUsername: string;
  requestedUsd: number;
  payoutDestination: string;
  idempotencyKey?: string;
}): Promise<void> {
  requireVerifiedSession(payload.userId);
  if (typeof navigator !== 'undefined' && !navigator.onLine) {
    throw new Error('Necesitas conexión a internet para enviar una solicitud de liquidación.');
  }
  const safeUid = assertValidDocId(payload.userId, 'usuario');
  const cleanDest = sanitizeSingleLineText(
    payload.payoutDestination,
    SCHEMA_BOUNDS.MAX_PAYOUT_DESTINATION
  );
  if (cleanDest.length < 3) {
    throw new Error('Indica tu método o cuenta destino para recibir la liquidación (mín. 3 caracteres).');
  }
  const cleanAmount = Math.round((Number(payload.requestedUsd) + Number.EPSILON) * 100) / 100;
  if (!Number.isFinite(cleanAmount) || cleanAmount < 5 || cleanAmount > 50000) {
    throw new Error('El monto de liquidación solicitado no es válido.');
  }
  const cleanKey = sanitizeSafeId(
    payload.idempotencyKey || '',
    `pay-${Date.now().toString(36)}-${generateShortId(4)}`,
    64
  );
  const reqId = cleanKey.startsWith('pay-') ? cleanKey : `pay-${cleanKey}`;
  const path = `creatorPayoutRequests/${reqId}`;
  try {
    await setDoc(doc(db, 'creatorPayoutRequests', reqId), {
      userId: safeUid,
      creatorName: sanitizeSingleLineText(payload.creatorName, 80) || 'Atleta Alba',
      creatorUsername: sanitizeSingleLineText(payload.creatorUsername, 30) || 'atleta',
      requestedUsd: cleanAmount,
      payoutDestination: cleanDest,
      status: 'pending_review',
      idempotencyKey: cleanKey,
      adminNote: '',
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function adminCreditCreatorLedger(payload: {
  targetUid: string;
  kind: CreatorLedgerKind;
  grossUsd: number;
  platformCommissionPct: number;
  sourceSummary: string;
  idempotencyKey?: string;
}): Promise<CreatorLedgerEntry> {
  requireVerifiedSession(payload.targetUid);
  const safeTargetUid = assertValidDocId(payload.targetUid, 'creador');
  const cleanKind = assertAllowedEnum(
    payload.kind,
    VALID_CREATOR_LEDGER_KINDS,
    'tipo de ingreso'
  );
  const cleanSummary = sanitizeSingleLineText(
    payload.sourceSummary,
    SCHEMA_BOUNDS.MAX_CREATOR_LEDGER_NOTE
  );
  if (!cleanSummary) {
    throw new Error('Describe el concepto de la asignación o reverso.');
  }
  const rawGross = Number(payload.grossUsd);
  if (!Number.isFinite(rawGross) || rawGross < 0.01 || rawGross > 50000) {
    throw new Error('El monto bruto debe estar entre $0.01 y $50,000 USD.');
  }
  const cleanPct = Math.min(50, Math.max(5, Number(payload.platformCommissionPct) || 20));
  const cleanKey = sanitizeSafeId(
    payload.idempotencyKey || '',
    `led-${Date.now().toString(36)}-${generateShortId(4)}`,
    64
  );
  const res = await mfaApiRequest<{ ok: true; entry: CreatorLedgerEntry }>(
    '/api/admin/creator-ledger/credit',
    {
      method: 'POST',
      body: {
        targetUid: safeTargetUid,
        kind: cleanKind,
        grossUsd: rawGross,
        platformCommissionPct: cleanPct,
        sourceSummary: cleanSummary,
        idempotencyKey: cleanKey,
      },
    }
  );
  return res.entry;
}

export async function adminListAllPayoutRequests(): Promise<CreatorPayoutRequest[]> {
  requireVerifiedSession();
  const res = await mfaApiRequest<{ ok: true; requests: CreatorPayoutRequest[] }>(
    '/api/admin/creator-payouts/legacy'
  );
  return res.requests || [];
}

export async function adminReviewPayoutRequest(
  requestId: string,
  nextStatus: Extract<
    CreatorPayoutStatus,
    'in_review' | 'approved' | 'processing' | 'paid' | 'rejected'
  >,
  adminNote: string
): Promise<void> {
  requireVerifiedSession();
  const safeReqId = assertValidDocId(requestId, 'solicitud');
  const cleanNote = sanitizeSingleLineText(adminNote, SCHEMA_BOUNDS.MAX_CREATOR_LEDGER_NOTE);
  await mfaApiRequest('/api/admin/creator-payouts/legacy/review', {
    method: 'POST',
    body: {
      requestId: safeReqId,
      nextStatus,
      adminNote: cleanNote,
    },
  });
}
