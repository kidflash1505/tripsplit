import React, { useEffect, useMemo, useRef, useState } from 'react';
import { AlertCircle, CheckCircle2, Info, Users } from 'lucide-react';
import { Avatar } from '../ui/Avatar';
import { Badge } from '../ui/Badge';
import { Button } from '../ui/Button';
import { Input, Select } from '../ui/Input';
import { Modal } from '../ui/Modal';
import {
  formatMinorUnits,
  getCurrencyMinorUnitDigits,
  getCurrencyPlaceholder,
} from '../../lib/currency';
import {
  canChangeExpensePayer,
  evaluateTripMembersExpenseEligibility,
  getDefaultExpenseDateForTrip,
  getExpenseEditRestriction,
  type ExpenseMemberEligibility,
  type HistoricalParticipantIssue,
} from '../../lib/expenseAttendance';
import {
  calculateEqualSplit,
  EXPENSE_CATEGORIES,
  EXPENSE_CATEGORY_LABELS,
  parseAndValidateExactSplitInputs,
  parseExpenseAmountToMinorUnits,
} from '../../lib/expenseSplitting';
import { isValidIsoDate, minorUnitsToMajorInput, sortTripStops } from '../../lib/routeFormatting';
import type {
  CreateExpenseInput,
  ExpenseCategory,
  ExpenseParticipant,
  ExpenseWithParticipants,
  SplitType,
  Trip,
  TripMember,
  TripStop,
  UpdateExpenseInput,
} from '../../types/trip';

export interface AddExpenseModalProps {
  isOpen: boolean;
  onClose: () => void;
  trip: Trip;
  stops: TripStop[];
  currentUserId: string;
  editingExpense: ExpenseWithParticipants | null;
  liveConflictNotice?: string | null;
  onCreateExpense: (input: CreateExpenseInput) => Promise<void>;
  onUpdateExpense: (expenseId: string, input: UpdateExpenseInput) => Promise<void>;
}

interface AffectedParticipantDisplay {
  memberId: string;
  member: TripMember | null;
  participant: ExpenseParticipant | null;
  originalShareMinor: number | null;
  reason: string;
  badgeLabel: string;
  badgeVariant: 'orange' | 'red' | 'neutral';
  removable: boolean;
}

export const AddExpenseModal: React.FC<AddExpenseModalProps> = ({
  isOpen,
  onClose,
  trip,
  stops,
  currentUserId,
  editingExpense,
  liveConflictNotice = null,
  onCreateExpense,
  onUpdateExpense,
}) => {
  const [title, setTitle] = useState('');
  const [amountInput, setAmountInput] = useState('');
  const [category, setCategory] = useState<ExpenseCategory>('food');
  const [paidByMemberId, setPaidByMemberId] = useState('');
  const [expenseDate, setExpenseDate] = useState(trip.startDate);
  const [stopId, setStopId] = useState('');
  const [splitType, setSplitType] = useState<SplitType>('equal');
  const [selectedParticipantIds, setSelectedParticipantIds] = useState<string[]>([]);
  const [exactShareInputs, setExactShareInputs] = useState<Record<string, string>>({});
  const [notes, setNotes] = useState('');
  const [attendanceNotice, setAttendanceNotice] = useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const wasOpenRef = useRef(false);
  const isMountedRef = useRef(true);
  const activeTripIdRef = useRef(trip.id);
  activeTripIdRef.current = trip.id;
  const submitSessionRef = useRef(0);

  const orderedStops = useMemo(() => sortTripStops(stops), [stops]);
  const currencyDigits = getCurrencyMinorUnitDigits(trip.currency);

  useEffect(() => {
    isMountedRef.current = true;
    return () => {
      isMountedRef.current = false;
      submitSessionRef.current += 1;
    };
  }, []);

  useEffect(() => {
    submitSessionRef.current += 1;
    setIsSubmitting(false);
  }, [trip.id]);

  const editRestriction = useMemo(
    () =>
      editingExpense
        ? getExpenseEditRestriction(editingExpense, trip.members, orderedStops)
        : {
            canEdit: true,
            reason: null,
            nonActiveParticipants: [],
            blockedParticipants: [],
            requiresStopParticipants: [],
            ineligibleParticipants: [],
          },
    [editingExpense, trip.members, orderedStops],
  );

  const originalShareByMemberId = useMemo(() => {
    const map = new Map<string, number>();
    for (const p of editingExpense?.participants ?? []) {
      map.set(p.memberId, p.shareMinor);
    }
    return map;
  }, [editingExpense]);

  const originalParticipantByMemberId = useMemo(() => {
    const map = new Map<string, ExpenseParticipant>();
    for (const p of editingExpense?.participants ?? []) {
      map.set(p.memberId, p);
    }
    return map;
  }, [editingExpense]);

  useEffect(() => {
    if (!isOpen) {
      if (wasOpenRef.current) {
        submitSessionRef.current += 1;
        setIsSubmitting(false);
      }
      wasOpenRef.current = false;
      return;
    }

    if (!wasOpenRef.current) {
      if (editingExpense) {
        const initialShares: Record<string, string> = {};
        for (const p of editingExpense.participants) {
          initialShares[p.memberId] = minorUnitsToMajorInput(p.shareMinor, currencyDigits);
        }
        setTitle(editingExpense.title);
        setAmountInput(
          minorUnitsToMajorInput(editingExpense.amountMinor, currencyDigits, { blankIfZero: true }),
        );
        setCategory(editingExpense.category);
        setPaidByMemberId(editingExpense.paidByMemberId);
        setExpenseDate(editingExpense.expenseDate);
        setStopId(editingExpense.stopId ?? '');
        setSplitType(editingExpense.splitType);
        setSelectedParticipantIds(editingExpense.participants.map((p) => p.memberId));
        setExactShareInputs(initialShares);
        setNotes(editingExpense.notes);
      } else {
        const defaultDate = getDefaultExpenseDateForTrip(trip.startDate, trip.endDate);
        const initialEligibility = evaluateTripMembersExpenseEligibility(
          trip.members,
          defaultDate,
          null,
          orderedStops,
        );
        const selfActiveMember = initialEligibility.activePayers.find(
          (m) => m.userId === currentUserId,
        );
        const defaultPayerId =
          selfActiveMember?.id ?? initialEligibility.activePayers[0]?.id ?? '';

        setTitle('');
        setAmountInput('');
        setCategory('food');
        setPaidByMemberId(defaultPayerId);
        setExpenseDate(defaultDate);
        setStopId('');
        setSplitType('equal');
        setSelectedParticipantIds(initialEligibility.eligibleMembers.map((m) => m.id));
        setExactShareInputs({});
        setNotes('');
      }
      setAttendanceNotice(null);
      setError(null);
    }
    wasOpenRef.current = isOpen;
  }, [
    isOpen,
    editingExpense,
    trip,
    orderedStops,
    currentUserId,
    currencyDigits,
  ]);

  const eligibilitySummary = useMemo(
    () =>
      evaluateTripMembersExpenseEligibility(
        trip.members,
        expenseDate,
        stopId || null,
        orderedStops,
      ),
    [trip.members, expenseDate, stopId, orderedStops],
  );

  const eligibleMemberIdSet = useMemo(
    () => new Set(eligibilitySummary.eligibleMembers.map((m) => m.id)),
    [eligibilitySummary.eligibleMembers],
  );

  const evaluationByMemberId = useMemo(() => {
    const map = new Map<string, ExpenseMemberEligibility>();
    for (const item of eligibilitySummary.evaluations) {
      map.set(item.member.id, item);
    }
    return map;
  }, [eligibilitySummary.evaluations]);

  const isEditBlocked = Boolean(editingExpense && !editRestriction.canEdit);
  const isFormLocked = isSubmitting || isEditBlocked;

  const userCanChangePayer =
    !editingExpense ||
    canChangeExpensePayer(
      trip.currentUserRole,
      trip.currentUserMembershipStatus,
      currentUserId,
      editingExpense,
    );

  const payerOptions = useMemo(() => {
    const activeOptions = eligibilitySummary.activePayers.map((member) => ({
      value: member.id,
      label: member.userId === currentUserId ? `${member.displayName} (You)` : member.displayName,
    }));

    if (
      editingExpense &&
      editingExpense.paidByMemberId &&
      !eligibilitySummary.activePayers.some((m) => m.id === editingExpense.paidByMemberId)
    ) {
      const historicalPayer = trip.members.find((m) => m.id === editingExpense.paidByMemberId);
      return [
        {
          value: editingExpense.paidByMemberId,
          label: historicalPayer
            ? `${historicalPayer.displayName} (${historicalPayer.membershipStatus})`
            : 'Former trip member',
        },
        ...activeOptions,
      ];
    }

    return activeOptions;
  }, [eligibilitySummary.activePayers, currentUserId, editingExpense, trip.members]);

  useEffect(() => {
    if (!isOpen || isEditBlocked) return;

    if (
      !editingExpense &&
      paidByMemberId &&
      !payerOptions.some((opt) => opt.value === paidByMemberId)
    ) {
      setPaidByMemberId(payerOptions[0]?.value ?? '');
      setAttendanceNotice(
        'The previously selected payer is no longer active on this trip. Please confirm who paid.',
      );
    }

    if (stopId && !orderedStops.some((stop) => stop.id === stopId)) {
      setStopId('');
      setAttendanceNotice(
        'The previously selected itinerary stop was removed. Please review stop selection and participants.',
      );
    }
  }, [
    isOpen,
    isEditBlocked,
    editingExpense,
    paidByMemberId,
    payerOptions,
    stopId,
    orderedStops,
  ]);

  const describeScheduleChangeWithoutDropping = (nextDate: string, nextStopId: string) => {
    const nextSummary = evaluateTripMembersExpenseEligibility(
      trip.members,
      nextDate,
      nextStopId || null,
      orderedStops,
    );
    const nextEligibleSet = new Set(nextSummary.eligibleMembers.map((m) => m.id));
    const affectedNames: string[] = [];

    for (const memberId of selectedParticipantIds) {
      if (!nextEligibleSet.has(memberId)) {
        const member = trip.members.find((m) => m.id === memberId);
        affectedNames.push(member ? member.displayName : 'a historical member');
      }
    }

    if (affectedNames.length > 0) {
      setAttendanceNotice(
        `${affectedNames.join(', ')} remain preserved in the split list above/below with existing shares intact, but cannot be saved under this date/stop without selecting a matching stop or explicitly removing them.`,
      );
    } else {
      setAttendanceNotice(null);
    }
  };

  const handleExpenseDateChange = (nextDate: string) => {
    setExpenseDate(nextDate);
    describeScheduleChangeWithoutDropping(nextDate, stopId);
  };

  const handleStopChange = (nextStopId: string) => {
    setStopId(nextStopId);
    describeScheduleChangeWithoutDropping(expenseDate, nextStopId);
  };

  const handleToggleParticipant = (memberId: string) => {
    if (isFormLocked) return;
    if (!eligibleMemberIdSet.has(memberId) && !selectedParticipantIds.includes(memberId)) {
      return;
    }
    setError(null);

    if (selectedParticipantIds.includes(memberId)) {
      setSelectedParticipantIds(selectedParticipantIds.filter((id) => id !== memberId));
      return;
    }

    const nextIds = [...selectedParticipantIds, memberId];
    setSelectedParticipantIds(nextIds);
    if (splitType === 'exact' && exactShareInputs[memberId] === undefined) {
      setExactShareInputs((prev) => ({
        ...prev,
        [memberId]: currencyDigits === 0 ? '0' : `0.${'0'.repeat(currencyDigits)}`,
      }));
    }
  };

  const handleExplicitRemoveAffectedParticipant = (memberId: string) => {
    if (isFormLocked) return;
    setError(null);
    setSelectedParticipantIds((prev) => prev.filter((id) => id !== memberId));
  };

  const handleSelectAllEligible = () => {
    if (isFormLocked) return;
    setError(null);
    const merged = new Set(selectedParticipantIds);
    for (const member of eligibilitySummary.eligibleMembers) {
      merged.add(member.id);
    }
    setSelectedParticipantIds(Array.from(merged));
  };

  const parsedTotal = useMemo(
    () =>
      parseExpenseAmountToMinorUnits(amountInput, trip.currency, {
        fieldLabel: 'Expense amount',
      }),
    [amountInput, trip.currency],
  );

  const validTotalMinor =
    !parsedTotal.error && parsedTotal.minorUnits !== null && parsedTotal.minorUnits > 0
      ? parsedTotal.minorUnits
      : null;

  const equalPreview = useMemo(() => {
    if (validTotalMinor === null || selectedParticipantIds.length === 0) {
      return null;
    }
    const result = calculateEqualSplit(validTotalMinor, selectedParticipantIds);
    if (result.error) return null;
    const shareByMemberId = new Map<string, number>();
    for (const s of result.splits) {
      shareByMemberId.set(s.memberId, s.shareMinor);
    }
    return { splits: result.splits, shareByMemberId };
  }, [validTotalMinor, selectedParticipantIds]);

  const exactEval = useMemo(
    () =>
      parseAndValidateExactSplitInputs(
        validTotalMinor,
        selectedParticipantIds,
        exactShareInputs,
        trip.currency,
      ),
    [validTotalMinor, selectedParticipantIds, exactShareInputs, trip.currency],
  );

  const handlePrefillExactFromEqual = () => {
    if (validTotalMinor === null || selectedParticipantIds.length === 0) {
      return;
    }
    const equalResult = calculateEqualSplit(validTotalMinor, selectedParticipantIds);
    if (equalResult.error) return;

    const nextInputs: Record<string, string> = { ...exactShareInputs };
    for (const item of equalResult.splits) {
      nextInputs[item.memberId] = minorUnitsToMajorInput(item.shareMinor, currencyDigits);
    }
    setExactShareInputs(nextInputs);
    setError(null);
  };

  const handleSplitTypeChange = (nextType: SplitType) => {
    setSplitType(nextType);
    setError(null);
    if (nextType === 'exact' && validTotalMinor !== null && selectedParticipantIds.length > 0) {
      const needsInit = selectedParticipantIds.every(
        (id) => (exactShareInputs[id] ?? '').trim() === '',
      );
      if (needsInit) {
        const equalResult = calculateEqualSplit(validTotalMinor, selectedParticipantIds);
        if (!equalResult.error) {
          const nextInputs: Record<string, string> = { ...exactShareInputs };
          for (const item of equalResult.splits) {
            nextInputs[item.memberId] = minorUnitsToMajorInput(item.shareMinor, currencyDigits);
          }
          setExactShareInputs(nextInputs);
        }
      }
    }
  };

  const affectedParticipants = useMemo<AffectedParticipantDisplay[]>(() => {
    const blockedByMemberId = new Map<string, HistoricalParticipantIssue>();
    for (const issue of editRestriction.blockedParticipants) {
      blockedByMemberId.set(issue.participant.memberId, issue);
    }

    const memberIdsToShow = new Set<string>();
    for (const id of selectedParticipantIds) {
      if (!eligibleMemberIdSet.has(id)) {
        memberIdsToShow.add(id);
      }
    }
    if (isEditBlocked) {
      for (const issue of editRestriction.blockedParticipants) {
        memberIdsToShow.add(issue.participant.memberId);
      }
    }

    const list: AffectedParticipantDisplay[] = [];
    for (const memberId of memberIdsToShow) {
      const blockedIssue = blockedByMemberId.get(memberId) ?? null;
      const evalEntry = evaluationByMemberId.get(memberId) ?? null;
      const member = evalEntry?.member ?? blockedIssue?.member ?? trip.members.find((m) => m.id === memberId) ?? null;
      const participant =
        blockedIssue?.participant ?? originalParticipantByMemberId.get(memberId) ?? null;
      const originalShareMinor = originalShareByMemberId.get(memberId) ?? null;

      let badgeLabel = 'Ineligible';
      let badgeVariant: 'orange' | 'red' | 'neutral' = 'red';
      let reason = 'Not eligible for the selected date or stop.';

      if (blockedIssue && isEditBlocked) {
        reason = blockedIssue.reason;
        if (blockedIssue.kind === 'requires_stop') {
          badgeLabel = 'Needs Stop';
          badgeVariant = 'orange';
        } else if (blockedIssue.kind === 'removed_or_inactive' || blockedIssue.kind === 'missing_member') {
          badgeLabel = member?.membershipStatus === 'invited' ? 'Invited' : 'Removed';
          badgeVariant = 'neutral';
        } else {
          badgeLabel = 'Attendance Window';
          badgeVariant = 'orange';
        }
      } else if (evalEntry) {
        reason = evalEntry.reason ?? reason;
        if (evalEntry.status === 'requires_stop') {
          badgeLabel = 'Needs Stop';
          badgeVariant = 'orange';
        } else if (evalEntry.member.membershipStatus !== 'active') {
          badgeLabel = evalEntry.member.membershipStatus === 'invited' ? 'Invited' : 'Removed';
          badgeVariant = 'neutral';
        } else {
          badgeLabel = 'Attendance Window';
          badgeVariant = 'orange';
        }
      } else {
        badgeLabel = 'Removed';
        badgeVariant = 'neutral';
        reason = 'Member record is no longer present on this trip.';
      }

      list.push({
        memberId,
        member,
        participant,
        originalShareMinor,
        reason,
        badgeLabel,
        badgeVariant,
        removable: !isEditBlocked && selectedParticipantIds.includes(memberId),
      });
    }

    return list;
  }, [
    editRestriction.blockedParticipants,
    selectedParticipantIds,
    eligibleMemberIdSet,
    isEditBlocked,
    evaluationByMemberId,
    trip.members,
    originalParticipantByMemberId,
    originalShareByMemberId,
  ]);

  const selectedIneligibleIds = useMemo(
    () => selectedParticipantIds.filter((id) => !eligibleMemberIdSet.has(id)),
    [selectedParticipantIds, eligibleMemberIdSet],
  );

  const stopOptions = useMemo(
    () => [
      { value: '', label: 'None (Trip-wide expense)' },
      ...orderedStops.map((stop, idx) => ({
        value: stop.id,
        label: `#${idx + 1} ${stop.name} (${stop.arrivalDate} → ${stop.departureDate})`,
      })),
    ],
    [orderedStops],
  );

  const hasExactInputSyntaxError = Object.keys(exactEval.shareErrorsByMemberId).length > 0;
  const isExactAllocationBlocked = splitType === 'exact' && exactEval.error !== null;

  const handleClose = () => {
    if (isSubmitting) return;
    setError(null);
    onClose();
  };

  const handleSubmit = async (e?: React.FormEvent) => {
    e?.preventDefault();
    if (isSubmitting) return;

    if (isEditBlocked) {
      setError(editRestriction.reason ?? 'This expense cannot be edited.');
      return;
    }

    const trimmedTitle = title.trim();
    if (!trimmedTitle) {
      setError('Expense description is required.');
      return;
    }

    if (parsedTotal.error || parsedTotal.minorUnits === null || parsedTotal.minorUnits <= 0) {
      setError(parsedTotal.error ?? 'Enter a valid positive expense amount.');
      return;
    }

    if (!paidByMemberId) {
      setError('Select an active trip member who paid for this expense.');
      return;
    }

    if (
      editingExpense &&
      !userCanChangePayer &&
      paidByMemberId !== editingExpense.paidByMemberId
    ) {
      setError('Only the expense creator or a trip owner/admin can change who paid.');
      return;
    }

    const payerRecord = trip.members.find((m) => m.id === paidByMemberId);
    const payerUnchangedOnEdit = Boolean(
      editingExpense && editingExpense.paidByMemberId === paidByMemberId,
    );
    if (!payerUnchangedOnEdit && (!payerRecord || payerRecord.membershipStatus !== 'active')) {
      setError('The selected payer must be an active member of this trip.');
      return;
    }

    if (!isValidIsoDate(expenseDate)) {
      setError('Please select a valid expense date.');
      return;
    }

    if (selectedParticipantIds.length === 0) {
      setError('Select at least one eligible participant to share this expense.');
      return;
    }

    if (selectedIneligibleIds.length > 0) {
      setError(
        'One or more preserved participants are not eligible for this date or itinerary stop. Select the matching stop or explicitly remove ineligible participants before saving.',
      );
      return;
    }

    let finalParticipants;
    if (splitType === 'equal') {
      const equalResult = calculateEqualSplit(parsedTotal.minorUnits, selectedParticipantIds);
      if (equalResult.error) {
        setError(equalResult.error);
        return;
      }
      finalParticipants = equalResult.splits;
    } else {
      if (exactEval.error) {
        setError(exactEval.error);
        return;
      }
      finalParticipants = exactEval.splits;
    }

    const submittedTripId = trip.id;
    const sessionToken = ++submitSessionRef.current;

    setError(null);
    setIsSubmitting(true);
    try {
      if (editingExpense) {
        const updatePayload: UpdateExpenseInput = {
          title: trimmedTitle,
          amountMinor: parsedTotal.minorUnits,
          category,
          paidByMemberId,
          expenseDate,
          splitType,
          participants: finalParticipants,
          stopId: stopId || null,
          notes: notes.trim(),
          receiptUrl: editingExpense.receiptUrl ?? null,
          expectedUpdatedAt: editingExpense.updatedAt,
        };
        await onUpdateExpense(editingExpense.id, updatePayload);
      } else {
        const createPayload: CreateExpenseInput = {
          title: trimmedTitle,
          amountMinor: parsedTotal.minorUnits,
          category,
          paidByMemberId,
          expenseDate,
          splitType,
          participants: finalParticipants,
          stopId: stopId || null,
          notes: notes.trim(),
          receiptUrl: null,
        };
        await onCreateExpense(createPayload);
      }

      if (
        !isMountedRef.current ||
        activeTripIdRef.current !== submittedTripId ||
        submitSessionRef.current !== sessionToken
      ) {
        return;
      }
      onClose();
    } catch (err) {
      if (
        !isMountedRef.current ||
        activeTripIdRef.current !== submittedTripId ||
        submitSessionRef.current !== sessionToken
      ) {
        return;
      }
      setError(err instanceof Error ? err.message : 'Unable to save expense.');
    } finally {
      if (
        isMountedRef.current &&
        activeTripIdRef.current === submittedTripId &&
        submitSessionRef.current === sessionToken
      ) {
        setIsSubmitting(false);
      }
    }
  };

  return (
    <Modal
      isOpen={isOpen}
      onClose={handleClose}
      title={editingExpense ? `Edit Expense: ${editingExpense.title}` : 'Add Trip Expense'}
      description={`Record shared spending in ${trip.currency} with attendance-verified splits.`}
      maxWidth="lg"
      footer={
        <>
          <Button
            type="button"
            variant="ghost"
            size="sm"
            onClick={handleClose}
            disabled={isSubmitting}
          >
            Cancel
          </Button>
          <Button
            type="submit"
            form="add-expense-form"
            variant="primary"
            size="sm"
            isLoading={isSubmitting}
            disabled={
              isFormLocked ||
              selectedParticipantIds.length === 0 ||
              selectedIneligibleIds.length > 0 ||
              isExactAllocationBlocked
            }
          >
            {editingExpense ? 'Save Expense Changes' : 'Save Expense'}
          </Button>
        </>
      }
    >
      <form
        id="add-expense-form"
        onSubmit={(e) => void handleSubmit(e)}
        className="space-y-4"
        noValidate
      >
        {liveConflictNotice && (
          <div
            role="alert"
            className="p-3.5 bg-[#FFF4E8] border border-[#F28C28]/45 rounded-xl flex items-start gap-2.5 text-xs text-[#92400E] font-medium"
          >
            <AlertCircle className="w-4 h-4 text-[#B45309] shrink-0 mt-0.5" />
            <span>{liveConflictNotice}</span>
          </div>
        )}

        {isEditBlocked && editRestriction.reason && (
          <div
            role="alert"
            className="p-3.5 bg-[#FFF1F2] border border-[#FECDD3] rounded-xl flex items-start gap-2.5 text-xs text-[#BE123C] font-medium"
          >
            <AlertCircle className="w-4 h-4 text-[#E11D48] shrink-0 mt-0.5" />
            <span>{editRestriction.reason}</span>
          </div>
        )}

        {error && (
          <div
            role="alert"
            className="p-3.5 bg-[#FFF1F2] border border-[#FECDD3] rounded-xl flex items-start gap-2.5 text-xs text-[#BE123C] font-medium"
          >
            <AlertCircle className="w-4 h-4 text-[#E11D48] shrink-0 mt-0.5" />
            <span>{error}</span>
          </div>
        )}

        <Input
          label="Expense Description"
          placeholder="e.g. Shinkansen Rail Passes or Group Dinner"
          value={title}
          onChange={(e) => setTitle(e.target.value)}
          disabled={isFormLocked}
          required
        />

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <Input
            label={`Total Amount (${trip.currency})`}
            type="text"
            inputMode={currencyDigits === 0 ? 'numeric' : 'decimal'}
            placeholder={getCurrencyPlaceholder(trip.currency)}
            value={amountInput}
            onChange={(e) => setAmountInput(e.target.value)}
            disabled={isFormLocked}
            error={amountInput.trim() !== '' ? (parsedTotal.error ?? undefined) : undefined}
            required
          />

          <Select
            label="Category"
            value={category}
            onChange={(e) => setCategory(e.target.value as ExpenseCategory)}
            disabled={isFormLocked}
            options={EXPENSE_CATEGORIES.map((cat) => ({
              value: cat,
              label: EXPENSE_CATEGORY_LABELS[cat],
            }))}
          />
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <Select
            label="Paid By"
            value={paidByMemberId}
            onChange={(e) => setPaidByMemberId(e.target.value)}
            disabled={isFormLocked || payerOptions.length === 0 || !userCanChangePayer}
            helperText={
              !userCanChangePayer
                ? 'Only the expense creator or a trip owner/admin can change who paid.'
                : undefined
            }
            options={
              payerOptions.length > 0
                ? payerOptions
                : [{ value: '', label: 'No active trip members available' }]
            }
          />

          <Input
            label="Expense Date"
            type="date"
            value={expenseDate}
            onChange={(e) => handleExpenseDateChange(e.target.value)}
            disabled={isFormLocked}
            required
          />
        </div>

        <Select
          label="Itinerary Stop (Optional)"
          value={stopId}
          onChange={(e) => handleStopChange(e.target.value)}
          disabled={isFormLocked}
          options={stopOptions}
          helperText="Link to a stop if members join or leave during overlapping transition dates."
        />

        {eligibilitySummary.requiresStopMembers.length > 0 && (
          <div className="p-3.5 rounded-2xl bg-[#FFF4E8] border border-[#F28C28]/40 space-y-1.5 text-xs text-[#92400E]">
            <div className="flex items-start gap-2 font-bold text-[#B45309]">
              <Info className="w-4 h-4 text-[#F28C28] shrink-0 mt-0.5" />
              <span>Stop Selection Required for Boundary Travelers</span>
            </div>
            <p className="leading-relaxed">
              {expenseDate} overlaps adjacent route stops. Select the specific{' '}
              <strong>Itinerary Stop</strong> above to confirm eligibility for:{' '}
              <strong>
                {eligibilitySummary.requiresStopMembers.map((r) => r.member.displayName).join(', ')}
              </strong>
              .
            </p>
          </div>
        )}

        {attendanceNotice && (
          <div className="p-3 rounded-xl bg-[#F0F7FF] border border-[#D4E7FA] flex items-start gap-2 text-xs text-[#334155]">
            <Info className="w-4 h-4 text-[#0284C7] shrink-0 mt-0.5" />
            <span>{attendanceNotice}</span>
          </div>
        )}

        {/* Split Type Segmented Toggle */}
        <div>
          <label className="block text-[11px] font-bold text-[#0B1238] uppercase tracking-wider mb-1.5">
            Split Method
          </label>
          <div className="grid grid-cols-2 gap-2 p-1 bg-[#F0F7FF] border border-[#D4E7FA] rounded-xl">
            <button
              type="button"
              disabled={isFormLocked}
              onClick={() => handleSplitTypeChange('equal')}
              className={`py-2 px-3 rounded-lg text-xs font-semibold transition-all ${
                splitType === 'equal'
                  ? 'bg-[#0B1238] text-white shadow-xs'
                  : 'text-[#334155] hover:text-[#0B1238] hover:bg-white/70'
              }`}
            >
              Equal Split
            </button>
            <button
              type="button"
              disabled={isFormLocked}
              onClick={() => handleSplitTypeChange('exact')}
              className={`py-2 px-3 rounded-lg text-xs font-semibold transition-all ${
                splitType === 'exact'
                  ? 'bg-[#0B1238] text-white shadow-xs'
                  : 'text-[#334155] hover:text-[#0B1238] hover:bg-white/70'
              }`}
            >
              Exact / Custom Amounts
            </button>
          </div>
        </div>

        {/* Participant Allocation Section */}
        <div className="rounded-2xl bg-[#F6FAFF] border border-[#D4E7FA] p-4 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex flex-wrap items-center gap-2">
              <Users className="w-4 h-4 text-[#0284C7]" />
              <span className="text-xs font-extrabold text-[#0B1238]">
                Participants ({selectedParticipantIds.length} selected ·{' '}
                {eligibilitySummary.eligibleMembers.length} eligible)
              </span>
              {selectedIneligibleIds.length > 0 && (
                <Badge variant="orange" size="sm">
                  {selectedIneligibleIds.length} affected
                </Badge>
              )}
            </div>
            <div className="flex items-center gap-2">
              {splitType === 'exact' &&
                validTotalMinor !== null &&
                selectedParticipantIds.length > 0 && (
                  <Button
                    type="button"
                    variant="secondary"
                    size="sm"
                    disabled={isFormLocked}
                    onClick={handlePrefillExactFromEqual}
                  >
                    Split Equally
                  </Button>
                )}
              {eligibilitySummary.eligibleMembers.length > 0 && (
                <button
                  type="button"
                  disabled={isFormLocked}
                  onClick={handleSelectAllEligible}
                  className="text-xs font-semibold text-[#0284C7] hover:text-[#F28C28] disabled:opacity-50"
                >
                  Select All Eligible
                </button>
              )}
            </div>
          </div>

          {affectedParticipants.length > 0 && (
            <div className="p-3 rounded-xl bg-[#FFF4E8] border border-[#F28C28]/40 space-y-2">
              <p className="text-[11px] font-bold uppercase tracking-wider text-[#92400E]">
                Affected / Historical Participants (Shares Preserved)
              </p>
              <div className="space-y-2">
                {affectedParticipants.map((item) => {
                  const displayShareMinor =
                    splitType === 'equal'
                      ? item.originalShareMinor ?? equalPreview?.shareByMemberId.get(item.memberId) ?? null
                      : item.originalShareMinor;

                  return (
                    <div
                      key={item.memberId}
                      className="rounded-xl bg-white border border-[#F28C28]/35 p-2.5 flex flex-col sm:flex-row sm:items-center justify-between gap-2"
                    >
                      <div className="min-w-0 space-y-1">
                        <div className="flex items-center gap-2 flex-wrap">
                          <Avatar
                            name={item.member?.displayName ?? 'Former member'}
                            avatarUrl={item.member?.avatarUrl}
                            size="xs"
                          />
                          <span className="text-xs font-bold text-[#0B1238]">
                            {item.member
                              ? item.member.userId === currentUserId
                                ? `${item.member.displayName} (You)`
                                : item.member.displayName
                              : 'Former trip member'}
                          </span>
                          <Badge variant={item.badgeVariant} size="sm">
                            {item.badgeLabel}
                          </Badge>
                          {displayShareMinor !== null && (
                            <span className="font-mono text-xs font-bold text-[#0284C7] tabular-nums">
                              Previous share: {formatMinorUnits(displayShareMinor, trip.currency)}
                            </span>
                          )}
                        </div>
                        <p className="text-[11px] text-[#78350F]">{item.reason}</p>
                      </div>

                      {item.removable && (
                        <Button
                          type="button"
                          variant="danger-ghost"
                          size="sm"
                          onClick={() => handleExplicitRemoveAffectedParticipant(item.memberId)}
                        >
                          Remove from split
                        </Button>
                      )}
                    </div>
                  );
                })}
              </div>
            </div>
          )}

          {eligibilitySummary.eligibleMembers.length === 0 ? (
            <div className="p-3 rounded-xl bg-white border border-dashed border-[#C4DDF7] text-xs text-[#64748B]">
              No trip members are currently eligible for this date/stop combination. Adjust the
              expense date or select an itinerary stop above.
            </div>
          ) : (
            <div className="space-y-2">
              {eligibilitySummary.eligibleMembers.map((member) => {
                const isChecked = selectedParticipantIds.includes(member.id);
                const equalShareMinor = equalPreview?.shareByMemberId.get(member.id);
                const shareError = exactEval.shareErrorsByMemberId[member.id];

                return (
                  <div
                    key={member.id}
                    className={`rounded-xl border p-2.5 sm:p-3 transition-colors flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 ${
                      isChecked
                        ? 'bg-white border-[#9CC8F5] shadow-2xs'
                        : 'bg-[#F0F7FF]/60 border-[#D4E7FA]'
                    }`}
                  >
                    <label className="flex items-center gap-2.5 cursor-pointer min-w-0 flex-1">
                      <input
                        type="checkbox"
                        checked={isChecked}
                        disabled={isFormLocked}
                        onChange={() => handleToggleParticipant(member.id)}
                        className="w-4 h-4 rounded border-[#D4E7FA] accent-[#0B1238] shrink-0"
                      />
                      <Avatar name={member.displayName} avatarUrl={member.avatarUrl} size="xs" />
                      <div className="min-w-0">
                        <div className="flex items-center gap-1.5 flex-wrap">
                          <span className="text-xs font-bold text-[#0B1238] truncate">
                            {member.displayName}
                            {member.userId === currentUserId ? ' (You)' : ''}
                          </span>
                          {member.id === paidByMemberId && (
                            <Badge variant="azure" size="sm">
                              Payer
                            </Badge>
                          )}
                          {(member.isMidTripJoiner || member.isEarlyLeaver) && (
                            <Badge variant="orange" size="sm">
                              Partial Window
                            </Badge>
                          )}
                        </div>
                      </div>
                    </label>

                    <div className="sm:w-40 shrink-0 flex items-center justify-end">
                      {splitType === 'equal' ? (
                        <span
                          className={`font-mono text-xs font-bold tabular-nums ${
                            isChecked ? 'text-[#0B1238]' : 'text-[#94A3B8]'
                          }`}
                        >
                          {isChecked
                            ? equalShareMinor !== undefined
                              ? formatMinorUnits(equalShareMinor, trip.currency)
                              : '—'
                            : 'Excluded'}
                        </span>
                      ) : isChecked ? (
                        <div className="w-full">
                          <input
                            type="text"
                            aria-label={`Exact share for ${member.displayName}`}
                            inputMode={currencyDigits === 0 ? 'numeric' : 'decimal'}
                            placeholder={currencyDigits === 0 ? '0' : `0.${'0'.repeat(currencyDigits)}`}
                            value={exactShareInputs[member.id] ?? ''}
                            onChange={(e) =>
                              setExactShareInputs((prev) => ({
                                ...prev,
                                [member.id]: e.target.value,
                              }))
                            }
                            disabled={isFormLocked}
                            className={`w-full rounded-lg bg-white border px-2.5 py-1.5 text-right font-mono text-xs font-semibold text-[#0B1238] tabular-nums focus:outline-none focus:ring-2 ${
                              shareError
                                ? 'border-[#E11D48] focus:ring-[#E11D48]/25'
                                : 'border-[#D4E7FA] focus:border-[#0284C7] focus:ring-[#0284C7]/25'
                            }`}
                          />
                          {shareError && (
                            <p className="text-[11px] text-[#BE123C] mt-1 text-right">{shareError}</p>
                          )}
                        </div>
                      ) : (
                        <span className="font-mono text-xs text-[#94A3B8]">Excluded</span>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          )}

          {/* Custom Split Remaining Allocation Meter */}
          {splitType === 'exact' && (
            <div
              className={`rounded-xl border p-3 flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs ${
                exactEval.remainingMinor === 0 && !exactEval.error
                  ? 'bg-[#F0FDFA] border-[#99F6E4] text-[#0F766E]'
                  : hasExactInputSyntaxError ||
                    (exactEval.remainingMinor !== null && exactEval.remainingMinor < 0)
                  ? 'bg-[#FFF1F2] border-[#FECDD3] text-[#BE123C]'
                  : 'bg-[#FFF4E8] border-[#F28C28]/40 text-[#92400E]'
              }`}
            >
              <div className="flex items-center gap-2 font-semibold">
                {exactEval.remainingMinor === 0 && !exactEval.error ? (
                  <>
                    <CheckCircle2 className="w-4 h-4 text-[#0D9488] shrink-0" />
                    <span>Exact allocation matches total expense.</span>
                  </>
                ) : (
                  <>
                    <AlertCircle className="w-4 h-4 shrink-0" />
                    <span>
                      {exactEval.overflowError
                        ? exactEval.overflowError
                        : hasExactInputSyntaxError
                        ? exactEval.error ?? 'Fix invalid participant share amounts.'
                        : validTotalMinor === null
                        ? 'Enter a valid expense total to track remaining allocation.'
                        : exactEval.remainingMinor !== null && exactEval.remainingMinor > 0
                        ? `${formatMinorUnits(exactEval.remainingMinor, trip.currency)} remaining to allocate`
                        : exactEval.remainingMinor !== null && exactEval.remainingMinor < 0
                        ? `Over-allocated by ${formatMinorUnits(-exactEval.remainingMinor, trip.currency)}`
                        : exactEval.error ?? 'Adjust participant shares to match total.'}
                    </span>
                  </>
                )}
              </div>

              {!hasExactInputSyntaxError &&
                exactEval.allocatedMinor !== null &&
                validTotalMinor !== null && (
                  <span className="font-mono font-bold tabular-nums shrink-0">
                    {formatMinorUnits(exactEval.allocatedMinor, trip.currency)} /{' '}
                    {formatMinorUnits(validTotalMinor, trip.currency)}
                  </span>
                )}
            </div>
          )}

          {/* Unselected Boundary & Ineligible Members Explanation */}
          {(eligibilitySummary.ineligibleMembers.length > 0 ||
            eligibilitySummary.requiresStopMembers.length > 0) && (
            <div className="pt-2 border-t border-[#D4E7FA] space-y-1.5">
              <p className="text-[11px] font-bold uppercase tracking-wider text-[#64748B]">
                Unavailable for This Date / Stop
              </p>
              <div className="space-y-1">
                {eligibilitySummary.requiresStopMembers.map((item) => (
                  <div
                    key={item.member.id}
                    className="text-[11px] text-[#92400E] bg-[#FFF4E8] border border-[#F28C28]/35 rounded-lg px-2.5 py-1.5"
                  >
                    <strong className="text-[#B45309]">{item.member.displayName}:</strong>{' '}
                    {item.reason}
                  </div>
                ))}
                {eligibilitySummary.ineligibleMembers.map((item) => (
                  <div
                    key={item.member.id}
                    className="text-[11px] text-[#64748B] bg-white/80 border border-[#E8F2FC] rounded-lg px-2.5 py-1.5"
                  >
                    <strong className="text-[#334155]">{item.member.displayName}:</strong>{' '}
                    {item.reason}
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>

        <div>
          <label
            htmlFor="expense-notes-input"
            className="block text-[11px] font-bold text-[#0B1238] uppercase tracking-wider mb-1.5"
          >
            Notes (Optional)
          </label>
          <textarea
            id="expense-notes-input"
            rows={2}
            placeholder="Receipt context, reservation number, or split notes..."
            value={notes}
            onChange={(e) => setNotes(e.target.value)}
            disabled={isFormLocked}
            className="w-full rounded-xl bg-white border border-[#D4E7FA] hover:border-[#9CC8F5] text-sm text-[#0B1238] placeholder-[#64748B]/70 py-2.5 px-3.5 transition-colors focus:outline-none focus:ring-2 focus:ring-[#0284C7]/25 focus:border-[#0284C7] disabled:bg-[#F0F7FF] disabled:cursor-not-allowed"
          />
        </div>
      </form>
    </Modal>
  );
};
