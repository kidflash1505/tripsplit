import { toSafeIntegerMinor } from '../lib/currency.ts';
import {
  isMissingRpcError,
  isValidIsoDate,
  isValidTransportMode,
  sortTripStops,
} from '../lib/routeFormatting.ts';
import {
  getSupabaseClientOrThrow,
  type SupabaseClientLike,
  type SupabaseErrorLike,
} from '../lib/supabaseRegistry.ts';
import type {
  CreateTripStopInput,
  TransportMode,
  TripLeg,
  TripStop,
  UpdateTripStopInput,
  UpsertTripLegInput,
} from '../types/trip.ts';

interface DbTripStopRow {
  id: string;
  trip_id: string;
  stop_order: number | string;
  name: string;
  location: string;
  arrival_date: string;
  departure_date: string;
  notes: string;
  created_by: string | null;
  created_at: string;
  updated_at: string;
}

interface DbTripLegRow {
  id: string;
  trip_id: string;
  from_stop_id: string;
  to_stop_id: string;
  transport_mode: TransportMode;
  duration_minutes: number | string | null;
  distance_km: number | string | null;
  estimated_cost_minor: number | string;
  carrier: string | null;
  booking_ref: string | null;
  notes: string;
  created_by: string | null;
  created_at: string;
  updated_at: string;
}

const TRIP_STOP_SELECT_COLUMNS =
  'id, trip_id, stop_order, name, location, arrival_date, departure_date, notes, created_by, created_at, updated_at';

const TRIP_LEG_SELECT_COLUMNS =
  'id, trip_id, from_stop_id, to_stop_id, transport_mode, duration_minutes, distance_km, estimated_cost_minor, carrier, booking_ref, notes, created_by, created_at, updated_at';

export const ATOMIC_ROUTE_RPC_MISSING_MESSAGE =
  'Atomic route operations require the migration supabase/migrations/20261207000002_route_atomic_rpcs.sql to be applied in Supabase. No changes were saved so your itinerary remains consistent.';

function mapRouteServiceError(err: SupabaseErrorLike | null | undefined, fallback: string): Error {
  const code = err?.code;
  const message = err?.message ?? '';
  const lower = message.toLowerCase();

  if (code === '42501') {
    return new Error(message || 'Only trip owners or admins can modify the trip route.');
  }
  if (code === '23505') {
    if (lower.includes('trip_legs_unique_from_stop_uq') || lower.includes('trip_legs_unique_to_stop_uq')) {
      return new Error('A transport leg for one of these stops already exists.');
    }
    if (lower.includes('trip_stops_trip_order_uq')) {
      return new Error('Another stop already uses this sequence position. Refresh and try again.');
    }
    return new Error(message || 'Duplicate route item detected.');
  }
  if (code === '23503') {
    return new Error('One of the referenced stops no longer exists on this trip.');
  }
  if (code === '23514' || code === '22023') {
    return new Error(message || 'Route values violate itinerary constraints.');
  }
  if (code === 'P0002') {
    return new Error(message || 'The selected stop or transport leg no longer exists.');
  }

  return new Error(message || fallback);
}

function parseNullableNonNegativeNumber(value: number | string | null | undefined): number | null {
  if (value === null || value === undefined || value === '') {
    return null;
  }
  const numeric = typeof value === 'number' ? value : Number(value);
  if (!Number.isFinite(numeric) || numeric < 0) {
    return null;
  }
  return numeric;
}

function mapDbTripStop(row: DbTripStopRow): TripStop {
  return {
    id: row.id,
    tripId: row.trip_id,
    stopOrder: toSafeIntegerMinor(row.stop_order),
    name: row.name,
    location: row.location,
    arrivalDate: row.arrival_date,
    departureDate: row.departure_date,
    notes: row.notes,
    createdBy: row.created_by,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

function mapDbTripLeg(row: DbTripLegRow): TripLeg {
  const rawDuration = parseNullableNonNegativeNumber(row.duration_minutes);
  return {
    id: row.id,
    tripId: row.trip_id,
    fromStopId: row.from_stop_id,
    toStopId: row.to_stop_id,
    transportMode: row.transport_mode,
    durationMinutes: rawDuration === null ? null : Math.trunc(rawDuration),
    distanceKm: parseNullableNonNegativeNumber(row.distance_km),
    estimatedCostMinor: toSafeIntegerMinor(row.estimated_cost_minor),
    carrier: row.carrier,
    bookingRef: row.booking_ref,
    notes: row.notes,
    createdBy: row.created_by,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

function validateStopFields(input: {
  name: string;
  arrivalDate: string;
  departureDate: string;
}): { name: string; arrivalDate: string; departureDate: string } {
  const name = input.name.trim();
  if (!name) {
    throw new Error('Stop name is required.');
  }
  if (!isValidIsoDate(input.arrivalDate) || !isValidIsoDate(input.departureDate)) {
    throw new Error('Valid arrival and departure dates (YYYY-MM-DD) are required.');
  }
  if (input.departureDate < input.arrivalDate) {
    throw new Error('Departure date must be on or after the arrival date.');
  }
  return {
    name,
    arrivalDate: input.arrivalDate,
    departureDate: input.departureDate,
  };
}

export async function fetchTripRoute(
  tripId: string,
  client?: SupabaseClientLike,
): Promise<{
  stops: TripStop[];
  legs: TripLeg[];
}> {
  const supabase = getSupabaseClientOrThrow(client);
  const [stopsRes, legsRes] = await Promise.all([
    supabase
      .from('trip_stops')
      .select(TRIP_STOP_SELECT_COLUMNS)
      .eq('trip_id', tripId)
      .order('stop_order', { ascending: true })
      .order('created_at', { ascending: true }),
    supabase
      .from('trip_legs')
      .select(TRIP_LEG_SELECT_COLUMNS)
      .eq('trip_id', tripId)
      .order('created_at', { ascending: true }),
  ]);

  if (stopsRes.error) {
    throw mapRouteServiceError(stopsRes.error, 'Unable to load route stops.');
  }
  if (legsRes.error) {
    throw mapRouteServiceError(legsRes.error, 'Unable to load route transport legs.');
  }

  const stopRows = (stopsRes.data ?? []) as DbTripStopRow[];
  const legRows = (legsRes.data ?? []) as DbTripLegRow[];

  return {
    stops: stopRows.map(mapDbTripStop),
    legs: legRows.map(mapDbTripLeg),
  };
}

export async function createTripStop(
  tripId: string,
  userId: string,
  input: CreateTripStopInput,
  existingStops: TripStop[],
  client?: SupabaseClientLike,
): Promise<string> {
  const validated = validateStopFields(input);
  const location = input.location.trim();
  const notes = input.notes;
  const maxAllowedPosition = existingStops.length + 1;
  const targetPosition = input.position ?? maxAllowedPosition;

  if (!Number.isInteger(targetPosition) || targetPosition < 1 || targetPosition > maxAllowedPosition) {
    throw new Error(`Stop sequence position must be between 1 and ${maxAllowedPosition}.`);
  }

  const supabase = getSupabaseClientOrThrow(client);
  const { data: rpcData, error: rpcError } = await supabase.rpc('insert_trip_stop_at_position', {
    p_trip_id: tripId,
    p_name: validated.name,
    p_location: location,
    p_arrival_date: validated.arrivalDate,
    p_departure_date: validated.departureDate,
    p_notes: notes,
    p_position: targetPosition,
  });

  if (!rpcError) {
    if (typeof rpcData !== 'string' || !rpcData) {
      throw new Error('Stop was added, but no stop ID was returned.');
    }
    return rpcData;
  }

  if (!isMissingRpcError(rpcError, 'insert_trip_stop_at_position')) {
    throw mapRouteServiceError(rpcError, 'Unable to add route stop.');
  }

  // Fallback for appending at the end uses a single atomic INSERT statement.
  // Inserting between existing stops requires the atomic RPC so legs and sequence shift together.
  if (targetPosition < maxAllowedPosition) {
    throw new Error(ATOMIC_ROUTE_RPC_MISSING_MESSAGE);
  }

  const nextStopOrder =
    existingStops.reduce((maxOrder, stop) => Math.max(maxOrder, stop.stopOrder), 0) + 1;

  const { data, error } = await supabase
    .from('trip_stops')
    .insert({
      trip_id: tripId,
      stop_order: nextStopOrder,
      name: validated.name,
      location,
      arrival_date: validated.arrivalDate,
      departure_date: validated.departureDate,
      notes,
      created_by: userId,
    })
    .select('id')
    .single();

  if (error) {
    throw mapRouteServiceError(error, 'Unable to add route stop.');
  }

  const inserted = data as { id: string } | null;
  if (!inserted?.id) {
    throw new Error('Stop was added, but no stop ID was returned.');
  }

  return inserted.id;
}

export async function updateTripStop(
  tripId: string,
  stopId: string,
  input: UpdateTripStopInput,
  existingStops: TripStop[],
  client?: SupabaseClientLike,
): Promise<void> {
  const validated = validateStopFields(input);
  const location = input.location.trim();
  const notes = input.notes;

  const sortedStops = sortTripStops(existingStops);
  const currentOneBasedIndex = sortedStops.findIndex((stop) => stop.id === stopId) + 1;
  const targetOrder = input.targetOrder;

  if (targetOrder !== undefined) {
    if (!Number.isInteger(targetOrder) || targetOrder < 1 || targetOrder > sortedStops.length) {
      throw new Error(`Target sequence position must be between 1 and ${sortedStops.length}.`);
    }
  }

  const supabase = getSupabaseClientOrThrow(client);
  const needsReorder = targetOrder !== undefined && targetOrder !== currentOneBasedIndex;

  const { data: rpcData, error: rpcError } = await supabase.rpc('update_trip_stop_with_order', {
    p_trip_id: tripId,
    p_stop_id: stopId,
    p_name: validated.name,
    p_location: location,
    p_arrival_date: validated.arrivalDate,
    p_departure_date: validated.departureDate,
    p_notes: notes,
    p_target_order: needsReorder ? targetOrder : null,
  });

  if (!rpcError) {
    if (typeof rpcData !== 'string' || !rpcData) {
      throw new Error('Stop update completed, but no stop ID was returned.');
    }
    return;
  }

  if (!isMissingRpcError(rpcError, 'update_trip_stop_with_order')) {
    throw mapRouteServiceError(
      rpcError,
      needsReorder ? 'Unable to update and reorder route stop.' : 'Unable to update route stop.',
    );
  }

  if (needsReorder) {
    throw new Error(ATOMIC_ROUTE_RPC_MISSING_MESSAGE);
  }

  // Fallback for non-reorder edits uses a single-row UPDATE when 000002 is not yet deployed.
  const { data, error } = await supabase
    .from('trip_stops')
    .update({
      name: validated.name,
      location,
      arrival_date: validated.arrivalDate,
      departure_date: validated.departureDate,
      notes,
    })
    .eq('trip_id', tripId)
    .eq('id', stopId)
    .select('id')
    .maybeSingle();

  if (error) {
    throw mapRouteServiceError(error, 'Unable to update route stop.');
  }

  if (!data) {
    throw new Error('Could not update stop. You may lack permission or the stop was deleted.');
  }
}

export async function deleteTripStop(
  tripId: string,
  stopId: string,
  client?: SupabaseClientLike,
): Promise<{ reindexed: boolean }> {
  const supabase = getSupabaseClientOrThrow(client);
  const { error: rpcError } = await supabase.rpc('delete_trip_stop_and_reindex', {
    p_trip_id: tripId,
    p_stop_id: stopId,
  });

  if (!rpcError) {
    return { reindexed: true };
  }

  if (!isMissingRpcError(rpcError, 'delete_trip_stop_and_reindex')) {
    throw mapRouteServiceError(rpcError, 'Unable to delete route stop.');
  }

  // Fallback uses a single atomic DELETE statement; DB FKs cascade trip_legs
  // and preserve member attendance bounds automatically without reindexing sequence numbers.
  const { data, error } = await supabase
    .from('trip_stops')
    .delete()
    .eq('trip_id', tripId)
    .eq('id', stopId)
    .select('id')
    .maybeSingle();

  if (error) {
    throw mapRouteServiceError(error, 'Unable to delete route stop.');
  }

  if (!data) {
    throw new Error('Could not delete stop. You may lack permission or it was already removed.');
  }

  return { reindexed: false };
}

export async function reorderTripStops(
  tripId: string,
  orderedStopIds: string[],
  client?: SupabaseClientLike,
): Promise<void> {
  if (orderedStopIds.length === 0) {
    throw new Error('No stops to reorder.');
  }

  const supabase = getSupabaseClientOrThrow(client);
  const { error } = await supabase.rpc('reorder_trip_stops', {
    p_trip_id: tripId,
    p_ordered_stop_ids: orderedStopIds,
  });

  if (error) {
    if (isMissingRpcError(error, 'reorder_trip_stops')) {
      throw new Error(ATOMIC_ROUTE_RPC_MISSING_MESSAGE);
    }
    throw mapRouteServiceError(error, 'Unable to reorder route stops.');
  }
}

export async function upsertTripLeg(
  tripId: string,
  input: UpsertTripLegInput,
  existingLegId: string | null,
  stops: TripStop[],
  client?: SupabaseClientLike,
): Promise<string> {
  if (!isValidTransportMode(input.transportMode)) {
    throw new Error('Select a valid transport mode.');
  }

  const orderedStops = sortTripStops(stops);
  const fromIdx = orderedStops.findIndex((stop) => stop.id === input.fromStopId);
  const toIdx = orderedStops.findIndex((stop) => stop.id === input.toStopId);

  if (fromIdx === -1 || toIdx === -1 || toIdx !== fromIdx + 1) {
    throw new Error('Transport legs must connect two consecutive stops in your route.');
  }

  if (
    input.durationMinutes !== null &&
    (!Number.isSafeInteger(input.durationMinutes) || input.durationMinutes < 0)
  ) {
    throw new Error('Duration must be a non-negative number of minutes.');
  }

  if (
    input.distanceKm !== null &&
    (!Number.isFinite(input.distanceKm) || input.distanceKm < 0 || input.distanceKm > 999999.99)
  ) {
    throw new Error('Distance must be between 0 and 999,999.99 km.');
  }

  if (!Number.isSafeInteger(input.estimatedCostMinor) || input.estimatedCostMinor < 0) {
    throw new Error('Estimated cost must be a valid non-negative amount.');
  }

  const carrier = input.carrier?.trim() || null;
  const bookingRef = input.bookingRef?.trim() || null;
  const notes = input.notes.trim();

  const supabase = getSupabaseClientOrThrow(client);
  const { data, error } = await supabase.rpc('upsert_trip_leg', {
    p_trip_id: tripId,
    p_from_stop_id: input.fromStopId,
    p_to_stop_id: input.toStopId,
    p_transport_mode: input.transportMode,
    p_duration_minutes: input.durationMinutes,
    p_distance_km: input.distanceKm,
    p_estimated_cost_minor: input.estimatedCostMinor,
    p_carrier: carrier,
    p_booking_ref: bookingRef,
    p_notes: notes,
    p_leg_id: existingLegId,
  });

  if (error) {
    if (isMissingRpcError(error, 'upsert_trip_leg')) {
      throw new Error(ATOMIC_ROUTE_RPC_MISSING_MESSAGE);
    }
    throw mapRouteServiceError(
      error,
      existingLegId ? 'Unable to update transport leg.' : 'Unable to add transport leg.',
    );
  }

  if (typeof data !== 'string' || !data) {
    throw new Error('Transport leg was saved, but no leg ID was returned.');
  }

  return data;
}

export async function deleteTripLeg(
  tripId: string,
  legId: string,
  client?: SupabaseClientLike,
): Promise<void> {
  const supabase = getSupabaseClientOrThrow(client);
  const { data, error } = await supabase
    .from('trip_legs')
    .delete()
    .eq('trip_id', tripId)
    .eq('id', legId)
    .select('id')
    .maybeSingle();

  if (error) {
    throw mapRouteServiceError(error, 'Unable to remove transport leg.');
  }

  if (!data) {
    throw new Error(
      'Could not remove transport leg. You may lack permission or it was already removed.',
    );
  }
}
