import React, { useState } from 'react';
import {
  Users,
  MapPin,
  Calendar,
  Wallet,
  Receipt,
  UserPlus,
  ArrowRight,
  ShieldCheck,
  Plane,
  AlertCircle,
} from 'lucide-react';
import { Button } from '../components/ui/Button';
import { Card, CardHeader, CardTitle, CardContent } from '../components/ui/Card';
import { Badge } from '../components/ui/Badge';
import { Trip, NavigationPage } from '../types/trip';

export interface TripOverviewViewProps {
  trip: Trip;
  onNavigate: (page: NavigationPage) => void;
  onOpenInvite: () => void;
  onOpenAddStop: () => void;
  onOpenAddExpense: () => void;
}

export const TripOverviewView: React.FC<TripOverviewViewProps> = ({
  trip,
  onNavigate,
  onOpenInvite,
  onOpenAddExpense,
}) => {
  const [selectedMemberTab, setSelectedMemberTab] = useState<'all' | 'full' | 'partial'>('all');

  const filteredMembers = trip.members.filter((m) => {
    if (selectedMemberTab === 'full') return !m.isMidTripJoiner && !m.isEarlyLeaver;
    if (selectedMemberTab === 'partial') return m.isMidTripJoiner || m.isEarlyLeaver;
    return true;
  });

  return (
    <div className="space-y-6 pb-16 lg:pb-8">
      {/* Trip Header Banner */}
      <div className="bg-white rounded-3xl p-6 sm:p-8 border border-[#BCDDFC] shadow-sm flex flex-col md:flex-row md:items-center justify-between gap-6">
        <div className="flex items-start gap-4">
          <div className="w-16 h-16 rounded-2xl bg-[#E8F5FF] text-3xl flex items-center justify-center shrink-0 border border-[#BCDDFC]">
            {trip.emoji}
          </div>
          <div>
            <div className="flex flex-wrap items-center gap-2 mb-1.5">
              <Badge variant="navy" size="sm">
                {trip.currency} Itinerary
              </Badge>
              <Badge
                variant={
                  trip.status === 'ongoing'
                    ? 'green'
                    : trip.status === 'planning'
                    ? 'orange'
                    : 'neutral'
                }
                size="sm"
              >
                {trip.status}
              </Badge>
              <span className="text-xs text-[#172B4D]/60 flex items-center gap-1">
                <Calendar className="w-3.5 h-3.5 text-[#11145A]" />
                <span>{trip.startDate} — {trip.endDate}</span>
              </span>
            </div>

            <h2 className="text-2xl sm:text-3xl font-extrabold text-[#11145A] tracking-tight">
              {trip.title}
            </h2>
            <p className="text-xs sm:text-sm text-[#172B4D]/70 mt-1 flex items-center gap-1.5">
              <MapPin className="w-4 h-4 text-[#F28C28] shrink-0" />
              <span>{trip.destination}</span>
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          <Button
            variant="outline"
            size="sm"
            onClick={onOpenInvite}
            leftIcon={<UserPlus className="w-4 h-4" />}
          >
            Invite Member
          </Button>
          <Button
            variant="accent"
            size="sm"
            onClick={onOpenAddExpense}
            leftIcon={<Receipt className="w-4 h-4" />}
          >
            Add Expense
          </Button>
        </div>
      </div>

      {/* 4 Summary Stats */}
      <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
        <Card padding="md" className="border border-[#BCDDFC]/70">
          <span className="text-[11px] font-bold uppercase tracking-wider text-[#172B4D]/60">
            Total Budget
          </span>
          <p className="text-xl sm:text-2xl font-extrabold text-[#11145A] mt-1 font-mono tabular-nums">
            ${trip.totalBudget.toLocaleString()}
          </p>
          <span className="text-xs text-[#172B4D]/60">Allocated target</span>
        </Card>

        <Card padding="md" className="border border-[#BCDDFC]/70">
          <span className="text-[11px] font-bold uppercase tracking-wider text-[#172B4D]/60">
            Spent so Far
          </span>
          <p className="text-xl sm:text-2xl font-extrabold text-[#11145A] mt-1 font-mono tabular-nums">
            ${trip.totalSpent.toLocaleString()}
          </p>
          <span className="text-xs text-[#16A36A] font-semibold">
            ${trip.totalBudget - trip.totalSpent} remaining
          </span>
        </Card>

        <Card padding="md" className="border border-[#BCDDFC]/70">
          <span className="text-[11px] font-bold uppercase tracking-wider text-[#172B4D]/60">
            Route Stops
          </span>
          <p className="text-xl sm:text-2xl font-extrabold text-[#11145A] mt-1 tabular-nums">
            {trip.stops.length} Cities
          </p>
          <span className="text-xs text-[#172B4D]/60">4 transit segments</span>
        </Card>

        <Card padding="md" className="border border-[#BCDDFC]/70">
          <span className="text-[11px] font-bold uppercase tracking-wider text-[#172B4D]/60">
            Travel Circle
          </span>
          <p className="text-xl sm:text-2xl font-extrabold text-[#11145A] mt-1 tabular-nums">
            {trip.members.length} Members
          </p>
          <span className="text-xs text-[#172B4D]/60">Flexible participation</span>
        </Card>
      </div>

      {/* Main Grid: Group Members & Route Strip */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        {/* Members Management Card (2 Cols) */}
        <div className="lg:col-span-2 space-y-6">
          <Card className="border border-[#BCDDFC]/80">
            <CardHeader className="flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div>
                <CardTitle className="text-lg flex items-center gap-2">
                  <Users className="w-5 h-5 text-[#11145A]" />
                  <span>Group Membership & Attendance</span>
                </CardTitle>
                <p className="text-xs text-[#172B4D]/70 mt-0.5">
                  TripSplit tracks mid-trip arrivals and early leavers so expense splits are fair and pro-rated.
                </p>
              </div>

              <div className="flex items-center gap-1 p-1 bg-[#D9EEFF]/70 rounded-xl border border-[#BCDDFC]/60">
                {(['all', 'full', 'partial'] as const).map((tab) => (
                  <button
                    key={tab}
                    onClick={() => setSelectedMemberTab(tab)}
                    className={`py-1 px-2.5 rounded-lg text-xs font-semibold capitalize transition-all ${
                      selectedMemberTab === tab
                        ? 'bg-white text-[#11145A] shadow-xs'
                        : 'text-[#172B4D]/70 hover:text-[#11145A]'
                    }`}
                  >
                    {tab === 'all' ? 'All' : tab === 'full' ? 'Full Trip' : 'Mid / Early'}
                  </button>
                ))}
              </div>
            </CardHeader>

            <CardContent className="divide-y divide-[#E8F5FF] p-0">
              {filteredMembers.map((member) => (
                <div
                  key={member.id}
                  className="p-4 sm:p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-3 hover:bg-[#F7FBFF] transition-colors"
                >
                  <div className="flex items-center gap-3.5">
                    <div className="w-10 h-10 rounded-full bg-[#11145A] text-white flex items-center justify-center font-bold text-sm ring-2 ring-[#BCDDFC]/70 shrink-0">
                      {member.name.charAt(0)}
                    </div>
                    <div>
                      <div className="flex items-center gap-2">
                        <span className="text-sm font-bold text-[#11145A]">
                          {member.name}
                        </span>
                        {member.role === 'admin' && (
                          <span className="inline-flex items-center gap-1 text-[10px] font-bold text-[#11145A] bg-[#D9EEFF] px-1.5 py-0.5 rounded">
                            <ShieldCheck className="w-3 h-3 text-[#11145A]" />
                            Admin
                          </span>
                        )}
                      </div>
                      <p className="text-xs text-[#172B4D]/60 mt-0.5">
                        {member.email}
                      </p>

                      {/* Mid-Trip or Early Leave Notice */}
                      {member.isMidTripJoiner && (
                        <div className="mt-1 inline-flex items-center gap-1 text-[11px] font-medium text-amber-900 bg-amber-50 px-2 py-0.5 rounded-md border border-amber-200">
                          <Plane className="w-3 h-3 text-amber-700" />
                          <span>Mid-Trip Joiner: Joined at Stop 2 (Zurich)</span>
                        </div>
                      )}
                      {member.isEarlyLeaver && (
                        <div className="mt-1 inline-flex items-center gap-1 text-[11px] font-medium text-rose-900 bg-rose-50 px-2 py-0.5 rounded-md border border-rose-200">
                          <AlertCircle className="w-3 h-3 text-rose-700" />
                          <span>Early Departure: Left at Stop 3 (Milan)</span>
                        </div>
                      )}
                    </div>
                  </div>

                  <div className="flex sm:flex-col items-center sm:items-end justify-between sm:justify-center border-t sm:border-t-0 pt-2 sm:pt-0 border-[#E8F5FF]">
                    <div className="text-xs text-[#172B4D]/70 sm:text-right">
                      <span>Paid: </span>
                      <span className="font-mono font-semibold text-[#11145A] tabular-nums">
                        ${member.paidTotal.toFixed(2)}
                      </span>
                    </div>
                    <div className="text-xs font-mono font-bold mt-0.5 tabular-nums">
                      {member.netBalance > 0 ? (
                        <span className="text-[#16A36A]">
                          +${member.netBalance.toFixed(2)} (Gets back)
                        </span>
                      ) : member.netBalance < 0 ? (
                        <span className="text-[#DC4C4C]">
                          -${Math.abs(member.netBalance).toFixed(2)} (Owes)
                        </span>
                      ) : (
                        <span className="text-[#172B4D]/60">$0.00 (Settled)</span>
                      )}
                    </div>
                  </div>
                </div>
              ))}
            </CardContent>
          </Card>
        </div>

        {/* Quick Nav & Route Summary (1 Col) */}
        <div className="space-y-6">
          {/* Quick Route Card */}
          <Card className="border border-[#BCDDFC]/80">
            <CardHeader className="flex-row items-center justify-between">
              <CardTitle className="text-base">Route Waypoints</CardTitle>
              <button
                onClick={() => onNavigate('route-planner')}
                className="text-xs text-[#11145A] font-semibold hover:text-[#F28C28] flex items-center gap-1"
              >
                <span>Edit Route</span>
                <ArrowRight className="w-3.5 h-3.5" />
              </button>
            </CardHeader>
            <CardContent className="space-y-3">
              {trip.stops.map((stop) => (
                <div
                  key={stop.id}
                  className="p-3 bg-[#F7FBFF] rounded-xl border border-[#BCDDFC]/50 flex items-center justify-between"
                >
                  <div className="flex items-center gap-2.5">
                    <span className="w-6 h-6 rounded-lg bg-[#11145A] text-white text-xs font-bold flex items-center justify-center font-mono">
                      {stop.order}
                    </span>
                    <div>
                      <p className="text-xs font-bold text-[#11145A]">{stop.name}</p>
                      <p className="text-[10px] text-[#172B4D]/60">{stop.arrivalDate}</p>
                    </div>
                  </div>
                  {stop.transportToNext && (
                    <span className="text-[11px] font-mono text-[#11145A] bg-[#D9EEFF] px-2 py-0.5 rounded-md">
                      {stop.transportToNext.mode} · {stop.transportToNext.duration}
                    </span>
                  )}
                </div>
              ))}

              <Button
                variant="secondary"
                size="sm"
                className="w-full mt-2"
                onClick={() => onNavigate('route-planner')}
              >
                Open Route Planner
              </Button>
            </CardContent>
          </Card>

          {/* Quick Action Hub */}
          <Card className="border border-[#BCDDFC]/80 bg-white">
            <CardHeader>
              <CardTitle className="text-base">Trip Quick Actions</CardTitle>
            </CardHeader>
            <CardContent className="space-y-2.5">
              <button
                onClick={() => onNavigate('expenses')}
                className="w-full flex items-center justify-between p-3 rounded-xl bg-[#F0F7FF] hover:bg-[#E0F0FE] text-xs font-semibold text-[#11145A] transition-colors"
              >
                <span className="flex items-center gap-2">
                  <Receipt className="w-4 h-4 text-[#F28C28]" />
                  <span>View All Expenses ({trip.expenses.length})</span>
                </span>
                <ArrowRight className="w-3.5 h-3.5" />
              </button>

              <button
                onClick={() => onNavigate('live-balances')}
                className="w-full flex items-center justify-between p-3 rounded-xl bg-[#F0F7FF] hover:bg-[#E0F0FE] text-xs font-semibold text-[#11145A] transition-colors"
              >
                <span className="flex items-center gap-2">
                  <Wallet className="w-4 h-4 text-[#16A36A]" />
                  <span>Live Balances & Peer Debts</span>
                </span>
                <ArrowRight className="w-3.5 h-3.5" />
              </button>

              <button
                onClick={() => onNavigate('analytics-settlement')}
                className="w-full flex items-center justify-between p-3 rounded-xl bg-[#F0F7FF] hover:bg-[#E0F0FE] text-xs font-semibold text-[#11145A] transition-colors"
              >
                <span className="flex items-center gap-2">
                  <Plane className="w-4 h-4 text-[#11145A]" />
                  <span>Auto Minimum-Transaction Settlement</span>
                </span>
                <ArrowRight className="w-3.5 h-3.5" />
              </button>
            </CardContent>
          </Card>
        </div>
      </div>
    </div>
  );
};
