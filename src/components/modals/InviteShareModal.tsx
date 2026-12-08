import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertCircle,
  Check,
  CheckCircle2,
  Clock,
  Copy,
  Info,
  KeyRound,
  Link as LinkIcon,
  Mail,
  Plus,
  Share2,
  ShieldCheck,
  Trash2,
} from 'lucide-react';
import { Badge } from '../ui/Badge';
import { Button } from '../ui/Button';
import { Input, Select } from '../ui/Input';
import { Modal } from '../ui/Modal';
import { buildShareableJoinUrl } from '../../lib/joinRoute';
import {
  isValidEmail,
  normalizeEmail,
  validateAttendanceWindow,
} from '../../lib/memberRules';
import { sortTripStops } from '../../lib/routeFormatting';
import {
  createTripInviteCode,
  listTripInviteCodes,
  revokeTripInviteCode,
} from '../../services/inviteCodesService';
import type {
  CreatedTripInviteCode,
  InviteTripMemberInput,
  Trip,
  TripInviteCodeSummary,
  TripStop,
} from '../../types/trip';

export interface InviteShareModalProps {
  isOpen: boolean;
  onClose: () => void;
  trip: Trip;
  stops: TripStop[];
  allowedRoles: Array<'admin' | 'member'>;
  currentUserEmail?: string;
  onInviteByEmail: (input: InviteTripMemberInput) => Promise<void>;
}

const EXPIRY_OPTIONS = [
  { value: '24', label: '24 hours' },
  { value: '168', label: '7 days (Recommended)' },
  { value: '720', label: '30 days' },
  { value: 'never', label: 'Never expires' },
];

const MAX_USES_OPTIONS = [
  { value: 'unlimited', label: 'Unlimited uses' },
  { value: '1', label: '1 use only' },
  { value: '5', label: '5 uses' },
  { value: '10', label: '10 uses' },
  { value: '25', label: '25 uses' },
];

function formatDateTimeShort(iso: string | null): string {
  if (!iso) return 'Never';
  const parsed = new Date(iso);
  if (Number.isNaN(parsed.getTime())) return iso;
  return parsed.toLocaleDateString(undefined, {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
  });
}

function getCodeStatusVariant(
  status: TripInviteCodeSummary['status'],
): 'green' | 'orange' | 'red' | 'neutral' {
  if (status === 'active') return 'green';
  if (status === 'expired') return 'orange';
  if (status === 'revoked') return 'red';
  return 'neutral';
}

export const InviteShareModal: React.FC<InviteShareModalProps> = ({
  isOpen,
  onClose,
  trip,
  stops,
  allowedRoles,
  currentUserEmail,
  onInviteByEmail,
}) => {
  const [activeTab, setActiveTab] = useState<'code' | 'email'>('code');

  // Shareable Code Tab State
  const [codes, setCodes] = useState<TripInviteCodeSummary[]>([]);
  const [isLoadingCodes, setIsLoadingCodes] = useState(false);
  const [codesError, setCodesError] = useState<string | null>(null);
  const [label, setLabel] = useState('');
  const [expiryOption, setExpiryOption] = useState('168');
  const [maxUsesOption, setMaxUsesOption] = useState('unlimited');
  const [isGenerating, setIsGenerating] = useState(false);
  const [revokingId, setRevokingId] = useState<string | null>(null);
  const [latestCreated, setLatestCreated] = useState<CreatedTripInviteCode | null>(null);
  const [copiedField, setCopiedField] = useState<'code' | 'link' | 'share' | null>(null);

  // Email Tab State (preserves complete attendance-aware invite logic)
  const [displayName, setDisplayName] = useState('');
  const [email, setEmail] = useState('');
  const [role, setRole] = useState<'admin' | 'member'>(allowedRoles[0] ?? 'member');
  const [scheduleMode, setScheduleMode] = useState<'full' | 'custom'>('full');
  const [joinStopId, setJoinStopId] = useState('');
  const [leaveStopId, setLeaveStopId] = useState('');
  const [joinDate, setJoinDate] = useState(trip.startDate);
  const [leaveDate, setLeaveDate] = useState(trip.endDate);
  const [isEmailSubmitting, setIsEmailSubmitting] = useState(false);
  const [emailError, setEmailError] = useState<string | null>(null);

  const wasOpenRef = useRef(false);
  const isMountedRef = useRef(true);
  const orderedStops = useMemo(() => sortTripStops(stops), [stops]);

  useEffect(() => {
    isMountedRef.current = true;
    return () => {
      isMountedRef.current = false;
    };
  }, []);

  const loadInviteCodes = async () => {
    setIsLoadingCodes(true);
    setCodesError(null);
    try {
      const list = await listTripInviteCodes(trip.id);
      if (isMountedRef.current) {
        setCodes(list);
      }
    } catch (err) {
      if (isMountedRef.current) {
        setCodesError(err instanceof Error ? err.message : 'Unable to load invite codes.');
      }
    } finally {
      if (isMountedRef.current) {
        setIsLoadingCodes(false);
      }
    }
  };

  useEffect(() => {
    if (isOpen && !wasOpenRef.current) {
      setActiveTab('code');
      setLatestCreated(null);
      setLabel('');
      setExpiryOption('168');
      setMaxUsesOption('unlimited');
      setCopiedField(null);
      setCodesError(null);

      setDisplayName('');
      setEmail('');
      setRole(allowedRoles.includes('member') ? 'member' : (allowedRoles[0] ?? 'member'));
      setScheduleMode('full');
      setJoinStopId('');
      setLeaveStopId('');
      setJoinDate(trip.startDate);
      setLeaveDate(trip.endDate);
      setEmailError(null);

      void loadInviteCodes();
    }
    wasOpenRef.current = isOpen;
  }, [isOpen, trip.id, allowedRoles, trip.startDate, trip.endDate]);

  const shareOrigin =
    typeof window !== 'undefined' ? window.location.origin : 'https://tripsplit.app';

  const latestShareUrl = latestCreated
    ? buildShareableJoinUrl(shareOrigin, latestCreated.code)
    : '';

  const handleCopy = async (text: string, field: 'code' | 'link' | 'share') => {
    try {
      if (typeof navigator !== 'undefined' && navigator.clipboard?.writeText) {
        await navigator.clipboard.writeText(text);
        setCopiedField(field);
        setTimeout(() => {
          if (isMountedRef.current) {
            setCopiedField((prev) => (prev === field ? null : prev));
          }
        }, 2200);
        return;
      }
    } catch {
      // Fallback below
    }
    setCodesError('Copy failed — please select and copy the code or link manually.');
  };

  const handleNativeShare = async () => {
    if (!latestCreated) return;
    const shareText = `Join "${trip.title}" (${trip.destination}, ${trip.startDate} to ${trip.endDate}) on TripSplit! Use code ${latestCreated.code} or open ${latestShareUrl}`;

    if (typeof navigator !== 'undefined' && typeof navigator.share === 'function') {
      try {
        await navigator.share({
          title: `Join ${trip.title} on TripSplit`,
          text: `You're invited to plan and split expenses for ${trip.title} (${trip.destination}). Invite code: ${latestCreated.code}`,
          url: latestShareUrl,
        });
        return;
      } catch (err) {
        if (err instanceof Error && err.name === 'AbortError') {
          return;
        }
      }
    }

    await handleCopy(shareText, 'share');
  };

  const handleGenerateCode = async (e: React.FormEvent) => {
    e.preventDefault();
    if (isGenerating) return;
    setCodesError(null);
    setIsGenerating(true);

    const expiresInHours = expiryOption === 'never' ? null : Number(expiryOption);
    const maxUses = maxUsesOption === 'unlimited' ? null : Number(maxUsesOption);

    try {
      const created = await createTripInviteCode(trip.id, {
        expiresInHours,
        maxUses,
        label,
      });
      if (!isMountedRef.current) return;
      setLatestCreated(created);
      setLabel('');
      await loadInviteCodes();
    } catch (err) {
      if (isMountedRef.current) {
        setCodesError(err instanceof Error ? err.message : 'Unable to generate invite code.');
      }
    } finally {
      if (isMountedRef.current) {
        setIsGenerating(false);
      }
    }
  };

  const handleRevokeCode = async (inviteCodeId: string) => {
    if (revokingId) return;
    setCodesError(null);
    setRevokingId(inviteCodeId);
    try {
      await revokeTripInviteCode(inviteCodeId);
      if (latestCreated?.id === inviteCodeId) {
        setLatestCreated(null);
      }
      await loadInviteCodes();
    } catch (err) {
      if (isMountedRef.current) {
        setCodesError(err instanceof Error ? err.message : 'Unable to revoke invite code.');
      }
    } finally {
      if (isMountedRef.current) {
        setRevokingId(null);
      }
    }
  };

  const handleJoinStopChange = (nextStopId: string) => {
    setJoinStopId(nextStopId);
    const chosenStop = orderedStops.find((stop) => stop.id === nextStopId);
    if (chosenStop) {
      setJoinDate(chosenStop.arrivalDate);
    } else if (!joinDate) {
      setJoinDate(trip.startDate);
    }
  };

  const handleLeaveStopChange = (nextStopId: string) => {
    setLeaveStopId(nextStopId);
    const chosenStop = orderedStops.find((stop) => stop.id === nextStopId);
    if (chosenStop) {
      setLeaveDate(chosenStop.departureDate);
    } else if (!leaveDate) {
      setLeaveDate(trip.endDate);
    }
  };

  const handleEmailSubmit = async (e?: React.FormEvent) => {
    e?.preventDefault();
    if (isEmailSubmitting) return;

    const trimmedName = displayName.trim();
    if (!trimmedName) {
      setEmailError('Please enter the invitee full name.');
      return;
    }

    if (!isValidEmail(email)) {
      setEmailError('Please enter a valid email address (for example, maya@example.com).');
      return;
    }

    const normalizedEmail = normalizeEmail(email);
    if (currentUserEmail && normalizeEmail(currentUserEmail) === normalizedEmail) {
      setEmailError('You are already a member of this trip and cannot invite your own email address.');
      return;
    }

    const duplicateInvite = trip.members.some(
      (member) =>
        member.invitedEmail !== null && normalizeEmail(member.invitedEmail) === normalizedEmail,
    );
    if (duplicateInvite) {
      setEmailError('An invitation for this email address already exists on this trip.');
      return;
    }

    const effectiveRole: 'admin' | 'member' = allowedRoles.includes(role)
      ? role
      : (allowedRoles[0] ?? 'member');

    const attendancePayload =
      scheduleMode === 'full'
        ? {
            joinDate: trip.startDate,
            leaveDate: trip.endDate,
            joinStopId: null,
            leaveStopId: null,
          }
        : {
            joinDate: joinDate.trim() || null,
            leaveDate: leaveDate.trim() || null,
            joinStopId: joinStopId || null,
            leaveStopId: leaveStopId || null,
          };

    const attendanceError = validateAttendanceWindow(attendancePayload, orderedStops);
    if (attendanceError) {
      setEmailError(attendanceError);
      return;
    }

    setEmailError(null);
    setIsEmailSubmitting(true);
    try {
      await onInviteByEmail({
        displayName: trimmedName,
        invitedEmail: normalizedEmail,
        role: effectiveRole,
        ...attendancePayload,
      });
      onClose();
    } catch (err) {
      setEmailError(err instanceof Error ? err.message : 'Unable to create invitation.');
    } finally {
      setIsEmailSubmitting(false);
    }
  };

  const roleOptions = allowedRoles.map((value) =>
    value === 'admin'
      ? { value: 'admin', label: 'Admin (Can manage route & invite members)' }
      : { value: 'member', label: 'Member (Can participate & view trip)' },
  );

  const handleClose = () => {
    if (isGenerating || isEmailSubmitting) return;
    onClose();
  };

  return (
    <Modal
      isOpen={isOpen}
      onClose={handleClose}
      title={`Invite Friends to ${trip.title}`}
      description="Share a secure trip invite code/link or create a direct email-matched invitation."
      maxWidth="lg"
      footer={
        activeTab === 'email' ? (
          <>
            <Button
              variant="ghost"
              size="sm"
              onClick={handleClose}
              type="button"
              disabled={isEmailSubmitting}
            >
              Cancel
            </Button>
            <Button
              variant="primary"
              size="sm"
              onClick={() => void handleEmailSubmit()}
              type="button"
              isLoading={isEmailSubmitting}
            >
              Create Email Invitation
            </Button>
          </>
        ) : (
          <Button variant="outline" size="sm" onClick={handleClose} type="button">
            Done
          </Button>
        )
      }
    >
      {/* Mode Tabs */}
      <div
        role="tablist"
        aria-label="Invitation method"
        className="grid grid-cols-2 gap-1.5 p-1 bg-subtle rounded-xl border border-border-main"
      >
        <button
          type="button"
          role="tab"
          aria-selected={activeTab === 'code'}
          onClick={() => setActiveTab('code')}
          className={`py-2 px-3 rounded-lg text-xs font-bold flex items-center justify-center gap-1.5 transition-all ${
            activeTab === 'code'
              ? 'bg-brand text-brand-fg shadow-xs'
              : 'text-ink-secondary hover:text-ink hover:bg-surface/60'
          }`}
        >
          <LinkIcon className="w-3.5 h-3.5" />
          <span>Invite Code &amp; Link</span>
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={activeTab === 'email'}
          onClick={() => setActiveTab('email')}
          className={`py-2 px-3 rounded-lg text-xs font-bold flex items-center justify-center gap-1.5 transition-all ${
            activeTab === 'email'
              ? 'bg-brand text-brand-fg shadow-xs'
              : 'text-ink-secondary hover:text-ink hover:bg-surface/60'
          }`}
        >
          <Mail className="w-3.5 h-3.5" />
          <span>Invite by Email</span>
        </button>
      </div>

      {activeTab === 'code' ? (
        <div className="space-y-5">
          {codesError && (
            <div
              role="alert"
              className="p-3 bg-negative-bg border border-negative-border rounded-xl text-xs text-negative font-medium flex items-start gap-2"
            >
              <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
              <span>{codesError}</span>
            </div>
          )}

          {/* Newly Created Code Share Banner */}
          {latestCreated && (
            <div className="p-4 sm:p-5 rounded-2xl bg-positive-bg/70 border border-positive-border space-y-3.5">
              <div className="flex items-start justify-between gap-2">
                <div className="flex items-center gap-2 text-positive">
                  <CheckCircle2 className="w-4 h-4 shrink-0" />
                  <span className="text-xs font-bold uppercase tracking-wider">
                    Shareable Invite Ready — Copy Now
                  </span>
                </div>
                <Badge variant="green" size="sm">
                  Member Access
                </Badge>
              </div>

              <div className="p-3.5 rounded-xl bg-surface border border-border-main flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div>
                  <span className="text-[10px] font-bold uppercase tracking-wider text-ink-muted block">
                    Invite Code
                  </span>
                  <span className="font-mono text-2xl font-extrabold tracking-widest text-ink">
                    {latestCreated.code}
                  </span>
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  <Button
                    type="button"
                    variant="primary"
                    size="sm"
                    onClick={() => void handleCopy(latestCreated.code, 'code')}
                    leftIcon={
                      copiedField === 'code' ? (
                        <Check className="w-3.5 h-3.5" />
                      ) : (
                        <Copy className="w-3.5 h-3.5" />
                      )
                    }
                  >
                    {copiedField === 'code' ? 'Code Copied' : 'Copy Code'}
                  </Button>
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    onClick={() => void handleCopy(latestShareUrl, 'link')}
                    leftIcon={
                      copiedField === 'link' ? (
                        <Check className="w-3.5 h-3.5" />
                      ) : (
                        <LinkIcon className="w-3.5 h-3.5" />
                      )
                    }
                  >
                    {copiedField === 'link' ? 'Link Copied' : 'Copy Link'}
                  </Button>
                  <Button
                    type="button"
                    variant="accent"
                    size="sm"
                    onClick={() => void handleNativeShare()}
                    leftIcon={<Share2 className="w-3.5 h-3.5" />}
                  >
                    {copiedField === 'share' ? 'Invite Copied' : 'Share'}
                  </Button>
                </div>
              </div>

              <div className="text-[11px] text-ink-secondary flex flex-wrap items-center justify-between gap-2">
                <span className="font-mono truncate max-w-full">{latestShareUrl}</span>
                <span>
                  For security, only the hashed code is stored—save or share this code now.
                </span>
              </div>
            </div>
          )}

          {/* Create Code Configuration */}
          <form
            onSubmit={(e) => void handleGenerateCode(e)}
            className="p-4 rounded-2xl bg-subtle/50 border border-border-main space-y-3.5"
          >
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <KeyRound className="w-4 h-4 text-brand" />
                <span className="text-sm font-bold text-ink">Create New Shareable Code</span>
              </div>
              <span className="text-[11px] text-ink-muted flex items-center gap-1">
                <ShieldCheck className="w-3.5 h-3.5 text-positive" />
                <span>Joins as Member</span>
              </span>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <Input
                label="Label (Optional)"
                placeholder="e.g. College crew"
                maxLength={80}
                value={label}
                onChange={(e) => setLabel(e.target.value)}
                disabled={isGenerating}
              />
              <Select
                label="Expires After"
                value={expiryOption}
                onChange={(e) => setExpiryOption(e.target.value)}
                options={EXPIRY_OPTIONS}
                disabled={isGenerating}
              />
              <Select
                label="Usage Limit"
                value={maxUsesOption}
                onChange={(e) => setMaxUsesOption(e.target.value)}
                options={MAX_USES_OPTIONS}
                disabled={isGenerating}
              />
            </div>

            <div className="flex items-center justify-between gap-3 pt-1">
              <p className="text-[11px] text-ink-muted">
                Recipients sign in before joining and receive standard Member permissions.
              </p>
              <Button
                type="submit"
                variant="accent"
                size="sm"
                isLoading={isGenerating}
                leftIcon={<Plus className="w-3.5 h-3.5" />}
              >
                Generate Invite Code
              </Button>
            </div>
          </form>

          {/* Existing Codes List */}
          <div className="space-y-2.5">
            <div className="flex items-center justify-between">
              <h3 className="text-xs font-bold uppercase tracking-wider text-ink-muted">
                Issued Invite Codes ({codes.length})
              </h3>
              <button
                type="button"
                onClick={() => void loadInviteCodes()}
                disabled={isLoadingCodes}
                className="text-xs font-semibold text-brand hover:underline disabled:opacity-50"
              >
                {isLoadingCodes ? 'Refreshing...' : 'Refresh'}
              </button>
            </div>

            {isLoadingCodes && codes.length === 0 ? (
              <div className="p-4 rounded-xl bg-subtle/40 border border-border-soft text-xs text-ink-muted">
                Loading invite codes...
              </div>
            ) : codes.length === 0 ? (
              <div className="p-5 rounded-xl bg-subtle/40 border border-dashed border-border-main text-center text-xs text-ink-muted">
                No invite codes issued for this trip yet. Generate one above to share via WhatsApp,
                iMessage, or copyable link.
              </div>
            ) : (
              <div className="divide-y divide-border-soft rounded-xl border border-border-main overflow-hidden bg-surface">
                {codes.map((item) => (
                  <div
                    key={item.id}
                    className="p-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                  >
                    <div className="space-y-1 min-w-0">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="font-mono text-xs font-bold px-2 py-0.5 rounded bg-subtle border border-border-main text-ink">
                          {item.codePrefix}•-•••••
                        </span>
                        <Badge variant={getCodeStatusVariant(item.status)} size="sm">
                          {item.status}
                        </Badge>
                        {item.label && (
                          <span className="text-xs font-semibold text-ink truncate">
                            {item.label}
                          </span>
                        )}
                      </div>
                      <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-[11px] text-ink-muted">
                        <span>
                          Uses:{' '}
                          <strong className="text-ink">
                            {item.useCount}
                            {item.maxUses !== null ? ` / ${item.maxUses}` : ' (unlimited)'}
                          </strong>
                        </span>
                        <span className="inline-flex items-center gap-1">
                          <Clock className="w-3 h-3" />
                          <span>
                            {item.expiresAt
                              ? `Expires ${formatDateTimeShort(item.expiresAt)}`
                              : 'No expiry'}
                          </span>
                        </span>
                      </div>
                    </div>

                    {item.status === 'active' && (
                      <Button
                        type="button"
                        variant="danger-ghost"
                        size="sm"
                        isLoading={revokingId === item.id}
                        disabled={Boolean(revokingId)}
                        leftIcon={<Trash2 className="w-3.5 h-3.5" />}
                        onClick={() => void handleRevokeCode(item.id)}
                      >
                        Revoke
                      </Button>
                    )}
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      ) : (
        <form onSubmit={(e) => void handleEmailSubmit(e)} className="space-y-4" noValidate>
          {emailError && (
            <div
              role="alert"
              className="p-3 bg-negative-bg border border-negative-border rounded-xl text-xs text-negative font-medium"
            >
              {emailError}
            </div>
          )}

          <div className="p-3 rounded-xl bg-info-bg border border-info-border flex items-start gap-2.5 text-xs text-ink-secondary">
            <Info className="w-4 h-4 text-info shrink-0 mt-0.5" />
            <span>
              Saving creates a pending email invitation directly in TripSplit with your chosen role
              and optional mid-trip attendance dates. Ask them to sign in with that email address
              to accept it.
            </span>
          </div>

          <Input
            label="Full Name"
            placeholder="e.g. Maya Patel"
            value={displayName}
            onChange={(e) => setDisplayName(e.target.value)}
            disabled={isEmailSubmitting}
            required
          />

          <Input
            label="Email Address"
            type="email"
            placeholder="e.g. maya@example.com"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            disabled={isEmailSubmitting}
            required
          />

          <Select
            label="Trip Role"
            value={role}
            onChange={(e) => setRole(e.target.value as 'admin' | 'member')}
            disabled={isEmailSubmitting || roleOptions.length <= 1}
            options={roleOptions}
            helperText={
              allowedRoles.includes('admin')
                ? 'Owners can invite Admins or Members.'
                : 'As an Admin, you can invite new Members (only the Trip Owner can appoint Admins).'
            }
          />

          <div>
            <label className="block text-[11px] font-bold text-ink uppercase tracking-wider mb-1.5">
              Participation Schedule
            </label>
            <div className="grid grid-cols-2 gap-2 p-1 bg-subtle border border-border-main rounded-xl">
              <button
                type="button"
                disabled={isEmailSubmitting}
                onClick={() => setScheduleMode('full')}
                className={`py-1.5 px-2 rounded-lg text-xs font-semibold transition-all ${
                  scheduleMode === 'full'
                    ? 'bg-brand text-brand-fg shadow-xs'
                    : 'text-ink-secondary hover:text-ink hover:bg-surface/60'
                }`}
              >
                Full Trip ({trip.startDate} → {trip.endDate})
              </button>
              <button
                type="button"
                disabled={isEmailSubmitting}
                onClick={() => setScheduleMode('custom')}
                className={`py-1.5 px-2 rounded-lg text-xs font-semibold transition-all ${
                  scheduleMode === 'custom'
                    ? 'bg-brand text-brand-fg shadow-xs'
                    : 'text-ink-secondary hover:text-ink hover:bg-surface/60'
                }`}
              >
                Mid-Trip Join / Early Leave
              </button>
            </div>
          </div>

          {scheduleMode === 'custom' && (
            <div className="p-3.5 bg-subtle/60 rounded-2xl border border-border-main space-y-3">
              <p className="text-xs text-ink-secondary">
                Set the dates or route stops this traveler will attend. Future expense splits will
                respect this attendance window.
              </p>

              {orderedStops.length > 0 && (
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <Select
                    label="Joining Stop (Optional)"
                    value={joinStopId}
                    onChange={(e) => handleJoinStopChange(e.target.value)}
                    disabled={isEmailSubmitting}
                    options={[
                      { value: '', label: 'Any / Full start' },
                      ...orderedStops.map((stop, idx) => ({
                        value: stop.id,
                        label: `${idx + 1}. ${stop.name} (${stop.arrivalDate})`,
                      })),
                    ]}
                  />

                  <Select
                    label="Leaving Stop (Optional)"
                    value={leaveStopId}
                    onChange={(e) => handleLeaveStopChange(e.target.value)}
                    disabled={isEmailSubmitting}
                    options={[
                      { value: '', label: 'Any / Full end' },
                      ...orderedStops.map((stop, idx) => ({
                        value: stop.id,
                        label: `${idx + 1}. ${stop.name} (${stop.departureDate})`,
                      })),
                    ]}
                  />
                </div>
              )}

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <Input
                  label="Join Date"
                  type="date"
                  value={joinDate}
                  onChange={(e) => setJoinDate(e.target.value)}
                  disabled={isEmailSubmitting}
                />
                <Input
                  label="Leave Date"
                  type="date"
                  value={leaveDate}
                  onChange={(e) => setLeaveDate(e.target.value)}
                  disabled={isEmailSubmitting}
                />
              </div>
            </div>
          )}
        </form>
      )}
    </Modal>
  );
};
