export type TripStatus = 'planning' | 'ongoing' | 'completed';
export type TripMemberRole = 'owner' | 'admin' | 'member';
export type MembershipStatus = 'invited' | 'active' | 'removed';

export interface Profile {
  id: string;
  email: string | null;
  fullName: string;
  avatarUrl: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface UpdateProfileInput {
  fullName: string;
  avatarUrl: string | null;
}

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
  tripId: string;
  userId: string | null;
  invitedEmail: string | null;
  displayName: string;
  avatarUrl: string | null;
  role: TripMemberRole;
  membershipStatus: MembershipStatus;
  joinDate: string | null;
  leaveDate: string | null;
  joinStopId: string | null;
  leaveStopId: string | null;
  joinedAt: string | null;
  createdAt: string;
  updatedAt: string;
  isMidTripJoiner: boolean;
  isEarlyLeaver: boolean;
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
  splits: ExpenseSplit[];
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
  ownerId: string;
  title: string;
  destination: string;
  description: string;
  coverImageUrl: string | null;
  emoji: string;
  startDate: string;
  endDate: string;
  currency: string;
  status: TripStatus;
  totalBudgetMinor: number;
  createdAt: string;
  updatedAt: string;
  members: TripMember[];
  currentUserMembershipStatus: MembershipStatus | null;
  currentUserRole: TripMemberRole | null;
}

export interface CreateTripInput {
  title: string;
  destination: string;
  description: string;
  emoji: string;
  startDate: string;
  endDate: string;
  currency: string;
  totalBudgetMinor: number;
}

export type NavigationPage =
  | 'dashboard'
  | 'my-trips'
  | 'trip-overview'
  | 'route-planner'
  | 'expenses'
  | 'live-balances'
  | 'analytics-settlement';
