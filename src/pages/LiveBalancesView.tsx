import React, { useState } from 'react';
import {
  Scale,
  ArrowRight,
  CheckCircle2,
  TrendingUp,
  TrendingDown,
  CreditCard,
  Sparkles,
} from 'lucide-react';
import { Button } from '../components/ui/Button';
import { Card, CardHeader, CardTitle, CardContent } from '../components/ui/Card';
import { Badge } from '../components/ui/Badge';
import { LoadingState } from '../components/ui/LoadingState';
import { Trip } from '../types/trip';

export interface LiveBalancesViewProps {
  trip: Trip;
  onOpenSettle: () => void;
}

export const LiveBalancesView: React.FC<LiveBalancesViewProps> = ({
  trip,
  onOpenSettle,
}) => {
  const [simulateLoading, setSimulateLoading] = useState(false);

  const getMemberName = (id: string) => {
    return trip.members.find((m) => m.id === id)?.name || id;
  };

  const creditors = trip.members.filter((m) => m.netBalance > 0);
  const debtors = trip.members.filter((m) => m.netBalance < 0);

  return (
    <div className="space-y-6 pb-16 lg:pb-8">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h2 className="text-2xl font-extrabold tracking-tight text-[#11145A]">
            Live Balances & Debt Matrix
          </h2>
          <p className="text-xs sm:text-sm text-[#172B4D]/70 mt-1">
            Real-time calculations of who paid, who consumed, and who owes whom.
          </p>
        </div>

        <div className="flex items-center gap-2">
          <button
            onClick={() => setSimulateLoading(!simulateLoading)}
            className="text-[11px] font-medium text-[#11145A] bg-[#D9EEFF] hover:bg-[#BCDDFC] px-2.5 py-1.5 rounded-lg border border-[#BCDDFC]"
          >
            {simulateLoading ? 'Show Content' : 'Simulate Loading'}
          </button>
          <Button
            variant="success"
            size="sm"
            onClick={onOpenSettle}
            leftIcon={<CreditCard className="w-4 h-4" />}
          >
            Record Settlement
          </Button>
        </div>
      </div>

      {simulateLoading ? (
        <LoadingState count={3} type="metric" />
      ) : (
        <>
          {/* Member Balance Grid */}
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
            {trip.members.map((member) => {
              const isPositive = member.netBalance > 0;
              const isNegative = member.netBalance < 0;

              return (
                <Card
                  key={member.id}
                  className={`border transition-all ${
                    isPositive
                      ? 'border-[#16A36A]/40 bg-gradient-to-br from-white to-[#16A36A]/5'
                      : isNegative
                      ? 'border-[#DC4C4C]/40 bg-gradient-to-br from-white to-[#DC4C4C]/5'
                      : 'border-[#BCDDFC]/70 bg-white'
                  }`}
                >
                  <CardContent className="p-5 space-y-4">
                    <div className="flex items-start justify-between">
                      <div className="flex items-center gap-3">
                        <div
                          className={`w-10 h-10 rounded-full flex items-center justify-center font-bold text-sm text-white ${
                            isPositive
                              ? 'bg-[#16A36A]'
                              : isNegative
                              ? 'bg-[#11145A]'
                              : 'bg-slate-400'
                          }`}
                        >
                          {member.name.charAt(0)}
                        </div>
                        <div>
                          <h4 className="text-sm font-bold text-[#11145A]">
                            {member.name}
                          </h4>
                          <span className="text-xs text-[#172B4D]/60">{member.role}</span>
                        </div>
                      </div>

                      {isPositive ? (
                        <div className="flex items-center gap-1 text-[#16A36A] bg-[#16A36A]/10 px-2 py-0.5 rounded-md text-xs font-bold">
                          <TrendingUp className="w-3.5 h-3.5" />
                          <span>Receives</span>
                        </div>
                      ) : isNegative ? (
                        <div className="flex items-center gap-1 text-[#DC4C4C] bg-[#DC4C4C]/10 px-2 py-0.5 rounded-md text-xs font-bold">
                          <TrendingDown className="w-3.5 h-3.5" />
                          <span>Owes</span>
                        </div>
                      ) : (
                        <div className="flex items-center gap-1 text-slate-600 bg-slate-100 px-2 py-0.5 rounded-md text-xs font-semibold">
                          <CheckCircle2 className="w-3.5 h-3.5" />
                          <span>Settled</span>
                        </div>
                      )}
                    </div>

                    {/* Net Balance Amount */}
                    <div className="py-2 border-y border-[#E8F5FF] flex items-center justify-between">
                      <span className="text-xs font-semibold text-[#172B4D]/70 uppercase tracking-wider">
                        Net Balance
                      </span>
                      <span
                        className={`text-xl font-bold font-mono tabular-nums ${
                          isPositive
                            ? 'text-[#16A36A]'
                            : isNegative
                            ? 'text-[#DC4C4C]'
                            : 'text-[#172B4D]/70'
                        }`}
                      >
                        {isPositive ? `+$${member.netBalance.toFixed(2)}` : isNegative ? `-$${Math.abs(member.netBalance).toFixed(2)}` : '$0.00'}
                      </span>
                    </div>

                    {/* Breakdown */}
                    <div className="grid grid-cols-2 gap-2 text-xs text-[#172B4D]/70">
                      <div>
                        <span className="text-[10px] text-[#172B4D]/50 uppercase tracking-wider block">
                          Total Paid
                        </span>
                        <span className="font-mono font-semibold text-[#11145A] tabular-nums">
                          ${member.paidTotal.toFixed(2)}
                        </span>
                      </div>
                      <div className="text-right">
                        <span className="text-[10px] text-[#172B4D]/50 uppercase tracking-wider block">
                          Total Share
                        </span>
                        <span className="font-mono font-semibold text-[#11145A] tabular-nums">
                          ${member.shareTotal.toFixed(2)}
                        </span>
                      </div>
                    </div>

                    {/* Attendance flags */}
                    {member.isMidTripJoiner && (
                      <div className="text-[11px] text-amber-800 bg-amber-50 p-2 rounded-lg border border-amber-200">
                        Joined Day 4 in Zurich (pro-rated share)
                      </div>
                    )}
                    {member.isEarlyLeaver && (
                      <div className="text-[11px] text-rose-800 bg-rose-50 p-2 rounded-lg border border-rose-200">
                        Left Day 7 in Milan (pro-rated share)
                      </div>
                    )}
                  </CardContent>
                </Card>
              );
            })}
          </div>

          {/* Optimized "Who Pays Whom" Matrix */}
          <Card className="border border-[#BCDDFC]/80">
            <CardHeader className="flex-row items-center justify-between">
              <div>
                <CardTitle className="text-base flex items-center gap-2">
                  <Scale className="w-5 h-5 text-[#11145A]" />
                  <span>Pending Debt Settlements (Simplified Route)</span>
                </CardTitle>
                <p className="text-xs text-[#172B4D]/70 mt-0.5">
                  TripSplit eliminates circular debts so the group requires minimum transactions.
                </p>
              </div>

              <Button variant="outline" size="sm" onClick={onOpenSettle}>
                Record Payment
              </Button>
            </CardHeader>

            <CardContent className="divide-y divide-[#E8F5FF] p-0">
              {trip.settlementPlan.map((plan) => (
                <div
                  key={plan.id}
                  className="p-4 sm:p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-3 hover:bg-[#F7FBFF] transition-colors"
                >
                  <div className="flex items-center gap-3">
                    <span className="text-xs font-bold text-[#11145A] bg-[#D9EEFF] px-2.5 py-1 rounded-lg">
                      {getMemberName(plan.fromMemberId)}
                    </span>
                    <ArrowRight className="w-4 h-4 text-[#F28C28] shrink-0" />
                    <span className="text-xs font-bold text-[#11145A] bg-[#D9EEFF] px-2.5 py-1 rounded-lg">
                      {getMemberName(plan.toMemberId)}
                    </span>
                  </div>

                  <div className="flex items-center gap-4">
                    <span className="text-base font-bold font-mono text-[#16A36A] tabular-nums">
                      ${plan.amount.toFixed(2)}
                    </span>
                    <Badge variant={plan.status === 'settled' ? 'green' : 'orange'} size="sm">
                      {plan.status}
                    </Badge>
                  </div>
                </div>
              ))}
            </CardContent>
          </Card>
        </>
      )}
    </div>
  );
};
