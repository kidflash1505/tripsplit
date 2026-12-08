import React, { Suspense, lazy, useCallback, useEffect, useMemo, useState } from 'react';
import type { User } from '@supabase/supabase-js';
import { AlertCircle, Loader2, Plane, X } from 'lucide-react';
import { Sidebar } from './components/navigation/Sidebar';
import { Header } from './components/navigation/Header';
import { MobileNav } from './components/navigation/MobileNav';
import { Button } from './components/ui/Button';
import { LoadingState } from './components/ui/LoadingState';
import { useAuth } from './context/AuthContext';
import { useTheme } from './context/ThemeContext';
import { useTripExpenses } from './hooks/useTripExpenses';
import { useTripMembers } from './hooks/useTripMembers';
import { useTripRoute } from './hooks/useTripRoute';
import { useTripSettlements } from './hooks/useTripSettlements';
import { useTripsWorkspace } from './hooks/useTripsWorkspace';
import type { DestinationPhotoPreset } from './lib/destinationImages';
import {
  clearPendingJoinCode,
  extractJoinCodeFromLocation,
  readPendingJoinCode,
} from './lib/joinRoute';
import { countConsecutiveLegs } from './lib/routeFormatting';
import type {
  CreateExpenseInput,
  CreateSettlementInput,
  CreateTripInput,
  NavigationPage,
  Trip,
  TripInvitePreview,
  TripStatus,
  UpdateExpenseInput,
  UpdateProfileInput,
  UpdateTripInput,
} from './types/trip';

// Route-level and modal-level code splitting for faster initial page load.
const DashboardView = lazy(() =>
  import('./pages/DashboardView').then((m) => ({ default: m.DashboardView })),
);
const MyTripsView = lazy(() =>
  import('./pages/MyTripsView').then((m) => ({ default: m.MyTripsView })),
);
const TripOverviewView = lazy(() =>
  import('./pages/TripOverviewView').then((m) => ({ default: m.TripOverviewView })),
);
const RoutePlannerView = lazy(() =>
  import('./pages/RoutePlannerView').then((m) => ({ default: m.RoutePlannerView })),
);
const ExpensesView = lazy(() =>
  import('./pages/ExpensesView').then((m) => ({ default: m.ExpensesView })),
);
const LiveBalancesView = lazy(() =>
  import('./pages/LiveBalancesView').then((m) => ({ default: m.LiveBalancesView })),
);
const AnalyticsSettlementView = lazy(() =>
  import('./pages/AnalyticsSettlementView').then((m) => ({ default: m.AnalyticsSettlementView })),
);
const AppearanceSettingsView = lazy(() =>
  import('./pages/AppearanceSettingsView').then((m) => ({ default: m.AppearanceSettingsView })),
);
const AuthView = lazy(() =>
  import('./pages/AuthView').then((m) => ({ default: m.AuthView })),
);
const DemoWorkspaceView = lazy(() =>
  import('./pages/DemoWorkspaceView').then((m) => ({ default: m.DemoWorkspaceView })),
);
const JoinTripView = lazy(() =>
  import('./pages/JoinTripView').then((m) => ({ default: m.JoinTripView })),
);
const CreateTripModal = lazy(() =>
  import('./components/modals/CreateTripModal').then((m) => ({ default: m.CreateTripModal })),
);
const EditProfileModal = lazy(() =>
  import('./components/modals/EditProfileModal').then((m) => ({ default: m.EditProfileModal })),
);
const JoinTripModal = lazy(() =>
  import('./components/modals/JoinTripModal').then((m) => ({ default: m.JoinTripModal })),
);

interface TripSplitWorkspaceProps {
  user: User;
  onSignOut: () => void;
  isSigningOut: boolean;
  signOutError: string | null;
  onDismissSignOutError: () => void;
  requestedTripId?: string | null;
  onConsumeRequestedTrip?: () => void;
  onOpenDemo?: () => void;
}

function getFallbackUserDisplayInfo(user: User): {
  displayName: string;
  email: string;
} {
  const email = user.email ?? '';
  const metaFullName =
    typeof user.user_metadata?.full_name === 'string' ? user.user_metadata.full_name.trim() : '';
  const metaName =
    typeof user.user_metadata?.name === 'string' ? user.user_metadata.name.trim() : '';
  const emailLocalPart = email ? email.split('@')[0] : '';

  const displayName = metaFullName || metaName || emailLocalPart || 'TripSplit Traveler';
  return { displayName, email };
}

const FullScreenRouteFallback: React.FC = () => (
  <div className="min-h-screen bg-canvas text-ink flex items-center justify-center p-6 antialiased font-sans">
    <div className="flex items-center gap-2.5 text-xs font-semibold text-brand">
      <Loader2 className="w-4 h-4 animate-spin text-accent" />
      <span>Loading TripSplit...</span>
    </div>
  </div>
);

function TripSplitWorkspace({
  user,
  onSignOut,
  isSigningOut,
  signOutError,
  onDismissSignOutError,
  requestedTripId = null,
  onConsumeRequestedTrip,
  onOpenDemo,
}: TripSplitWorkspaceProps) {
  const [currentPage, setCurrentPage] = useState<NavigationPage>('dashboard');
  const [isCreateTripOpen, setIsCreateTripOpen] = useState(false);
  const [editingTrip, setEditingTrip] = useState<Trip | null>(null);
  const [createTripPreset, setCreateTripPreset] =
    useState<DestinationPhotoPreset | null>(null);
  const [isJoinTripOpen, setIsJoinTripOpen] = useState(false);
  const [isEditProfileOpen, setIsEditProfileOpen] = useState(false);

  const {
    profile,
    isProfileLoading,
    profileError,
    trips,
    isTripsLoading,
    tripsError,
    activeTrip,
    selectTrip,
    refreshProfile,
    refreshTrips,
    retryAll,
    createNewTrip,
    editTrip,
    setTripStatus,
    updateProfile,
  } = useTripsWorkspace(user);

  // Lazy-activate heavy financial queries & realtime subscriptions only once a financial tab is opened for the active trip.
  const [activatedSlices, setActivatedSlices] = useState<{
    tripId: string | null;
    expenses: boolean;
    settlements: boolean;
  }>({
    tripId: null,
    expenses: false,
    settlements: false,
  });

  const activeTripId = activeTrip?.id ?? null;

  useEffect(() => {
    const needsExpenses =
      currentPage === 'expenses' ||
      currentPage === 'live-balances' ||
      currentPage === 'analytics-settlement';
    const needsSettlements =
      currentPage === 'live-balances' || currentPage === 'analytics-settlement';

    setActivatedSlices((prev) => {
      if (prev.tripId !== activeTripId) {
        return {
          tripId: activeTripId,
          expenses: needsExpenses,
          settlements: needsSettlements,
        };
      }
      const nextExpenses = prev.expenses || needsExpenses;
      const nextSettlements = prev.settlements || needsSettlements;
      if (nextExpenses === prev.expenses && nextSettlements === prev.settlements) {
        return prev;
      }
      return {
        tripId: activeTripId,
        expenses: nextExpenses,
        settlements: nextSettlements,
      };
    });
  }, [activeTripId, currentPage]);

  const fallbackUserInfo = useMemo(() => getFallbackUserDisplayInfo(user), [user]);
  const displayName = profile?.fullName?.trim() || fallbackUserInfo.displayName;
  const email = profile?.email ?? fallbackUserInfo.email;
  const avatarUrl = profile?.avatarUrl ?? null;

  const canReadActiveRoute = Boolean(
    activeTrip && activeTrip.currentUserMembershipStatus === 'active',
  );
  const shouldLoadExpenses =
    canReadActiveRoute &&
    (currentPage === 'expenses' ||
      currentPage === 'live-balances' ||
      currentPage === 'analytics-settlement' ||
      (activatedSlices.tripId === activeTripId && activatedSlices.expenses));
  const shouldLoadSettlements =
    canReadActiveRoute &&
    (currentPage === 'live-balances' ||
      currentPage === 'analytics-settlement' ||
      (activatedSlices.tripId === activeTripId && activatedSlices.settlements));

  const refreshTripsSilently = useCallback(
    () => refreshTrips({ silent: true }),
    [refreshTrips],
  );

  const {
    stops,
    legs,
    isLoading: isRouteLoading,
    error: routeError,
    isMutating: isRouteMutating,
    refreshRoute,
    addStop,
    editStop,
    removeStop,
    reorderStops,
    saveLeg,
    removeLeg,
  } = useTripRoute({
    tripId: activeTripId,
    canReadRoute: canReadActiveRoute,
    userId: user.id,
    onMembersMaybeChanged: refreshTripsSilently,
  });

  const {
    isMutating: isMemberMutating,
    busyMemberId,
    acceptingTripId,
    inviteMember,
    acceptInvite,
    changeMemberRole,
    updateMemberAttendance,
    removeMember,
    reinstateMember,
    leaveCurrentTrip,
  } = useTripMembers({
    activeTrip,
    currentUserEmail: email,
    stops,
    refreshTrips,
  });

  const {
    expenses,
    isLoading: isExpensesLoading,
    error: expensesError,
    isMutating: isExpenseMutating,
    refreshExpenses,
    addExpense,
    editExpense,
    removeExpense,
  } = useTripExpenses({
    tripId: activeTripId,
    canReadExpenses: shouldLoadExpenses,
  });

  const {
    settlements,
    isLoading: isSettlementsLoading,
    error: settlementsError,
    isMutating: isSettlementMutating,
    refreshSettlements,
    recordSettlement,
    updateSettlementStatus,
    reverseSettlement,
  } = useTripSettlements({
    tripId: activeTripId,
    currency: activeTrip?.currency ?? null,
    userId: user.id,
    canReadSettlements: shouldLoadSettlements,
  });

  const consecutiveLegsCount = useMemo(
    () => countConsecutiveLegs(stops, legs),
    [stops, legs],
  );

  useEffect(() => {
    if (!requestedTripId) {
      return;
    }
    let isCancelled = false;
    void (async () => {
      await refreshTrips({ selectTripId: requestedTripId });
      if (!isCancelled) {
        setCurrentPage('trip-overview');
        onConsumeRequestedTrip?.();
      }
    })();
    return () => {
      isCancelled = true;
    };
  }, [requestedTripId, refreshTrips, onConsumeRequestedTrip]);

  const handleOpenCreateTrip = useCallback(
    (preset: DestinationPhotoPreset | null = null) => {
      setEditingTrip(null);
      setCreateTripPreset(preset);
      setIsCreateTripOpen(true);
    },
    [],
  );

  const handleOpenCreateTripDefault = useCallback(
    () => handleOpenCreateTrip(null),
    [handleOpenCreateTrip],
  );

  const handleOpenJoinTrip = useCallback(() => setIsJoinTripOpen(true), []);
  const handleCloseJoinTrip = useCallback(() => setIsJoinTripOpen(false), []);
  const handleOpenEditProfile = useCallback(() => setIsEditProfileOpen(true), []);
  const handleCloseEditProfile = useCallback(() => setIsEditProfileOpen(false), []);

  const handleOpenEditTrip = useCallback((tripToEdit: Trip) => {
    setEditingTrip(tripToEdit);
    setCreateTripPreset(null);
    setIsCreateTripOpen(true);
  }, []);

  const handleCloseCreateOrEditTrip = useCallback(() => {
    setIsCreateTripOpen(false);
    setEditingTrip(null);
    setCreateTripPreset(null);
  }, []);

  const handleCreateTrip = useCallback(
    async (input: CreateTripInput) => {
      const createdTrip = await createNewTrip(input);
      if (createdTrip) {
        setCurrentPage('trip-overview');
      }
    },
    [createNewTrip],
  );

  const handleUpdateTrip = useCallback(
    async (tripId: string, input: UpdateTripInput) => {
      const updatedTrip = await editTrip(tripId, input);
      if (updatedTrip) {
        setCurrentPage('trip-overview');
      }
    },
    [editTrip],
  );

  const handleJoinedViaModal = useCallback(
    async (tripId: string) => {
      await refreshTrips({ selectTripId: tripId });
      setCurrentPage('trip-overview');
    },
    [refreshTrips],
  );

  const handleSaveProfile = useCallback(
    async (input: UpdateProfileInput) => {
      await updateProfile(input);
    },
    [updateProfile],
  );

  const handleCreateExpense = useCallback(
    async (input: CreateExpenseInput) => {
      await addExpense(input);
    },
    [addExpense],
  );

  const handleUpdateExpense = useCallback(
    async (expenseId: string, input: UpdateExpenseInput) => {
      await editExpense(expenseId, input);
    },
    [editExpense],
  );

  const handleRecordSettlement = useCallback(
    async (input: CreateSettlementInput) => {
      await recordSettlement(input);
    },
    [recordSettlement],
  );

  const handleUpdateSettlementStatus = useCallback(
    async (settlementId: string, nextStatus: 'settled' | 'cancelled') => {
      await updateSettlementStatus(settlementId, nextStatus);
    },
    [updateSettlementStatus],
  );

  const handleReverseSettlement = useCallback(
    async (original: Parameters<typeof reverseSettlement>[0]) => {
      await reverseSettlement(original);
    },
    [reverseSettlement],
  );

  const handleUpdateTripStatus = useCallback(
    async (tripId: string, status: TripStatus) => {
      await setTripStatus(tripId, status);
    },
    [setTripStatus],
  );

  const handleRetryWorkspace = useCallback(() => {
    void retryAll();
  }, [retryAll]);

  const handleRetryRoute = useCallback(() => {
    void refreshRoute();
  }, [refreshRoute]);

  const handleRetryExpenses = useCallback(() => {
    void refreshExpenses();
  }, [refreshExpenses]);

  const handleRetryFinancialViews = useCallback(() => {
    if (tripsError || !activeTrip) {
      void refreshTrips();
    }
    if (expensesError) {
      void refreshExpenses();
    }
    if (settlementsError) {
      void refreshSettlements();
    }
    if (!tripsError && !expensesError && !settlementsError) {
      void Promise.all([refreshExpenses(), refreshSettlements()]);
    }
  }, [tripsError, expensesError, settlementsError, activeTrip, refreshTrips, refreshExpenses, refreshSettlements]);

  return (
    <div className="min-h-screen bg-canvas text-ink flex flex-col lg:flex-row antialiased font-sans">
      {/* Desktop Sidebar */}
      <Sidebar
        currentPage={currentPage}
        onNavigate={setCurrentPage}
        activeTrip={activeTrip}
        trips={trips}
        isTripsLoading={isTripsLoading}
        onSelectTrip={selectTrip}
        onOpenCreateTrip={handleOpenCreateTripDefault}
        onOpenJoinTrip={handleOpenJoinTrip}
        onOpenDemo={onOpenDemo}
        userDisplayName={displayName}
        userEmail={email}
        userAvatarUrl={avatarUrl}
        onOpenEditProfile={handleOpenEditProfile}
        onSignOut={onSignOut}
        isSigningOut={isSigningOut}
      />

      {/* Main Viewport */}
      <div className="flex-1 flex flex-col min-w-0">
        {/* Mobile Navigation Header & Drawer */}
        <MobileNav
          currentPage={currentPage}
          onNavigate={setCurrentPage}
          activeTrip={activeTrip}
          trips={trips}
          isTripsLoading={isTripsLoading}
          onSelectTrip={selectTrip}
          onOpenCreateTrip={handleOpenCreateTripDefault}
          onOpenJoinTrip={handleOpenJoinTrip}
          onOpenDemo={onOpenDemo}
          userDisplayName={displayName}
          userEmail={email}
          userAvatarUrl={avatarUrl}
          onOpenEditProfile={handleOpenEditProfile}
          onSignOut={onSignOut}
          isSigningOut={isSigningOut}
        />

        {/* Desktop Sticky Header */}
        <Header
          currentPage={currentPage}
          activeTrip={activeTrip}
          onNavigate={setCurrentPage}
          onOpenDemo={onOpenDemo}
          onOpenJoinTrip={handleOpenJoinTrip}
          onOpenCreateTrip={handleOpenCreateTripDefault}
          onOpenEditProfile={handleOpenEditProfile}
          onSignOut={onSignOut}
          isSigningOut={isSigningOut}
        />

        {/* Page Content Viewport */}
        <main className="flex-1 max-w-7xl mx-auto w-full p-4 sm:p-6 lg:p-8">
          {signOutError && (
            <div
              role="alert"
              className="mb-4 p-3.5 rounded-2xl bg-negative-bg border border-negative-border text-xs text-negative font-medium flex items-center justify-between gap-3"
            >
              <div className="flex items-center gap-2">
                <AlertCircle className="w-4 h-4 text-negative shrink-0" />
                <span>Sign out failed: {signOutError}</span>
              </div>
              <button
                type="button"
                onClick={onDismissSignOutError}
                aria-label="Dismiss sign out error"
                className="p-1 rounded-lg hover:bg-negative/10"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
          )}

          {profileError && !isProfileLoading && (
            <div
              role="alert"
              className="mb-4 p-3.5 rounded-2xl bg-negative-bg border border-negative-border text-xs text-negative font-medium flex items-center justify-between gap-3"
            >
              <div className="flex items-center gap-2">
                <AlertCircle className="w-4 h-4 text-negative shrink-0" />
                <span>Could not load your saved profile: {profileError}</span>
              </div>
              <Button variant="outline" size="sm" onClick={() => void refreshProfile()}>
                Retry
              </Button>
            </div>
          )}

          {tripsError && trips.length > 0 && !isTripsLoading && (
            <div
              role="alert"
              className="mb-4 p-3.5 rounded-2xl bg-negative-bg border border-negative-border text-xs text-negative font-medium flex items-center justify-between gap-3"
            >
              <div className="flex items-center gap-2">
                <AlertCircle className="w-4 h-4 text-negative shrink-0" />
                <span>Failed to refresh trips: {tripsError}</span>
              </div>
              <Button variant="outline" size="sm" onClick={handleRetryWorkspace}>
                Retry
              </Button>
            </div>
          )}

          <Suspense fallback={<LoadingState count={3} type="card" />}>
            {currentPage === 'dashboard' && (
              <DashboardView
                profileName={displayName}
                trips={trips}
                activeTrip={activeTrip}
                activeTripStopsCount={canReadActiveRoute ? stops.length : 0}
                isLoading={isTripsLoading}
                error={tripsError}
                acceptingTripId={acceptingTripId}
                onRetry={handleRetryWorkspace}
                onNavigate={setCurrentPage}
                onSelectTrip={selectTrip}
                onOpenCreateTrip={handleOpenCreateTripDefault}
                onOpenJoinTrip={handleOpenJoinTrip}
                onStartTripFromDestination={handleOpenCreateTrip}
                onAcceptInvite={acceptInvite}
              />
            )}

            {currentPage === 'my-trips' && (
              <MyTripsView
                trips={trips}
                activeTripId={activeTripId}
                isLoading={isTripsLoading}
                error={tripsError}
                acceptingTripId={acceptingTripId}
                onRetry={handleRetryWorkspace}
                onSelectTrip={selectTrip}
                onNavigate={setCurrentPage}
                onOpenCreateTrip={handleOpenCreateTripDefault}
                onOpenJoinTrip={handleOpenJoinTrip}
                onAcceptInvite={acceptInvite}
              />
            )}

            {currentPage === 'trip-overview' && (
              <TripOverviewView
                trip={activeTrip}
                currentUserId={user.id}
                currentUserEmail={email}
                stops={stops}
                legsCount={consecutiveLegsCount}
                isStopsLoading={isRouteLoading}
                isLoading={isTripsLoading}
                error={tripsError}
                isMemberMutating={isMemberMutating}
                busyMemberId={busyMemberId}
                acceptingTripId={acceptingTripId}
                onRetry={handleRetryWorkspace}
                onNavigate={setCurrentPage}
                onOpenCreateTrip={handleOpenCreateTripDefault}
                onOpenEditTrip={handleOpenEditTrip}
                onInviteMember={inviteMember}
                onAcceptInvite={acceptInvite}
                onChangeMemberRole={changeMemberRole}
                onUpdateMemberAttendance={updateMemberAttendance}
                onRemoveMember={removeMember}
                onReinstateMember={reinstateMember}
                onLeaveTrip={leaveCurrentTrip}
              />
            )}

            {currentPage === 'route-planner' && (
              <RoutePlannerView
                trip={activeTrip}
                stops={stops}
                legs={legs}
                isTripLoading={isTripsLoading}
                tripError={tripsError}
                isRouteLoading={isRouteLoading}
                routeError={routeError}
                isRouteMutating={isRouteMutating}
                acceptingTripId={acceptingTripId}
                onRetryTrip={handleRetryWorkspace}
                onRetryRoute={handleRetryRoute}
                onOpenCreateTrip={handleOpenCreateTripDefault}
                onNavigate={setCurrentPage}
                onAcceptInvite={acceptInvite}
                onAddStop={addStop}
                onEditStop={editStop}
                onDeleteStop={removeStop}
                onReorderStops={reorderStops}
                onSaveLeg={saveLeg}
                onDeleteLeg={removeLeg}
              />
            )}

            {currentPage === 'expenses' && (
              <ExpensesView
                trip={activeTrip}
                currentUserId={user.id}
                stops={stops}
                expenses={expenses}
                isTripLoading={isTripsLoading}
                tripError={tripsError}
                isRouteLoading={isRouteLoading}
                routeError={routeError}
                isExpensesLoading={isExpensesLoading}
                expensesError={expensesError}
                isExpenseMutating={isExpenseMutating}
                acceptingTripId={acceptingTripId}
                onRetryTrip={handleRetryWorkspace}
                onRetryRoute={handleRetryRoute}
                onRetryExpenses={handleRetryExpenses}
                onOpenCreateTrip={handleOpenCreateTripDefault}
                onNavigate={setCurrentPage}
                onAcceptInvite={acceptInvite}
                onCreateExpense={handleCreateExpense}
                onUpdateExpense={handleUpdateExpense}
                onDeleteExpense={removeExpense}
              />
            )}

            {currentPage === 'live-balances' && (
              <LiveBalancesView
                trip={activeTrip}
                currentUserId={user.id}
                expenses={expenses}
                settlements={settlements}
                isLoading={isTripsLoading || isExpensesLoading || isSettlementsLoading}
                error={tripsError ?? expensesError ?? settlementsError}
                isMutating={isSettlementMutating}
                acceptingTripId={acceptingTripId}
                onRetry={handleRetryFinancialViews}
                onOpenCreateTrip={handleOpenCreateTripDefault}
                onNavigate={setCurrentPage}
                onAcceptInvite={acceptInvite}
                onRecordSettlement={handleRecordSettlement}
              />
            )}

            {currentPage === 'analytics-settlement' && (
              <AnalyticsSettlementView
                trip={activeTrip}
                currentUserId={user.id}
                expenses={expenses}
                settlements={settlements}
                isLoading={isTripsLoading || isExpensesLoading || isSettlementsLoading}
                error={tripsError ?? expensesError ?? settlementsError}
                isMutating={isSettlementMutating}
                acceptingTripId={acceptingTripId}
                onRetry={handleRetryFinancialViews}
                onOpenCreateTrip={handleOpenCreateTripDefault}
                onNavigate={setCurrentPage}
                onAcceptInvite={acceptInvite}
                onRecordSettlement={handleRecordSettlement}
                onUpdateSettlementStatus={handleUpdateSettlementStatus}
                onReverseSettlement={handleReverseSettlement}
                onUpdateTripStatus={handleUpdateTripStatus}
              />
            )}

            {currentPage === 'settings' && <AppearanceSettingsView />}
          </Suspense>
        </main>
      </div>

      {/* Lazily Mounted Modals */}
      {isCreateTripOpen && (
        <Suspense fallback={null}>
          <CreateTripModal
            isOpen={isCreateTripOpen}
            onClose={handleCloseCreateOrEditTrip}
            editingTrip={editingTrip}
            initialPreset={createTripPreset}
            onCreateTrip={handleCreateTrip}
            onUpdateTrip={handleUpdateTrip}
          />
        </Suspense>
      )}

      {isJoinTripOpen && (
        <Suspense fallback={null}>
          <JoinTripModal
            isOpen={isJoinTripOpen}
            onClose={handleCloseJoinTrip}
            onJoinedTrip={handleJoinedViaModal}
          />
        </Suspense>
      )}

      {isEditProfileOpen && (
        <Suspense fallback={null}>
          <EditProfileModal
            isOpen={isEditProfileOpen}
            onClose={handleCloseEditProfile}
            profile={profile}
            fallbackName={fallbackUserInfo.displayName}
            fallbackEmail={fallbackUserInfo.email}
            onSaveProfile={handleSaveProfile}
          />
        </Suspense>
      )}
    </div>
  );
}

function isDemoLocation(): boolean {
  if (typeof window === 'undefined') {
    return false;
  }
  const normalizedPath = window.location.pathname.replace(/\/+$/, '');
  if (normalizedPath === '/demo') {
    return true;
  }
  const params = new URLSearchParams(window.location.search);
  return params.get('demo') === '1' || params.get('demo') === 'true';
}

export default function App() {
  const { user, session, isLoading, signOut } = useAuth();
  const { bindUserId } = useTheme();
  const [isSigningOut, setIsSigningOut] = useState(false);
  const [signOutError, setSignOutError] = useState<string | null>(null);
  const [isDemoMode, setIsDemoMode] = useState<boolean>(() => isDemoLocation());
  const [activeJoinCode, setActiveJoinCode] = useState<string | null>(() => {
    if (typeof window === 'undefined') {
      return null;
    }
    return extractJoinCodeFromLocation(window.location.pathname, window.location.search);
  });
  const [authRequestForJoin, setAuthRequestForJoin] = useState<{
    mode: 'signin' | 'signup';
    preview: TripInvitePreview | null;
  } | null>(null);
  const [requestedTripId, setRequestedTripId] = useState<string | null>(null);

  useEffect(() => {
    bindUserId(user?.id ?? null);
  }, [user?.id, bindUserId]);

  useEffect(() => {
    const handlePopState = () => {
      setIsDemoMode(isDemoLocation());
      const code = extractJoinCodeFromLocation(
        window.location.pathname,
        window.location.search,
      );
      setActiveJoinCode(code);
      if (!code) {
        setAuthRequestForJoin(null);
      }
    };
    window.addEventListener('popstate', handlePopState);
    return () => window.removeEventListener('popstate', handlePopState);
  }, []);

  useEffect(() => {
    if (user && session) {
      setAuthRequestForJoin(null);
      if (!activeJoinCode) {
        const storedJoinCode = readPendingJoinCode();
        if (storedJoinCode) {
          setActiveJoinCode(storedJoinCode);
        }
      }
    }
  }, [user, session, activeJoinCode]);

  const handleOpenDemo = useCallback(() => {
    setIsDemoMode(true);
    if (typeof window !== 'undefined' && !isDemoLocation()) {
      window.history.pushState({}, document.title, '/demo');
    }
  }, []);

  const handleExitDemo = useCallback(() => {
    setIsDemoMode(false);
    if (typeof window !== 'undefined' && isDemoLocation()) {
      window.history.replaceState({}, document.title, '/');
    }
  }, []);

  const handleSignOut = useCallback(async () => {
    setIsSigningOut(true);
    setSignOutError(null);
    try {
      const result = await signOut();
      if (result.error) {
        setSignOutError(result.error);
      } else {
        clearPendingJoinCode();
        setAuthRequestForJoin(null);
        setRequestedTripId(null);
      }
    } finally {
      setIsSigningOut(false);
    }
  }, [signOut]);

  const handleDismissSignOutError = useCallback(() => setSignOutError(null), []);

  const handleDismissJoinRoute = useCallback(() => {
    clearPendingJoinCode();
    setActiveJoinCode(null);
    setAuthRequestForJoin(null);
    if (typeof window !== 'undefined') {
      const urlCode = extractJoinCodeFromLocation(
        window.location.pathname,
        window.location.search,
      );
      if (urlCode || window.location.pathname.startsWith('/join/')) {
        window.history.replaceState({}, document.title, '/');
      }
    }
  }, []);

  const handleJoinedViaInvite = useCallback(async (tripId: string) => {
    clearPendingJoinCode();
    setActiveJoinCode(null);
    setAuthRequestForJoin(null);
    setRequestedTripId(tripId);
    if (typeof window !== 'undefined') {
      window.history.replaceState({}, document.title, '/');
    }
  }, []);

  const handleConsumeRequestedTrip = useCallback(() => {
    setRequestedTripId(null);
  }, []);

  if (isDemoMode) {
    return (
      <Suspense fallback={<FullScreenRouteFallback />}>
        <DemoWorkspaceView
          onExitDemo={handleExitDemo}
          isAuthenticated={Boolean(session && user)}
        />
      </Suspense>
    );
  }

  if (isLoading) {
    return (
      <div className="min-h-screen bg-canvas text-ink flex items-center justify-center p-6 antialiased font-sans">
        <div className="bg-surface rounded-2xl border border-border-main shadow-[var(--shadow-elevated)] p-8 max-w-sm w-full text-center space-y-4">
          <div className="w-12 h-12 rounded-2xl bg-brand text-brand-fg flex items-center justify-center mx-auto shadow-md">
            <Plane className="w-6 h-6 text-accent-fg -rotate-45" />
          </div>
          <div>
            <h1 className="font-display text-2xl font-normal tracking-tight text-ink">
              Trip<span className="text-accent">Split</span>
            </h1>
            <p className="text-xs text-ink-muted mt-1">Restoring your session...</p>
          </div>
          <div className="flex items-center justify-center gap-2 text-xs font-semibold text-brand">
            <Loader2 className="w-4 h-4 animate-spin text-accent" />
            <span>Checking authentication</span>
          </div>
        </div>
      </div>
    );
  }

  if (activeJoinCode && (!session || !user) && authRequestForJoin) {
    return (
      <Suspense fallback={<FullScreenRouteFallback />}>
        <AuthView
          initialMode={authRequestForJoin.mode}
          pendingJoinCode={activeJoinCode}
          pendingJoinPreview={authRequestForJoin.preview}
          onCancelPendingJoin={() => setAuthRequestForJoin(null)}
          onOpenDemo={handleOpenDemo}
        />
      </Suspense>
    );
  }

  if (activeJoinCode) {
    return (
      <Suspense fallback={<FullScreenRouteFallback />}>
        <JoinTripView
          inviteCode={activeJoinCode}
          isAuthenticated={Boolean(session && user)}
          userEmail={user?.email ?? undefined}
          onRequestAuth={(mode, preview) => setAuthRequestForJoin({ mode, preview })}
          onJoinedTrip={handleJoinedViaInvite}
          onDismissJoinRoute={handleDismissJoinRoute}
        />
      </Suspense>
    );
  }

  if (!session || !user) {
    return (
      <Suspense fallback={<FullScreenRouteFallback />}>
        <AuthView onOpenDemo={handleOpenDemo} />
      </Suspense>
    );
  }

  return (
    <TripSplitWorkspace
      key={user.id}
      user={user}
      onSignOut={handleSignOut}
      isSigningOut={isSigningOut}
      signOutError={signOutError}
      onDismissSignOutError={handleDismissSignOutError}
      requestedTripId={requestedTripId}
      onConsumeRequestedTrip={handleConsumeRequestedTrip}
      onOpenDemo={handleOpenDemo}
    />
  );
}
