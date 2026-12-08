import React, { useEffect, useMemo, useState } from 'react';
import { Compass } from 'lucide-react';
import { resolveDestinationImage } from '../../lib/destinationImages';

export interface DestinationImageProps {
  coverImageUrl?: string | null;
  destination?: string | null;
  title?: string | null;
  location?: string | null;
  alt?: string;
  className?: string;
  priority?: boolean;
  fallbackEmoji?: string;
}

function getLocalWebpSource(src: string): string | null {
  if (src.startsWith('/images/destinations/') && src.endsWith('.jpg')) {
    return `${src.slice(0, -4)}.webp`;
  }
  return null;
}

const DestinationImageComponent: React.FC<DestinationImageProps> = ({
  coverImageUrl,
  destination,
  title,
  location,
  alt,
  className = '',
  priority = false,
  fallbackEmoji,
}) => {
  const resolved = useMemo(
    () =>
      resolveDestinationImage({
        coverImageUrl,
        destination,
        title,
        location,
      }),
    [coverImageUrl, destination, title, location],
  );

  const candidateUrls = useMemo(() => {
    const queue = [resolved.primaryUrl, resolved.fallbackUrl, resolved.defaultUrl];
    const unique: string[] = [];
    for (const url of queue) {
      if (url && !unique.includes(url)) {
        unique.push(url);
      }
    }
    return unique;
  }, [resolved.primaryUrl, resolved.fallbackUrl, resolved.defaultUrl]);

  const queueKey = candidateUrls.join('|');
  const [attemptIndex, setAttemptIndex] = useState(0);

  useEffect(() => {
    setAttemptIndex(0);
  }, [queueKey]);

  const activeSrc = attemptIndex < candidateUrls.length ? candidateUrls[attemptIndex] : null;

  if (!activeSrc) {
    return (
      <div
        role="img"
        aria-label={alt ?? resolved.alt}
        className={`w-full h-full bg-gradient-to-br from-brand/85 via-brand to-accent/80 flex items-center justify-center text-white/90 ${className}`}
      >
        {fallbackEmoji ? (
          <span className="text-4xl drop-shadow-sm" aria-hidden="true">
            {fallbackEmoji}
          </span>
        ) : (
          <Compass className="w-9 h-9 opacity-80 stroke-[1.5]" aria-hidden="true" />
        )}
      </div>
    );
  }

  const webpSrc = getLocalWebpSource(activeSrc);
  const imgElement = (
    <img
      src={activeSrc}
      alt={alt ?? resolved.alt}
      width={880}
      height={550}
      loading={priority ? 'eager' : 'lazy'}
      decoding="async"
      onError={() => {
        setAttemptIndex((prev) => prev + 1);
      }}
      className={`w-full h-full object-cover ${className}`}
    />
  );

  if (webpSrc) {
    return (
      <picture className="contents">
        <source srcSet={webpSrc} type="image/webp" />
        {imgElement}
      </picture>
    );
  }

  return imgElement;
};

export const DestinationImage = React.memo(DestinationImageComponent);
