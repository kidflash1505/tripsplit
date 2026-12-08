import { parseStrictMinorUnits } from './currency.ts';
import type { TransportMode, TripLeg, TripMember, TripStop } from '../types/trip.ts';

export const TRANSPORT_MODES: readonly TransportMode[] = [
  'car',
  'bus',
  'train',
  'flight',
  'bike',
  'walking',
  'ferry',
];

export const TRANSPORT_MODE_LABELS: Record<TransportMode, string> = {
  flight: 'Flight',
  train: 'Train',
  car: 'Car / Cab',
  bus: 'Bus',
  bike: 'Bike / Two-Wheeler',
  walking: 'Walking',
  ferry: 'Ferry / Boat',
};

export function isValidTransportMode(value: string): value is TransportMode {
  return (TRANSPORT_MODES as readonly string[]).includes(value);
}

export function isValidIsoDate(dateStr: string): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(dateStr)) {
    return false;
  }
  const [yearStr, monthStr, dayStr] = dateStr.split('-');
  const year = Number(yearStr);
  const month = Number(monthStr);
  const day = Number(dayStr);

  if (!Number.isInteger(year) || !Number.isInteger(month) || !Number.isInteger(day)) {
    return false;
  }

  const parsed = new Date(Date.UTC(year, month - 1, day));
  return (
    parsed.getUTCFullYear() === year &&
    parsed.getUTCMonth() === month - 1 &&
    parsed.getUTCDate() === day
  );
}

export function getStopStayNights(arrivalDate: string, departureDate: string): number {
  const startMs = Date.parse(`${arrivalDate}T00:00:00Z`);
  const endMs = Date.parse(`${departureDate}T00:00:00Z`);
  if (!Number.isFinite(startMs) || !Number.isFinite(endMs) || endMs < startMs) {
    return 0;
  }
  return Math.round((endMs - startMs) / 86400000);
}

export function getTripDurationDays(startDate: string, endDate: string): number {
  const startMs = Date.parse(`${startDate}T00:00:00Z`);
  const endMs = Date.parse(`${endDate}T00:00:00Z`);
  if (!Number.isFinite(startMs) || !Number.isFinite(endMs) || endMs < startMs) {
    return 1;
  }
  return Math.round((endMs - startMs) / 86400000) + 1;
}

export function formatDurationMinutes(minutes: number | null): string | null {
  if (minutes === null || !Number.isFinite(minutes) || minutes < 0) {
    return null;
  }
  const wholeMinutes = Math.trunc(minutes);
  if (wholeMinutes === 0) {
    return '0m';
  }
  const hours = Math.floor(wholeMinutes / 60);
  const mins = wholeMinutes % 60;
  if (hours === 0) {
    return `${mins}m`;
  }
  if (mins === 0) {
    return `${hours}h`;
  }
  return `${hours}h ${mins}m`;
}

export function splitDurationMinutes(minutes: number | null): {
  hours: string;
  minutes: string;
} {
  if (minutes === null || !Number.isFinite(minutes) || minutes < 0) {
    return { hours: '', minutes: '' };
  }
  const wholeMinutes = Math.trunc(minutes);
  return {
    hours: String(Math.floor(wholeMinutes / 60)),
    minutes: String(wholeMinutes % 60),
  };
}

export function parseDurationInputs(
  hoursRaw: string,
  minutesRaw: string,
): { durationMinutes: number | null; error: string | null } {
  const hoursTrimmed = hoursRaw.trim();
  const minutesTrimmed = minutesRaw.trim();

  if (hoursTrimmed === '' && minutesTrimmed === '') {
    return { durationMinutes: null, error: null };
  }

  if (hoursTrimmed.startsWith('-') || minutesTrimmed.startsWith('-')) {
    return { durationMinutes: null, error: 'Transit duration cannot be negative.' };
  }

  if (hoursTrimmed !== '' && !/^\d+$/.test(hoursTrimmed)) {
    return { durationMinutes: null, error: 'Hours must be a whole non-negative number.' };
  }

  if (minutesTrimmed !== '' && !/^\d+$/.test(minutesTrimmed)) {
    return { durationMinutes: null, error: 'Minutes must be a whole non-negative number.' };
  }

  const hours = hoursTrimmed === '' ? 0 : Number(hoursTrimmed);
  const mins = minutesTrimmed === '' ? 0 : Number(minutesTrimmed);

  if (hoursTrimmed !== '' && mins >= 60) {
    return {
      durationMinutes: null,
      error: 'Minutes must be between 0 and 59 when hours are entered.',
    };
  }

  const totalMinutes = hours * 60 + mins;
  if (!Number.isSafeInteger(totalMinutes) || totalMinutes > 525600) {
    return { durationMinutes: null, error: 'Transit duration is too large.' };
  }

  return { durationMinutes: totalMinutes, error: null };
}

export function parseDistanceKmInput(raw: string): {
  distanceKm: number | null;
  error: string | null;
} {
  const trimmed = raw.trim();
  if (trimmed === '') {
    return { distanceKm: null, error: null };
  }

  if (trimmed.startsWith('-')) {
    return { distanceKm: null, error: 'Distance cannot be negative.' };
  }

  if (!/^\d+(?:\.\d{1,2})?$/.test(trimmed)) {
    return {
      distanceKm: null,
      error: 'Enter a valid non-negative distance in km (up to 2 decimal places).',
    };
  }

  const [wholePart, fracPart = ''] = trimmed.split('.');
  const scaledBigInt = BigInt(`${wholePart}${fracPart.padEnd(2, '0')}`);
  if (scaledBigInt > 99999999n) {
    return {
      distanceKm: null,
      error: 'Distance cannot exceed 999,999.99 km.',
    };
  }

  return { distanceKm: Number(scaledBigInt) / 100, error: null };
}

const DISTANCE_FORMATTER = new Intl.NumberFormat('en-US', {
  minimumFractionDigits: 0,
  maximumFractionDigits: 2,
});

export function formatDistanceKm(distanceKm: number | null): string | null {
  if (distanceKm === null || !Number.isFinite(distanceKm) || distanceKm < 0) {
    return null;
  }
  return `${DISTANCE_FORMATTER.format(distanceKm)} km`;
}

export function minorUnitsToMajorInput(
  amountMinor: number | bigint,
  minorUnitDigits: number,
  options?: { blankIfZero?: boolean },
): string {
  let absMinor: bigint;
  let isZero = false;

  if (typeof amountMinor === 'bigint') {
    isZero = amountMinor === 0n;
    absMinor = amountMinor < 0n ? -amountMinor : amountMinor;
  } else {
    const safeMinor = Number.isSafeInteger(amountMinor)
      ? amountMinor
      : Number.isFinite(amountMinor)
      ? Math.trunc(amountMinor)
      : 0;
    isZero = safeMinor === 0;
    absMinor = BigInt(safeMinor < 0 ? -safeMinor : safeMinor);
  }

  if (options?.blankIfZero && isZero) {
    return '';
  }

  const safeDigits = Number.isInteger(minorUnitDigits) && minorUnitDigits > 0 ? minorUnitDigits : 0;

  if (safeDigits === 0) {
    return absMinor.toString();
  }

  const divisor = 10n ** BigInt(safeDigits);
  const whole = absMinor / divisor;
  const frac = absMinor % divisor;
  return `${whole.toString()}.${frac.toString().padStart(safeDigits, '0')}`;
}

export function sortTripStops(stops: TripStop[]): TripStop[] {
  return [...stops].sort(
    (a, b) =>
      a.stopOrder - b.stopOrder ||
      a.createdAt.localeCompare(b.createdAt) ||
      a.id.localeCompare(b.id),
  );
}

export function countConsecutiveLegs(stops: TripStop[], legs: TripLeg[]): number {
  if (stops.length < 2 || legs.length === 0) {
    return 0;
  }
  const orderedStops = sortTripStops(stops);
  const legPairs = new Set<string>();
  for (const leg of legs) {
    legPairs.add(`${leg.fromStopId}->${leg.toStopId}`);
  }
  let count = 0;
  for (let i = 0; i < orderedStops.length - 1; i += 1) {
    if (legPairs.has(`${orderedStops[i].id}->${orderedStops[i + 1].id}`)) {
      count += 1;
    }
  }
  return count;
}

export function computeAffectedLegsOnInsert(
  stops: TripStop[],
  legs: TripLeg[],
  insertOneBasedPosition: number,
): { splitLeg: TripLeg | null; removedLegs: TripLeg[] } {
  const orderedStops = sortTripStops(stops);
  const clampedPos = Math.max(1, Math.min(orderedStops.length + 1, Math.trunc(insertOneBasedPosition)));
  const zeroBasedIndex = clampedPos - 1;

  const placeholderId = '__pending_inserted_stop__';
  const simulatedIds = [
    ...orderedStops.slice(0, zeroBasedIndex).map((stop) => stop.id),
    placeholderId,
    ...orderedStops.slice(zeroBasedIndex).map((stop) => stop.id),
  ];

  const positionByStopId = new Map<string, number>();
  simulatedIds.forEach((id, idx) => {
    positionByStopId.set(id, idx);
  });

  const prevStop = clampedPos > 1 && clampedPos <= orderedStops.length ? orderedStops[clampedPos - 2] : null;
  const nextStop = clampedPos > 1 && clampedPos <= orderedStops.length ? orderedStops[clampedPos - 1] : null;
  const splitLeg =
    prevStop && nextStop
      ? legs.find((leg) => leg.fromStopId === prevStop.id && leg.toStopId === nextStop.id) ?? null
      : null;

  const removedLegs = legs.filter((leg) => {
    const fromPos = positionByStopId.get(leg.fromStopId);
    const toPos = positionByStopId.get(leg.toStopId);
    return fromPos === undefined || toPos === undefined || toPos !== fromPos + 1;
  });

  return { splitLeg, removedLegs };
}

export function computeAffectedLegsOnReorder(
  stops: TripStop[],
  legs: TripLeg[],
  newOrderIds: string[],
): { preservedLegs: TripLeg[]; removedLegs: TripLeg[] } {
  const validStopIds = new Set(stops.map((stop) => stop.id));
  const positionByStopId = new Map<string, number>();
  newOrderIds.forEach((stopId, idx) => {
    if (validStopIds.has(stopId)) {
      positionByStopId.set(stopId, idx);
    }
  });

  const preservedLegs: TripLeg[] = [];
  const removedLegs: TripLeg[] = [];

  for (const leg of legs) {
    const fromPos = positionByStopId.get(leg.fromStopId);
    const toPos = positionByStopId.get(leg.toStopId);
    if (fromPos !== undefined && toPos !== undefined && toPos === fromPos + 1) {
      preservedLegs.push(leg);
    } else {
      removedLegs.push(leg);
    }
  }

  return { preservedLegs, removedLegs };
}

export function checkMemberStopInversionOnReorder(
  members: TripMember[],
  newOrderIds: string[],
): TripMember[] {
  const positionByStopId = new Map<string, number>();
  newOrderIds.forEach((stopId, idx) => {
    positionByStopId.set(stopId, idx);
  });

  return members.filter((member) => {
    if (member.membershipStatus === 'removed') {
      return false;
    }
    if (!member.joinStopId || !member.leaveStopId) {
      return false;
    }
    const joinPos = positionByStopId.get(member.joinStopId);
    const leavePos = positionByStopId.get(member.leaveStopId);
    return joinPos !== undefined && leavePos !== undefined && leavePos < joinPos;
  });
}

export function buildReorderedStopIds(
  stops: TripStop[],
  stopId: string,
  targetOneBasedPosition: number,
): string[] {
  const orderedIds = sortTripStops(stops).map((stop) => stop.id);

  if (!orderedIds.includes(stopId)) {
    return orderedIds;
  }

  const remainingIds = orderedIds.filter((id) => id !== stopId);
  const clampedZeroBasedIndex = Math.max(
    0,
    Math.min(remainingIds.length, Math.trunc(targetOneBasedPosition) - 1),
  );

  return [
    ...remainingIds.slice(0, clampedZeroBasedIndex),
    stopId,
    ...remainingIds.slice(clampedZeroBasedIndex),
  ];
}

export function isMissingRpcError(
  err: { code?: string; message?: string } | null | undefined,
  rpcName: string,
): boolean {
  if (!err) {
    return false;
  }

  const code = err.code;
  const lowerMessage = (err.message ?? '').toLowerCase();
  const targetRpc = rpcName.toLowerCase();

  if (code === 'PGRST202') {
    return !lowerMessage || lowerMessage.includes(targetRpc);
  }

  if (code === '42883') {
    return lowerMessage.includes(targetRpc);
  }

  return (
    lowerMessage.includes(targetRpc) &&
    (lowerMessage.includes('could not find the function') ||
      (lowerMessage.includes('function') && lowerMessage.includes('does not exist')))
  );
}

export function sumEstimatedLegCostsMinorBigInt(
  legs: ReadonlyArray<{ estimatedCostMinor: number }>,
): bigint {
  let total = 0n;
  for (const leg of legs) {
    const safeMinor = parseStrictMinorUnits(leg.estimatedCostMinor, {
      allowNegative: false,
      allowZero: true,
      fieldLabel: 'Estimated leg cost',
    });
    total += BigInt(safeMinor);
  }
  return total;
}
