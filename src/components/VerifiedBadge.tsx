import React, { useState } from 'react';
import { BadgeCheck } from 'lucide-react';
import { resolveMediaSrc } from '../utils/mediaUtils';

interface VerifiedBadgeProps {
  verified?: boolean;
  isCoach?: boolean;
  size?: 'sm' | 'md';
}

export const VerifiedBadge: React.FC<VerifiedBadgeProps> = ({
  verified,
  isCoach,
  size = 'sm',
}) => {
  if (!verified && !isCoach) return null;
  const iconCls = size === 'md' ? 'w-4 h-4' : 'w-3.5 h-3.5';
  return (
    <span
      title={isCoach ? 'Coach Oficial Alba Fitness' : 'Miembro Verificado Pro / Elite'}
      aria-label={isCoach ? 'Coach verificado' : 'Usuario Pro verificado'}
      className="inline-flex items-center shrink-0 align-middle"
    >
      <BadgeCheck
        className={`${iconCls} ${
          isCoach ? 'text-[#F04E23]' : 'text-sky-500 dark:text-sky-400'
        }`}
      />
    </span>
  );
};

interface SocialAvatarProps {
  src?: string;
  name: string;
  sizeClass?: string;
  hasActiveStory?: boolean;
  roundedClass?: string;
}

export const SocialAvatar: React.FC<SocialAvatarProps> = ({
  src,
  name,
  sizeClass = 'w-10 h-10',
  hasActiveStory = false,
  roundedClass = 'rounded-full',
}) => {
  const [imgFailed, setImgFailed] = useState(false);
  const resolved = resolveMediaSrc(src);
  const initial = (name || 'A').trim().charAt(0).toUpperCase() || 'A';

  const inner =
    resolved && !imgFailed ? (
      <img
        src={resolved}
        alt={name}
        loading="lazy"
        decoding="async"
        referrerPolicy="no-referrer"
        onError={() => setImgFailed(true)}
        className={`${sizeClass} ${roundedClass} object-cover bg-zinc-200 dark:bg-zinc-800 block`}
      />
    ) : (
      <div
        className={`${sizeClass} ${roundedClass} bg-[#111315] dark:bg-zinc-800 text-white font-display font-bold flex items-center justify-center select-none`}
      >
        {initial}
      </div>
    );

  if (!hasActiveStory) {
    return <div className="shrink-0">{inner}</div>;
  }

  return (
    <div
      data-testid="social-avatar-story-ring"
      data-story-ring="alba-gradient"
      className="p-[2.5px] rounded-full bg-gradient-to-tr from-[#F04E23] via-[#FF7A1A] to-amber-400 shrink-0"
    >
      <div className="p-[2px] rounded-full bg-[var(--alba-surface)]">{inner}</div>
    </div>
  );
};
