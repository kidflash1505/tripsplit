import React, { useMemo, useState } from 'react';
import {
  ArrowLeft,
  Bike,
  Bus,
  Car,
  Footprints,
  Map as MapIcon,
  MapPin,
  PieChart,
  Plane,
  Plus,
  Receipt,
  RotateCcw,
  Scale,
  Ship,
  Sparkles,
  Train,
  Users,
} from 'lucide-react';
import { AddExpenseModal } from '../components/modals/AddExpenseModal';
import { Avatar } from '../components/ui/Avatar';
import { Badge } from '../components/ui/Badge';
import { Button } from '../components/ui/Button';
import { Card, CardContent, CardHeader, CardTitle } from '../components/ui/Card';
import { DestinationImage } from '../components/ui/DestinationImage';
import { formatMinorUnits } from '../lib/currency';
import {
  createRajasthanDemoState,
  insertAjmerDemoStop,
  type RajasthanDemoState,
} from '../lib/demoTripData';
import { EXPENSE_CATEGORY_LABELS } from '../lib/expenseSplitting';
import { sortTripStops, TRANSPORT_MODE_LABELS } from '../lib/routeFormatting';
import { LiveBalancesView } from './LiveBalancesView';
import { AnalyticsSettlementView } from './AnalyticsSettlementView';
import type {
  CreateExpenseInput,
  CreateSettlementInput,
  ExpenseWithParticipants,
  NavigationPage,
  SettlementRecord,
  TransportMode,
  TripLeg,
  TripStatus,
  TripStop,
  UpdateExpenseInput,
} from '../types/trip';

export interface DemoWorkspaceViewProps {
  onExitDemo: () => void;
  isAuthenticated?: boolean;
}

type DemoTab = 'route' | 'expenses' | 'balances' | 'analytics';

const MODE_ICONS: Record<TransportMode, React.ReactNode> = {
  flight: <Plane className="w-3.5 h-3.5" />,
  train: <Train className="w-3.5 h-3.5" />,
  car: <Car className="w-3.5 h-3.5" />,
  bus: <Bus className="w-3.5 h-3.5" />,
  bike: <Bike className="w-3.5 h-3.5" />,
  ferry: <Ship className="w-3.5 h-3.5" />,
  walking: <Footprints className="w-3.5 h-3.5" />,
};

export const DemoWorkspaceView: React.FC<DemoWorkspaceViewProps> = ({
  onExitDemo,
  isAuthenticated = false,
}) => {
  const [state, setState] = useState<RajasthanDemoState>(() => createRajasthanDemoState());
  const [activeTab, setActiveTab] = useState<DemoTab>('route');
  const [isExpenseModalOpen, setIsExpenseModalOpen] = useState(false);
  const [editingExpense, setEditingExpense] = useState<ExpenseWithParticipants | null>(null);

  const orderedStops = useMemo(() => sortTripStops(state.stops), [state.stops]);
  const memberById = useMemo(
    () => new Map(state.trip.members.map((m) => [m.id, m])),
    [state.trip.members],
  );
  const stopNameById = useMemo(
    () => new Map(orderedStops.map((s) => [s.id, s.name])),
    [orderedStops],
  );

  const consecutiveLegs = useMemo(() => {
    const legByPair = new Map<string, TripLeg>();
    for (const item of state.legs) {
      legByPair.set(`${item.fromStopId}->${item.toStopId}`, item);
    }
    const result: Array<{ from: TripStop; to: TripStop; leg: TripLeg | null }> = [];
    for (let i = 0; i < orderedStops.length - 1; i += 1) {
      const from = orderedStops[i];
      const to = orderedStops[i + 1];
      result.push({ from, to, leg: legByPair.get(`${from.id}->${to.id}`) ?? null });
    }
    return result;
  }, [orderedStops, state.legs]);

  const handleResetDemo = () => {
    setState(createRajasthanDemoState());
    setEditingExpense(null);
    setIsExpenseModalOpen(false);
  };

  const handleInsertAjmer = () => {
    setState((prev) => insertAjmerDemoStop(prev));
  };

  const handleSwitchLegMode = (legId: string, mode: TransportMode) => {
    setState((prev) => ({
      ...prev,
      legs: prev.legs.map((leg) =>
        leg.id === legId
          ? {
              ...leg,
              transportMode: mode,
              updatedAt: new Date().toISOString(),
            }
          : leg,
      ),
    }));
  };

  const handleCreateDemoExpense = async (input: CreateExpenseInput) => {
    const nowIso = new Date().toISOString();
    const expenseId = `demo-exp-${Date.now()}`;
    const created: ExpenseWithParticipants = {
      id: expenseId,
      tripId: state.trip.id,
      stopId: input.stopId ?? null,
      paidByMemberId: input.paidByMemberId,
      title: input.title,
      amountMinor: input.amountMinor,
      currency: state.trip.currency,
      category: input.category,
      expenseDate: input.expenseDate,
      splitType: input.splitType,
      notes: input.notes,
      receiptUrl: input.receiptUrl ?? null,
      isAdvance: Boolean(input.isAdvance),
      adminAttendanceOverride: Boolean(input.adminAttendanceOverride),
      createdBy: state.currentUserId,
      createdAt: nowIso,
      updatedAt: nowIso,
      participants: input.participants.map((p, idx) => ({
        id: `demo-ep-${Date.now()}-${idx}`,
        expenseId,
        tripId: state.trip.id,
        memberId: p.memberId,
        shareMinor: p.shareMinor,
        createdAt: nowIso,
        updatedAt: nowIso,
      })),
    };
    setState((prev) => ({
      ...prev,
      expenses: [created, ...prev.expenses],
    }));
  };

  const handleUpdateDemoExpense = async (expenseId: string, input: UpdateExpenseInput) => {
    const nowIso = new Date().toISOString();
    setState((prev) => ({
      ...prev,
      expenses: prev.expenses.map((exp) =>
        exp.id === expenseId
          ? {
              ...exp,
              title: input.title,
              amountMinor: input.amountMinor,
              category: input.category,
              paidByMemberId: input.paidByMemberId,
              expenseDate: input.expenseDate,
              splitType: input.splitType,
              stopId: input.stopId ?? null,
              notes: input.notes,
              receiptUrl: input.receiptUrl ?? null,
              isAdvance: Boolean(input.isAdvance),
              adminAttendanceOverride: Boolean(input.adminAttendanceOverride),
              updatedAt: nowIso,
              participants: input.participants.map((p, idx) => ({
                id: `demo-ep-upd-${Date.now()}-${idx}`,
                expenseId,
                tripId: prev.trip.id,
                memberId: p.memberId,
                shareMinor: p.shareMinor,
                createdAt: nowIso,
                updatedAt: nowIso,
              })),
            }
          : exp,
      ),
    }));
  };

  const handleRecordDemoSettlement = async (input: CreateSettlementInput) => {
    const nowIso = new Date().toISOString();
    const status = input.status ?? 'settled';
    const record: SettlementRecord = {
      id: `demo-stl-${Date.now()}`,
      tripId: state.trip.id,
      fromMemberId: input.fromMemberId,
      toMemberId: input.toMemberId,
      amountMinor: input.amountMinor,
      currency: state.trip.currency,
      status,
      paymentMethod: input.paymentMethod ?? 'UPI',
      paymentReference: input.paymentReference ?? '',
      settledAt: status === 'settled' ? nowIso : null,
      recordedBy: state.currentUserId,
      reversesSettlementId: null,
      createdAt: nowIso,
      updatedAt: nowIso,
    };
    setState((prev) => ({
      ...prev,
      settlements: [record, ...prev.settlements],
    }));
  };

  const handleUpdateDemoSettlementStatus = async (
    settlementId: string,
    nextStatus: 'settled' | 'cancelled',
  ) => {
    const nowIso = new Date().toISOString();
    setState((prev) => ({
      ...prev,
      settlements: prev.settlements.map((s) =>
        s.id === settlementId
          ? {
              ...s,
              status: nextStatus,
              settledAt: nextStatus === 'settled' ? nowIso : null,
              updatedAt: nowIso,
            }
          : s,
      ),
    }));
  };

  const handleReverseDemoSettlement = async (original: SettlementRecord) => {
    const nowIso = new Date().toISOString();
    const reversal: SettlementRecord = {
      id: `demo-stl-rev-${Date.now()}`,
      tripId: state.trip.id,
      fromMemberId: original.toMemberId,
      toMemberId: original.fromMemberId,
      amountMinor: original.amountMinor,
      currency: original.currency,
      status: 'settled',
      paymentMethod: original.paymentMethod || 'Reversal',
      paymentReference: original.paymentReference
        ? `Reversal of ${original.paymentReference}`
        : `Reversal #${original.id.slice(-6)}`,
      settledAt: nowIso,
      recordedBy: state.currentUserId,
      reversesSettlementId: original.id,
      createdAt: nowIso,
      updatedAt: nowIso,
    };
    setState((prev) => ({
      ...prev,
      settlements: [reversal, ...prev.settlements],
    }));
  };

  const handleUpdateDemoTripStatus = async (_tripId: string, status: TripStatus) => {
    setState((prev) => ({
      ...prev,
      trip: {
        ...prev.trip,
        status,
        updatedAt: new Date().toISOString(),
      },
    }));
  };

  const handleInnerNavigate = (page: NavigationPage) => {
    if (page === 'live-balances') setActiveTab('balances');
    else if (page === 'analytics-settlement') setActiveTab('analytics');
    else if (page === 'expenses') setActiveTab('expenses');
    else setActiveTab('route');
  };

  return (
    <div className="min-h-screen bg-canvas text-ink antialiased font-sans">
      {/* Sticky Demo Isolation Banner */}
      <div className="bg-brand text-brand-fg border-b border-white/15 sticky top-0 z-30">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex items-center gap-2.5 min-w-0">
            <span className="w-8 h-8 rounded-xl bg-white/15 border border-white/20 flex items-center justify-center shrink-0">
              <Sparkles className="w-4 h-4 text-[#F4A261]" />
            </span>
            <div className="min-w-0">
              <p className="text-xs sm:text-sm font-bold text-white truncate">
                Interactive Competition Demo — Isolated Sample Data
              </p>
              <p className="text-[11px] text-white/80 truncate">
                All edits, stops, splits, and settlements run in local sandbox state without touching
                any live account.
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <Button
              type="button"
              variant="hero"
              size="sm"
              leftIcon={<RotateCcw className="w-3.5 h-3.5" />}
              onClick={handleResetDemo}
            >
              Reset Demo
            </Button>
            <Button
              type="button"
              variant="accent"
              size="sm"
              leftIcon={<ArrowLeft className="w-3.5 h-3.5" />}
              onClick={onExitDemo}
            >
              {isAuthenticated ? 'Back to My Workspace' : 'Sign In / Register'}
            </Button>
          </div>
        </div>
      </div>

      <main className="max-w-7xl mx-auto px-4 sm:px-6 py-6 sm:py-8 space-y-6">
        {/* Hero Card */}
        <section className="relative overflow-hidden rounded-3xl hero-gradient text-white shadow-lg border border-border-main">
          <DestinationImage
            coverImageUrl={state.trip.coverImageUrl}
            destination={state.trip.destination}
            title={state.trip.title}
            fallbackEmoji={state.trip.emoji}
            priority
            className="absolute inset-0 w-full h-full object-cover opacity-45"
          />
          <div className="absolute inset-0 bg-gradient-to-t from-black/85 via-black/55 to-black/35 pointer-events-none" />
          <div className="relative z-10 p-6 sm:p-8 flex flex-col lg:flex-row lg:items-end justify-between gap-4">
            <div className="space-y-1.5">
              <div className="flex flex-wrap items-center gap-2">
                <Badge variant="orange" size="sm">
                  Rajasthan Sample Itinerary
                </Badge>
                <Badge variant="green" size="sm">
                  {state.trip.status}
                </Badge>
                <span className="text-xs font-mono text-white/90">
                  {state.trip.startDate} → {state.trip.endDate}
                </span>
              </div>
              <h1 className="font-display text-3xl sm:text-4xl text-white">
                {state.trip.emoji} {state.trip.title}
              </h1>
              <p className="text-xs sm:text-sm text-white/90 flex items-center gap-1.5">
                <MapPin className="w-4 h-4 text-[#F4A261] shrink-0" />
                <span>
                  {state.trip.origin} → {orderedStops.map((s) => s.name).join(' → ')}
                </span>
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              {!state.ajmerInserted && (
                <Button
                  type="button"
                  variant="accent"
                  size="sm"
                  leftIcon={<Plus className="w-3.5 h-3.5" />}
                  onClick={handleInsertAjmer}
                >
                  Insert Ajmer Stop (Bike Leg)
                </Button>
              )}
              <Button
                type="button"
                variant="hero"
                size="sm"
                leftIcon={<Plus className="w-3.5 h-3.5" />}
                onClick={() => {
                  setEditingExpense(null);
                  setIsExpenseModalOpen(true);
                }}
              >
                Add Demo Expense
              </Button>
            </div>
          </div>
        </section>

        {/* Demo Section Switcher */}
        <div className="flex flex-wrap gap-2 p-1.5 rounded-2xl bg-surface border border-border-main shadow-2xs">
          {[
            { id: 'route' as DemoTab, label: 'Route & Travelers', icon: <MapIcon className="w-4 h-4" /> },
            {
              id: 'expenses' as DemoTab,
              label: `Expenses (${state.expenses.length})`,
              icon: <Receipt className="w-4 h-4" />,
            },
            { id: 'balances' as DemoTab, label: 'Live Balances', icon: <Scale className="w-4 h-4" /> },
            {
              id: 'analytics' as DemoTab,
              label: 'Analytics & Settlement',
              icon: <PieChart className="w-4 h-4" />,
            },
          ].map((tab) => {
            const active = activeTab === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => setActiveTab(tab.id)}
                className={`flex items-center gap-2 px-4 py-2 rounded-xl text-xs font-bold transition-all ${
                  active
                    ? 'bg-brand text-brand-fg shadow-xs'
                    : 'text-ink-secondary hover:bg-subtle hover:text-ink'
                }`}
              >
                {tab.icon}
                <span>{tab.label}</span>
              </button>
            );
          })}
        </div>

        {/* Route & Travelers Tab */}
        {activeTab === 'route' && (
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
            <div className="lg:col-span-8 space-y-4">
              {orderedStops.map((stop, idx) => {
                const connector = consecutiveLegs[idx];
                return (
                  <div key={stop.id} className="space-y-3">
                    <Card padding="sm">
                      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                        <div className="flex items-center gap-3">
                          <span className="w-7 h-7 rounded-lg bg-brand text-brand-fg font-mono text-xs font-extrabold flex items-center justify-center shrink-0">
                            {idx + 1}
                          </span>
                          <div>
                            <h3 className="font-display text-lg text-ink">{stop.name}</h3>
                            <p className="text-xs text-ink-secondary">{stop.notes}</p>
                          </div>
                        </div>
                        <span className="font-mono text-xs text-ink-muted shrink-0">
                          {stop.arrivalDate} → {stop.departureDate}
                        </span>
                      </div>
                    </Card>

                    {connector && connector.leg && (
                      <div className="ml-6 p-3.5 rounded-2xl bg-subtle/75 border border-border-main space-y-2.5">
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <div className="flex items-center gap-2">
                            <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-brand text-brand-fg text-xs font-bold">
                              <span className="text-accent">
                                {MODE_ICONS[connector.leg.transportMode]}
                              </span>
                              <span>{TRANSPORT_MODE_LABELS[connector.leg.transportMode]}</span>
                            </span>
                            <span className="text-xs font-bold text-ink">
                              {connector.from.name} → {connector.to.name}
                            </span>
                          </div>
                          <span className="font-mono text-xs font-bold text-positive">
                            Est. {formatMinorUnits(connector.leg.estimatedCostMinor, 'INR')}
                          </span>
                        </div>

                        <div className="flex flex-wrap items-center gap-1.5">
                          <span className="text-[11px] text-ink-muted mr-1">Switch mode:</span>
                          {(['bike', 'car', 'train', 'bus', 'flight'] as TransportMode[]).map(
                            (mode) => (
                              <button
                                key={mode}
                                type="button"
                                onClick={() => handleSwitchLegMode(connector.leg!.id, mode)}
                                className={`inline-flex items-center gap-1 px-2 py-1 rounded-lg text-[11px] font-semibold border transition-colors ${
                                  connector.leg?.transportMode === mode
                                    ? 'bg-brand text-brand-fg border-brand'
                                    : 'bg-surface text-ink-secondary border-border-main hover:text-ink'
                                }`}
                              >
                                {MODE_ICONS[mode]}
                                <span>{TRANSPORT_MODE_LABELS[mode]}</span>
                              </button>
                            ),
                          )}
                        </div>
                      </div>
                    )}
                  </div>
                );
              })}
            </div>

            <div className="lg:col-span-4 space-y-4">
              <Card>
                <CardHeader>
                  <CardTitle className="flex items-center gap-2 text-base">
                    <Users className="w-4 h-4 text-brand" />
                    <span>Traveler Attendance Windows</span>
                  </CardTitle>
                </CardHeader>
                <CardContent className="space-y-3">
                  {state.trip.members.map((member) => (
                    <div
                      key={member.id}
                      className="p-3 rounded-xl bg-subtle/60 border border-border-soft flex items-center justify-between gap-2"
                    >
                      <div className="flex items-center gap-2.5 min-w-0">
                        <Avatar name={member.displayName} size="xs" />
                        <div className="min-w-0">
                          <p className="text-xs font-bold text-ink truncate">{member.displayName}</p>
                          <p className="font-mono text-[11px] text-ink-muted">
                            {member.joinDate} → {member.leaveDate}
                          </p>
                        </div>
                      </div>
                      <div className="shrink-0">
                        {member.isMidTripJoiner ? (
                          <Badge variant="orange" size="sm">
                            Joins Pushkar
                          </Badge>
                        ) : member.isEarlyLeaver ? (
                          <Badge variant="orange" size="sm">
                            Leaves Dec 14
                          </Badge>
                        ) : (
                          <Badge variant="sky" size="sm">
                            {member.role}
                          </Badge>
                        )}
                      </div>
                    </div>
                  ))}
                </CardContent>
              </Card>
            </div>
          </div>
        )}

        {/* Expenses Tab */}
        {activeTab === 'expenses' && (
          <Card>
            <CardHeader>
              <CardTitle>Attendance-Aware Expenses ({state.expenses.length})</CardTitle>
              <Button
                type="button"
                variant="accent"
                size="sm"
                leftIcon={<Plus className="w-3.5 h-3.5" />}
                onClick={() => {
                  setEditingExpense(null);
                  setIsExpenseModalOpen(true);
                }}
              >
                Add Expense
              </Button>
            </CardHeader>
            <CardContent className="divide-y divide-border-soft p-0">
              {state.expenses.map((expense) => {
                const payer = memberById.get(expense.paidByMemberId);
                const stopName = expense.stopId ? stopNameById.get(expense.stopId) : null;
                return (
                  <div key={expense.id} className="p-4 sm:p-5 space-y-2.5">
                    <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-2">
                      <div className="space-y-1">
                        <div className="flex flex-wrap items-center gap-2">
                          <h3 className="text-sm font-extrabold text-ink">{expense.title}</h3>
                          <Badge variant="sky" size="sm">
                            {EXPENSE_CATEGORY_LABELS[expense.category]}
                          </Badge>
                          <Badge variant="azure" size="sm">
                            {expense.splitType === 'equal' ? 'Equal Split' : 'Exact Split'}
                          </Badge>
                          {expense.isAdvance && (
                            <Badge variant="orange" size="sm">
                              Advance
                            </Badge>
                          )}
                          {expense.adminAttendanceOverride && (
                            <Badge variant="red" size="sm">
                              Admin Override
                            </Badge>
                          )}
                          {stopName && (
                            <Badge variant="neutral" size="sm">
                              {stopName}
                            </Badge>
                          )}
                        </div>
                        <p className="text-xs text-ink-secondary">
                          Paid by <strong className="text-ink">{payer?.displayName ?? 'Member'}</strong>{' '}
                          · <span className="font-mono">{expense.expenseDate}</span>
                          {expense.notes ? ` · ${expense.notes}` : ''}
                        </p>
                      </div>

                      <div className="flex items-center gap-3 shrink-0">
                        <span className="font-mono text-base font-extrabold text-ink tabular-nums">
                          {formatMinorUnits(expense.amountMinor, 'INR')}
                        </span>
                        <Button
                          type="button"
                          variant="outline"
                          size="sm"
                          onClick={() => {
                            setEditingExpense(expense);
                            setIsExpenseModalOpen(true);
                          }}
                        >
                          Edit
                        </Button>
                      </div>
                    </div>

                    <div className="flex flex-wrap gap-2">
                      {expense.participants.map((p) => (
                        <span
                          key={p.id}
                          className="text-[11px] font-medium px-2.5 py-1 rounded-lg bg-subtle border border-border-main text-ink"
                        >
                          {memberById.get(p.memberId)?.displayName ?? 'Member'}:{' '}
                          <strong className="font-mono tabular-nums">
                            {formatMinorUnits(p.shareMinor, 'INR')}
                          </strong>
                        </span>
                      ))}
                    </div>
                  </div>
                );
              })}
            </CardContent>
          </Card>
        )}

        {/* Live Balances Tab */}
        {activeTab === 'balances' && (
          <LiveBalancesView
            trip={state.trip}
            currentUserId={state.currentUserId}
            expenses={state.expenses}
            settlements={state.settlements}
            isLoading={false}
            error={null}
            onRetry={handleResetDemo}
            onOpenCreateTrip={() => {}}
            onNavigate={handleInnerNavigate}
            onRecordSettlement={handleRecordDemoSettlement}
          />
        )}

        {/* Analytics & Settlement Tab */}
        {activeTab === 'analytics' && (
          <AnalyticsSettlementView
            trip={state.trip}
            currentUserId={state.currentUserId}
            expenses={state.expenses}
            settlements={state.settlements}
            isLoading={false}
            error={null}
            onRetry={handleResetDemo}
            onOpenCreateTrip={() => {}}
            onNavigate={handleInnerNavigate}
            onRecordSettlement={handleRecordDemoSettlement}
            onUpdateSettlementStatus={handleUpdateDemoSettlementStatus}
            onReverseSettlement={handleReverseDemoSettlement}
            onUpdateTripStatus={handleUpdateDemoTripStatus}
          />
        )}
      </main>

      <AddExpenseModal
        isOpen={isExpenseModalOpen}
        onClose={() => {
          setIsExpenseModalOpen(false);
          setEditingExpense(null);
        }}
        trip={state.trip}
        stops={orderedStops}
        currentUserId={state.currentUserId}
        editingExpense={editingExpense}
        onCreateExpense={handleCreateDemoExpense}
        onUpdateExpense={handleUpdateDemoExpense}
      />
    </div>
  );
};
