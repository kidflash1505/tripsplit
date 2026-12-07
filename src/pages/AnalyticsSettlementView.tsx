import React, { useState } from 'react';
import {
  PieChart,
  ArrowRight,
  Download,
  Share2,
  CheckCircle,
  Sparkles,
  Zap,
  TrendingUp,
} from 'lucide-react';
import { Button } from '../components/ui/Button';
import { Card, CardHeader, CardTitle, CardContent } from '../components/ui/Card';
import { Badge } from '../components/ui/Badge';
import { Modal } from '../components/ui/Modal';
import { LoadingState } from '../components/ui/LoadingState';
import { Trip, SettlementTransaction } from '../types/trip';

export interface AnalyticsSettlementViewProps {
  trip: Trip;
  onOpenSettle: () => void;
  onSettleAll: () => void;
}

export const AnalyticsSettlementView: React.FC<AnalyticsSettlementViewProps> = ({
  trip,
  onOpenSettle,
  onSettleAll,
}) => {
  const [simulateLoading, setSimulateLoading] = useState(false);
  const [exportModalOpen, setExportModalOpen] = useState(false);
  const [copied, setCopied] = useState(false);

  const getMemberName = (id: string) => {
    return trip.members.find((m) => m.id === id)?.name || id;
  };

  const totalSpent = trip.totalSpent;
  const categories = [
    { label: 'Lodging & Stays', amount: 1820, color: 'bg-[#11145A]', pct: 53 },
    { label: 'Transport & Rail', amount: 820, color: 'bg-[#F28C28]', pct: 24 },
    { label: 'Food & Dining', amount: 420, color: 'bg-[#16A36A]', pct: 12 },
    { label: 'Activities & Tours', amount: 360, color: 'bg-[#6366F1]', pct: 11 },
  ];

  const handleShare = () => {
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  return (
    <div className="space-y-6 pb-16 lg:pb-8">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h2 className="text-2xl font-extrabold tracking-tight text-[#11145A]">
            Analytics & Minimum-Transaction Settlement
          </h2>
          <p className="text-xs sm:text-sm text-[#172B4D]/70 mt-1">
            Algorithmic debt simplification and end-of-trip expenditure insights.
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
            variant="outline"
            size="sm"
            onClick={() => setExportModalOpen(true)}
            leftIcon={<Download className="w-4 h-4" />}
          >
            Export Ledger
          </Button>
          <Button
            variant="primary"
            size="sm"
            onClick={onSettleAll}
            leftIcon={<Zap className="w-4 h-4 text-[#F28C28]" />}
          >
            Settle Entire Trip
          </Button>
        </div>
      </div>

      {simulateLoading ? (
        <LoadingState count={3} type="card" />
      ) : (
        <>
          {/* Highlight Card: Minimum Transaction Algorithm Explanation */}
          <div className="p-6 sm:p-7 rounded-2xl bg-white border border-[#BCDDFC] shadow-sm relative overflow-hidden">
            <div className="max-w-2xl relative z-10">
              <div className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md bg-[#D9EEFF] text-[#11145A] text-xs font-bold mb-3 border border-[#BCDDFC]">
                <Sparkles className="w-3.5 h-3.5 text-[#F28C28]" />
                <span>Greedy Minimum-Cash-Flow Resolution</span>
              </div>
              <h3 className="text-xl font-bold text-[#11145A]">
                Simplified from 12 Peer Debts down to 4 Payments
              </h3>
              <p className="text-xs sm:text-sm text-[#172B4D]/80 mt-2 leading-relaxed">
                Instead of each member paying back individual drinks, train tickets, and hotel stays to multiple friends, TripSplit collapses the net flow so only 4 total transfers resolve the full $3,420 trip ledger.
              </p>
            </div>

            <div className="mt-6 grid grid-cols-1 md:grid-cols-3 gap-4">
              <div className="p-4 bg-[#F7FBFF] rounded-xl border border-[#BCDDFC]/60">
                <span className="text-[11px] uppercase tracking-wider text-[#172B4D]/60 font-semibold">
                  Standard Peer Debts
                </span>
                <p className="text-2xl font-bold font-mono text-[#DC4C4C] mt-1 tabular-nums">
                  12 transfers
                </p>
                <p className="text-xs text-[#172B4D]/60 mt-0.5">High friction & confusion</p>
              </div>

              <div className="p-4 bg-[#E8F5FF] rounded-xl border border-[#BCDDFC]">
                <span className="text-[11px] uppercase tracking-wider text-[#11145A] font-semibold">
                  TripSplit Minimum Flow
                </span>
                <p className="text-2xl font-bold font-mono text-[#16A36A] mt-1 tabular-nums">
                  4 transfers
                </p>
                <p className="text-xs text-[#16A36A] font-semibold mt-0.5">66% transaction reduction</p>
              </div>

              <div className="p-4 bg-[#F7FBFF] rounded-xl border border-[#BCDDFC]/60">
                <span className="text-[11px] uppercase tracking-wider text-[#172B4D]/60 font-semibold">
                  Total Settlement Value
                </span>
                <p className="text-2xl font-bold font-mono text-[#11145A] mt-1 tabular-nums">
                  $227.50
                </p>
                <p className="text-xs text-[#172B4D]/60 mt-0.5">Balances all 5 travelers</p>
              </div>
            </div>
          </div>

          {/* 2-Column Grid: Category Spending Breakdown & Optimized Settlement Plan */}
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            {/* Spending Breakdown */}
            <Card className="border border-[#BCDDFC]/80">
              <CardHeader>
                <CardTitle className="text-base flex items-center gap-2">
                  <PieChart className="w-5 h-5 text-[#11145A]" />
                  <span>Category Expenditure Breakdown</span>
                </CardTitle>
              </CardHeader>
              <CardContent className="space-y-5">
                {/* Visual horizontal stacked bar */}
                <div className="h-4 w-full rounded-full overflow-hidden flex bg-slate-100">
                  {categories.map((c) => (
                    <div
                      key={c.label}
                      className={`${c.color} h-full transition-all`}
                      style={{ width: `${c.pct}%` }}
                      title={`${c.label}: ${c.pct}%`}
                    />
                  ))}
                </div>

                {/* Legend list */}
                <div className="space-y-3 divide-y divide-[#E8F5FF]">
                  {categories.map((c) => (
                    <div key={c.label} className="pt-2 flex items-center justify-between text-xs">
                      <div className="flex items-center gap-2.5">
                        <span className={`w-3 h-3 rounded-full ${c.color}`} />
                        <span className="font-semibold text-[#11145A]">{c.label}</span>
                      </div>
                      <div className="flex items-center gap-3">
                        <span className="text-[#172B4D]/60 font-mono">{c.pct}%</span>
                        <span className="font-bold font-mono text-[#11145A] tabular-nums">
                          ${c.amount.toFixed(2)}
                        </span>
                      </div>
                    </div>
                  ))}
                </div>

                <div className="p-3 bg-[#D9EEFF]/50 rounded-xl text-xs text-[#172B4D]/80">
                  <span className="font-bold text-[#11145A]">Budget Health:</span> Spent $3,420 of $4,500 total budget. You are 24% under group budget.
                </div>
              </CardContent>
            </Card>

            {/* Minimum Transaction Route */}
            <Card className="border border-[#BCDDFC]/80">
              <CardHeader className="flex-row items-center justify-between">
                <CardTitle className="text-base">Optimal Transaction Steps</CardTitle>
                <Button variant="ghost" size="sm" onClick={onOpenSettle}>
                  Settle Debt
                </Button>
              </CardHeader>
              <CardContent className="space-y-3">
                {trip.settlementPlan.map((step, idx) => (
                  <div
                    key={step.id}
                    className="p-3.5 bg-[#F7FBFF] rounded-xl border border-[#BCDDFC]/60 flex items-center justify-between"
                  >
                    <div className="flex items-center gap-2.5">
                      <span className="w-5 h-5 rounded-full bg-[#11145A] text-white text-[11px] font-bold flex items-center justify-center font-mono">
                        {idx + 1}
                      </span>
                      <div className="text-xs">
                        <span className="font-bold text-[#11145A]">
                          {getMemberName(step.fromMemberId)}
                        </span>
                        <span className="text-[#172B4D]/60"> pays </span>
                        <span className="font-bold text-[#11145A]">
                          {getMemberName(step.toMemberId)}
                        </span>
                      </div>
                    </div>

                    <div className="flex items-center gap-3">
                      <span className="font-mono font-bold text-sm text-[#16A36A] tabular-nums">
                        ${step.amount.toFixed(2)}
                      </span>
                      <Badge variant={step.status === 'settled' ? 'green' : 'orange'} size="sm">
                        {step.status}
                      </Badge>
                    </div>
                  </div>
                ))}

                <div className="pt-2">
                  <Button
                    variant="outline"
                    size="sm"
                    className="w-full"
                    onClick={handleShare}
                    leftIcon={<Share2 className="w-4 h-4" />}
                  >
                    {copied ? 'Link Copied to Clipboard!' : 'Share Settlement Summary with Group'}
                  </Button>
                </div>
              </CardContent>
            </Card>
          </div>
        </>
      )}

      {/* Export Ledger Modal */}
      <Modal
        isOpen={exportModalOpen}
        onClose={() => setExportModalOpen(false)}
        title="Export Trip Ledger"
        description="Download complete transaction logs, splits, and member settlement invoices."
        maxWidth="md"
        footer={
          <Button variant="primary" size="sm" onClick={() => setExportModalOpen(false)}>
            Close
          </Button>
        }
      >
        <div className="space-y-4">
          <div className="p-4 bg-[#D9EEFF]/40 rounded-xl border border-[#BCDDFC] space-y-2 text-xs">
            <p className="font-bold text-[#11145A]">{trip.title} Final Ledger Summary</p>
            <p className="text-[#172B4D]/70">Total Expenses: ${trip.totalSpent.toFixed(2)}</p>
            <p className="text-[#172B4D]/70">Total Members: {trip.members.length} participants</p>
            <p className="text-[#172B4D]/70">Calculated Settlements: {trip.settlementPlan.length} transactions</p>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <Button
              variant="outline"
              size="sm"
              onClick={() => {
                alert('Downloading CSV ledger export...');
                setExportModalOpen(false);
              }}
              leftIcon={<Download className="w-4 h-4" />}
            >
              Download CSV
            </Button>
            <Button
              variant="outline"
              size="sm"
              onClick={() => {
                alert('Generating PDF summary invoice...');
                setExportModalOpen(false);
              }}
              leftIcon={<Download className="w-4 h-4" />}
            >
              Download PDF Summary
            </Button>
          </div>
        </div>
      </Modal>
    </div>
  );
};
