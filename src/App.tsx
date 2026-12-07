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
import { AddExpenseModal } from './components/modals/AddExpenseModal';
import { AddStopModal } from './components/modals/AddStopModal';
import { InviteMemberModal } from './components/modals/InviteMemberModal';
import { SettleModal } from './components/modals/SettleModal';
import { useAuth } from './context/AuthContext';
import { SAMPLE_TRIPS } from './data/sampleData';
import { Trip, NavigationPage, RouteStop, TripMember, Expense } from './types/trip';

interface TripSplitWorkspaceProps {
  user: User;
  onSignOut: () => void;
  isSigningOut: boolean;
  signOutError: string | null;
  onDismissSignOutError: () => void;
}

function getUserDisplayInfo(user: User): {
  displayName: string;
  email: string;
  initials: string;
} {
  const email = user.email ?? '';
  const metaFullName =
    typeof user.user_metadata?.full_name === 'string' ? user.user_metadata.full_name.trim() : '';
  const metaName =
    typeof user.user_metadata?.name === 'string' ? user.user_metadata.name.trim() : '';
  const emailLocalPart = email ? email.split('@')[0] : '';

  const displayName = metaFullName || metaName || emailLocalPart || 'TripSplit Traveler';
  const words = displayName.split(/\s+/).filter(Boolean);
  const initials =
    words.length >= 2
      ? `${words[0][0]}${words[1][0]}`.toUpperCase()
      : displayName.slice(0, 2).toUpperCase() || 'TS';

  return { displayName, email, initials };
}

function TripSplitWorkspace({
  user,
  onSignOut,
  isSigningOut,
  signOutError,
  onDismissSignOutError,
}: TripSplitWorkspaceProps) {
  const [currentPage, setCurrentPage] = useState<NavigationPage>('dashboard');
  const [trips, setTrips] = useState<Trip[]>(SAMPLE_TRIPS);
  const [activeTripId, setActiveTripId] = useState<string>('trip-euro-2026');

  // Modal open states
  const [isCreateTripOpen, setIsCreateTripOpen] = useState(false);
  const [isAddExpenseOpen, setIsAddExpenseOpen] = useState(false);
  const [isAddStopOpen, setIsAddStopOpen] = useState(false);
  const [isInviteMemberOpen, setIsInviteMemberOpen] = useState(false);
  const [isSettleOpen, setIsSettleOpen] = useState(false);

  // Active trip resolution
  const activeTrip = trips.find((t) => t.id === activeTripId) || trips[0];

  // Action Handlers
  const handleCreateTrip = (newTripData: Partial<Trip>) => {
    const newTrip: Trip = {
      id: `trip-${Date.now()}`,
      title: newTripData.title || 'New Expedition',
      destination: newTripData.destination || 'Global',
      description: newTripData.description || 'A collaborative trip planned with TripSplit.',
      emoji: newTripData.emoji || '✈️',
      startDate: newTripData.startDate || '2026-07-01',
      endDate: newTripData.endDate || '2026-07-10',
      currency: newTripData.currency || 'USD',
      status: 'planning',
      totalBudget: newTripData.totalBudget || 3000,
      totalSpent: 0,
      members: [
        {
          id: `mem-${Date.now()}`,
          name: 'Alex Rivera (You)',
          email: 'alex@example.com',
          avatar: 'https://images.unsplash.com/photo-1534528741775-53994a69daeb?w=150&auto=format&fit=crop&q=80',
          role: 'admin',
          joinDate: newTripData.startDate || '2026-07-01',
          leaveDate: newTripData.endDate || '2026-07-10',
          isMidTripJoiner: false,
          isEarlyLeaver: false,
          paidTotal: 0,
          shareTotal: 0,
          netBalance: 0,
        },
      ],
      stops: [
        {
          id: `stop-${Date.now()}-1`,
          name: newTripData.destination?.split(',')[0] || 'Origin City',
          location: newTripData.destination || 'Origin Location',
          arrivalDate: newTripData.startDate || '2026-07-01',
          departureDate: newTripData.endDate || '2026-07-10',
          order: 1,
        },
      ],
      expenses: [],
      settlementPlan: [],
    };

    setTrips([newTrip, ...trips]);
    setActiveTripId(newTrip.id);
    setCurrentPage('trip-overview');
  };

  const handleAddExpense = (newExpenseData: Partial<Expense>) => {
    const amount = newExpenseData.amount || 0;
    const expense: Expense = {
      id: `exp-${Date.now()}`,
      tripId: activeTrip.id,
      title: newExpenseData.title || 'Shared Expense',
      amount,
      category: newExpenseData.category || 'other',
      paidByMemberId: newExpenseData.paidByMemberId || activeTrip.members[0]?.id,
      date: newExpenseData.date || new Date().toISOString().split('T')[0],
      splitType: newExpenseData.splitType || 'equal',
      splits: newExpenseData.splits || [],
      notes: newExpenseData.notes,
    };

    const updatedTrips = trips.map((t) => {
      if (t.id !== activeTrip.id) return t;
      return {
        ...t,
        totalSpent: t.totalSpent + amount,
        expenses: [expense, ...t.expenses],
      };
    });

    setTrips(updatedTrips);
  };

  const handleAddStop = (newStop: RouteStop) => {
    const updatedTrips = trips.map((t) => {
      if (t.id !== activeTrip.id) return t;
      return {
        ...t,
        stops: [...t.stops, newStop],
      };
    });
    setTrips(updatedTrips);
  };

  const handleInviteMember = (newMemberData: Partial<TripMember>) => {
    const newMember: TripMember = {
      id: `mem-${Date.now()}`,
      name: newMemberData.name || 'Travel Companion',
      email: newMemberData.email || 'friend@example.com',
      avatar: newMemberData.avatar || '',
      role: newMemberData.role || 'member',
      joinDate: activeTrip.startDate,
      leaveDate: activeTrip.endDate,
      isMidTripJoiner: Boolean(newMemberData.isMidTripJoiner),
      isEarlyLeaver: Boolean(newMemberData.isEarlyLeaver),
      joinStopId: newMemberData.joinStopId,
      leaveStopId: newMemberData.leaveStopId,
      paidTotal: 0,
      shareTotal: 0,
      netBalance: 0,
    };

    const updatedTrips = trips.map((t) => {
      if (t.id !== activeTrip.id) return t;
      return {
        ...t,
        members: [...t.members, newMember],
      };
    });
    setTrips(updatedTrips);
  };

  const handleConfirmSettlement = (transactionId: string) => {
    const updatedTrips = trips.map((t) => {
      if (t.id !== activeTrip.id) return t;
      return {
        ...t,
        settlementPlan: t.settlementPlan.map((s) =>
          s.id === transactionId ? { ...s, status: 'settled' as const } : s
        ),
      };
    });
    setTrips(updatedTrips);
  };

  const handleSettleAll = () => {
    const updatedTrips = trips.map((t) => {
      if (t.id !== activeTrip.id) return t;
      return {
        ...t,
        settlementPlan: t.settlementPlan.map((s) => ({ ...s, status: 'settled' as const })),
      };
    });
    setTrips(updatedTrips);
  };

  const { displayName, email, initials } = getUserDisplayInfo(user);

  return (
    <div className="min-h-screen bg-[#E8F5FF] text-[#172B4D] flex flex-col lg:flex-row antialiased font-sans">
      {/* Desktop Sidebar */}
      <Sidebar
        currentPage={currentPage}
        onNavigate={setCurrentPage}
        activeTrip={activeTrip}
        trips={trips}
        onSelectTrip={setActiveTripId}
        onOpenCreateTrip={() => setIsCreateTripOpen(true)}
        userDisplayName={displayName}
        userEmail={email}
        userInitials={initials}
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
          onSelectTrip={setActiveTripId}
          onOpenCreateTrip={() => setIsCreateTripOpen(true)}
          onOpenAddExpense={() => setIsAddExpenseOpen(true)}
          userDisplayName={displayName}
          userEmail={email}
          userInitials={initials}
          onSignOut={onSignOut}
          isSigningOut={isSigningOut}
        />

        {/* Desktop Sticky Header */}
        <Header
          currentPage={currentPage}
          activeTrip={activeTrip}
          onOpenCreateTrip={() => setIsCreateTripOpen(true)}
          onOpenAddExpense={() => setIsAddExpenseOpen(true)}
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
          {currentPage === 'dashboard' && (
            <DashboardView
              trips={trips}
              activeTrip={activeTrip}
              onNavigate={setCurrentPage}
              onSelectTrip={setActiveTripId}
              onOpenCreateTrip={() => setIsCreateTripOpen(true)}
              onOpenAddExpense={() => setIsAddExpenseOpen(true)}
            />
          )}

          {currentPage === 'my-trips' && (
            <MyTripsView
              trips={trips}
              onSelectTrip={setActiveTripId}
              onNavigate={setCurrentPage}
              onOpenCreateTrip={() => setIsCreateTripOpen(true)}
            />
          )}

          {currentPage === 'trip-overview' && (
            <TripOverviewView
              trip={activeTrip}
              onNavigate={setCurrentPage}
              onOpenInvite={() => setIsInviteMemberOpen(true)}
              onOpenAddStop={() => setIsAddStopOpen(true)}
              onOpenAddExpense={() => setIsAddExpenseOpen(true)}
            />
          )}

          {currentPage === 'route-planner' && (
            <RoutePlannerView
              trip={activeTrip}
              onOpenAddStop={() => setIsAddStopOpen(true)}
              onUpdateStopTransport={() => {}}
            />
          )}

          {currentPage === 'expenses' && (
            <ExpensesView
              trip={activeTrip}
              onOpenAddExpense={() => setIsAddExpenseOpen(true)}
            />
          )}

          {currentPage === 'live-balances' && (
            <LiveBalancesView
              trip={activeTrip}
              onOpenSettle={() => setIsSettleOpen(true)}
            />
          )}

          {currentPage === 'analytics-settlement' && (
            <AnalyticsSettlementView
              trip={activeTrip}
              onOpenSettle={() => setIsSettleOpen(true)}
              onSettleAll={handleSettleAll}
            />
          )}
        </main>
      </div>

      {/* Global Interactive Modals */}
      <CreateTripModal
        isOpen={isCreateTripOpen}
        onClose={() => setIsCreateTripOpen(false)}
        onCreateTrip={handleCreateTrip}
      />

      <AddExpenseModal
        isOpen={isAddExpenseOpen}
        onClose={() => setIsAddExpenseOpen(false)}
        members={activeTrip.members}
        currency={activeTrip.currency}
        onAddExpense={handleAddExpense}
      />

      <AddStopModal
        isOpen={isAddStopOpen}
        onClose={() => setIsAddStopOpen(false)}
        nextOrder={activeTrip.stops.length + 1}
        onAddStop={handleAddStop}
      />

      <InviteMemberModal
        isOpen={isInviteMemberOpen}
        onClose={() => setIsInviteMemberOpen(false)}
        stops={activeTrip.stops}
        onInvite={handleInviteMember}
      />

      <SettleModal
        isOpen={isSettleOpen}
        onClose={() => setIsSettleOpen(false)}
        transactions={activeTrip.settlementPlan}
        members={activeTrip.members}
        currency={activeTrip.currency}
        onConfirmSettlement={handleConfirmSettlement}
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
      user={user}
      onSignOut={handleSignOut}
      isSigningOut={isSigningOut}
      signOutError={signOutError}
      onDismissSignOutError={() => setSignOutError(null)}
    />
  );
}
