import React, { useState } from 'react';
import {
  AlertCircle,
  ArrowLeft,
  CheckCircle2,
  Compass,
  Eye,
  EyeOff,
  Lock,
  Mail,
  MailCheck,
  Plane,
  Receipt,
  RefreshCw,
  Scale,
  ShieldCheck,
  User as UserIcon,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { Badge } from '../components/ui/Badge';
import { Button } from '../components/ui/Button';
import { Card, CardContent } from '../components/ui/Card';
import { Input } from '../components/ui/Input';

type AuthMode = 'signin' | 'signup';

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
        className="block text-xs font-semibold text-[#11145A] uppercase tracking-wider mb-1.5"
      >
        {label}
      </label>
      <div className="relative flex items-center">
        <span className="absolute left-3.5 text-[#172B4D]/50 pointer-events-none flex items-center">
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
          className="w-full rounded-xl bg-white border border-[#BCDDFC] hover:border-[#90C6F8] text-sm text-[#172B4D] placeholder-[#172B4D]/40 transition-colors focus:outline-none focus:ring-2 focus:ring-[#11145A] focus:border-[#11145A] disabled:bg-[#F0F7FF] disabled:cursor-not-allowed pl-10 pr-11 py-2.5"
        />
        <button
          type="button"
          onClick={onToggleVisibility}
          disabled={disabled}
          aria-label={showPassword ? 'Hide password' : 'Show password'}
          className="absolute right-3 text-[#172B4D]/60 hover:text-[#11145A] p-1 rounded-lg transition-colors focus:outline-none focus:ring-2 focus:ring-[#11145A] disabled:opacity-40"
        >
          {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
        </button>
      </div>
      {helperText && <p className="text-xs text-[#172B4D]/60 mt-1.5">{helperText}</p>}
    </div>
  );
};

export const AuthView: React.FC = () => {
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

  const [mode, setMode] = useState<AuthMode>('signin');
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
    <div className="min-h-screen bg-[#E8F5FF] text-[#172B4D] flex items-center justify-center p-4 sm:p-6 lg:p-10 antialiased font-sans">
      <div className="w-full max-w-5xl grid grid-cols-1 lg:grid-cols-12 gap-6 items-stretch">
        {/* Left Brand / Context Column */}
        <div className="lg:col-span-5 bg-[#11145A] text-white rounded-3xl p-7 sm:p-9 flex flex-col justify-between shadow-[0_20px_50px_-15px_rgba(17,20,90,0.4)] relative overflow-hidden">
          <div className="absolute -right-12 -top-12 w-48 h-48 rounded-full bg-[#1D237A]/60 blur-2xl pointer-events-none" />
          <div className="absolute -left-10 -bottom-14 w-44 h-44 rounded-full bg-[#F28C28]/15 blur-2xl pointer-events-none" />

          <div className="relative z-10">
            <div className="flex items-center gap-3 mb-7">
              <div className="w-11 h-11 rounded-2xl bg-white/10 border border-white/15 flex items-center justify-center shadow-sm">
                <Plane className="w-5 h-5 text-[#F28C28] -rotate-45" />
              </div>
              <div>
                <h1 className="text-2xl font-extrabold tracking-tight leading-none">
                  Trip<span className="text-[#F28C28]">Split</span>
                </h1>
                <p className="text-xs text-[#D9EEFF]/80 mt-1 font-medium">
                  Travel & Split Smart
                </p>
              </div>
            </div>

            <Badge variant="orange" size="md">
              Multi-User Workspace
            </Badge>

            <h2 className="text-2xl sm:text-3xl font-extrabold tracking-tight mt-4 leading-snug">
              Plan every stop. Split every shared expense fairly.
            </h2>
            <p className="text-sm text-[#D9EEFF]/85 mt-3 leading-relaxed">
              Sign in with your verified TripSplit account to manage collaborative itineraries,
              partial-trip participation, and transparent group settlements.
            </p>

            <div className="mt-7 space-y-3.5">
              <div className="flex items-start gap-3">
                <div className="w-8 h-8 rounded-xl bg-white/10 text-[#F28C28] flex items-center justify-center shrink-0 mt-0.5">
                  <Compass className="w-4 h-4" />
                </div>
                <div>
                  <p className="text-xs font-bold text-white">Multi-Stop Route Planning</p>
                  <p className="text-xs text-[#D9EEFF]/75">
                    Track stops, transport legs, and when travelers join or depart mid-trip.
                  </p>
                </div>
              </div>

              <div className="flex items-start gap-3">
                <div className="w-8 h-8 rounded-xl bg-white/10 text-[#F28C28] flex items-center justify-center shrink-0 mt-0.5">
                  <Receipt className="w-4 h-4" />
                </div>
                <div>
                  <p className="text-xs font-bold text-white">Fair Expense Snapshots</p>
                  <p className="text-xs text-[#D9EEFF]/75">
                    Equal or exact minor-unit splits respecting traveler attendance boundaries.
                  </p>
                </div>
              </div>

              <div className="flex items-start gap-3">
                <div className="w-8 h-8 rounded-xl bg-white/10 text-[#F28C28] flex items-center justify-center shrink-0 mt-0.5">
                  <Scale className="w-4 h-4" />
                </div>
                <div>
                  <p className="text-xs font-bold text-white">Verified Access & Settlements</p>
                  <p className="text-xs text-[#D9EEFF]/75">
                    Row-level security backed by verified Supabase email identity.
                  </p>
                </div>
              </div>
            </div>
          </div>

          <div className="relative z-10 mt-8 pt-5 border-t border-white/15 flex items-center gap-2 text-xs text-[#D9EEFF]/80">
            <ShieldCheck className="w-4 h-4 text-[#F28C28] shrink-0" />
            <span>Email verification is required for all new TripSplit accounts.</span>
          </div>
        </div>

        {/* Right Auth Card Column */}
        <div className="lg:col-span-7 flex items-center">
          <Card className="w-full">
            <CardContent className="p-6 sm:p-8 lg:p-10">
              {!isConfigured ? (
                <div className="space-y-5">
                  <div className="w-12 h-12 rounded-2xl bg-[#F28C28]/15 text-[#B65B0A] flex items-center justify-center">
                    <AlertCircle className="w-6 h-6" />
                  </div>
                  <div>
                    <h2 className="text-xl font-extrabold text-[#11145A]">
                      Supabase Configuration Required
                    </h2>
                    <p className="text-sm text-[#172B4D]/75 mt-1.5 leading-relaxed">
                      Authentication cannot start until your frontend environment variables are
                      configured in <code className="font-mono text-xs bg-[#E8F5FF] px-1.5 py-0.5 rounded">.env.local</code>.
                    </p>
                  </div>

                  {configError && (
                    <div
                      role="alert"
                      className="p-4 rounded-xl bg-[#DC4C4C]/10 border border-[#DC4C4C]/30 text-xs text-[#B52F2F] font-medium"
                    >
                      {configError}
                    </div>
                  )}

                  <div className="p-4 rounded-xl bg-[#F7FBFF] border border-[#BCDDFC] space-y-2 text-xs text-[#172B4D]/80">
                    <p className="font-bold text-[#11145A]">Add to .env.local and restart Vite:</p>
                    <pre className="font-mono text-[11px] bg-white p-3 rounded-lg border border-[#BCDDFC]/70 overflow-x-auto text-[#11145A]">
{`VITE_SUPABASE_URL="https://your-project-ref.supabase.co"
VITE_SUPABASE_PUBLISHABLE_KEY="sb_publishable_your_key_here"`}
                    </pre>
                    <p className="text-[11px] text-[#172B4D]/65">
                      Never expose a Supabase service-role or secret key in frontend variables.
                    </p>
                  </div>
                </div>
              ) : pendingConfirmationEmail ? (
                <div className="space-y-6">
                  <div className="flex items-center gap-3">
                    <div className="w-12 h-12 rounded-2xl bg-[#16A36A]/15 text-[#117C50] flex items-center justify-center shrink-0">
                      <MailCheck className="w-6 h-6" />
                    </div>
                    <div>
                      <Badge variant="green" size="sm">
                        Email Confirmation Required
                      </Badge>
                      <h2 className="text-xl font-extrabold text-[#11145A] mt-1">
                        Check your inbox to verify your account
                      </h2>
                    </div>
                  </div>

                  <div className="p-4 rounded-2xl bg-[#E8F5FF]/80 border border-[#BCDDFC] space-y-2 text-sm text-[#172B4D]">
                    <p>
                      We sent a confirmation link to{' '}
                      <span className="font-bold text-[#11145A]">{pendingConfirmationEmail}</span>.
                    </p>
                    <p className="text-xs text-[#172B4D]/75 leading-relaxed">
                      Because email verification is enabled for TripSplit, your account is not
                      signed in yet. Open the link in that email to verify your address, then return
                      here to sign in.
                    </p>
                    {alreadyRegisteredHint && (
                      <p className="text-xs text-[#B65B0A] bg-[#F28C28]/10 border border-[#F28C28]/30 rounded-lg p-2.5 mt-2">
                        If this email already belongs to a confirmed account, try signing in directly
                        with your password.
                      </p>
                    )}
                  </div>

                  {activeError && (
                    <div
                      role="alert"
                      className="p-3.5 rounded-xl bg-[#DC4C4C]/10 border border-[#DC4C4C]/30 text-xs text-[#B52F2F] font-medium flex items-start gap-2.5"
                    >
                      <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                      <span>{activeError}</span>
                    </div>
                  )}

                  {activeSuccess && (
                    <div
                      role="status"
                      className="p-3.5 rounded-xl bg-[#16A36A]/10 border border-[#16A36A]/30 text-xs text-[#117C50] font-medium flex items-start gap-2.5"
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
                      <h2 className="text-2xl font-extrabold text-[#11145A] tracking-tight">
                        {mode === 'signin' ? 'Welcome back' : 'Create your account'}
                      </h2>
                      <p className="text-xs sm:text-sm text-[#172B4D]/70 mt-1">
                        {mode === 'signin'
                          ? 'Sign in with your verified email and password.'
                          : 'Sign up and confirm your email address to join TripSplit.'}
                      </p>
                    </div>

                    <div
                      className="inline-flex p-1 rounded-xl bg-[#E8F5FF] border border-[#BCDDFC] shrink-0 self-start"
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
                            ? 'bg-[#11145A] text-white shadow-xs'
                            : 'text-[#11145A]/70 hover:text-[#11145A]'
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
                            ? 'bg-[#11145A] text-white shadow-xs'
                            : 'text-[#11145A]/70 hover:text-[#11145A]'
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
                      className="p-3.5 rounded-xl bg-[#16A36A]/10 border border-[#16A36A]/30 text-xs text-[#117C50] font-medium flex items-start gap-2.5"
                    >
                      <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5" />
                      <span>{activeSuccess}</span>
                    </div>
                  )}

                  {activeError && (
                    <div
                      role="alert"
                      className="p-3.5 rounded-xl bg-[#DC4C4C]/10 border border-[#DC4C4C]/30 text-xs text-[#B52F2F] font-medium space-y-2.5"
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

                  {/* Form */}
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
                        Sign In to TripSplit
                      </Button>

                      <p className="text-center text-xs text-[#172B4D]/70 pt-2">
                        Need a TripSplit account?{' '}
                        <button
                          type="button"
                          onClick={() => switchMode('signup')}
                          className="font-bold text-[#11145A] hover:text-[#F28C28] underline underline-offset-2"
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
                        placeholder="Alex Rivera"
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

                      <div className="p-3 rounded-xl bg-[#F7FBFF] border border-[#BCDDFC]/80 text-[11px] text-[#172B4D]/75 leading-relaxed">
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

                      <p className="text-center text-xs text-[#172B4D]/70 pt-2">
                        Already verified your account?{' '}
                        <button
                          type="button"
                          onClick={() => switchMode('signin')}
                          className="font-bold text-[#11145A] hover:text-[#F28C28] underline underline-offset-2"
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
