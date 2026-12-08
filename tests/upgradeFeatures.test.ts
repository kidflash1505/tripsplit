import {
  DEFAULT_THEME_PREFERENCE,
  THEME_MODES,
  THEME_PALETTES,
  THEME_PALETTE_META,
  isValidThemeMode,
  isValidThemePalette,
  parseThemePreference,
  resolveEffectiveMode,
} from '../src/lib/theme.ts';
import {
  buildShareableJoinUrl,
  extractCodeFromTextOrUrl,
  extractJoinCodeFromLocation,
  formatInviteCode,
  isValidInviteCodeInput,
  normalizeInviteCode,
} from '../src/lib/joinRoute.ts';
import {
  DEFAULT_DESTINATION_IMAGE_URL,
  DESTINATION_PHOTO_PRESETS,
  FEATURED_INDIAN_DESTINATIONS,
  isSafeCoverImageUrl,
  matchDestinationPhotoPreset,
  resolveDestinationImage,
} from '../src/lib/destinationImages.ts';
import {
  computeExpenseCategoryBreakdown,
  countTripsByDiscoveryFilter,
  filterTrips,
  getRecentTrips,
  getUpcomingTrips,
  isUpcomingTrip,
} from '../src/lib/tripDiscovery.ts';
import type { ExpenseCategory, Trip } from '../src/types/trip.ts';

function assert(condition: unknown, message: string): asserts condition {
  if (!condition) {
    throw new Error(`Assertion failed: ${message}`);
  }
}

function assertEqual<T>(actual: T, expected: T, message: string): void {
  if (actual !== expected) {
    throw new Error(
      `Assertion failed (${message}): expected ${JSON.stringify(expected)}, got ${JSON.stringify(actual)}`,
    );
  }
}

function makeTrip(overrides: Partial<Trip> & { id: string }): Trip {
  return {
    ownerId: 'user-owner',
    title: 'Sample Trip',
    origin: 'New Delhi, India',
    destination: 'Goa, India',
    description: 'Coastal group retreat',
    coverImageUrl: null,
    emoji: '✈️',
    startDate: '2027-01-10',
    endDate: '2027-01-15',
    currency: 'INR',
    status: 'planning',
    totalBudgetMinor: 1500000,
    createdAt: '2026-12-01T09:00:00Z',
    updatedAt: '2026-12-02T09:00:00Z',
    members: [],
    currentUserMembershipStatus: 'active',
    currentUserRole: 'owner',
    ...overrides,
  };
}

// =============================================================================
// 1. Multi-Colour & Light/Dark Theme Tokens
// =============================================================================

assertEqual(THEME_MODES.length, 3, 'exactly 3 theme modes supported');
assert(THEME_MODES.includes('light'), 'light mode supported');
assert(THEME_MODES.includes('dark'), 'dark mode supported');
assert(THEME_MODES.includes('system'), 'system mode supported');

assertEqual(THEME_PALETTES.length, 5, 'exactly 5 curated palettes supported');
for (const palette of ['forest', 'ocean', 'sunset', 'lavender', 'monochrome'] as const) {
  assert(THEME_PALETTES.includes(palette), `palette ${palette} exists`);
  const meta = THEME_PALETTE_META[palette];
  assert(Boolean(meta && meta.name && meta.tagline), `palette ${palette} has metadata`);
  assert(
    Boolean(meta.light.canvas && meta.light.brand && meta.light.accent && meta.light.ink),
    `palette ${palette} defines light swatch colors`,
  );
  assert(
    Boolean(meta.dark.canvas && meta.dark.brand && meta.dark.accent && meta.dark.ink),
    `palette ${palette} defines dark swatch colors`,
  );
}

assertEqual(DEFAULT_THEME_PREFERENCE.mode, 'light', 'default theme mode is light');
assertEqual(DEFAULT_THEME_PREFERENCE.palette, 'forest', 'default theme palette is forest');

assertEqual(isValidThemeMode('system'), true, 'valid mode returns true');
assertEqual(isValidThemeMode('sepia'), false, 'invalid mode returns false');
assertEqual(isValidThemePalette('ocean'), true, 'valid palette returns true');
assertEqual(isValidThemePalette('neon'), false, 'invalid palette returns false');

const normalizedPref = parseThemePreference({ mode: ' DARK ', palette: ' Sunset ' });
assert(normalizedPref !== null, 'parseThemePreference accepts normalized object');
assertEqual(normalizedPref.mode, 'dark', 'mode normalized to lowercase trimmed');
assertEqual(normalizedPref.palette, 'sunset', 'palette normalized to lowercase trimmed');
assertEqual(parseThemePreference(null), null, 'null theme preference returns null');
assertEqual(parseThemePreference(['dark', 'forest']), null, 'array payload rejected');
assertEqual(parseThemePreference({ mode: 'unknown', palette: 'forest' }), null, 'invalid mode rejected');
assertEqual(parseThemePreference({ mode: 'light', palette: 'invalid' }), null, 'invalid palette rejected');

assertEqual(resolveEffectiveMode('system', true), 'dark', 'system prefers dark resolves to dark');
assertEqual(resolveEffectiveMode('system', false), 'light', 'system prefers light resolves to light');
assertEqual(resolveEffectiveMode('light', true), 'light', 'explicit light ignores dark system pref');
assertEqual(resolveEffectiveMode('dark', false), 'dark', 'explicit dark ignores light system pref');

// =============================================================================
// 2. Invite Code Normalization, Parsing & /join/CODE Routes
// =============================================================================

assertEqual(normalizeInviteCode(' k7m9p - 4x2qr '), 'K7M9P4X2QR', 'normalizes spacing, dashes, and case');
assertEqual(formatInviteCode('k7m9p 4x2qr'), 'K7M9P-4X2QR', 'formats 10-char code into 5-5 group');
assertEqual(formatInviteCode('abcd1234'), 'ABCD1234', 'non-10-char code preserves uppercase compact form');

assertEqual(isValidInviteCodeInput('K7M9P-4X2QR'), true, 'accepts valid 10-char unambiguous code');
assertEqual(isValidInviteCodeInput('https://tripsplit-one-kappa.vercel.app/join/k7m9p-4x2qr'), true, 'accepts pasted share URL');
assertEqual(isValidInviteCodeInput('K7M0P-4X2QR'), false, 'rejects ambiguous character 0');
assertEqual(isValidInviteCodeInput('K7MOP-4X2QR'), false, 'rejects ambiguous character O');
assertEqual(isValidInviteCodeInput('K7M1P-4X2QR'), false, 'rejects ambiguous character 1');
assertEqual(isValidInviteCodeInput('K7MIP-4X2QR'), false, 'rejects ambiguous character I');
assertEqual(isValidInviteCodeInput('K7MLP-4X2QR'), false, 'rejects ambiguous character L');
assertEqual(isValidInviteCodeInput('ABC12'), false, 'rejects too-short invite code');

assertEqual(
  extractCodeFromTextOrUrl('k7m9p-4x2qr'),
  'K7M9P4X2QR',
  'extracts raw invite code',
);
assertEqual(
  extractCodeFromTextOrUrl('https://tripsplit-one-kappa.vercel.app/join/K7M9P-4X2QR'),
  'K7M9P4X2QR',
  'extracts code from full https URL',
);
assertEqual(
  extractCodeFromTextOrUrl('https://tripsplit-one-kappa.vercel.app/?join=K7M9P-4X2QR'),
  'K7M9P4X2QR',
  'extracts code from query string URL',
);
assertEqual(
  extractCodeFromTextOrUrl('/join/k7m9p-4x2qr/'),
  'K7M9P4X2QR',
  'extracts code from relative path',
);

assertEqual(
  extractJoinCodeFromLocation('/join/K7M9P-4X2QR/', ''),
  'K7M9P4X2QR',
  'extracts join code from trailing-slash pathname',
);
assertEqual(
  extractJoinCodeFromLocation('/', '?join=k7m9p4x2qr'),
  'K7M9P4X2QR',
  'extracts join code from query param',
);
assertEqual(
  extractJoinCodeFromLocation('/', ''),
  null,
  'returns null on normal root route',
);
assertEqual(
  buildShareableJoinUrl('https://tripsplit-one-kappa.vercel.app/', 'k7m9p4x2qr'),
  'https://tripsplit-one-kappa.vercel.app/join/K7M9P-4X2QR',
  'builds canonical shareable /join/CODE URL without double slashes',
);

// =============================================================================
// 3. Curated Destination Photography & URL Safety
// =============================================================================

assertEqual(FEATURED_INDIAN_DESTINATIONS.length, 7, '7 featured Indian destinations present');
const featuredIds = FEATURED_INDIAN_DESTINATIONS.map((preset) => preset.id);
for (const expectedId of ['goa', 'manali', 'jaipur', 'kerala', 'udaipur', 'varanasi', 'kashmir']) {
  assert(featuredIds.includes(expectedId), `featured preset ${expectedId} included`);
}
for (const preset of DESTINATION_PHOTO_PRESETS) {
  assert(
    preset.imageUrl.startsWith('/images/destinations/') && preset.imageUrl.endsWith('.jpg'),
    `preset ${preset.id} uses local /images/destinations/*.jpg path`,
  );
}

assertEqual(
  isSafeCoverImageUrl('/images/destinations/goa.jpg'),
  '/images/destinations/goa.jpg',
  'allows local destination preset path',
);
assertEqual(
  isSafeCoverImageUrl('https://images.example.com/photo.jpg'),
  'https://images.example.com/photo.jpg',
  'allows https custom cover URL',
);
assertEqual(
  isSafeCoverImageUrl('http://localhost:5173/images/destinations/goa.jpg'),
  'http://localhost:5173/images/destinations/goa.jpg',
  'allows http URL',
);
assertEqual(isSafeCoverImageUrl('javascript:alert(1)'), null, 'rejects javascript URI');
assertEqual(
  isSafeCoverImageUrl('data:image/svg+xml,<svg onload=alert(1)>'),
  null,
  'rejects data SVG URI',
);
assertEqual(isSafeCoverImageUrl('ftp://files.example.com/a.jpg'), null, 'rejects ftp URL');
assertEqual(isSafeCoverImageUrl('//evil.example.com/x.jpg'), null, 'rejects protocol-relative URL');
assertEqual(
  isSafeCoverImageUrl('/images/destinations/../etc/passwd'),
  null,
  'rejects path traversal in local image path',
);

assertEqual(matchDestinationPhotoPreset('North Goa Beaches')?.id, 'goa', 'matches Goa');
assertEqual(matchDestinationPhotoPreset('Manali & Solang Valley')?.id, 'manali', 'matches Manali');
assertEqual(matchDestinationPhotoPreset('Jaipur Pink City')?.id, 'jaipur', 'matches Jaipur');
assertEqual(matchDestinationPhotoPreset('Kerala Alleppey Backwaters')?.id, 'kerala', 'matches Kerala');
assertEqual(matchDestinationPhotoPreset('Udaipur Lake Pichola')?.id, 'udaipur', 'matches Udaipur');
assertEqual(matchDestinationPhotoPreset('Varanasi Ghats')?.id, 'varanasi', 'matches Varanasi');
assertEqual(matchDestinationPhotoPreset('Srinagar Dal Lake, Kashmir')?.id, 'kashmir', 'matches Kashmir');
assertEqual(matchDestinationPhotoPreset('Swiss Alps Rail Pass')?.id, 'mountains', 'matches mountain fallback');
assertEqual(matchDestinationPhotoPreset('Maldives Island Hopping')?.id, 'beach', 'matches beach fallback');
assertEqual(matchDestinationPhotoPreset('Paris Architectural Walk')?.id, 'city', 'matches city fallback');

const customResolved = resolveDestinationImage({
  coverImageUrl: 'https://cdn.example.com/custom-goa.jpg',
  destination: 'Goa, India',
});
assertEqual(
  customResolved.primaryUrl,
  'https://cdn.example.com/custom-goa.jpg',
  'prefers safe custom cover URL as primaryUrl',
);
assertEqual(
  customResolved.fallbackUrl,
  '/images/destinations/goa.jpg',
  'uses matched preset as fallbackUrl when custom URL is provided',
);

const unsafeFallbackResolved = resolveDestinationImage({
  coverImageUrl: 'javascript:alert(1)',
  destination: 'Jaipur, India',
});
assertEqual(
  unsafeFallbackResolved.primaryUrl,
  '/images/destinations/jaipur.jpg',
  'ignores unsafe cover URL and resolves matched destination preset',
);

const unmatchedResolved = resolveDestinationImage({
  coverImageUrl: null,
  destination: 'Antarctic Base Station 7',
});
assertEqual(
  unmatchedResolved.primaryUrl,
  DEFAULT_DESTINATION_IMAGE_URL,
  'falls back to default travel image when unmatched',
);

// =============================================================================
// 4. Trip Discovery Filters, Sorting & BigInt Expense Category Breakdown
// =============================================================================

const TODAY_ISO = '2026-12-08';
const sampleTrips: Trip[] = [
  makeTrip({
    id: 'trip-1',
    title: 'Goa Winter Sun',
    destination: 'Goa, India',
    status: 'planning',
    startDate: '2026-12-20',
    endDate: '2026-12-25',
    updatedAt: '2026-12-07T10:00:00Z',
  }),
  makeTrip({
    id: 'trip-2',
    title: 'Manali Snow Trail',
    destination: 'Manali, Himachal',
    status: 'ongoing',
    startDate: '2026-12-05',
    endDate: '2026-12-12',
    updatedAt: '2026-12-08T08:00:00Z',
  }),
  makeTrip({
    id: 'trip-3',
    title: 'Jaipur Heritage Weekend',
    destination: 'Jaipur, Rajasthan',
    description: 'Forts & pink stone palaces',
    status: 'completed',
    startDate: '2026-12-28',
    endDate: '2026-12-30',
    updatedAt: '2026-12-06T12:00:00Z',
  }),
  makeTrip({
    id: 'trip-4',
    title: 'Kerala Backwaters',
    destination: 'Alleppey, Kerala',
    status: 'ongoing',
    startDate: '2026-12-15',
    endDate: '2026-12-22',
    updatedAt: '2026-12-05T15:00:00Z',
  }),
];

assertEqual(isUpcomingTrip(sampleTrips[0], TODAY_ISO), true, 'future planning trip is upcoming');
assertEqual(isUpcomingTrip(sampleTrips[1], TODAY_ISO), false, 'already started trip is not upcoming');
assertEqual(isUpcomingTrip(sampleTrips[2], TODAY_ISO), false, 'completed trip is not upcoming even if future date');
assertEqual(isUpcomingTrip(sampleTrips[3], TODAY_ISO), true, 'future start non-completed trip is upcoming');

const counts = countTripsByDiscoveryFilter(sampleTrips, TODAY_ISO);
assertEqual(counts.all, 4, 'all count');
assertEqual(counts.upcoming, 2, 'upcoming count excludes completed/past trips');
assertEqual(counts.ongoing, 2, 'ongoing count');
assertEqual(counts.planning, 1, 'planning count');
assertEqual(counts.completed, 1, 'completed count');

assertEqual(
  filterTrips(sampleTrips, 'upcoming', '', TODAY_ISO).map((t) => t.id).join(','),
  'trip-1,trip-4',
  'filters upcoming trips accurately',
);
assertEqual(
  filterTrips(sampleTrips, 'all', 'PALACES', TODAY_ISO).map((t) => t.id).join(','),
  'trip-3',
  'case-insensitive search matches description',
);
assertEqual(
  getUpcomingTrips(sampleTrips, TODAY_ISO).map((t) => t.id).join(','),
  'trip-4,trip-1',
  'sorts upcoming trips by earliest startDate',
);
assertEqual(
  getRecentTrips(sampleTrips).map((t) => t.id).join(','),
  'trip-2,trip-1,trip-3,trip-4',
  'sorts recent trips by latest updatedAt descending',
);

assertEqual(computeExpenseCategoryBreakdown([]).length, 0, 'empty expenses return empty breakdown');

const breakdown = computeExpenseCategoryBreakdown([
  { category: 'food', amountMinor: 250000 },
  { category: 'food', amountMinor: 150000 },
  { category: 'lodging', amountMinor: 500000 },
  { category: 'transport', amountMinor: 100000 },
]);
assertEqual(breakdown.length, 3, 'groups expenses into 3 categories');
assertEqual(breakdown[0].category, 'lodging', 'largest category sorted first');
assertEqual(breakdown[0].totalMinor, 500000n, 'BigInt lodging total exact');
assertEqual(breakdown[0].count, 1, 'lodging expense count');
assertEqual(breakdown[0].percent, 50, 'lodging percent 50%');
assertEqual(breakdown[1].category, 'food', 'second category is food');
assertEqual(breakdown[1].totalMinor, 400000n, 'BigInt food sum exact');
assertEqual(breakdown[1].count, 2, 'food expense count');
assertEqual(breakdown[1].percent, 40, 'food percent 40%');
assertEqual(breakdown[2].category, 'transport', 'third category is transport');
assertEqual(breakdown[2].percent, 10, 'transport percent 10%');

const largeMinorExpense: Array<{ category: ExpenseCategory; amountMinor: number }> = [
  { category: 'lodging', amountMinor: Number.MAX_SAFE_INTEGER },
  { category: 'food', amountMinor: Number.MAX_SAFE_INTEGER },
];
const largeBreakdown = computeExpenseCategoryBreakdown(largeMinorExpense);
assertEqual(largeBreakdown[0].percent, 50, 'BigInt breakdown handles MAX_SAFE_INTEGER without overflow');
assertEqual(
  largeBreakdown[0].totalMinor + largeBreakdown[1].totalMinor,
  BigInt(Number.MAX_SAFE_INTEGER) * 2n,
  'BigInt sum above MAX_SAFE_INTEGER remains exact',
);

console.log('All upgrade feature checks passed.');
