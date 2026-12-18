import type { AlbaSkillExecutionMode, AlbaSkillId } from './skillsRegistry.js';

export const ORCHESTRATOR_ENGINE_VERSION = '2026.12.2' as const;

/**
 * Deterministic, browser- and Node-safe 64-bit FNV-1a hex hash (non-reversible opaque fingerprint).
 * Used strictly for cache key scoping and PII-free technical observability.
 */
export function hashOpaqueString(input: string): string {
  const text = String(input || '');
  let h1 = 0x811c9dc5;
  let h2 = 0x9e3779b9;
  for (let i = 0; i < text.length; i += 1) {
    const ch = text.charCodeAt(i);
    h1 ^= ch;
    h1 = Math.imul(h1, 0x01000193);
    h2 ^= ch + ((i & 0xff) << 3);
    h2 = Math.imul(h2, 0x85ebca6b);
  }
  const hex1 = (h1 >>> 0).toString(16).padStart(8, '0');
  const hex2 = (h2 >>> 0).toString(16).padStart(8, '0');
  return `${hex1}${hex2}`;
}

export function hashOpaqueUserScope(userScopeKey?: string | null): string {
  const clean = String(userScopeKey || '').trim();
  if (!clean) return 'anon_ephemeral';
  return `usr_${hashOpaqueString(`alba_scope_v1:${clean}`)}`;
}

function stableSerialize(value: unknown): string {
  if (value === null || value === undefined) return 'null';
  if (typeof value === 'number') {
    return Number.isFinite(value) ? String(value) : 'null';
  }
  if (typeof value === 'boolean' || typeof value === 'string') {
    return JSON.stringify(value);
  }
  if (Array.isArray(value)) {
    return `[${value.map((v) => stableSerialize(v)).join(',')}]`;
  }
  if (typeof value === 'object') {
    const entries = Object.entries(value as Record<string, unknown>)
      .filter(([, v]) => v !== undefined)
      .sort(([a], [b]) => a.localeCompare(b));
    return `{${entries.map(([k, v]) => `${JSON.stringify(k)}:${stableSerialize(v)}`).join(',')}}`;
  }
  return 'null';
}

export function computeDeterministicContextFingerprint(context: unknown): string {
  return `ctx_${hashOpaqueString(stableSerialize(context))}`;
}

export interface SkillObservabilityExecutionEntry {
  skillId: AlbaSkillId;
  executionMode: AlbaSkillExecutionMode;
  status: 'executed' | 'missing_inputs' | 'guideline_only';
  invokedFunctions: readonly string[];
  missingInputsCount: number;
}

/**
 * Strictly PII-free technical observability trace describing which deterministic
 * Alba engines intervened, why conflicts were resolved, and latency/token metrics.
 * Never stores raw uid, email, displayName, raw query text, or free-text health notes.
 */
export interface SkillObservabilityTrace {
  traceId: string;
  timestampIso: string;
  engineVersion: string;
  userScopeHash: string;
  contextFingerprint: string;
  matchedSkillIds: AlbaSkillId[];
  executedSkills: SkillObservabilityExecutionEntry[];
  resolvedConflicts: Array<{
    id: string;
    winner: AlbaSkillId;
    between: [AlbaSkillId, AlbaSkillId];
  }>;
  metrics: {
    elapsedMs: number;
    executedEnginesCount: number;
    deduplicatedCallsCount: number;
    conflictCount: number;
    promptCharsEstimate: number;
    estimatedSkillPromptTokens: number;
  };
  piiStripped: true;
}

export function buildSkillObservabilityTrace(params: {
  engineVersion: string;
  userScopeHash: string;
  contextFingerprint: string;
  matchedSkillIds: AlbaSkillId[];
  executions: Array<{
    skillId: AlbaSkillId;
    executionMode: AlbaSkillExecutionMode;
    status: 'executed' | 'missing_inputs' | 'guideline_only';
    invokedFunctions: string[];
    missingInputs: string[];
  }>;
  resolvedConflicts: Array<{
    id: string;
    winner: AlbaSkillId;
    between: [AlbaSkillId, AlbaSkillId];
  }>;
  metrics: {
    elapsedMs: number;
    executedEnginesCount: number;
    deduplicatedCallsCount: number;
    conflictCount: number;
    promptCharsEstimate: number;
  };
}): SkillObservabilityTrace {
  const timestampIso = new Date().toISOString();
  const traceSeed = `${params.engineVersion}:${params.userScopeHash}:${params.contextFingerprint}:${params.matchedSkillIds.join(',')}:${timestampIso}`;
  return {
    traceId: `tr_${hashOpaqueString(traceSeed)}`,
    timestampIso,
    engineVersion: params.engineVersion,
    userScopeHash: params.userScopeHash,
    contextFingerprint: params.contextFingerprint,
    matchedSkillIds: [...params.matchedSkillIds],
    executedSkills: params.executions.map((e) => ({
      skillId: e.skillId,
      executionMode: e.executionMode,
      status: e.status,
      invokedFunctions: [...e.invokedFunctions],
      missingInputsCount: e.missingInputs.length,
    })),
    resolvedConflicts: params.resolvedConflicts.map((c) => ({
      id: c.id,
      winner: c.winner,
      between: [c.between[0], c.between[1]],
    })),
    metrics: {
      ...params.metrics,
      estimatedSkillPromptTokens: Math.ceil(params.metrics.promptCharsEstimate / 4),
    },
    piiStripped: true,
  };
}
