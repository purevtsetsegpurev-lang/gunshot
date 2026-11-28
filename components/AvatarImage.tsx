'use client';

import React, { useState } from 'react';
import { isSafeImageUrl } from '@/lib/game-rules';

interface AvatarImageProps {
  src: string;
  name: string;
  sizeClass?: string;
  className?: string;
}

export default function AvatarImage({
  src,
  name,
  sizeClass = 'h-10 w-10',
  className = '',
}: AvatarImageProps) {
  const [failed, setFailed] = useState(false);
  const validSrc = isSafeImageUrl(src) && !failed;
  const initials = name
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((p) => p[0])
    .join('')
    .toUpperCase();

  if (!validSrc) {
    return (
      <span
        className={`${sizeClass} inline-flex shrink-0 items-center justify-center rounded-full bg-[#1D2130] text-xs font-bold tracking-tight text-[#F8FAFC] select-none ${className}`}
        aria-label={name}
      >
        {initials || '?'}
      </span>
    );
  }

  return (
    <img
      src={src}
      alt={name}
      referrerPolicy="no-referrer"
      onError={() => setFailed(true)}
      className={`${sizeClass} shrink-0 rounded-full object-cover bg-[#181B26] ${className}`}
    />
  );
}
