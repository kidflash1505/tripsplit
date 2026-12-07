export type TransportMode = 'flight' | 'train' | 'car' | 'bus' | 'ferry' | 'walking';

export interface RouteStop {
  id: string;
  name: string;
  location: string;
  arrivalDate: string;
  departureDate: string;
  order: number;
  notes?: string;
  transportToNext?: {
    mode: TransportMode;
    duration: string;
    distance: string;
    estCost: number;
    bookingRef?: string;
    carrier?: string;
  };
}

export interface TripMember {
  id: string;
  name: string;
  email: string;
  avatar: string;
  role: 'admin' | 'member';
  joinDate: string;
  leaveDate: string;
  isMidTripJoiner: boolean;
  isEarlyLeaver: boolean;
  joinStopId?: string;
  leaveStopId?: string;
  paidTotal: number;
  shareTotal: number;
  netBalance: number; // positive = receives back, negative = owes
}

export type ExpenseCategory = 'lodging' | 'transport' | 'food' | 'activities' | 'shopping' | 'other';
export type SplitType = 'equal' | 'exact';

export interface ExpenseSplit {
  memberId: string;
  amount: number;
  settled?: boolean;
}

export interface Expense {
  id: string;
  tripId: string;
  title: string;
  amount: number;
  category: ExpenseCategory;
  paidByMemberId: string;
  date: string;
  splitType: SplitType;
  splits: ExpenseSplit[]; // each participating member's share
  notes?: string;
  receiptUrl?: string;
}

export interface SettlementTransaction {
  id: string;
  fromMemberId: string;
  toMemberId: string;
  amount: number;
  status: 'suggested' | 'settled';
  currency: string;
}

export interface Trip {
  id: string;
  title: string;
  destination: string;
  description: string;
  coverImage?: string;
  emoji: string;
  startDate: string;
  endDate: string;
  currency: string;
  status: 'planning' | 'ongoing' | 'completed';
  totalBudget: number;
  totalSpent: number;
  members: TripMember[];
  stops: RouteStop[];
  expenses: Expense[];
  settlementPlan: SettlementTransaction[];
}

export type NavigationPage = 
  | 'dashboard'
  | 'my-trips'
  | 'trip-overview'
  | 'route-planner'
  | 'expenses'
  | 'live-balances'
  | 'analytics-settlement';
