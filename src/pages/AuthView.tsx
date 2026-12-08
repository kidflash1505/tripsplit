import React, { useEffect, useState } from 'react';
import {
  AlertCircle,
  ArrowLeft,
  Calendar,
  CheckCircle2,
  Compass,
  Eye,
  EyeOff,
  Lock,
  Mail,
  MailCheck,
  MapPin,
  Plane,
  Receipt,
  RefreshCw,
  Scale,
  ShieldCheck,
  Sparkles,
  User as UserIcon,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { Badge } from '../components/ui/Badge';
import { Button } from '../components/ui/Button';
import { Card, CardContent } from '../components/ui/Card';
import { DestinationImage } from '../components/ui/DestinationImage';
import { Input } from '../components/ui/Input';
import type { TripInvitePreview } from '../types/trip';

type AuthMode = 'signin' | 'signup';

export interface AuthViewProps {
  initialMode?: AuthMode;
  pendingJoinCode?: string | null;
  pendingJoinPreview?: TripInvitePreview | null;
  onCancelPendingJoin?: () => void;
  onOpenDemo?: () => void;
}

interface PasswordFieldProps {
  id: string;
  label: string;
  value: string;
  onChange: (value: string) => void;
  placeholder: string;
  autoComplete: string;
  showPassword: boolean;
  onToggleVisibility: () => void;
  disabled?: boolean;
  helperText?: string;
}

const PasswordField: React.FC<PasswordFieldProps> = ({
  id,
  label,
  value,
  onChange,
  placeholder,
  autoComplete,
  showPassword,
  onToggleVisibility,
  disabled,
  helperText,
}) => {
  return (
    <div className="w-full">
      <label
        htmlFor={id}
        className="block text-[11px] font-bold text-ink uppercase tracking-wider mb-1.5"
      >
        {label}
      </label>
      <div className="relative flex items-center">
        <span className="absolute left-3.5 text-ink-muted pointer-events-none flex items-center">
          <Lock className="w-4 h-4" />
        </span>
        <input
          id={id}
          type={showPassword ? 'text' : 'password'}
          value={value}
          onChange={(e) => onChange(e.target.value)}
          placeholder={placeholder}
          autoComplete={autoComplete}
          disabled={disabled}
          className="w-full rounded-xl bg-surface border border-border-main hover:border-border-strong text-sm text-ink placeholder:text-ink-muted/75 transition-colors focus:outline-none focus:ring-2 focus:ring-brand/25 focus:border-brand disabled:bg-subtle disabled:cursor-not-allowed pl-10 pr-11 py-2.5"
        />
        <button
          type="button"
          onClick={onToggleVisibility}
          disabled={disabled}
          aria-label={showPassword ? 'Hide password' : 'Show password'}
          className="absolute right-3 text-ink-muted hover:text-ink p-1 rounded-lg transition-colors focus:outline-none focus:ring-2 focus:ring-brand/30 disabled:opacity-40"
        >
          {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
        </button>
      </div>
      {helperText && <p className="text-xs text-ink-muted mt-1.5">{helperText}</p>}
    </div>
  );
};

export const AuthView: React.FC<AuthViewProps> = ({
  initialMode = 'signin',
  pendingJoinCode = null,
  pendingJoinPreview = null,
  onCancelPendingJoin,
  onOpenDemo,
}) => {
  const {
    isConfigured,
    configError,
    verificationMessage,
    verificationError,
    clearVerificationFeedback,
    signIn,
    signUp,
    resendConfirmationEmail,
  } = useAuth();

  const [mode, setMode] = useState<AuthMode>(initialMode);
  const [fullName, setFullName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);

  const [isSubmitting, setIsSubmitting] = useState(false);
  const [isResending, setIsResending] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [statusMessage, setStatusMessage] = useState<string | null>(null);
  const [emailNotConfirmedError, setEmailNotConfirmedError] = useState(false);

  const [pendingConfirmationEmail, setPendingConfirmationEmail] = useState<string | null>(null);
  const [alreadyRegisteredHint, setAlreadyRegisteredHint] = useState(false);

  useEffect(() => {
    setMode(initialMode);
  }, [initialMode]);

  const switchMode = (nextMode: AuthMode) => {
    setMode(nextMode);
    setErrorMessage(null);
    setStatusMessage(null);
    setEmailNotConfirmedError(false);
    setPendingConfirmationEmail(null);
    setAlreadyRegisteredHint(false);
    setConfirmPassword('');
    clearVerificationFeedback();
  };

  const handleSignInSubmit = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    setErrorMessage(null);
    setStatusMessage(null);
    setEmailNotConfirmedError(false);
    clearVerificationFeedback();

    const trimmedEmail = email.trim();
    if (!trimmedEmail || !trimmedEmail.includes('@')) {
      setErrorMessage('Please enter a valid email address.');
      return;
    }
    if (!password) {
      setErrorMessage('Please enter your password.');
      return;
    }

    setIsSubmitting(true);
    try {
      const result = await signIn(trimmedEmail, password);
      if (result.error) {
        setErrorMessage(result.error);
        setEmailNotConfirmedError(Boolean(result.emailNotConfirmed));
      }
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleSignUpSubmit = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    setErrorMessage(null);
    setStatusMessage(null);
    setEmailNotConfirmedError(false);
    clearVerificationFeedback();

    const trimmedName = fullName.trim();
    const trimmedEmail = email.trim();

    if (!trimmedName) {
      setErrorMessage('Please enter your full name so co-travelers recognize you.');
      return;
    }
    if (!trimmedEmail || !trimmedEmail.includes('@')) {
      setErrorMessage('Please enter a valid email address.');
      return;
    }
    if (password.length < 8) {
      setErrorMessage('Password must be at least 8 characters long.');
      return;
    }
    if (password !== confirmPassword) {
      setErrorMessage('Passwords do not match.');
      return;
    }

    setIsSubmitting(true);
    try {
      const result = await signUp({
        email: trimmedEmail,
        password,
        fullName: trimmedName,
      });

      if (result.error) {
        setErrorMessage(result.error);
        return;
      }

      if (result.needsEmailConfirmation) {
        setPendingConfirmationEmail(trimmedEmail);
        setAlreadyRegisteredHint(Boolean(result.alreadyRegisteredHint));
        setPassword('');
        setConfirmPassword('');
      }
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleResendConfirmation = async (targetEmail: string) => {
    const trimmed = targetEmail.trim();
    if (!trimmed) {
      setErrorMessage('Enter your email address above before resending confirmation.');
      return;
    }

    setIsResending(true);
    setErrorMessage(null);
    setStatusMessage(null);

    try {
      const result = await resendConfirmationEmail(trimmed);
      if (result.error) {
        setErrorMessage(result.error);
      } else {
        setStatusMessage(
          `Confirmation email sent to ${trimmed}. Check your inbox and spam folder.`,
        );
      }
    } finally {
      setIsResending(false);
    }
  };

  const activeError = errorMessage ?? verificationError;
  const activeSuccess = statusMessage ?? verificationMessage;

  return (
    <div className="min-h-screen bg-canvas text-ink flex items-center justify-center p-4 sm:p-6 lg:p-10 antialiased font-sans">
      <div className="w-full max-w-5xl grid grid-cols-1 lg:grid-cols-12 gap-6 items-stretch">
        {/* Left Photographic Editorial Brand Column */}
        <div className="lg:col-span-5 relative rounded-3xl p-7 sm:p-9 flex flex-col justify-between overflow-hidden text-white shadow-xl hero-gradient min-h-[380px]">
          <DestinationImage
            coverImageUrl={pendingJoinPreview?.trip?.coverImageUrl ?? '/images/destinations/udaipur.jpg'}
            destination={pendingJoinPreview?.trip?.destination ?? 'Udaipur, India'}
            title={pendingJoinPreview?.trip?.title ?? 'Explore Together'}
            priority
            className="absolute inset-0 w-full h-full object-cover opacity-40"
          />
          <div className="absolute inset-0 bg-gradient-to-br from-black/75 via-black/60 to-black/80 pointer-events-none" />

          <div className="relative z-10">
            <div className="flex items-center gap-3 mb-7">
              <div className="w-11 h-11 rounded-2xl bg-white/15 backdrop-blur-md border border-white/20 flex items-center justify-center shadow-sm">
                <Plane className="w-5 h-5 text-white -rotate-45" />
              </div>
              <div>
                <h1 className="font-display text-3xl leading-none text-white">
                  Trip<span className="text-[#F4A261]">Split</span>
                </h1>
                <p className="text-xs text-white/80 mt-1 font-medium">
                  Travel Discovery &amp; Shared Ledgers
                </p>
              </div>
            </div>

            <h2 className="font-display text-3xl sm:text-4xl leading-tight text-white">
              Plan every stop. Split every shared rupee cleanly.
            </h2>
            <p className="text-sm text-white/85 mt-3 leading-relaxed">
              Coordinate multi-stop itineraries across Goa, Manali, Jaipur, Kerala, and beyond with
              shareable trip invites and attendance-aware expense splitting.
            </p>

            <div className="mt-7 space-y-3.5">
              <div className="flex items-start gap-3">
                <div className="w-8 h-8 rounded-xl bg-white/15 text-[#F4A261] flex items-center justify-center shrink-0 mt-0.5 border border-white/15">
                  <Compass className="w-4 h-4" />
                </div>
                <div>
                  <p className="text-xs font-bold text-white">Multi-Stop Route Planning</p>
                  <p className="text-xs text-white/75">
                    Organize chronological stops, transport legs, and partial-trip travel dates.
                  </p>
                </div>
              </div>

              <div className="flex items-start gap-3">
                <div className="w-8 h-8 rounded-xl bg-white/15 text-[#F4A261] flex items-center justify-center shrink-0 mt-0.5 border border-white/15">
                  <Receipt className="w-4 h-4" />
                </div>
                <div>
                  <p className="text-xs font-bold text-white">Exact Minor-Unit Splits</p>
                  <p className="text-xs text-white/75">
                    Equal or custom splits that automatically respect who joined when.
                  </p>
                </div>
              </div>

              <div className="flex items-start gap-3">
                <div className="w-8 h-8 rounded-xl bg-white/15 text-[#F4A261] flex items-center justify-center shrink-0 mt-0.5 border border-white/15">
                  <Scale className="w-4 h-4" />
                </div>
                <div>
                  <p className="text-xs font-bold text-white">Protected Group Access</p>
                  <p className="text-xs text-white/75">
                    Invite links and row-level database security keep group records private.
                  </p>
                </div>
              </div>
            </div>
          </div>

          <div className="relative z-10 mt-8 pt-5 border-t border-white/15 space-y-3.5">
            {onOpenDemo && (
              <Button
                type="button"
                variant="accent"
                size="md"
                onClick={onOpenDemo}
                leftIcon={<Sparkles className="w-4 h-4" />}
                className="w-full"
              >
                Try Interactive Rajasthan Demo
              </Button>
            )}
            <div className="flex items-center gap-2 text-xs text-white/80">
              <ShieldCheck className="w-4 h-4 text-[#F4A261] shrink-0" />
              <span>Protected by Supabase authentication and Row-Level Security.</span>
            </div>
          </div>
        </div>

        {/* Right Auth Card Column */}
        <div className="lg:col-span-7 flex items-center">
          <Card className="w-full">
            <CardContent className="p-6 sm:p-8 lg:p-10 space-y-5">
              {/* Pending Join Flow Context Banner */}
              {pendingJoinCode && (
                <div className="p-4 rounded-2xl bg-subtle border border-border-main flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                  <div className="space-y-1 min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <Badge variant="orange" size="sm">
                        Pending Join Invite
                      </Badge>
                      <span className="font-mono text-xs font-bold text-ink">
                        {pendingJoinCode}
                      </span>
                    </div>
                    {pendingJoinPreview?.trip ? (
                      <>
                        <p className="font-display text-base text-ink truncate">
                          Sign in to join {pendingJoinPreview.trip.title}
                        </p>
                        <p className="text-xs text-ink-secondary flex flex-wrap items-center gap-x-3 gap-y-1">
                          <span className="inline-flex items-center gap-1">
                            <MapPin className="w-3 h-3 text-accent" />
                            <span>{pendingJoinPreview.trip.destination}</span>
                          </span>
                          <span className="inline-flex items-center gap-1 font-mono">
                            <Calendar className="w-3 h-3 text-brand" />
                            <span>
                              {pendingJoinPreview.trip.startDate} → {pendingJoinPreview.trip.endDate}
                            </span>
                          </span>
                        </p>
                      </>
                    ) : (
                      <p className="text-xs text-ink-secondary">
                        Sign in or create an account to resume joining with invite code{' '}
                        <strong className="font-mono text-ink">{pendingJoinCode}</strong>.
                      </p>
                    )}
                  </div>
                  {onCancelPendingJoin && (
                    <Button
                      type="button"
                      variant="ghost"
                      size="sm"
                      onClick={onCancelPendingJoin}
                      className="shrink-0 self-start sm:self-center"
                    >
                      Back to Invite
                    </Button>
                  )}
                </div>
              )}

              {!isConfigured ? (
                <div className="space-y-5">
                  <div className="w-12 h-12 rounded-2xl bg-warning-bg border border-warning-border text-warning flex items-center justify-center">
                    <AlertCircle className="w-6 h-6" />
                  </div>
                  <div>
                    <h2 className="font-display text-2xl text-ink">
                      Supabase Configuration Required
                    </h2>
                    <p className="text-sm text-ink-secondary mt-1.5 leading-relaxed">
                      Authentication cannot start until your frontend environment variables are
                      configured in{' '}
                      <code className="font-mono text-xs bg-subtle px-1.5 py-0.5 rounded">
                        .env.local
                      </code>
                      .
                    </p>
                  </div>

                  {configError && (
                    <div
                      role="alert"
                      className="p-4 rounded-xl bg-negative-bg border border-negative-border text-xs text-negative font-medium"
                    >
                      {configError}
                    </div>
                  )}

                  <div className="p-4 rounded-xl bg-subtle/70 border border-border-main space-y-2 text-xs text-ink-secondary">
                    <p className="font-bold text-ink">Add to .env.local and restart Vite:</p>
                    <pre className="font-mono text-[11px] bg-surface p-3 rounded-lg border border-border-main overflow-x-auto text-ink">
{`VITE_SUPABASE_URL="https://your-project-ref.supabase.co"
VITE_SUPABASE_PUBLISHABLE_KEY="sb_publishable_your_key_here"`}
                    </pre>
                    <p className="text-[11px] text-ink-muted">
                      Never expose a Supabase service-role or secret key in frontend variables.
                    </p>
                  </div>
                </div>
              ) : pendingConfirmationEmail ? (
                <div className="space-y-6">
                  <div className="flex items-center gap-3">
                    <div className="w-12 h-12 rounded-2xl bg-positive-bg border border-positive-border text-positive flex items-center justify-center shrink-0">
                      <MailCheck className="w-6 h-6" />
                    </div>
                    <div>
                      <Badge variant="green" size="sm">
                        Email Confirmation Required
                      </Badge>
                      <h2 className="font-display text-2xl text-ink mt-1">
                        Check your inbox to verify your account
                      </h2>
                    </div>
                  </div>

                  <div className="p-4 rounded-2xl bg-subtle/70 border border-border-main space-y-2 text-sm text-ink">
                    <p>
                      We sent a confirmation link to{' '}
                      <span className="font-bold">{pendingConfirmationEmail}</span>.
                    </p>
                    <p className="text-xs text-ink-secondary leading-relaxed">
                      Open the link in that email to verify your address, then return here to sign
                      in{pendingJoinCode ? ' and complete joining your trip' : ''}.
                    </p>
                    {alreadyRegisteredHint && (
                      <p className="text-xs text-warning bg-warning-bg border border-warning-border rounded-lg p-2.5 mt-2">
                        If this email already belongs to a confirmed account, try signing in directly
                        with your password.
                      </p>
                    )}
                  </div>

                  {activeError && (
                    <div
                      role="alert"
                      className="p-3.5 rounded-xl bg-negative-bg border border-negative-border text-xs text-negative font-medium flex items-start gap-2.5"
                    >
                      <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                      <span>{activeError}</span>
                    </div>
                  )}

                  {activeSuccess && (
                    <div
                      role="status"
                      className="p-3.5 rounded-xl bg-positive-bg border border-positive-border text-xs text-positive font-medium flex items-start gap-2.5"
                    >
                      <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5" />
                      <span>{activeSuccess}</span>
                    </div>
                  )}

                  <div className="flex flex-col sm:flex-row gap-3">
                    <Button
                      type="button"
                      variant="primary"
                      onClick={() => {
                        setEmail(pendingConfirmationEmail);
                        switchMode('signin');
                      }}
                      leftIcon={<ArrowLeft className="w-4 h-4" />}
                      className="flex-1"
                    >
                      Continue to Sign In
                    </Button>

                    <Button
                      type="button"
                      variant="outline"
                      isLoading={isResending}
                      onClick={() => handleResendConfirmation(pendingConfirmationEmail)}
                      leftIcon={<RefreshCw className="w-4 h-4" />}
                    >
                      Resend Email
                    </Button>
                  </div>
                </div>
              ) : (
                <div className="space-y-6">
                  {/* Mode Switcher */}
                  <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
                    <div>
                      <h2 className="font-display text-3xl text-ink tracking-tight">
                        {mode === 'signin' ? 'Welcome back' : 'Create your account'}
                      </h2>
                      <p className="text-xs sm:text-sm text-ink-secondary mt-1">
                        {mode === 'signin'
                          ? 'Sign in with your verified email and password.'
                          : 'Sign up and confirm your email address to join TripSplit.'}
                      </p>
                    </div>

                    <div
                      className="inline-flex p-1 rounded-xl bg-subtle border border-border-main shrink-0 self-start"
                      role="tablist"
                      aria-label="Authentication mode"
                    >
                      <button
                        type="button"
                        role="tab"
                        aria-selected={mode === 'signin'}
                        onClick={() => switchMode('signin')}
                        className={`px-3.5 py-1.5 rounded-lg text-xs font-bold transition-all ${
                          mode === 'signin'
                            ? 'bg-brand text-brand-fg shadow-xs'
                            : 'text-ink-secondary hover:text-ink'
                        }`}
                      >
                        Sign In
                      </button>
                      <button
                        type="button"
                        role="tab"
                        aria-selected={mode === 'signup'}
                        onClick={() => switchMode('signup')}
                        className={`px-3.5 py-1.5 rounded-lg text-xs font-bold transition-all ${
                          mode === 'signup'
                            ? 'bg-brand text-brand-fg shadow-xs'
                            : 'text-ink-secondary hover:text-ink'
                        }`}
                      >
                        Sign Up
                      </button>
                    </div>
                  </div>

                  {/* Verification or Action Feedback Banners */}
                  {activeSuccess && (
                    <div
                      role="status"
                      className="p-3.5 rounded-xl bg-positive-bg border border-positive-border text-xs text-positive font-medium flex items-start gap-2.5"
                    >
                      <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5" />
                      <span>{activeSuccess}</span>
                    </div>
                  )}

                  {activeError && (
                    <div
                      role="alert"
                      className="p-3.5 rounded-xl bg-negative-bg border border-negative-border text-xs text-negative font-medium space-y-2.5"
                    >
                      <div className="flex items-start gap-2.5">
                        <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                        <span>{activeError}</span>
                      </div>
                      {emailNotConfirmedError && email.trim() && (
                        <div>
                          <Button
                            type="button"
                            variant="outline"
                            size="sm"
                            isLoading={isResending}
                            onClick={() => handleResendConfirmation(email)}
                            leftIcon={<RefreshCw className="w-3.5 h-3.5" />}
                          >
                            Resend confirmation email
                          </Button>
                        </div>
                      )}
                    </div>
                  )}

                  {mode === 'signin' ? (
                    <form onSubmit={handleSignInSubmit} className="space-y-4" noValidate>
                      <Input
                        id="signin-email"
                        label="Email Address"
                        type="email"
                        value={email}
                        onChange={(e) => setEmail(e.target.value)}
                        placeholder="you@example.com"
                        autoComplete="email"
                        leftIcon={<Mail className="w-4 h-4" />}
                        disabled={isSubmitting}
                        required
                      />

                      <PasswordField
                        id="signin-password"
                        label="Password"
                        value={password}
                        onChange={setPassword}
                        placeholder="Enter your password"
                        autoComplete="current-password"
                        showPassword={showPassword}
                        onToggleVisibility={() => setShowPassword((prev) => !prev)}
                        disabled={isSubmitting}
                      />

                      <Button
                        type="submit"
                        variant="primary"
                        size="lg"
                        isLoading={isSubmitting}
                        className="w-full mt-2"
                      >
                        {pendingJoinCode ? 'Sign In & Continue to Trip Invite' : 'Sign In to TripSplit'}
                      </Button>

                      <p className="text-center text-xs text-ink-secondary pt-2">
                        Need a TripSplit account?{' '}
                        <button
                          type="button"
                          onClick={() => switchMode('signup')}
                          className="font-bold text-brand hover:text-accent underline underline-offset-2"
                        >
                          Create one now
                        </button>
                      </p>
                    </form>
                  ) : (
                    <form onSubmit={handleSignUpSubmit} className="space-y-4" noValidate>
                      <Input
                        id="signup-fullname"
                        label="Full Name"
                        type="text"
                        value={fullName}
                        onChange={(e) => setFullName(e.target.value)}
                        placeholder="Aarav Sharma"
                        autoComplete="name"
                        leftIcon={<UserIcon className="w-4 h-4" />}
                        disabled={isSubmitting}
                        required
                      />

                      <Input
                        id="signup-email"
                        label="Email Address"
                        type="email"
                        value={email}
                        onChange={(e) => setEmail(e.target.value)}
                        placeholder="you@example.com"
                        autoComplete="email"
                        leftIcon={<Mail className="w-4 h-4" />}
                        disabled={isSubmitting}
                        required
                      />

                      <PasswordField
                        id="signup-password"
                        label="Password"
                        value={password}
                        onChange={setPassword}
                        placeholder="Create a strong password"
                        autoComplete="new-password"
                        showPassword={showPassword}
                        onToggleVisibility={() => setShowPassword((prev) => !prev)}
                        disabled={isSubmitting}
                        helperText="At least 8 characters."
                      />

                      <PasswordField
                        id="signup-confirm-password"
                        label="Confirm Password"
                        value={confirmPassword}
                        onChange={setConfirmPassword}
                        placeholder="Re-enter your password"
                        autoComplete="new-password"
                        showPassword={showPassword}
                        onToggleVisibility={() => setShowPassword((prev) => !prev)}
                        disabled={isSubmitting}
                      />

                      <div className="p-3 rounded-xl bg-subtle/60 border border-border-main text-[11px] text-ink-secondary leading-relaxed">
                        You will receive a verification link by email before you can sign in or
                        accept email-based trip invitations.
                      </div>

                      <Button
                        type="submit"
                        variant="accent"
                        size="lg"
                        isLoading={isSubmitting}
                        className="w-full"
                      >
                        Create Account
                      </Button>

                      <p className="text-center text-xs text-ink-secondary pt-2">
                        Already verified your account?{' '}
                        <button
                          type="button"
                          onClick={() => switchMode('signin')}
                          className="font-bold text-brand hover:text-accent underline underline-offset-2"
                        >
                          Sign in
                        </button>
                      </p>
                    </form>
                  )}
                </div>
              )}
            </CardContent>
          </Card>
        </div>
      </div>
    </div>
  );
};
