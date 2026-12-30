import { UNIFIED_LOAD_CONFIG, type UnifiedLoadConfig } from './loadConfig.js';
import type {
  ExternalCalendarEvent,
  ScheduledTrainingSession,
  SchedulingRuleViolation,
} from './types.js';

/**
 * Computes cyclic distance in days between two day indices in a 7-day microcycle (0..6).
 * E.g. Monday (0) and Tuesday (1) -> 1 day (24 h); Sunday (6) and Monday (0) -> 1 day (24 h).
 */
function cyclicDayDistance(dayA: number, dayB: number): number {
  const diff = Math.abs(dayA - dayB) % 7;
  return Math.min(diff, 7 - diff);
}

/**
 * Rule 1 (prudential): Heavy straight-arm sessions MUST be separated by at least
 * `config.minStraightArmRestHours` (default 48 h -> >= 2 calendar days in a 7-day week).
 */
export function validateStraightArmSpacing(
  sessions: readonly ScheduledTrainingSession[],
  config: UnifiedLoadConfig = UNIFIED_LOAD_CONFIG
): SchedulingRuleViolation[] {
  const minDays = Math.ceil(config.minStraightArmRestHours / 24);
  const heavyStraightArmSessions = sessions.filter((s) => Boolean(s.loadProfile.heavyStraightArm));
  const violations: SchedulingRuleViolation[] = [];

  for (let i = 0; i < heavyStraightArmSessions.length; i += 1) {
    for (let j = i + 1; j < heavyStraightArmSessions.length; j += 1) {
      const a = heavyStraightArmSessions[i];
      const b = heavyStraightArmSessions[j];
      const daysApart = cyclicDayDistance(a.dayIndex, b.dayIndex);
      if (daysApart < minDays) {
        violations.push({
          code: 'STRAIGHT_ARM_REST_UNDER_48H',
          severity: 'error',
          message: `Las sesiones pesadas de brazo recto "${a.label}" (día ${a.dayIndex}) y "${b.label}" (día ${b.dayIndex}) tienen menos de ${config.minStraightArmRestHours} h de separación.`,
          sessionIds: [a.id, b.id],
          ruleCitationId: 'rule-straight-arm-48h',
        });
      }
    }
  }

  return violations;
}

/**
 * Rule 2 (prudential): Heavy lower-body or high-impact plyometric sessions MUST NOT be
 * scheduled the day before (within `config.preEventLowerBodyBlockHours`, default 24 h)
 * a match (`match`) or long run (`long_run`).
 */
export function validatePreEventLowerBodyProtection(
  sessions: readonly ScheduledTrainingSession[],
  calendarEvents: readonly ExternalCalendarEvent[],
  config: UnifiedLoadConfig = UNIFIED_LOAD_CONFIG
): SchedulingRuleViolation[] {
  const blockedLeadDays = Math.max(1, Math.ceil(config.preEventLowerBodyBlockHours / 24));
  const protectedEvents = calendarEvents.filter(
    (ev) => ev.type === 'match' || ev.type === 'long_run'
  );
  const heavyLowerSessions = sessions.filter((s) => Boolean(s.loadProfile.heavyLowerOrPlyo));
  const violations: SchedulingRuleViolation[] = [];

  for (const ev of protectedEvents) {
    for (const session of heavyLowerSessions) {
      // Check if session occurs 1..blockedLeadDays days immediately BEFORE ev.dayIndex (cyclic 7-day week)
      const daysBeforeEvent = (ev.dayIndex - session.dayIndex + 7) % 7;
      if (daysBeforeEvent >= 1 && daysBeforeEvent <= blockedLeadDays) {
        violations.push({
          code: 'HEAVY_LOWER_OR_PLYO_DAY_BEFORE_EVENT',
          severity: 'error',
          message: `No programar piernas pesadas ni saltos fuertes ("${session.label}", día ${session.dayIndex}) el día previo a ${ev.type === 'match' ? 'un partido' : 'una tirada larga'} ("${ev.label}", día ${ev.dayIndex}).`,
          sessionIds: [session.id],
          eventId: ev.id,
          ruleCitationId: 'rule-pre-event-lower-24h',
        });
      }
    }
  }

  return violations;
}

/**
 * Runs all scheduling safety checks together for a weekly microcycle.
 */
export function validateWeeklySchedule(
  sessions: readonly ScheduledTrainingSession[],
  calendarEvents: readonly ExternalCalendarEvent[] = [],
  config: UnifiedLoadConfig = UNIFIED_LOAD_CONFIG
): SchedulingRuleViolation[] {
  return [
    ...validateStraightArmSpacing(sessions, config),
    ...validatePreEventLowerBodyProtection(sessions, calendarEvents, config),
  ];
}
