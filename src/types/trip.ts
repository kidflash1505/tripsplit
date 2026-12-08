import type { ThemePreference } from '../lib/theme.ts';

export type TripStatus = 'planning' | 'ongoing' | 'completed';
export type TripMemberRole = 'owner' | 'admin' | 'member';
export type MembershipStatus = 'invited' | 'active' | 'removed';

export interface Profile {
  id: string;
  email: string | null;
  fullName: string;
  avatarUrl: string | null;
  themePreference?: ThemePreference | null;
  createdAt: string;
  updatedAt: string;
}

export interface UpdateProfileInput {
  fullName: string;
  avatarUrl: string | null;
}

export type TransportMode = 'flight' | 'train' | 'car' | 'bus' | 'bike' | 'ferry' | 'walking';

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
  isAdvance?: boolean;
  adminAttendanceOverride?: boolean;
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
  isAdvance?: boolean;
  adminAttendanceOverride?: boolean;
}

export interface UpdateExpenseInput extends CreateExpenseInput {
  expectedUpdatedAt?: string | null;
}

export type SettlementStatus = 'pending' | 'settled' | 'cancelled';

export interface SettlementRecord {
  id: string;
  tripId: string;
  fromMemberId: string;
  toMemberId: string;
  amountMinor: number;
  currency: string;
  status: SettlementStatus;
  paymentMethod: string;
  paymentReference: string;
  settledAt: string | null;
  recordedBy: string | null;
  reversesSettlementId: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface CreateSettlementInput {
  fromMemberId: string;
  toMemberId: string;
  amountMinor: number;
  status?: 'pending' | 'settled';
  paymentMethod?: string;
  paymentReference?: string;
}

export interface Trip {
  id: string;
  ownerId: string;
  title: string;
  origin: string;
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
  origin?: string;
  destination: string;
  description: string;
  emoji: string;
  startDate: string;
  endDate: string;
  currency: string;
  totalBudgetMinor: number;
  coverImageUrl?: string | null;
}

export interface UpdateTripInput {
  title: string;
  origin?: string;
  destination: string;
  description: string;
  emoji: string;
  startDate: string;
  endDate: string;
  status: TripStatus;
  totalBudgetMinor: number;
  coverImageUrl: string | null;
}

export type InviteCodeStatus = 'active' | 'expired' | 'revoked' | 'exhausted';

export interface CreateInviteCodeInput {
  expiresInHours: number | null;
  maxUses: number | null;
  label?: string;
}

export interface CreatedTripInviteCode {
  id: string;
  code: string;
  codePrefix: string;
  label: string;
  expiresAt: string | null;
  maxUses: number | null;
  useCount: number;
  createdAt: string;
}

export interface TripInviteCodeSummary {
  id: string;
  codePrefix: string;
  label: string;
  expiresAt: string | null;
  maxUses: number | null;
  useCount: number;
  revokedAt: string | null;
  lastUsedAt: string | null;
  createdAt: string;
  status: InviteCodeStatus;
}

export interface TripInvitePreviewTrip {
  title: string;
  destination: string;
  emoji: string;
  coverImageUrl: string | null;
  startDate: string;
  endDate: string;
  activeMemberCount: number;
}

export interface TripInvitePreview {
  status: 'valid' | 'invalid' | 'revoked' | 'expired' | 'exhausted';
  message: string;
  trip: TripInvitePreviewTrip | null;
  expiresAt: string | null;
  remainingUses: number | null;
}

export interface RedeemInviteCodeResult {
  tripId: string;
  memberId: string;
  role: 'member';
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
  | 'analytics-settlement'
  | 'settings';
