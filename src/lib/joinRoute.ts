export const UNAMBIGUOUS_INVITE_CODE_REGEX = /^[23456789ABCDEFGHJKMNPQRSTUVWXYZ]{8,12}$/;
export const PENDING_JOIN_CODE_STORAGE_KEY = 'tripsplit:pending-join-code';
const PENDING_JOIN_CODE_TTL_MS = 24 * 60 * 60 * 1000;

export function normalizeInviteCode(raw: string): string {
  return raw.trim().replace(/[\s-]+/g, '').toUpperCase();
}

export function extractCodeFromTextOrUrl(raw: string): string {
  const trimmed = raw.trim();
  if (!trimmed) {
    return '';
  }

  // Handle pasted full shareable URLs such as https://app.example.com/join/K7M9P-4X2QR
  if (trimmed.includes('/join/') || trimmed.includes('join=')) {
    try {
      const url = trimmed.startsWith('http://') || trimmed.startsWith('https://')
        ? new URL(trimmed)
        : new URL(trimmed, 'https://tripsplit.local');
      const fromLoc = extractJoinCodeFromLocation(url.pathname, url.search);
      if (fromLoc) {
        return normalizeInviteCode(fromLoc);
      }
    } catch {
      const pathMatch = trimmed.match(/\/join\/([^/?#\s]+)/i);
      if (pathMatch?.[1]) {
        return normalizeInviteCode(pathMatch[1]);
      }
    }
  }

  return normalizeInviteCode(trimmed);
}

export function formatInviteCode(raw: string): string {
  const normalized = normalizeInviteCode(raw);
  if (normalized.length === 10) {
    return `${normalized.slice(0, 5)}-${normalized.slice(5, 10)}`;
  }
  return normalized;
}

export function isValidInviteCodeInput(raw: string): boolean {
  const extracted = extractCodeFromTextOrUrl(raw);
  return UNAMBIGUOUS_INVITE_CODE_REGEX.test(extracted);
}

export function extractJoinCodeFromLocation(pathname: string, search: string): string | null {
  const cleanPath = pathname.replace(/\/+$/, '');
  const pathMatch = cleanPath.match(/^\/join\/([^/]+)$/i);
  if (pathMatch?.[1]) {
    let decoded = pathMatch[1];
    try {
      decoded = decodeURIComponent(pathMatch[1]);
    } catch {
      decoded = pathMatch[1];
    }
    const normalized = normalizeInviteCode(decoded);
    return normalized || null;
  }

  const queryParams = new URLSearchParams(search);
  const queryCode = queryParams.get('join');
  if (queryCode) {
    const normalized = normalizeInviteCode(queryCode);
    return normalized || null;
  }

  return null;
}

export function buildShareableJoinUrl(origin: string, code: string): string {
  const cleanOrigin = origin.replace(/\/+$/, '');
  const formatted = formatInviteCode(code);
  return `${cleanOrigin}/join/${encodeURIComponent(formatted)}`;
}

export function savePendingJoinCode(code: string): void {
  if (typeof window === 'undefined') {
    return;
  }
  const normalized = normalizeInviteCode(code);
  if (!normalized) {
    return;
  }
  try {
    window.localStorage.setItem(
      PENDING_JOIN_CODE_STORAGE_KEY,
      JSON.stringify({ code: formatInviteCode(normalized), savedAt: Date.now() }),
    );
  } catch {
    // Ignore storage quota or private-mode errors.
  }
}

export function readPendingJoinCode(nowMs: number = Date.now()): string | null {
  if (typeof window === 'undefined') {
    return null;
  }
  try {
    const raw = window.localStorage.getItem(PENDING_JOIN_CODE_STORAGE_KEY);
    if (!raw) {
      return null;
    }
    const parsed: unknown = JSON.parse(raw);
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
      return null;
    }
    const record = parsed as Record<string, unknown>;
    const code = typeof record.code === 'string' ? record.code : '';
    const savedAt = typeof record.savedAt === 'number' ? record.savedAt : 0;

    if (!code || !Number.isFinite(savedAt) || nowMs - savedAt > PENDING_JOIN_CODE_TTL_MS) {
      window.localStorage.removeItem(PENDING_JOIN_CODE_STORAGE_KEY);
      return null;
    }

    return formatInviteCode(code);
  } catch {
    return null;
  }
}

export function clearPendingJoinCode(): void {
  if (typeof window === 'undefined') {
    return;
  }
  try {
    window.localStorage.removeItem(PENDING_JOIN_CODE_STORAGE_KEY);
  } catch {
    // Ignore storage errors.
  }
}
