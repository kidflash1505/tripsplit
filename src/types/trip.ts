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

export interface TripStop {
  id: string;
  tripId: string;
  stopOrder: number;
  name: string;
  location: string;
  arrivalDate: string;
  departureDate: string;
  notes: string;
  createdBy: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface TripLeg {
  id: string;
  tripId: string;
  fromStopId: string;
  toStopId: string;
  transportMode: TransportMode;
  durationMinutes: number | null;
  distanceKm: number | null;
  estimatedCostMinor: number;
  carrier: string | null;
  bookingRef: string | null;
  notes: string;
  createdBy: string | null;
  createdAt: string;
  updatedAt: string;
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

export interface ExpenseParticipant {
  id: string;
  tripId: string;
  expenseId: string;
  memberId: string;
  shareMinor: number;
  createdAt: string;
  updatedAt: string;
}

export interface ExpenseParticipantInput {
  memberId: string;
  shareMinor: number;
}

export interface Expense {
  id: string;
  tripId: string;
  stopId: string | null;
  title: string;
  amountMinor: number;
  currency: string;
  category: ExpenseCategory;
  paidByMemberId: string;
  expenseDate: string;
  splitType: SplitType;
  notes: string;
  receiptUrl: string | null;
  createdBy: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface ExpenseWithParticipants extends Expense {
  participants: ExpenseParticipant[];
}

export interface CreateExpenseInput {
  title: string;
  amountMinor: number;
  category: ExpenseCategory;
  paidByMemberId: string;
  expenseDate: string;
  splitType: SplitType;
  participants: ExpenseParticipantInput[];
  stopId: string | null;
  notes: string;
  receiptUrl?: string | null;
}

export interface UpdateExpenseInput extends CreateExpenseInput {
  expectedUpdatedAt?: string | null;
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

export interface InviteTripMemberInput {
  displayName: string;
  invitedEmail: string;
  role: 'admin' | 'member';
  joinDate: string | null;
  leaveDate: string | null;
  joinStopId: string | null;
  leaveStopId: string | null;
}

export interface UpdateMemberAttendanceInput {
  joinDate: string | null;
  leaveDate: string | null;
  joinStopId: string | null;
  leaveStopId: string | null;
}

export interface ReinstateMemberOptions {
  repairAttendance?: UpdateMemberAttendanceInput;
}

export interface CreateTripStopInput {
  name: string;
  location: string;
  arrivalDate: string;
  departureDate: string;
  notes: string;
  position?: number;
}

export interface UpdateTripStopInput {
  name: string;
  location: string;
  arrivalDate: string;
  departureDate: string;
  notes: string;
  targetOrder?: number;
}

export interface UpsertTripLegInput {
  fromStopId: string;
  toStopId: string;
  transportMode: TransportMode;
  durationMinutes: number | null;
  distanceKm: number | null;
  estimatedCostMinor: number;
  carrier: string | null;
  bookingRef: string | null;
  notes: string;
}

export type NavigationPage =
  | 'dashboard'
  | 'my-trips'
  | 'trip-overview'
  | 'route-planner'
  | 'expenses'
  | 'live-balances'
  | 'analytics-settlement';
