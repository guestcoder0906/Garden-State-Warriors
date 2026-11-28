import React, { useEffect, useLayoutEffect, useRef, useState } from 'react';
import {
  extractFirebaseAssetId,
  getCachedFirebaseAssetUrl,
  resolveFirebaseAssetDirect,
} from '../services/firebaseStorage';

export interface SheetImageProps {
  src?: string;
  alt: string;
  className?: string;
  wrapperClassName?: string;
  referrerPolicy?: React.HTMLAttributeReferrerPolicy;
  loading?: 'eager' | 'lazy';
  fetchPriority?: 'high' | 'low' | 'auto';
  hideWhenBroken?: boolean;
  onStatusChange?: (status: 'loading' | 'loaded' | 'error') => void;
}

function isSheetsImagesRtUrl(url: string): boolean {
  return /^https:\/\/docs\.google\.com\/sheets-images-rt\//i.test(url);
}

function isGoogleHostedImageUrl(url: string): boolean {
  return (
    isSheetsImagesRtUrl(url) ||
    /^https:\/\/[^/]*\.googleusercontent\.com\//i.test(url)
  );
}

function extractDriveFileIdFromLh3(url: string): string | null {
  const m = url.match(/^https:\/\/lh3\.googleusercontent\.com\/d\/([a-zA-Z0-9_-]+)/i);
  return m?.[1] || null;
}

// Module-level session caches so switching tabs, opening modals, filtering, or advancing slides
// renders already-fetched images synchronously at opacity-100 with zero glitching or reload delay.
const loadedImageUrls = new Set<string>();
const resolvedVariantMap = new Map<string, { url: string; cors?: 'anonymous' }>();
const inFlightPreloads = new Map<string, Promise<boolean>>();

function getInitialResolvedUrl(cleanSrc: string): string {
  if (!cleanSrc) return '';
  const fbId = extractFirebaseAssetId(cleanSrc);
  if (fbId) {
    return getCachedFirebaseAssetUrl(fbId) || '';
  }
  return resolvedVariantMap.get(cleanSrc)?.url || cleanSrc;
}

function getInitialCorsMode(cleanSrc: string, effectiveUrl: string): 'anonymous' | undefined {
  if (!cleanSrc || extractFirebaseAssetId(cleanSrc)) return undefined;
  const cachedVariant = resolvedVariantMap.get(cleanSrc);
  if (cachedVariant) return cachedVariant.cors;
  return isGoogleHostedImageUrl(effectiveUrl || cleanSrc) ? 'anonymous' : undefined;
}

/**
 * Offscreen image warmer with automatic fallback probing.
 * Keeps `crossOrigin="anonymous"` for `sheets-images-rt` and remembers any working fallback URL
 * in `resolvedVariantMap` so components render immediately on mount or slide switch.
 */
export function warmExternalImageUrl(
  rawUrl?: string,
  referrerPolicy: React.HTMLAttributeReferrerPolicy = 'no-referrer'
): Promise<boolean> {
  if (typeof window === 'undefined' || !rawUrl) return Promise.resolve(false);
  const cleanSrc = rawUrl.trim();
  if (!cleanSrc || extractFirebaseAssetId(cleanSrc)) return Promise.resolve(false);

  const cachedVariant = resolvedVariantMap.get(cleanSrc);
  const candidateUrl = cachedVariant?.url || cleanSrc;
  if (loadedImageUrls.has(candidateUrl)) {
    return Promise.resolve(true);
  }

  const existing = inFlightPreloads.get(cleanSrc);
  if (existing) return existing;

  const probe = (
    url: string,
    cors: 'anonymous' | undefined
  ): Promise<boolean> =>
    new Promise((resolve) => {
      const img = new Image();
      if (cors) img.crossOrigin = cors;
      img.referrerPolicy = referrerPolicy;
      img.decoding = 'async';
      img.onload = () => {
        loadedImageUrls.add(url);
        resolvedVariantMap.set(cleanSrc, { url, cors });
        resolve(true);
      };
      img.onerror = () => resolve(false);
      img.src = url;
    });

  const promise = (async () => {
    const initialCors: 'anonymous' | undefined =
      cachedVariant !== undefined
        ? cachedVariant.cors
        : isGoogleHostedImageUrl(candidateUrl)
        ? 'anonymous'
        : undefined;

    if (await probe(candidateUrl, initialCors)) return true;

    if (isSheetsImagesRtUrl(cleanSrc)) {
      const origSized = cleanSrc.replace(/=s900(\?|$)/i, '=s2048$1');
      if (origSized !== candidateUrl && (await probe(origSized, 'anonymous'))) {
        return true;
      }
      return false;
    }

    if (isGoogleHostedImageUrl(cleanSrc)) {
      if (initialCors === 'anonymous' && (await probe(cleanSrc, undefined))) {
        return true;
      }
      const driveId = extractDriveFileIdFromLh3(cleanSrc);
      if (driveId) {
        const thumbUrl = `https://drive.google.com/thumbnail?id=${encodeURIComponent(driveId)}&sz=w1000`;
        if (await probe(thumbUrl, undefined)) {
          return true;
        }
      }
    }

    return false;
  })().finally(() => {
    inFlightPreloads.delete(cleanSrc);
  });

  inFlightPreloads.set(cleanSrc, promise);
  return promise;
}

/**
 * Resilient, zero-flicker image renderer for all Google Sheets, CellImage (sheets-images-rt),
 * Firebase Firestore asset, and external media URLs:
 * 1. Module-level `loadedImageUrls` + `resolvedVariantMap` caches prevent re-fading or retrying
 *    when switching tabs, filtering players, opening modals, or revisiting views.
 * 2. Double-buffers updates (same entity `alt` with rotated token): keeps displaying the current
 *    loaded image cleanly while preloading a rotated token offscreen, and falls back to loading
 *    the new URL directly if offscreen preloading fails.
 * 3. Keeps `crossOrigin="anonymous"` for `docs.google.com/sheets-images-rt/` (required for CORP).
 * 4. Resolves Firebase asset URLs (`/api/firebase-image?id=...`) client-side via Cache API + Firestore SDK.
 */
export const SheetImage: React.FC<SheetImageProps> = ({
  src,
  alt,
  className = 'w-full h-full object-cover',
  wrapperClassName = '',
  referrerPolicy = 'no-referrer',
  loading = 'eager',
  fetchPriority = 'auto',
  hideWhenBroken = true,
  onStatusChange,
}) => {
  const cleanSrc = (src || '').trim();
  const groupKey = alt;

  const [resolvedSrc, setResolvedSrc] = useState<string>(() => getInitialResolvedUrl(cleanSrc));

  const [corsMode, setCorsMode] = useState<'anonymous' | undefined>(() =>
    getInitialCorsMode(cleanSrc, getInitialResolvedUrl(cleanSrc))
  );

  const [status, setStatus] = useState<'loading' | 'loaded' | 'error'>(() => {
    if (!cleanSrc) return 'error';
    const initialUrl = getInitialResolvedUrl(cleanSrc);
    if (initialUrl && (extractFirebaseAssetId(cleanSrc) || loadedImageUrls.has(initialUrl))) {
      return 'loaded';
    }
    return 'loading';
  });

  const imgRef = useRef<HTMLImageElement | null>(null);
  const attemptRef = useRef(0);
  const retryTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const loadedGroupRef = useRef<string>('');
  const resolvedSrcRef = useRef<string>(resolvedSrc);
  const statusRef = useRef<'loading' | 'loaded' | 'error'>(status);
  const skipNextFadeRef = useRef<boolean>(status === 'loaded');

  resolvedSrcRef.current = resolvedSrc;
  statusRef.current = status;

  useLayoutEffect(() => {
    const el = imgRef.current;
    if (el && el.complete && el.naturalWidth > 0 && resolvedSrc) {
      loadedImageUrls.add(resolvedSrc);
      if (cleanSrc && !extractFirebaseAssetId(cleanSrc)) {
        resolvedVariantMap.set(cleanSrc, { url: resolvedSrc, cors: corsMode });
      }
      loadedGroupRef.current = groupKey;
      if (statusRef.current !== 'loaded') {
        skipNextFadeRef.current = true;
        setStatus('loaded');
        onStatusChange?.('loaded');
      }
    }
  }, [resolvedSrc, cleanSrc, corsMode, groupKey]);

  useEffect(() => {
    if (retryTimerRef.current) {
      clearTimeout(retryTimerRef.current);
      retryTimerRef.current = null;
    }

    let cancelled = false;
    attemptRef.current = 0;

    if (!cleanSrc) {
      loadedGroupRef.current = '';
      skipNextFadeRef.current = false;
      setResolvedSrc('');
      setStatus('error');
      onStatusChange?.('error');
      return;
    }

    const fbId = extractFirebaseAssetId(cleanSrc);
    if (fbId) {
      const cached = getCachedFirebaseAssetUrl(fbId);
      if (cached) {
        setCorsMode(undefined);
        skipNextFadeRef.current = true;
        if (resolvedSrcRef.current !== cached) {
          setResolvedSrc(cached);
        }
        loadedGroupRef.current = groupKey;
        setStatus('loaded');
        onStatusChange?.('loaded');
        return;
      }

      if (loadedGroupRef.current !== groupKey || statusRef.current !== 'loaded') {
        skipNextFadeRef.current = false;
        setCorsMode(undefined);
        setResolvedSrc('');
        setStatus('loading');
        onStatusChange?.('loading');
      }

      resolveFirebaseAssetDirect(fbId).then((objUrl) => {
        if (cancelled) return;
        if (objUrl) {
          setCorsMode(undefined);
          setResolvedSrc(objUrl);
        } else {
          setStatus('error');
          onStatusChange?.('error');
        }
      });

      return () => {
        cancelled = true;
      };
    }

    const cachedVariant = resolvedVariantMap.get(cleanSrc);
    const targetUrl = cachedVariant?.url || cleanSrc;
    const needsCors =
      cachedVariant !== undefined ? cachedVariant.cors : isGoogleHostedImageUrl(targetUrl) ? 'anonymous' : undefined;

    if (loadedImageUrls.has(targetUrl)) {
      skipNextFadeRef.current = true;
      loadedGroupRef.current = groupKey;
      setCorsMode(needsCors);
      if (resolvedSrcRef.current !== targetUrl) {
        setResolvedSrc(targetUrl);
      }
      if (statusRef.current !== 'loaded') {
        setStatus('loaded');
      }
      onStatusChange?.('loaded');
      return;
    }

    // If this component already has a loaded sheets-images-rt image for the exact same entity
    // (e.g. background sync rotated a signed token), preload the rotated URL offscreen first
    // so it never flashes blank during background polling.
    if (
      statusRef.current === 'loaded' &&
      resolvedSrcRef.current &&
      resolvedSrcRef.current !== targetUrl &&
      loadedGroupRef.current === groupKey &&
      isSheetsImagesRtUrl(cleanSrc) &&
      isSheetsImagesRtUrl(resolvedSrcRef.current)
    ) {
      warmExternalImageUrl(cleanSrc, referrerPolicy).then((ok) => {
        if (cancelled) return;
        if (ok) {
          const warmed = resolvedVariantMap.get(cleanSrc);
          const nextUrl = warmed?.url || targetUrl;
          skipNextFadeRef.current = true;
          setCorsMode(warmed ? warmed.cors : needsCors);
          setResolvedSrc(nextUrl);
          setStatus('loaded');
          onStatusChange?.('loaded');
        }
      });

      return () => {
        cancelled = true;
      };
    }

    if (resolvedSrcRef.current === targetUrl && statusRef.current === 'loaded') {
      loadedGroupRef.current = groupKey;
      onStatusChange?.('loaded');
      return;
    }

    skipNextFadeRef.current = false;
    setCorsMode(needsCors);
    setResolvedSrc(targetUrl);
    setStatus('loading');
    onStatusChange?.('loading');

    return () => {
      cancelled = true;
      if (retryTimerRef.current) {
        clearTimeout(retryTimerRef.current);
        retryTimerRef.current = null;
      }
    };
  }, [cleanSrc, groupKey, referrerPolicy]);

  const handleLoad = () => {
    const activeUrl = resolvedSrcRef.current || cleanSrc;
    if (activeUrl) {
      loadedImageUrls.add(activeUrl);
      if (cleanSrc && !extractFirebaseAssetId(cleanSrc)) {
        resolvedVariantMap.set(cleanSrc, { url: activeUrl, cors: corsMode });
      }
    }
    loadedGroupRef.current = groupKey;
    setStatus('loaded');
    onStatusChange?.('loaded');
  };

  const handleError = () => {
    const attempt = attemptRef.current;
    attemptRef.current = attempt + 1;
    const currentUrl = resolvedSrcRef.current || cleanSrc;

    // Firebase URLs should never fall through once Firestore + API resolution failed
    if (extractFirebaseAssetId(cleanSrc)) {
      setStatus('error');
      onStatusChange?.('error');
      return;
    }

    if (isSheetsImagesRtUrl(cleanSrc)) {
      // Never strip crossOrigin="anonymous" on sheets-images-rt because CORP: same-site requires it.
      if (attempt === 0) {
        const origSized = cleanSrc.replace(/=s900(\?|$)/i, '=s2048$1');
        if (origSized !== currentUrl) {
          retryTimerRef.current = setTimeout(() => {
            setCorsMode('anonymous');
            setResolvedSrc(origSized);
          }, 120);
          return;
        }
        retryTimerRef.current = setTimeout(() => {
          setCorsMode('anonymous');
          setResolvedSrc('');
          requestAnimationFrame(() => setResolvedSrc(cleanSrc));
        }, 350);
        return;
      }

      if (attempt === 1) {
        retryTimerRef.current = setTimeout(() => {
          setCorsMode('anonymous');
          setResolvedSrc('');
          requestAnimationFrame(() => setResolvedSrc(cleanSrc));
        }, 600);
        return;
      }
    } else if (isGoogleHostedImageUrl(cleanSrc)) {
      if (attempt === 0 && corsMode === 'anonymous') {
        // Retry immediately without CORS in case Drive/lh3 omits ACAO headers
        setCorsMode(undefined);
        setResolvedSrc('');
        requestAnimationFrame(() => setResolvedSrc(cleanSrc));
        return;
      }

      const driveId = extractDriveFileIdFromLh3(cleanSrc);
      if (attempt <= 1 && driveId) {
        setCorsMode(undefined);
        setResolvedSrc(`https://drive.google.com/thumbnail?id=${encodeURIComponent(driveId)}&sz=w1000`);
        return;
      }
    } else if (attempt === 0) {
      retryTimerRef.current = setTimeout(() => {
        setResolvedSrc('');
        requestAnimationFrame(() => setResolvedSrc(cleanSrc));
      }, 350);
      return;
    }

    setStatus('error');
    onStatusChange?.('error');
  };

  if (!cleanSrc || (status === 'error' && hideWhenBroken)) {
    return null;
  }

  const transitionClass = skipNextFadeRef.current ? '' : 'transition-opacity duration-150';

  const imgElement = resolvedSrc ? (
    <img
      ref={imgRef}
      src={resolvedSrc}
      alt={alt}
      crossOrigin={corsMode}
      referrerPolicy={referrerPolicy}
      loading={loading}
      fetchPriority={fetchPriority}
      decoding="async"
      onLoad={handleLoad}
      onError={handleError}
      className={`${className} ${transitionClass} ${
        status === 'loaded' ? 'opacity-100' : 'opacity-0'
      }`}
    />
  ) : null;

  if (!wrapperClassName) {
    return (
      <>
        {status === 'loading' && !resolvedSrc && (
          <div className="w-full h-full bg-white/[0.04] animate-pulse" aria-hidden="true" />
        )}
        {imgElement}
      </>
    );
  }

  return (
    <div className={`relative ${wrapperClassName}`}>
      {status === 'loading' && (
        <div
          className="absolute inset-0 bg-white/[0.04] animate-pulse pointer-events-none"
          aria-hidden="true"
        />
      )}
      {imgElement}
    </div>
  );
};

interface PlayerPhotoPairProps {
  jerseyPhotoUrl?: string;
  profilePictureUrl?: string;
  playerName?: string;
  aspectClassName?: string;
  jerseyAltFallback?: string;
  profileAltFallback?: string;
}

/**
 * Renders Player/Captain Jersey Photo first and Profile Picture second.
 * - If Jersey is missing or fails to load (e.g. restricted Drive link), Profile Picture
 *   automatically takes the full main image width.
 * - If both are provided and load cleanly, both display side-by-side (Jersey first, Profile second).
 * - If both are missing or fail, collapses cleanly without showing broken image icons.
 */
export const PlayerPhotoPair: React.FC<PlayerPhotoPairProps> = ({
  jerseyPhotoUrl,
  profilePictureUrl,
  playerName,
  aspectClassName = 'aspect-square',
  jerseyAltFallback = 'Warrior Jersey',
  profileAltFallback = 'Warrior Profile',
}) => {
  const [jerseyStatus, setJerseyStatus] = useState<'loading' | 'loaded' | 'error'>(
    jerseyPhotoUrl ? 'loading' : 'error'
  );
  const [profileStatus, setProfileStatus] = useState<'loading' | 'loaded' | 'error'>(
    profilePictureUrl ? 'loading' : 'error'
  );
  const prevPlayerRef = useRef<string | undefined>(playerName);

  useEffect(() => {
    if (!jerseyPhotoUrl) {
      setJerseyStatus('error');
    } else if (prevPlayerRef.current !== playerName || jerseyStatus === 'error') {
      setJerseyStatus('loading');
    }
  }, [jerseyPhotoUrl, playerName]);

  useEffect(() => {
    if (!profilePictureUrl) {
      setProfileStatus('error');
    } else if (prevPlayerRef.current !== playerName || profileStatus === 'error') {
      setProfileStatus('loading');
    }
    prevPlayerRef.current = playerName;
  }, [profilePictureUrl, playerName]);

  const showJersey = Boolean(jerseyPhotoUrl) && jerseyStatus !== 'error';
  const showProfile = Boolean(profilePictureUrl) && profileStatus !== 'error';

  if (!showJersey && !showProfile) {
    return null;
  }

  return (
    <div
      className={`${
        showJersey && showProfile ? 'grid grid-cols-2 gap-0.5' : ''
      } ${aspectClassName} bg-[#080E0B] overflow-hidden`}
    >
      {showJersey && (
        <SheetImage
          src={jerseyPhotoUrl}
          alt={playerName ? `${playerName} Jersey` : jerseyAltFallback}
          wrapperClassName="w-full h-full overflow-hidden"
          className="w-full h-full object-cover"
          onStatusChange={setJerseyStatus}
        />
      )}
      {showProfile && (
        <SheetImage
          src={profilePictureUrl}
          alt={playerName ? `${playerName} Profile` : profileAltFallback}
          wrapperClassName="w-full h-full overflow-hidden"
          className="w-full h-full object-cover"
          onStatusChange={setProfileStatus}
        />
      )}
    </div>
  );
};

interface WarriorAvatarProps {
  jerseyPhotoUrl?: string;
  profilePictureUrl?: string;
  fallbackSrc: string;
  alt: string;
}

/**
 * Circular avatar that prefers jerseyPhotoUrl -> profilePictureUrl -> fallbackSrc (team crest).
 */
export const WarriorAvatar: React.FC<WarriorAvatarProps> = ({
  jerseyPhotoUrl,
  profilePictureUrl,
  fallbackSrc,
  alt,
}) => {
  const [jerseyFailed, setJerseyFailed] = useState(false);
  const [profileFailed, setProfileFailed] = useState(false);

  useEffect(() => {
    setJerseyFailed(false);
  }, [jerseyPhotoUrl]);

  useEffect(() => {
    setProfileFailed(false);
  }, [profilePictureUrl]);

  const activeUrl =
    (jerseyPhotoUrl && !jerseyFailed ? jerseyPhotoUrl : undefined) ||
    (profilePictureUrl && !profileFailed ? profilePictureUrl : undefined);

  if (!activeUrl) {
    return (
      <img
        src={fallbackSrc}
        alt={alt}
        className="w-10 h-10 object-contain rounded-full shrink-0 bg-white p-0.5"
        referrerPolicy="no-referrer"
      />
    );
  }

  return (
    <SheetImage
      src={activeUrl}
      alt={alt}
      wrapperClassName="w-10 h-10 rounded-full overflow-hidden shrink-0"
      className="w-10 h-10 object-cover rounded-full"
      hideWhenBroken={false}
      onStatusChange={(s) => {
        if (s === 'error') {
          if (activeUrl === jerseyPhotoUrl) {
            setJerseyFailed(true);
          } else {
            setProfileFailed(true);
          }
        }
      }}
    />
  );
};
