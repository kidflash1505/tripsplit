import React, { useState } from 'react';
import {
  Plus,
  Receipt,
  Search,
  Users,
  Calendar,
  Layers,
} from 'lucide-react';
import { Button } from '../components/ui/Button';
import { Card, CardHeader, CardTitle, CardContent } from '../components/ui/Card';
import { Input } from '../components/ui/Input';
import { Badge } from '../components/ui/Badge';
import { EmptyState } from '../components/ui/EmptyState';
import { LoadingState } from '../components/ui/LoadingState';
import { Trip, ExpenseCategory } from '../types/trip';

export interface ExpensesViewProps {
  trip: Trip;
  onOpenAddExpense: () => void;
}

export const ExpensesView: React.FC<ExpensesViewProps> = ({
  trip,
  onOpenAddExpense,
}) => {
  const [selectedCategory, setSelectedCategory] = useState<ExpenseCategory | 'all'>('all');
  const [search, setSearch] = useState('');
  const [simulateLoading, setSimulateLoading] = useState(false);

  const getMemberName = (id: string) => {
    return trip.members.find((m) => m.id === id)?.name || id;
  };

  const filteredExpenses = trip.expenses.filter((exp) => {
    const matchesCategory = selectedCategory === 'all' || exp.category === selectedCategory;
    const matchesSearch =
      exp.title.toLowerCase().includes(search.toLowerCase()) ||
      getMemberName(exp.paidByMemberId).toLowerCase().includes(search.toLowerCase());
    return matchesCategory && matchesSearch;
  });

  const totalExpenseSum = trip.expenses.reduce((sum, e) => sum + e.amount, 0);
  const avgPerPerson = (totalExpenseSum / (trip.members.length || 1)).toFixed(2);

  // Category labels with emojis
  const categoryLabels: Record<ExpenseCategory, string> = {
    lodging: '🏨 Lodging',
    transport: '🚆 Transport',
    food: '🍽️ Food',
    activities: '🎟️ Activities',
    shopping: '🛍️ Shopping',
    other: '✨ Other',
  };

  return (
    <div className="space-y-6 pb-16 lg:pb-8">
      {/* Top Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h2 className="text-2xl font-extrabold tracking-tight text-[#11145A]">
            Shared Expenses & Splits
          </h2>
          <p className="text-xs sm:text-sm text-[#172B4D]/70 mt-1">
            Track group costs with equal or exact splits across participating members.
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
            variant="accent"
            size="sm"
            onClick={onOpenAddExpense}
            leftIcon={<Plus className="w-4 h-4" />}
          >
            Add Expense
          </Button>
        </div>
      </div>

      {/* 3 Metric Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <Card padding="md" className="border border-[#BCDDFC]/70">
          <span className="text-[11px] font-bold uppercase tracking-wider text-[#172B4D]/60">
            Total Trip Spend
          </span>
          <p className="text-2xl font-extrabold text-[#11145A] mt-1 font-mono tabular-nums">
            ${totalExpenseSum.toFixed(2)}
          </p>
          <span className="text-xs text-[#172B4D]/60">
            Across {trip.expenses.length} shared receipts
          </span>
        </Card>

        <Card padding="md" className="border border-[#BCDDFC]/70">
          <span className="text-[11px] font-bold uppercase tracking-wider text-[#172B4D]/60">
            Your Contributions
          </span>
          <p className="text-2xl font-extrabold text-[#16A36A] mt-1 font-mono tabular-nums">
            ${trip.members[0]?.paidTotal.toFixed(2) || '0.00'}
          </p>
          <span className="text-xs text-[#16A36A] font-semibold">
            You paid for {trip.expenses.filter((e) => e.paidByMemberId === 'mem-1').length} items
          </span>
        </Card>

        <Card padding="md" className="border border-[#BCDDFC]/70">
          <span className="text-[11px] font-bold uppercase tracking-wider text-[#172B4D]/60">
            Average per Traveler
          </span>
          <p className="text-2xl font-extrabold text-[#11145A] mt-1 font-mono tabular-nums">
            ${avgPerPerson}
          </p>
          <span className="text-xs text-[#172B4D]/60">
            Baseline for {trip.members.length} participants
          </span>
        </Card>
      </div>

      {/* Filter Tabs and Search Bar */}
      <div className="flex flex-col md:flex-row items-stretch md:items-center justify-between gap-3">
        <div className="flex items-center gap-1 p-1 bg-[#D9EEFF]/70 rounded-xl overflow-x-auto border border-[#BCDDFC]/60">
          <button
            onClick={() => setSelectedCategory('all')}
            className={`py-1.5 px-3 rounded-lg text-xs font-semibold whitespace-nowrap transition-all ${
              selectedCategory === 'all'
                ? 'bg-white text-[#11145A] shadow-xs'
                : 'text-[#172B4D]/70 hover:text-[#11145A]'
            }`}
          >
            All Categories ({trip.expenses.length})
          </button>
          {(['lodging', 'transport', 'food', 'activities'] as ExpenseCategory[]).map((cat) => (
            <button
              key={cat}
              onClick={() => setSelectedCategory(cat)}
              className={`py-1.5 px-3 rounded-lg text-xs font-semibold whitespace-nowrap transition-all ${
                selectedCategory === cat
                  ? 'bg-white text-[#11145A] shadow-xs'
                  : 'text-[#172B4D]/70 hover:text-[#11145A]'
              }`}
            >
              {categoryLabels[cat]}
            </button>
          ))}
        </div>

        <div className="w-full md:w-64">
          <Input
            placeholder="Search expense or payer..."
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            leftIcon={<Search className="w-4 h-4" />}
          />
        </div>
      </div>

      {/* Expenses List */}
      {simulateLoading ? (
        <LoadingState count={4} type="table" />
      ) : filteredExpenses.length === 0 ? (
        <EmptyState
          title="No expenses found"
          description={
            search
              ? `No expenses match "${search}". Try another search term.`
              : `No expenses logged in "${selectedCategory}" category.`
          }
          actionLabel="Add First Expense"
          onAction={onOpenAddExpense}
        />
      ) : (
        <Card className="border border-[#BCDDFC]/80 overflow-hidden">
          <CardHeader className="bg-white">
            <CardTitle className="text-base flex items-center gap-2">
              <Receipt className="w-4 h-4 text-[#11145A]" />
              <span>Recorded Expenses ({filteredExpenses.length})</span>
            </CardTitle>
          </CardHeader>

          <CardContent className="p-0 divide-y divide-[#E8F5FF]">
            {filteredExpenses.map((exp) => {
              const payer = trip.members.find((m) => m.id === exp.paidByMemberId);
              return (
                <div
                  key={exp.id}
                  className="p-4 sm:p-5 flex flex-col md:flex-row md:items-center justify-between gap-4 hover:bg-[#F7FBFF] transition-colors"
                >
                  <div className="flex items-start gap-3.5 min-w-0">
                    <div className="w-10 h-10 rounded-xl bg-[#D9EEFF] text-[#11145A] flex items-center justify-center font-bold text-sm shrink-0">
                      {exp.category === 'lodging'
                        ? '🏨'
                        : exp.category === 'transport'
                        ? '🚆'
                        : exp.category === 'food'
                        ? '🍽️'
                        : '🎟️'}
                    </div>

                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-2">
                        <h4 className="text-sm font-bold text-[#11145A] truncate">
                          {exp.title}
                        </h4>
                        <Badge
                          variant={exp.splitType === 'equal' ? 'navy' : 'orange'}
                          size="sm"
                        >
                          {exp.splitType === 'equal' ? 'Equal Split' : 'Exact Split'}
                        </Badge>
                      </div>

                      <div className="flex flex-wrap items-center gap-2 text-xs text-[#172B4D]/60 mt-1">
                        <span className="font-semibold text-[#11145A]">
                          Paid by {payer?.name || 'Traveler'}
                        </span>
                        <span>·</span>
                        <span className="flex items-center gap-1">
                          <Calendar className="w-3 h-3" />
                          <span className="font-mono tabular-nums">{exp.date}</span>
                        </span>
                        <span>·</span>
                        <span className="flex items-center gap-1">
                          <Users className="w-3 h-3" />
                          <span>Split between {exp.splits.length} members</span>
                        </span>
                      </div>

                      {exp.notes && (
                        <p className="text-xs text-[#172B4D]/70 mt-1.5 italic">
                          "{exp.notes}"
                        </p>
                      )}
                    </div>
                  </div>

                  {/* Amounts & Split Breakdown */}
                  <div className="flex md:flex-col items-center md:items-end justify-between shrink-0 border-t md:border-t-0 pt-3 md:pt-0 border-[#E8F5FF]">
                    <span className="text-lg font-bold font-mono text-[#11145A] tabular-nums">
                      ${exp.amount.toFixed(2)}
                    </span>
                    <span className="text-xs font-mono text-[#172B4D]/70 tabular-nums">
                      ${(exp.amount / exp.splits.length).toFixed(2)} each
                    </span>
                  </div>
                </div>
              );
            })}
          </CardContent>
        </Card>
      )}
    </div>
  );
};
