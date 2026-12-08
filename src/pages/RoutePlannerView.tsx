import React, { useEffect, useState } from 'react';
import {
  AlertCircle,
  ArrowDown,
  ArrowRight,
  ArrowUp,
  Bike,
  Bus,
  Calendar,
  Car,
  CheckCircle2,
  Clock,
  Footprints,
  Map as MapIcon,
  MapPin,
  Pencil,
  Plane,
  Plus,
  ShieldCheck,
  Ship,
  Ticket,
  Train,
  Trash2,
  Users,
  X,
} from 'lucide-react';
import { Button } from '../components/ui/Button';
import { Card, CardContent } from '../components/ui/Card';
import { Badge } from '../components/ui/Badge';
import { DestinationImage } from '../components/ui/DestinationImage';
import { EmptyState } from '../components/ui/EmptyState';
import { ErrorState } from '../components/ui/ErrorState';
import { LoadingState } from '../components/ui/LoadingState';
import { AddStopModal } from '../components/modals/AddStopModal';
import { RouteLegModal } from '../components/modals/RouteLegModal';
import { ConfirmActionModal } from '../components/modals/ConfirmActionModal';
import { formatMinorUnits } from '../lib/currency';
import { canManageRoute } from '../lib/memberRules';
import {
  buildReorderedStopIds,
  checkMemberStopInversionOnReorder,
  computeAffectedLegsOnReorder,
  formatDistanceKm,
  formatDurationMinutes,
  getStopStayNights,
  sortTripStops,
  sumEstimatedLegCostsMinorBigInt,
  TRANSPORT_MODE_LABELS,
} from '../lib/routeFormatting';
import type {
  CreateTripStopInput,
  NavigationPage,
  TransportMode,
  Trip,
  TripLeg,
  TripStop,
  UpdateTripStopInput,
  UpsertTripLegInput,
} from '../types/trip';

export interface RoutePlannerViewProps {
  trip: Trip | null;
  stops: TripStop[];
  legs: TripLeg[];
  isTripLoading: boolean;
  tripError: string | null;
  isRouteLoading: boolean;
  routeError: string | null;
  isRouteMutating: boolean;
  acceptingTripId: string | null;
  onRetryTrip: () => void;
  onRetryRoute: () => void;
  onOpenCreateTrip: () => void;
  onNavigate: (page: NavigationPage) => void;
  onAcceptInvite: (tripId: string) => Promise<void>;
  onAddStop: (input: CreateTripStopInput) => Promise<string>;
  onEditStop: (stopId: string, input: UpdateTripStopInput) => Promise<void>;
  onDeleteStop: (stopId: string) => Promise<{ reindexed: boolean }>;
  onReorderStops: (orderedStopIds: string[]) => Promise<void>;
  onSaveLeg: (input: UpsertTripLegInput, existingLegId?: string | null) => Promise<string>;
  onDeleteLeg: (legId: string) => Promise<void>;
}

const MODE_ICON_MAP: Record<TransportMode, React.ReactNode> = {
  flight: <Plane className="w-4 h-4" />,
  train: <Train className="w-4 h-4" />,
  car: <Car className="w-4 h-4" />,
  bus: <Bus className="w-4 h-4" />,
  bike: <Bike className="w-4 h-4" />,
  ferry: <Ship className="w-4 h-4" />,
  walking: <Footprints className="w-4 h-4" />,
};

export const RoutePlannerView: React.FC<RoutePlannerViewProps> = ({
  trip,
  stops,
  legs,
  isTripLoading,
  tripError,
  isRouteLoading,
  routeError,
  isRouteMutating,
  acceptingTripId,
  onRetryTrip,
  onRetryRoute,
  onOpenCreateTrip,
  onNavigate,
  onAcceptInvite,
  onAddStop,
  onEditStop,
  onDeleteStop,
  onReorderStops,
  onSaveLeg,
  onDeleteLeg,
}) => {
  const [isStopModalOpen, setIsStopModalOpen] = useState(false);
  const [editingStop, setEditingStop] = useState<TripStop | null>(null);
  const [insertStopPosition, setInsertStopPosition] = useState<number | null>(null);
  const [legModalContext, setLegModalContext] = useState<{
    fromStop: TripStop;
    toStop: TripStop;
    fromStopNumber: number;
    toStopNumber: number;
    existingLeg: TripLeg | null;
  } | null>(null);
  const [deleteStopTarget, setDeleteStopTarget] = useState<TripStop | null>(null);
  const [deleteLegTarget, setDeleteLegTarget] = useState<TripLeg | null>(null);
  const [pendingReorder, setPendingReorder] = useState<{
    orderedIds: string[];
    removedLegs: TripLeg[];
    movedLabel: string;
  } | null>(null);
  const [confirmError, setConfirmError] = useState<string | null>(null);
  const [actionSuccess, setActionSuccess] = useState<string | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);

  useEffect(() => {
    setIsStopModalOpen(false);
    setEditingStop(null);
    setInsertStopPosition(null);
    setLegModalContext(null);
    setDeleteStopTarget(null);
    setDeleteLegTarget(null);
    setPendingReorder(null);
    setConfirmError(null);
    setActionSuccess(null);
    setActionError(null);
  }, [trip?.id]);

  if (isTripLoading && !trip) {
    return (
      <div className="space-y-6 pb-16 lg:pb-8">
        <LoadingState count={3} type="route" />
      </div>
    );
  }

  if (tripError && !trip) {
    return (
      <ErrorState
        title="Unable to load route planner"
        message={tripError}
        onRetry={onRetryTrip}
      />
    );
  }

  if (!trip) {
    return (
      <EmptyState
        title="No trip selected"
        description="Create a trip first to build your multi-stop route and transport segments."
        actionLabel="Create New Trip"
        onAction={onOpenCreateTrip}
      />
    );
  }

  const isInvited = trip.currentUserMembershipStatus === 'invited';
  const isAcceptingThisTrip = acceptingTripId === trip.id;
  const userCanEditRoute = canManageRoute(
    trip.currentUserRole,
    trip.currentUserMembershipStatus,
  );

  if (isInvited) {
    return (
      <div className="space-y-6 pb-16 lg:pb-8">
        <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
          <div>
            <span className="inline-flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wider text-brand">
              Itinerary Builder
            </span>
            <h2 className="font-display text-3xl sm:text-4xl text-ink tracking-tight mt-0.5">
              Multi-Stop Route Planner
            </h2>
            <p className="text-xs sm:text-sm text-ink-muted mt-1">
              Itinerary stops and transport legs for {trip.title}.
            </p>
          </div>
          <Button
            variant="outline"
            size="sm"
            onClick={() => onNavigate('trip-overview')}
            rightIcon={<ArrowRight className="w-4 h-4" />}
          >
            Back to Trip Overview
          </Button>
        </div>

        <Card className="border border-warning-border bg-warning-bg/50">
          <CardContent padding="lg" className="text-center max-w-lg mx-auto space-y-4">
            <div className="w-12 h-12 rounded-2xl bg-warning-bg border border-warning-border text-warning flex items-center justify-center mx-auto">
              <MapIcon className="w-6 h-6" />
            </div>
            <div className="space-y-1.5">
              <Badge variant="orange" size="sm">
                Pending Invitation
              </Badge>
              <h3 className="text-lg font-extrabold text-ink">
                Accept your invite to view the trip route
              </h3>
              <p className="text-xs sm:text-sm text-ink-secondary">
                Multi-stop itinerary details and transport legs are protected until you accept your
                invitation to join {trip.title}.
              </p>
            </div>
            {actionError && (
              <div
                role="alert"
                className="p-3 rounded-xl bg-negative-bg border border-negative-border text-xs text-negative font-medium text-left"
              >
                {actionError}
              </div>
            )}
            <Button
              type="button"
              variant="accent"
              size="md"
              isLoading={isAcceptingThisTrip}
              leftIcon={<ShieldCheck className="w-4 h-4" />}
              onClick={() => {
                setActionError(null);
                void onAcceptInvite(trip.id).catch((err) => {
                  setActionError(
                    err instanceof Error ? err.message : 'Unable to accept trip invitation.',
                  );
                });
              }}
            >
              Accept Invitation
            </Button>
          </CardContent>
        </Card>
      </div>
    );
  }

  const orderedStops = sortTripStops(stops);
  const stopNameById = new Map<string, string>(
    orderedStops.map((stop) => [stop.id, stop.name]),
  );

  const consecutiveLegByPair = new Map<string, TripLeg>();
  const consecutiveLegIds = new Set<string>();
  for (let i = 0; i < orderedStops.length - 1; i += 1) {
    const fromStop = orderedStops[i];
    const toStop = orderedStops[i + 1];
    const match = legs.find(
      (leg) => leg.fromStopId === fromStop.id && leg.toStopId === toStop.id,
    );
    if (match) {
      consecutiveLegByPair.set(`${fromStop.id}:${toStop.id}`, match);
      consecutiveLegIds.add(match.id);
    }
  }

  const consecutiveLegs = legs.filter((leg) => consecutiveLegIds.has(leg.id));
  const nonConsecutiveLegs = legs.filter((leg) => !consecutiveLegIds.has(leg.id));
  const expectedLegsCount = Math.max(0, orderedStops.length - 1);
  const legCompletionPercent =
    expectedLegsCount > 0 ? Math.round((consecutiveLegIds.size / expectedLegsCount) * 100) : 0;
  const totalDurationMinutes = consecutiveLegs.reduce(
    (sum, leg) => sum + (leg.durationMinutes ?? 0),
    0,
  );
  const hasAnyDuration = consecutiveLegs.some((leg) => leg.durationMinutes !== null);
  const totalDistanceKm = consecutiveLegs.reduce(
    (sum, leg) => sum + (leg.distanceKm ?? 0),
    0,
  );
  const hasAnyDistance = consecutiveLegs.some((leg) => leg.distanceKm !== null);
  const totalEstimatedCostMinor = sumEstimatedLegCostsMinorBigInt(consecutiveLegs);
  const formattedEstimatedCost = formatMinorUnits(totalEstimatedCostMinor, trip.currency);

  const openAddStopModal = () => {
    setEditingStop(null);
    setInsertStopPosition(null);
    setIsStopModalOpen(true);
  };

  const openAddStopBetweenModal = (position: number) => {
    setEditingStop(null);
    setInsertStopPosition(position);
    setIsStopModalOpen(true);
  };

  const openEditStopModal = (stop: TripStop) => {
    setEditingStop(stop);
    setInsertStopPosition(null);
    setIsStopModalOpen(true);
  };

  const handleCreateStopSubmit = async (input: CreateTripStopInput) => {
    setActionError(null);
    setActionSuccess(null);
    await onAddStop(input);
    setActionSuccess(`Added stop "${input.name}" to the itinerary.`);
  };

  const handleUpdateStopSubmit = async (stopId: string, input: UpdateTripStopInput) => {
    setActionError(null);
    setActionSuccess(null);
    await onEditStop(stopId, input);
    setActionSuccess(`Saved updates to stop "${input.name}".`);
  };

  const handleSaveLegSubmit = async (
    input: UpsertTripLegInput,
    existingLegId: string | null,
  ) => {
    setActionError(null);
    setActionSuccess(null);
    await onSaveLeg(input, existingLegId);
    const fromName = stopNameById.get(input.fromStopId) || 'origin';
    const toName = stopNameById.get(input.toStopId) || 'destination';
    setActionSuccess(
      `${existingLegId ? 'Updated' : 'Added'} ${TRANSPORT_MODE_LABELS[input.transportMode]} leg (${fromName} → ${toName}).`,
    );
  };

  const handleRequestMoveStop = async (stop: TripStop, direction: 'up' | 'down') => {
    const currentIndex = orderedStops.findIndex((item) => item.id === stop.id);
    if (currentIndex === -1) return;

    const targetOneBasedPos = direction === 'up' ? currentIndex : currentIndex + 2;
    if (targetOneBasedPos < 1 || targetOneBasedPos > orderedStops.length) return;

    const newOrderIds = buildReorderedStopIds(orderedStops, stop.id, targetOneBasedPos);
    const invertedMembers = checkMemberStopInversionOnReorder(trip.members, newOrderIds);
    if (invertedMembers.length > 0) {
      const names = invertedMembers.map((m) => m.displayName).join(', ');
      setActionError(
        `Cannot move "${stop.name}" because a member leave stop would precede their join stop (${names}). Update member attendance first.`,
      );
      return;
    }

    const { removedLegs } = computeAffectedLegsOnReorder(orderedStops, legs, newOrderIds);
    if (removedLegs.length > 0) {
      setConfirmError(null);
      setPendingReorder({
        orderedIds: newOrderIds,
        removedLegs,
        movedLabel: `Move "${stop.name}" to position #${targetOneBasedPos}`,
      });
      return;
    }

    setActionError(null);
    setActionSuccess(null);
    try {
      await onReorderStops(newOrderIds);
      setActionSuccess(`Moved "${stop.name}" to Stop #${targetOneBasedPos}.`);
    } catch (err) {
      setActionError(err instanceof Error ? err.message : 'Unable to reorder stops.');
    }
  };

  const handleConfirmPendingReorder = async () => {
    if (!pendingReorder) return;
    setConfirmError(null);
    setActionError(null);
    setActionSuccess(null);

    try {
      await onReorderStops(pendingReorder.orderedIds);
      setActionSuccess(`${pendingReorder.movedLabel} completed and route legs reconciled.`);
      setPendingReorder(null);
    } catch (err) {
      setConfirmError(err instanceof Error ? err.message : 'Unable to reorder stops.');
    }
  };

  const handleConfirmDeleteStop = async () => {
    if (!deleteStopTarget) return;
    setConfirmError(null);
    setActionError(null);
    setActionSuccess(null);

    try {
      const result = await onDeleteStop(deleteStopTarget.id);
      setActionSuccess(
        result.reindexed
          ? `Removed stop "${deleteStopTarget.name}" and compacted the remaining route sequence.`
          : `Removed stop "${deleteStopTarget.name}" from the itinerary.`,
      );
      setDeleteStopTarget(null);
    } catch (err) {
      setConfirmError(err instanceof Error ? err.message : 'Unable to delete route stop.');
    }
  };

  const handleConfirmDeleteLeg = async () => {
    if (!deleteLegTarget) return;
    setConfirmError(null);
    setActionError(null);
    setActionSuccess(null);

    try {
      await onDeleteLeg(deleteLegTarget.id);
      setActionSuccess('Removed transport leg from the itinerary.');
      setDeleteLegTarget(null);
    } catch (err) {
      setConfirmError(err instanceof Error ? err.message : 'Unable to remove transport leg.');
    }
  };

  const affectedMembersForDeleteStop = deleteStopTarget
    ? trip.members.filter(
        (m) =>
          m.membershipStatus !== 'removed' &&
          (m.joinStopId === deleteStopTarget.id || m.leaveStopId === deleteStopTarget.id),
      )
    : [];

  const affectedLegsForDeleteStop = deleteStopTarget
    ? legs.filter(
        (l) => l.fromStopId === deleteStopTarget.id || l.toStopId === deleteStopTarget.id,
      )
    : [];

  return (
    <div className="space-y-6 pb-16 lg:pb-8">
      {/* Page Header */}
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-2 mb-1">
            <Badge variant="azure" size="sm">
              {trip.emoji} {trip.title}
            </Badge>
            <span className="text-xs font-mono text-ink-muted tabular-nums">
              {trip.startDate} → {trip.endDate}
            </span>
          </div>
          <h2 className="font-display text-3xl sm:text-4xl text-ink tracking-tight">
            Multi-Stop Route Planner
          </h2>
          <p className="text-xs sm:text-sm text-ink-muted mt-1">
            Organize chronological stops, transport legs, transit durations, and booking notes.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={() => onNavigate('trip-overview')}
            rightIcon={<ArrowRight className="w-4 h-4" />}
          >
            Members & Overview
          </Button>
          {userCanEditRoute && (
            <Button
              type="button"
              variant="accent"
              size="md"
              disabled={isRouteMutating || isRouteLoading}
              leftIcon={<Plus className="w-4 h-4" />}
              onClick={openAddStopModal}
            >
              Add Stop
            </Button>
          )}
        </div>
      </div>

      {/* Role Read-Only Banner for Regular Members */}
      {!userCanEditRoute && (
        <div className="p-3.5 rounded-2xl bg-subtle border border-border-main text-xs text-ink-secondary flex items-center justify-between gap-3">
          <span>
            Viewing route itinerary as{' '}
            <strong className="text-ink capitalize">{trip.currentUserRole ?? 'member'}</strong>.
            Trip owners and admins manage stop ordering and transport legs.
          </span>
        </div>
      )}

      {/* Feedback Alerts */}
      {actionSuccess && (
        <div
          role="status"
          className="p-3.5 rounded-2xl bg-positive-bg border border-positive-border text-xs text-positive font-medium flex items-center justify-between gap-3"
        >
          <div className="flex items-center gap-2">
            <CheckCircle2 className="w-4 h-4 text-positive shrink-0" />
            <span>{actionSuccess}</span>
          </div>
          <button
            type="button"
            onClick={() => setActionSuccess(null)}
            aria-label="Dismiss route status message"
            className="p-1 rounded-lg hover:bg-positive/15"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

      {actionError && (
        <div
          role="alert"
          className="p-3.5 rounded-2xl bg-negative-bg border border-negative-border text-xs text-negative font-medium flex items-center justify-between gap-3"
        >
          <div className="flex items-center gap-2">
            <AlertCircle className="w-4 h-4 text-negative shrink-0" />
            <span>{actionError}</span>
          </div>
          <button
            type="button"
            onClick={() => setActionError(null)}
            aria-label="Dismiss route error message"
            className="p-1 rounded-lg hover:bg-negative/15"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

      {routeError && orderedStops.length > 0 && (
        <div
          role="alert"
          className="p-3.5 rounded-2xl bg-negative-bg border border-negative-border text-xs text-negative font-medium flex items-center justify-between gap-3"
        >
          <div className="flex items-center gap-2">
            <AlertCircle className="w-4 h-4 text-negative shrink-0" />
            <span>Could not refresh itinerary: {routeError}</span>
          </div>
          <Button type="button" variant="outline" size="sm" onClick={onRetryRoute}>
            Retry
          </Button>
        </div>
      )}

      {/* KPI Metrics Row */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <Card padding="md" className="border border-border-main">
          <div className="flex items-center justify-between gap-2">
            <span className="text-[11px] font-bold uppercase tracking-wider text-ink-muted">
              Route Stops
            </span>
            <span className="w-7 h-7 rounded-lg bg-info-bg border border-info-border text-brand flex items-center justify-center shrink-0">
              <MapPin className="w-3.5 h-3.5" />
            </span>
          </div>
          <p className="text-2xl font-extrabold text-ink mt-1.5 tabular-nums">
            {orderedStops.length}
          </p>
          <span className="text-xs text-ink-muted truncate block">
            {orderedStops.length === 0
              ? 'No stops added'
              : orderedStops.length === 1
              ? orderedStops[0].name
              : `${orderedStops[0].name} → ${orderedStops[orderedStops.length - 1].name}`}
          </span>
        </Card>

        <Card padding="md" className="border border-border-main">
          <div className="flex items-center justify-between gap-2">
            <span className="text-[11px] font-bold uppercase tracking-wider text-ink-muted">
              Connected Legs
            </span>
            <span className="w-7 h-7 rounded-lg bg-brand-soft border border-border-main text-ink flex items-center justify-center shrink-0">
              <MapIcon className="w-3.5 h-3.5" />
            </span>
          </div>
          <p className="text-2xl font-extrabold text-ink mt-1.5 tabular-nums">
            {consecutiveLegIds.size}
            <span className="text-sm font-semibold text-ink-muted"> / {expectedLegsCount}</span>
          </p>
          {expectedLegsCount > 0 && (
            <div className="w-full h-1.5 rounded-full bg-brand-soft overflow-hidden mt-2 mb-1">
              <div
                className="h-full rounded-full bg-brand transition-all"
                style={{ width: `${legCompletionPercent}%` }}
              />
            </div>
          )}
          <span className="text-xs text-ink-muted block">
            {expectedLegsCount === 0
              ? 'Add 2+ stops for transit legs'
              : consecutiveLegIds.size === expectedLegsCount
              ? 'All stop transitions linked'
              : `${expectedLegsCount - consecutiveLegIds.size} link(s) pending`}
          </span>
        </Card>

        <Card padding="md" className="border border-border-main">
          <div className="flex items-center justify-between gap-2">
            <span className="text-[11px] font-bold uppercase tracking-wider text-ink-muted">
              Transit Time & Distance
            </span>
            <span className="w-7 h-7 rounded-lg bg-warning-bg border border-warning-border text-warning flex items-center justify-center shrink-0">
              <Clock className="w-3.5 h-3.5" />
            </span>
          </div>
          <p className="text-2xl font-extrabold text-ink mt-1.5 tabular-nums">
            {hasAnyDuration ? formatDurationMinutes(totalDurationMinutes) : '—'}
          </p>
          <span className="text-xs text-ink-muted">
            {hasAnyDistance
              ? formatDistanceKm(Number(totalDistanceKm.toFixed(2)))
              : 'No distance logged'}
          </span>
        </Card>

        <Card padding="md" className="border border-border-main">
          <div className="flex items-center justify-between gap-2">
            <span className="text-[11px] font-bold uppercase tracking-wider text-ink-muted">
              Est. Transit Cost
            </span>
            <span className="w-7 h-7 rounded-lg bg-positive-bg border border-positive-border text-positive flex items-center justify-center shrink-0">
              <Ticket className="w-3.5 h-3.5" />
            </span>
          </div>
          <p
            title={formattedEstimatedCost}
            className="text-xl sm:text-2xl font-extrabold text-ink mt-1.5 font-mono tabular-nums break-words"
          >
            {formattedEstimatedCost}
          </p>
          <span className="text-xs text-ink-muted">
            Planned across {consecutiveLegs.length} leg(s)
          </span>
        </Card>
      </div>

      {/* Main Content */}
      {isRouteLoading && orderedStops.length === 0 ? (
        <LoadingState count={3} type="route" />
      ) : routeError && orderedStops.length === 0 ? (
        <ErrorState
          title="Unable to load route stops"
          message={routeError}
          onRetry={onRetryRoute}
        />
      ) : orderedStops.length === 0 ? (
        <EmptyState
          title="Your route itinerary is empty"
          description={
            userCanEditRoute
              ? `Add your first destination stop for ${trip.title}, then connect stops with trains, flights, or road segments.`
              : `No route stops have been added for ${trip.title} yet.`
          }
          actionLabel={userCanEditRoute ? 'Add First Stop' : undefined}
          onAction={userCanEditRoute ? openAddStopModal : undefined}
        />
      ) : (
        <div className="space-y-4">
          {orderedStops.map((stop, idx) => {
            const isFirst = idx === 0;
            const isLast = idx === orderedStops.length - 1;
            const isSingle = orderedStops.length === 1;
            const stayNights = getStopStayNights(stop.arrivalDate, stop.departureDate);
            const nextStop = !isLast ? orderedStops[idx + 1] : null;
            const consecutiveLeg = nextStop
              ? consecutiveLegByPair.get(`${stop.id}:${nextStop.id}`)
              : undefined;

            const joiningMembers = trip.members.filter(
              (m) => m.membershipStatus !== 'removed' && m.joinStopId === stop.id,
            );
            const leavingMembers = trip.members.filter(
              (m) => m.membershipStatus !== 'removed' && m.leaveStopId === stop.id,
            );

            return (
              <div key={stop.id} className="space-y-3">
                {/* Stop Card */}
                <Card className="border border-border-main overflow-hidden">
                  <div className="p-4 sm:p-6 flex flex-col gap-4">
                    <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-4">
                      <div className="flex items-start gap-3.5 min-w-0">
                        {/* Destination Location Thumbnail + Sequence Marker */}
                        <div className="relative w-14 h-14 sm:w-16 sm:h-16 rounded-2xl overflow-hidden border border-border-main shrink-0 bg-subtle shadow-2xs">
                          <DestinationImage
                            destination={stop.location || stop.name}
                            location={stop.location}
                            title={stop.name}
                            coverImageUrl={trip.coverImageUrl}
                            fallbackEmoji={trip.emoji}
                          />
                          <div
                            className={`absolute top-1 left-1 w-6 h-6 rounded-lg flex items-center justify-center font-extrabold text-xs shadow-sm ${
                              isFirst
                                ? 'bg-brand text-brand-fg'
                                : isLast
                                ? 'bg-accent text-accent-fg'
                                : 'bg-black/65 text-white'
                            }`}
                          >
                            {idx + 1}
                          </div>
                        </div>

                        <div className="min-w-0 space-y-1.5">
                          <div className="flex flex-wrap items-center gap-2">
                            <h3 className="text-base sm:text-lg font-extrabold text-ink break-words">
                              {stop.name}
                            </h3>
                            {isSingle ? (
                              <Badge variant="navy" size="sm">
                                Start & Final Stop
                              </Badge>
                            ) : isFirst ? (
                              <Badge variant="navy" size="sm">
                                First Stop
                              </Badge>
                            ) : isLast ? (
                              <Badge variant="orange" size="sm">
                                Final Stop
                              </Badge>
                            ) : (
                              <Badge variant="azure" size="sm">
                                Stop #{idx + 1}
                              </Badge>
                            )}
                          </div>

                          <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-ink-secondary">
                            {stop.location && (
                              <span className="flex items-center gap-1">
                                <MapPin className="w-3.5 h-3.5 text-brand shrink-0" />
                                <span>{stop.location}</span>
                              </span>
                            )}
                            <span className="flex items-center gap-1 font-mono tabular-nums">
                              <Calendar className="w-3.5 h-3.5 text-brand shrink-0" />
                              <span>
                                {stop.arrivalDate} → {stop.departureDate}
                              </span>
                            </span>
                            <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-ink bg-subtle border border-border-main px-2 py-0.5 rounded-md">
                              {stayNights === 0
                                ? 'Same-day visit'
                                : `${stayNights} ${stayNights === 1 ? 'night' : 'nights'}`}
                            </span>
                          </div>
                        </div>
                      </div>

                      {/* Owner / Admin Stop Controls */}
                      {userCanEditRoute && (
                        <div className="flex flex-wrap items-center gap-1.5 shrink-0">
                          <Button
                            type="button"
                            variant="outline"
                            size="sm"
                            disabled={isRouteMutating || isFirst}
                            onClick={() => void handleRequestMoveStop(stop, 'up')}
                            aria-label={`Move ${stop.name} up`}
                            title="Move stop earlier"
                          >
                            <ArrowUp className="w-3.5 h-3.5" />
                          </Button>
                          <Button
                            type="button"
                            variant="outline"
                            size="sm"
                            disabled={isRouteMutating || isLast}
                            onClick={() => void handleRequestMoveStop(stop, 'down')}
                            aria-label={`Move ${stop.name} down`}
                            title="Move stop later"
                          >
                            <ArrowDown className="w-3.5 h-3.5" />
                          </Button>
                          <Button
                            type="button"
                            variant="secondary"
                            size="sm"
                            disabled={isRouteMutating}
                            leftIcon={<Pencil className="w-3.5 h-3.5" />}
                            onClick={() => openEditStopModal(stop)}
                          >
                            Edit
                          </Button>
                          <Button
                            type="button"
                            variant="danger-ghost"
                            size="sm"
                            disabled={isRouteMutating}
                            leftIcon={<Trash2 className="w-3.5 h-3.5" />}
                            onClick={() => {
                              setConfirmError(null);
                              setDeleteStopTarget(stop);
                            }}
                          >
                            Delete
                          </Button>
                        </div>
                      )}
                    </div>

                    {stop.notes && (
                      <div className="p-3.5 rounded-xl bg-subtle/65 border border-border-soft text-xs text-ink-secondary whitespace-pre-line leading-relaxed">
                        {stop.notes}
                      </div>
                    )}

                    {(joiningMembers.length > 0 || leavingMembers.length > 0) && (
                      <div className="flex flex-wrap items-center gap-2 pt-1">
                        {joiningMembers.map((member) => (
                          <span
                            key={`join-${member.id}`}
                            className="inline-flex items-center gap-1 text-[11px] font-medium bg-warning-bg text-warning border border-warning-border px-2.5 py-0.5 rounded-md"
                          >
                            <Users className="w-3 h-3 text-accent" />
                            <span>
                              {member.displayName}
                              {member.membershipStatus === 'invited' ? ' (invited)' : ''} joins here
                            </span>
                          </span>
                        ))}
                        {leavingMembers.map((member) => (
                          <span
                            key={`leave-${member.id}`}
                            className="inline-flex items-center gap-1 text-[11px] font-medium bg-negative-bg text-negative border border-negative-border px-2.5 py-0.5 rounded-md"
                          >
                            <Users className="w-3 h-3 text-negative" />
                            <span>
                              {member.displayName}
                              {member.membershipStatus === 'invited' ? ' (invited)' : ''} departs
                              here
                            </span>
                          </span>
                        ))}
                      </div>
                    )}
                  </div>
                </Card>

                {/* Consecutive Transport Leg Connector */}
                {nextStop && (
                  <div className="relative pl-5 sm:pl-8">
                    <div
                      aria-hidden="true"
                      className="absolute left-5 sm:left-8 top-0 bottom-0 w-0.5 bg-border-strong -translate-x-1/2"
                    />

                    {consecutiveLeg ? (
                      <div className="ml-4 sm:ml-6 bg-subtle/65 border border-border-main rounded-2xl p-4 shadow-[0_2px_10px_-4px_rgba(2,132,199,0.08)] space-y-2.5">
                        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                          <div className="flex flex-wrap items-center gap-2.5 min-w-0">
                            <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-brand text-brand-fg text-xs font-bold">
                              <span className="text-accent">
                                {MODE_ICON_MAP[consecutiveLeg.transportMode]}
                              </span>
                              <span>{TRANSPORT_MODE_LABELS[consecutiveLeg.transportMode]}</span>
                            </span>
                            <span className="text-xs font-bold text-ink truncate">
                              {stop.name} → {nextStop.name}
                            </span>
                          </div>

                          {userCanEditRoute && (
                            <div className="flex items-center gap-1.5 shrink-0">
                              <Button
                                type="button"
                                variant="outline"
                                size="sm"
                                disabled={isRouteMutating}
                                leftIcon={<Pencil className="w-3 h-3" />}
                                onClick={() =>
                                  setLegModalContext({
                                    fromStop: stop,
                                    toStop: nextStop,
                                    fromStopNumber: idx + 1,
                                    toStopNumber: idx + 2,
                                    existingLeg: consecutiveLeg,
                                  })
                                }
                              >
                                Edit Leg
                              </Button>
                              <Button
                                type="button"
                                variant="danger-ghost"
                                size="sm"
                                disabled={isRouteMutating}
                                leftIcon={<Trash2 className="w-3 h-3" />}
                                onClick={() => {
                                  setConfirmError(null);
                                  setDeleteLegTarget(consecutiveLeg);
                                }}
                              >
                                Remove
                              </Button>
                            </div>
                          )}
                        </div>

                        <div className="flex flex-wrap items-center gap-x-4 gap-y-1.5 text-xs text-ink-secondary">
                          {consecutiveLeg.durationMinutes !== null && (
                            <span className="inline-flex items-center gap-1 font-medium">
                              <Clock className="w-3.5 h-3.5 text-brand" />
                              <span>{formatDurationMinutes(consecutiveLeg.durationMinutes)}</span>
                            </span>
                          )}
                          {consecutiveLeg.distanceKm !== null && (
                            <span className="inline-flex items-center gap-1 font-medium">
                              <MapPin className="w-3.5 h-3.5 text-accent" />
                              <span>{formatDistanceKm(consecutiveLeg.distanceKm)}</span>
                            </span>
                          )}
                          <span className="inline-flex items-center gap-1 font-mono font-bold text-positive tabular-nums">
                            <span>
                              Est. {formatMinorUnits(consecutiveLeg.estimatedCostMinor, trip.currency)}
                            </span>
                          </span>
                          {consecutiveLeg.carrier && (
                            <span className="text-ink-secondary">
                              Carrier: <strong className="text-ink">{consecutiveLeg.carrier}</strong>
                            </span>
                          )}
                          {consecutiveLeg.bookingRef && (
                            <span className="inline-flex items-center gap-1 font-mono text-[11px] bg-surface text-ink px-2 py-0.5 rounded-md border border-border-main">
                              <Ticket className="w-3 h-3 text-brand" />
                              <span>{consecutiveLeg.bookingRef}</span>
                            </span>
                          )}
                        </div>

                        {consecutiveLeg.notes && (
                          <p className="text-xs text-ink-secondary bg-surface rounded-xl px-3 py-2 border border-border-soft">
                            {consecutiveLeg.notes}
                          </p>
                        )}
                      </div>
                    ) : (
                      <div className="ml-4 sm:ml-6 rounded-2xl border border-dashed border-border-strong bg-surface/90 px-4 py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                        <span className="text-xs text-ink-muted">
                          No transport leg recorded between{' '}
                          <strong className="text-ink">{stop.name}</strong> and{' '}
                          <strong className="text-ink">{nextStop.name}</strong>.
                        </span>
                        {userCanEditRoute && (
                          <Button
                            type="button"
                            variant="secondary"
                            size="sm"
                            disabled={isRouteMutating}
                            leftIcon={<Plus className="w-3.5 h-3.5" />}
                            onClick={() =>
                              setLegModalContext({
                                fromStop: stop,
                                toStop: nextStop,
                                fromStopNumber: idx + 1,
                                toStopNumber: idx + 2,
                                existingLeg: consecutiveLeg ?? null,
                              })
                            }
                          >
                            Add Transport Leg
                          </Button>
                        )}
                      </div>
                    )}
                    {userCanEditRoute && (
                      <div className="ml-4 sm:ml-6 mt-2 flex items-center justify-end">
                        <button
                          type="button"
                          disabled={isRouteMutating}
                          onClick={() => openAddStopBetweenModal(idx + 2)}
                          className="inline-flex items-center gap-1.5 text-[11px] font-semibold text-brand hover:text-accent bg-surface border border-border-main hover:border-brand/40 rounded-full px-3 py-1 shadow-2xs transition-colors disabled:opacity-50"
                        >
                          <Plus className="w-3 h-3" />
                          <span>Add Stop Between</span>
                        </button>
                      </div>
                    )}
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}

      {/* Safeguard Notice if Non-Consecutive Legacy Legs Exist */}
      {nonConsecutiveLegs.length > 0 && (
        <Card className="border border-warning-border bg-warning-bg/50">
          <CardContent padding="sm" className="space-y-3">
            <div className="flex items-start gap-2.5 text-xs text-warning">
              <AlertCircle className="w-4 h-4 text-warning shrink-0 mt-0.5" />
              <div>
                <p className="font-bold text-ink">Outdated Route Legs Detected</p>
                <p className="text-warning mt-0.5">
                  These transport legs link stops that are no longer consecutive in your itinerary.
                  Remove them to keep your route summary clean.
                </p>
              </div>
            </div>
            <div className="space-y-2">
              {nonConsecutiveLegs.map((leg) => (
                <div
                  key={leg.id}
                  className="bg-surface rounded-xl border border-warning-border px-3.5 py-2.5 flex items-center justify-between gap-3 text-xs"
                >
                  <span className="font-semibold text-ink">
                    {TRANSPORT_MODE_LABELS[leg.transportMode]}:{' '}
                    {stopNameById.get(leg.fromStopId) || 'Unknown'} →{' '}
                    {stopNameById.get(leg.toStopId) || 'Unknown'}
                  </span>
                  {userCanEditRoute && (
                    <Button
                      type="button"
                      variant="danger-ghost"
                      size="sm"
                      disabled={isRouteMutating}
                      leftIcon={<Trash2 className="w-3.5 h-3.5" />}
                      onClick={() => {
                        setConfirmError(null);
                        setDeleteLegTarget(leg);
                      }}
                    >
                      Remove
                    </Button>
                  )}
                </div>
              ))}
            </div>
          </CardContent>
        </Card>
      )}

      {/* Modals */}
      <AddStopModal
        isOpen={isStopModalOpen}
        onClose={() => {
          setIsStopModalOpen(false);
          setEditingStop(null);
          setInsertStopPosition(null);
        }}
        trip={trip}
        stops={orderedStops}
        legs={legs}
        editingStop={editingStop}
        initialPosition={insertStopPosition}
        onCreateStop={handleCreateStopSubmit}
        onUpdateStop={handleUpdateStopSubmit}
      />

      <RouteLegModal
        isOpen={Boolean(legModalContext)}
        onClose={() => setLegModalContext(null)}
        tripCurrency={trip.currency}
        fromStop={legModalContext?.fromStop ?? null}
        toStop={legModalContext?.toStop ?? null}
        fromStopNumber={legModalContext?.fromStopNumber}
        toStopNumber={legModalContext?.toStopNumber}
        existingLeg={legModalContext?.existingLeg ?? null}
        onSaveLeg={handleSaveLegSubmit}
      />

      <ConfirmActionModal
        isOpen={Boolean(deleteStopTarget)}
        onClose={() => {
          setDeleteStopTarget(null);
          setConfirmError(null);
        }}
        onConfirm={handleConfirmDeleteStop}
        title="Delete Route Stop?"
        description={`Delete "${deleteStopTarget?.name ?? 'this stop'}" from ${trip.title}?`}
        details={
          deleteStopTarget && (
            <div className="p-3 rounded-xl bg-subtle/65 border border-border-main text-xs text-ink-secondary space-y-1.5">
              <p>
                Remaining stops keep their chronological itinerary order, and sequence numbers
                compact automatically when the atomic route migration is active.
              </p>
              {affectedLegsForDeleteStop.length > 0 && (
                <p className="text-warning">
                  <strong>{affectedLegsForDeleteStop.length}</strong> connected transport{' '}
                  {affectedLegsForDeleteStop.length === 1 ? 'leg' : 'legs'} will also be removed.
                </p>
              )}
              {affectedMembersForDeleteStop.length > 0 && (
                <p className="text-ink">
                  Attendance dates for{' '}
                  <strong>
                    {affectedMembersForDeleteStop.map((m) => m.displayName).join(', ')}
                  </strong>{' '}
                  will be preserved automatically when this stop link clears.
                </p>
              )}
            </div>
          )
        }
        confirmLabel="Delete Stop"
        confirmVariant="danger"
        isConfirming={isRouteMutating}
        error={confirmError}
      />

      <ConfirmActionModal
        isOpen={Boolean(deleteLegTarget)}
        onClose={() => {
          setDeleteLegTarget(null);
          setConfirmError(null);
        }}
        onConfirm={handleConfirmDeleteLeg}
        title="Remove Transport Leg?"
        description="Remove this transit segment between stops?"
        details={
          deleteLegTarget && (
            <div className="p-3 rounded-xl bg-subtle/65 border border-border-main text-xs text-ink-secondary">
              {TRANSPORT_MODE_LABELS[deleteLegTarget.transportMode]}:{' '}
              <strong className="text-ink">
                {stopNameById.get(deleteLegTarget.fromStopId) || 'Stop'}
              </strong>{' '}
              →{' '}
              <strong className="text-ink">
                {stopNameById.get(deleteLegTarget.toStopId) || 'Stop'}
              </strong>
            </div>
          )
        }
        confirmLabel="Remove Leg"
        confirmVariant="danger"
        isConfirming={isRouteMutating}
        error={confirmError}
      />

      <ConfirmActionModal
        isOpen={Boolean(pendingReorder)}
        onClose={() => {
          setPendingReorder(null);
          setConfirmError(null);
        }}
        onConfirm={handleConfirmPendingReorder}
        title="Reorder Stops & Clear Disconnected Legs?"
        description={pendingReorder?.movedLabel ?? 'Confirm stop reorder?'}
        details={
          pendingReorder && (
            <div className="p-3 rounded-xl bg-warning-bg border border-warning-border text-xs text-warning space-y-1.5">
              <p>
                Reordering breaks <strong>{pendingReorder.removedLegs.length}</strong> direct
                transport {pendingReorder.removedLegs.length === 1 ? 'leg' : 'legs'} between stops
                that will no longer be adjacent:
              </p>
              <ul className="list-disc pl-4 space-y-0.5">
                {pendingReorder.removedLegs.map((leg) => (
                  <li key={leg.id}>
                    {TRANSPORT_MODE_LABELS[leg.transportMode]}:{' '}
                    {stopNameById.get(leg.fromStopId) || 'Stop'} →{' '}
                    {stopNameById.get(leg.toStopId) || 'Stop'}
                  </li>
                ))}
              </ul>
            </div>
          )
        }
        confirmLabel="Reorder & Clean Up Legs"
        confirmVariant="primary"
        isConfirming={isRouteMutating}
        error={confirmError}
      />
    </div>
  );
};
