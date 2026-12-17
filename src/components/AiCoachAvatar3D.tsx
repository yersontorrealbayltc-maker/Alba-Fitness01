import React, { useMemo } from 'react';
import { FEATURES } from '../config/features';
import type { AlbaCoachMood } from '../utils/albaMascotPoses';
import { AlbaMascot3D } from './AlbaMascot3D';

export type AvatarState = 'idle' | 'thinking' | 'talking' | 'celebrating';

export const AI_AVATAR_CLIP_BY_STATE: Record<AvatarState, string> = {
  idle: 'Idle',
  thinking: 'Thinking',
  talking: 'Talking',
  celebrating: 'Celebrate',
};

const MOOD_BY_AVATAR_STATE: Record<AvatarState, AlbaCoachMood> = {
  idle: 'idle',
  thinking: 'thinking',
  talking: 'talking',
  celebrating: 'cheering',
};

const STATUS_LABEL_BY_STATE: Record<AvatarState, string> = {
  idle: 'Alba Coach 3D listo',
  thinking: 'Alba Coach 3D analizando tu consulta',
  talking: 'Alba Coach 3D respondiendo',
  celebrating: 'Alba Coach 3D celebrando tu progreso',
};

export interface AiCoachAvatar3DProps {
  state?: AvatarState;
  className?: string;
  ariaLabel?: string;
  compact?: boolean;
}

/**
 * Avatar 3D oficial del Coach de Alba Fitness para la IA y la interfaz.
 * Reutiliza el modelo anatómico vestido y riggeado bajo un único contexto WebGL
 * con protección automática para dispositivos limitados y modo ahorro.
 */
export const AiCoachAvatar3D: React.FC<AiCoachAvatar3DProps> = ({
  state = 'idle',
  className = 'w-28 h-28 sm:w-32 sm:h-32',
  ariaLabel,
  compact = true,
}) => {
  const mood = useMemo(() => MOOD_BY_AVATAR_STATE[state] ?? 'idle', [state]);
  const clipName = AI_AVATAR_CLIP_BY_STATE[state];

  if (!FEATURES.ENABLE_AI_3D_AVATAR) {
    return null;
  }

  return (
    <div
      data-testid="ai-coach-avatar-3d"
      data-avatar-state={state}
      data-avatar-clip={clipName}
      className={`relative shrink-0 overflow-hidden rounded-2xl ring-1 ring-black/[0.08] dark:ring-white/[0.12] bg-[#12151C] ${className}`}
    >
      <AlbaMascot3D
        pose={mood}
        compact={compact}
        cameraAngle="front"
        ariaLabel={ariaLabel || STATUS_LABEL_BY_STATE[state]}
        className="w-full h-full"
      />
    </div>
  );
};

export default AiCoachAvatar3D;
