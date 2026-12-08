import React, { useEffect, useState } from 'react';

export interface AvatarProps {
  name: string;
  avatarUrl?: string | null;
  size?: 'xs' | 'sm' | 'md' | 'lg';
  className?: string;
}

export function getInitials(name: string): string {
  const trimmed = name.trim();
  if (!trimmed) {
    return 'TS';
  }

  const words = trimmed.split(/\s+/).filter(Boolean);
  if (words.length >= 2) {
    return `${words[0][0]}${words[1][0]}`.toUpperCase();
  }

  return trimmed.slice(0, 2).toUpperCase();
}

function isRenderableImageUrl(url: string | null | undefined): string | null {
  const trimmed = url?.trim();
  if (!trimmed) {
    return null;
  }
  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol === 'https:' || parsed.protocol === 'http:') {
      return parsed.toString();
    }
    return null;
  } catch {
    return null;
  }
}

export const Avatar: React.FC<AvatarProps> = ({
  name,
  avatarUrl,
  size = 'md',
  className = '',
}) => {
  const [imgError, setImgError] = useState(false);
  const safeSrc = isRenderableImageUrl(avatarUrl);

  useEffect(() => {
    setImgError(false);
  }, [safeSrc]);

  const sizeMap = {
    xs: 'w-7 h-7 text-[10px]',
    sm: 'w-8 h-8 text-xs',
    md: 'w-9 h-9 text-xs',
    lg: 'w-11 h-11 text-sm',
  };

  if (safeSrc && !imgError) {
    return (
      <img
        src={safeSrc}
        alt={name}
        loading="lazy"
        decoding="async"
        onError={() => setImgError(true)}
        className={`${sizeMap[size]} rounded-full object-cover border border-border-main shrink-0 bg-subtle ${className}`}
      />
    );
  }

  return (
    <div
      aria-label={name}
      className={`${sizeMap[size]} rounded-full bg-brand text-brand-fg flex items-center justify-center font-bold shrink-0 ring-1 ring-black/5 ${className}`}
    >
      {getInitials(name)}
    </div>
  );
};
