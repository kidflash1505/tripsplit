import React, { useState } from 'react';
import type { User } from '@supabase/supabase-js';
import { AlertCircle, Loader2, Plane, X } from 'lucide-react';
import { Sidebar } from './components/navigation/Sidebar';
import { Header } from './components/navigation/Header';
import { MobileNav } from './components/navigation/MobileNav';
import { DashboardView } from './pages/DashboardView';
import { MyTripsView } from './pages/MyTripsView';
import { TripOverviewView } from './pages/TripOverviewView';
import { RoutePlannerView } from './pages/RoutePlannerView';
import { ExpensesView } from './pages/ExpensesView';
import { LiveBalancesView } from './pages/LiveBalancesView';
import { AnalyticsSettlementView } from './pages/AnalyticsSettlementView';
import { AuthView } from './pages/AuthView';
import { CreateTripModal } from './components/modals/CreateTripModal';
import { EditProfileModal } from './components/modals/EditProfileModal';
import { Button } from './components/ui/Button';
import { useAuth } from './context/AuthContext';
import { useTripsWorkspace } from './hooks/useTripsWorkspace';
import type { CreateTripInput, NavigationPage, UpdateProfileInput } from './types/trip';

interface TripSplitWorkspaceProps {
  user: User;
  onSignOut: () => void;
  isSigningOut: boolean;
  signOutError: string | null;
  onDismissSignOutError: () => void;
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

function TripSplitWorkspace({
  user,
  onSignOut,
  isSigningOut,
  signOutError,
  onDismissSignOutError,
}: TripSplitWorkspaceProps) {
  const [currentPage, setCurrentPage] = useState<NavigationPage>('dashboard');
  const [isCreateTripOpen, setIsCreateTripOpen] = useState(false);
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
    retryAll,
    createNewTrip,
    updateProfile,
  } = useTripsWorkspace(user);

  const fallbackUserInfo = getFallbackUserDisplayInfo(user);
  const displayName = profile?.fullName?.trim() || fallbackUserInfo.displayName;
  const email = profile?.email ?? fallbackUserInfo.email;
  const avatarUrl = profile?.avatarUrl ?? null;

  const handleCreateTrip = async (input: CreateTripInput) => {
    const createdTrip = await createNewTrip(input);
    if (createdTrip) {
      setCurrentPage('trip-overview');
    }
  };

  const handleSaveProfile = async (input: UpdateProfileInput) => {
    await updateProfile(input);
  };

  return (
    <div className="min-h-screen bg-[#E8F5FF] text-[#172B4D] flex flex-col lg:flex-row antialiased font-sans">
      {/* Desktop Sidebar */}
      <Sidebar
        currentPage={currentPage}
        onNavigate={setCurrentPage}
        activeTrip={activeTrip}
        trips={trips}
        isTripsLoading={isTripsLoading}
        onSelectTrip={selectTrip}
        onOpenCreateTrip={() => setIsCreateTripOpen(true)}
        userDisplayName={displayName}
        userEmail={email}
        userAvatarUrl={avatarUrl}
        onOpenEditProfile={() => setIsEditProfileOpen(true)}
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
          onOpenCreateTrip={() => setIsCreateTripOpen(true)}
          userDisplayName={displayName}
          userEmail={email}
          userAvatarUrl={avatarUrl}
          onOpenEditProfile={() => setIsEditProfileOpen(true)}
          onSignOut={onSignOut}
          isSigningOut={isSigningOut}
        />

        {/* Desktop Sticky Header */}
        <Header
          currentPage={currentPage}
          activeTrip={activeTrip}
          onOpenCreateTrip={() => setIsCreateTripOpen(true)}
          onOpenEditProfile={() => setIsEditProfileOpen(true)}
          onSignOut={onSignOut}
          isSigningOut={isSigningOut}
        />

        {/* Page Content Viewport */}
        <main className="flex-1 max-w-7xl mx-auto w-full p-4 sm:p-6 lg:p-8">
          {signOutError && (
            <div
              role="alert"
              className="mb-4 p-3.5 rounded-2xl bg-[#DC4C4C]/10 border border-[#DC4C4C]/30 text-xs text-[#B52F2F] font-medium flex items-center justify-between gap-3"
            >
              <div className="flex items-center gap-2">
                <AlertCircle className="w-4 h-4 shrink-0" />
                <span>Sign out failed: {signOutError}</span>
              </div>
              <button
                type="button"
                onClick={onDismissSignOutError}
                aria-label="Dismiss sign out error"
                className="p-1 rounded-lg hover:bg-[#DC4C4C]/15"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
          )}

          {profileError && !isProfileLoading && (
            <div
              role="alert"
              className="mb-4 p-3.5 rounded-2xl bg-[#DC4C4C]/10 border border-[#DC4C4C]/30 text-xs text-[#B52F2F] font-medium flex items-center justify-between gap-3"
            >
              <div className="flex items-center gap-2">
                <AlertCircle className="w-4 h-4 shrink-0" />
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
              className="mb-4 p-3.5 rounded-2xl bg-[#DC4C4C]/10 border border-[#DC4C4C]/30 text-xs text-[#B52F2F] font-medium flex items-center justify-between gap-3"
            >
              <div className="flex items-center gap-2">
                <AlertCircle className="w-4 h-4 shrink-0" />
                <span>Failed to refresh trips: {tripsError}</span>
              </div>
              <Button variant="outline" size="sm" onClick={() => void retryAll()}>
                Retry
              </Button>
            </div>
          )}

          {currentPage === 'dashboard' && (
            <DashboardView
              profileName={displayName}
              trips={trips}
              activeTrip={activeTrip}
              isLoading={isTripsLoading}
              error={tripsError}
              onRetry={() => void retryAll()}
              onNavigate={setCurrentPage}
              onSelectTrip={selectTrip}
              onOpenCreateTrip={() => setIsCreateTripOpen(true)}
            />
          )}

          {currentPage === 'my-trips' && (
            <MyTripsView
              trips={trips}
              isLoading={isTripsLoading}
              error={tripsError}
              onRetry={() => void retryAll()}
              onSelectTrip={selectTrip}
              onNavigate={setCurrentPage}
              onOpenCreateTrip={() => setIsCreateTripOpen(true)}
            />
          )}

          {currentPage === 'trip-overview' && (
            <TripOverviewView
              trip={activeTrip}
              currentUserId={user.id}
              currentUserEmail={email}
              isLoading={isTripsLoading}
              error={tripsError}
              onRetry={() => void retryAll()}
              onNavigate={setCurrentPage}
              onOpenCreateTrip={() => setIsCreateTripOpen(true)}
            />
          )}

          {currentPage === 'route-planner' && (
            <RoutePlannerView
              trip={activeTrip}
              isLoading={isTripsLoading}
              error={tripsError}
              onRetry={() => void retryAll()}
              onOpenCreateTrip={() => setIsCreateTripOpen(true)}
              onNavigate={setCurrentPage}
            />
          )}

          {currentPage === 'expenses' && (
            <ExpensesView
              trip={activeTrip}
              isLoading={isTripsLoading}
              error={tripsError}
              onRetry={() => void retryAll()}
              onOpenCreateTrip={() => setIsCreateTripOpen(true)}
              onNavigate={setCurrentPage}
            />
          )}

          {currentPage === 'live-balances' && (
            <LiveBalancesView
              trip={activeTrip}
              isLoading={isTripsLoading}
              error={tripsError}
              onRetry={() => void retryAll()}
              onOpenCreateTrip={() => setIsCreateTripOpen(true)}
              onNavigate={setCurrentPage}
            />
          )}

          {currentPage === 'analytics-settlement' && (
            <AnalyticsSettlementView
              trip={activeTrip}
              isLoading={isTripsLoading}
              error={tripsError}
              onRetry={() => void retryAll()}
              onOpenCreateTrip={() => setIsCreateTripOpen(true)}
              onNavigate={setCurrentPage}
            />
          )}
        </main>
      </div>

      {/* Interactive Modals */}
      <CreateTripModal
        isOpen={isCreateTripOpen}
        onClose={() => setIsCreateTripOpen(false)}
        onCreateTrip={handleCreateTrip}
      />

      <EditProfileModal
        isOpen={isEditProfileOpen}
        onClose={() => setIsEditProfileOpen(false)}
        profile={profile}
        fallbackName={fallbackUserInfo.displayName}
        fallbackEmail={fallbackUserInfo.email}
        onSaveProfile={handleSaveProfile}
      />
    </div>
  );
}

export default function App() {
  const { user, session, isLoading, signOut } = useAuth();
  const [isSigningOut, setIsSigningOut] = useState(false);
  const [signOutError, setSignOutError] = useState<string | null>(null);

  const handleSignOut = async () => {
    setIsSigningOut(true);
    setSignOutError(null);
    try {
      const result = await signOut();
      if (result.error) {
        setSignOutError(result.error);
      }
    } finally {
      setIsSigningOut(false);
    }
  };

  if (isLoading) {
    return (
      <div className="min-h-screen bg-[#E8F5FF] text-[#172B4D] flex items-center justify-center p-6 antialiased font-sans">
        <div className="bg-white rounded-3xl border border-[#BCDDFC]/70 shadow-[0_8px_30px_-6px_rgba(17,20,90,0.12)] p-8 max-w-sm w-full text-center space-y-4">
          <div className="w-12 h-12 rounded-2xl bg-[#11145A] text-white flex items-center justify-center mx-auto shadow-md">
            <Plane className="w-6 h-6 text-[#F28C28] -rotate-45" />
          </div>
          <div>
            <h1 className="text-xl font-extrabold tracking-tight text-[#11145A]">
              Trip<span className="text-[#F28C28]">Split</span>
            </h1>
            <p className="text-xs text-[#172B4D]/70 mt-1">Restoring your session...</p>
          </div>
          <div className="flex items-center justify-center gap-2 text-xs font-semibold text-[#11145A]">
            <Loader2 className="w-4 h-4 animate-spin text-[#F28C28]" />
            <span>Checking authentication</span>
          </div>
        </div>
      </div>
    );
  }

  if (!session || !user) {
    return <AuthView />;
  }

  return (
    <TripSplitWorkspace
      key={user.id}
      user={user}
      onSignOut={handleSignOut}
      isSigningOut={isSigningOut}
      signOutError={signOutError}
      onDismissSignOutError={() => setSignOutError(null)}
    />
  );
}
