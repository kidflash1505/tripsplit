import React, { useState } from 'react';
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
import { CreateTripModal } from './components/modals/CreateTripModal';
import { AddExpenseModal } from './components/modals/AddExpenseModal';
import { AddStopModal } from './components/modals/AddStopModal';
import { InviteMemberModal } from './components/modals/InviteMemberModal';
import { SettleModal } from './components/modals/SettleModal';
import { DesignSpecsModal } from './components/design/DesignSpecsModal';
import { SAMPLE_TRIPS } from './data/sampleData';
import { Trip, NavigationPage, RouteStop, TripMember, Expense } from './types/trip';
import { Smartphone, Monitor, Sparkles } from 'lucide-react';

export default function App() {
  const [currentPage, setCurrentPage] = useState<NavigationPage>('dashboard');
  const [trips, setTrips] = useState<Trip[]>(SAMPLE_TRIPS);
  const [activeTripId, setActiveTripId] = useState<string>('trip-euro-2026');
  const [previewDevice, setPreviewDevice] = useState<'desktop' | 'mobile'>('desktop');

  // Modal open states
  const [isCreateTripOpen, setIsCreateTripOpen] = useState(false);
  const [isAddExpenseOpen, setIsAddExpenseOpen] = useState(false);
  const [isAddStopOpen, setIsAddStopOpen] = useState(false);
  const [isInviteMemberOpen, setIsInviteMemberOpen] = useState(false);
  const [isSettleOpen, setIsSettleOpen] = useState(false);
  const [isDesignSpecsOpen, setIsDesignSpecsOpen] = useState(false);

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

  const renderActiveView = () => {
    switch (currentPage) {
      case 'dashboard':
        return (
          <DashboardView
            trips={trips}
            activeTrip={activeTrip}
            onNavigate={setCurrentPage}
            onSelectTrip={setActiveTripId}
            onOpenCreateTrip={() => setIsCreateTripOpen(true)}
            onOpenAddExpense={() => setIsAddExpenseOpen(true)}
            onOpenDesignSpecs={() => setIsDesignSpecsOpen(true)}
          />
        );
      case 'my-trips':
        return (
          <MyTripsView
            trips={trips}
            onSelectTrip={setActiveTripId}
            onNavigate={setCurrentPage}
            onOpenCreateTrip={() => setIsCreateTripOpen(true)}
          />
        );
      case 'trip-overview':
        return (
          <TripOverviewView
            trip={activeTrip}
            onNavigate={setCurrentPage}
            onOpenInvite={() => setIsInviteMemberOpen(true)}
            onOpenAddStop={() => setIsAddStopOpen(true)}
            onOpenAddExpense={() => setIsAddExpenseOpen(true)}
          />
        );
      case 'route-planner':
        return (
          <RoutePlannerView
            trip={activeTrip}
            onOpenAddStop={() => setIsAddStopOpen(true)}
            onUpdateStopTransport={() => {}}
          />
        );
      case 'expenses':
        return (
          <ExpensesView
            trip={activeTrip}
            onOpenAddExpense={() => setIsAddExpenseOpen(true)}
          />
        );
      case 'live-balances':
        return (
          <LiveBalancesView
            trip={activeTrip}
            onOpenSettle={() => setIsSettleOpen(true)}
          />
        );
      case 'analytics-settlement':
        return (
          <AnalyticsSettlementView
            trip={activeTrip}
            onOpenSettle={() => setIsSettleOpen(true)}
            onSettleAll={handleSettleAll}
          />
        );
    }
  };

  return (
    <div className="min-h-screen bg-[#F0F7FF] text-[#1E293B] flex flex-col lg:flex-row antialiased font-sans">
      {/* Desktop Navigation Sidebar (shown in standard desktop mode) */}
      {previewDevice === 'desktop' && (
        <Sidebar
          currentPage={currentPage}
          onNavigate={setCurrentPage}
          activeTrip={activeTrip}
          trips={trips}
          onSelectTrip={setActiveTripId}
          onOpenCreateTrip={() => setIsCreateTripOpen(true)}
          onOpenDesignSpecs={() => setIsDesignSpecsOpen(true)}
        />
      )}

      {/* Main Viewport */}
      <div className="flex-1 flex flex-col min-w-0">
        {/* Mobile Navigation Header & Drawer (native mobile screen or phone viewport) */}
        <MobileNav
          currentPage={currentPage}
          onNavigate={setCurrentPage}
          activeTrip={activeTrip}
          trips={trips}
          onSelectTrip={setActiveTripId}
          onOpenCreateTrip={() => setIsCreateTripOpen(true)}
          onOpenAddExpense={() => setIsAddExpenseOpen(true)}
          onOpenDesignSpecs={() => setIsDesignSpecsOpen(true)}
        />

        {/* Desktop Sticky Header with Device Toggle */}
        <Header
          currentPage={currentPage}
          activeTrip={activeTrip}
          previewDevice={previewDevice}
          onToggleDevice={setPreviewDevice}
          onOpenCreateTrip={() => setIsCreateTripOpen(true)}
          onOpenAddExpense={() => setIsAddExpenseOpen(true)}
          onOpenDesignSpecs={() => setIsDesignSpecsOpen(true)}
        />

        {/* Device Mode Switch: If 'mobile' mode selected on desktop, render inside a mobile frame */}
        {previewDevice === 'mobile' ? (
          <div className="flex-1 py-8 px-4 flex flex-col items-center justify-center bg-[#E5F2FE]/80">
            <div className="mb-4 flex items-center gap-3">
              <span className="text-xs font-bold uppercase tracking-wider text-[#0B1238]">
                Mobile UI Frame (iPhone 15 Pro · 393 × 852)
              </span>
              <button
                onClick={() => setPreviewDevice('desktop')}
                className="text-xs font-bold text-[#0284C7] bg-white px-2.5 py-1 rounded-lg border border-[#D4E7FA] shadow-xs cursor-pointer"
              >
                Switch to Full Desktop
              </button>
            </div>

            {/* Simulated Mobile Device Frame */}
            <div className="w-[393px] h-[840px] bg-[#F0F7FF] rounded-[48px] border-[10px] border-[#0B1238] shadow-[0_25px_70px_rgba(11,18,56,0.35)] overflow-hidden flex flex-col relative">
              {/* Dynamic Island & Speaker */}
              <div className="h-8 bg-white flex items-center justify-between px-6 pt-1 select-none shrink-0 border-b border-[#F0F7FF]">
                <span className="text-[11px] font-bold text-[#0B1238]">9:41</span>
                <div className="w-20 h-4 bg-[#0B1238] rounded-full mx-auto" />
                <span className="text-[10px] font-bold text-[#0B1238]">5G · 100%</span>
              </div>

              {/* Mobile Content Scroll Area */}
              <div className="flex-1 overflow-y-auto p-3.5 pb-20">
                {renderActiveView()}
              </div>

              {/* Mobile Frame Bottom Home Indicator */}
              <div className="h-4 bg-white/95 flex items-center justify-center shrink-0">
                <div className="w-28 h-1 bg-[#0B1238]/30 rounded-full" />
              </div>
            </div>
          </div>
        ) : (
          /* Standard Desktop Viewport */
          <main className="flex-1 max-w-7xl mx-auto w-full p-4 sm:p-6 lg:p-8">
            {renderActiveView()}
          </main>
        )}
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

      <DesignSpecsModal
        isOpen={isDesignSpecsOpen}
        onClose={() => setIsDesignSpecsOpen(false)}
      />
    </div>
  );
}
