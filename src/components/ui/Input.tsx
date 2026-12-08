import React from 'react';

export interface InputProps extends React.InputHTMLAttributes<HTMLInputElement> {
  label?: string;
  error?: string;
  helperText?: string;
  leftIcon?: React.ReactNode;
  rightIcon?: React.ReactNode;
}

export const Input = React.forwardRef<HTMLInputElement, InputProps>(({
  label,
  error,
  helperText,
  leftIcon,
  rightIcon,
  className = '',
  id,
  ...props
}, ref) => {
  const inputId = id || (label ? label.toLowerCase().replace(/\s+/g, '-') : undefined);

  return (
    <div className="w-full">
      {label && (
        <label
          htmlFor={inputId}
          className="block text-[11px] font-bold text-ink uppercase tracking-wider mb-1.5"
        >
          {label}
        </label>
      )}
      <div className="relative flex items-center">
        {leftIcon && (
          <span className="absolute left-3.5 text-ink-muted pointer-events-none flex items-center">
            {leftIcon}
          </span>
        )}
        <input
          id={inputId}
          ref={ref}
          className={`w-full rounded-xl bg-surface border text-sm text-ink placeholder:text-ink-muted/75 transition-colors focus:outline-none focus:ring-2 disabled:bg-subtle disabled:text-ink-muted disabled:cursor-not-allowed ${
            leftIcon ? 'pl-10' : 'pl-3.5'
          } ${rightIcon ? 'pr-10' : 'pr-3.5'} py-2.5 ${
            error
              ? 'border-negative focus:ring-negative/25 focus:border-negative'
              : 'border-border-main hover:border-border-strong focus:ring-brand/25 focus:border-brand'
          } ${className}`}
          {...props}
        />
        {rightIcon && (
          <span className="absolute right-3.5 text-ink-muted pointer-events-none flex items-center">
            {rightIcon}
          </span>
        )}
      </div>
      {error && <p className="text-xs text-negative mt-1.5 font-medium">{error}</p>}
      {!error && helperText && <p className="text-xs text-ink-muted mt-1.5">{helperText}</p>}
    </div>
  );
});

Input.displayName = 'Input';

export interface SelectProps extends React.SelectHTMLAttributes<HTMLSelectElement> {
  label?: string;
  error?: string;
  helperText?: string;
  options?: { value: string; label: string }[];
}

export const Select = React.forwardRef<HTMLSelectElement, SelectProps>(({
  label,
  error,
  helperText,
  options,
  children,
  className = '',
  id,
  ...props
}, ref) => {
  const selectId = id || (label ? label.toLowerCase().replace(/\s+/g, '-') : undefined);

  return (
    <div className="w-full">
      {label && (
        <label
          htmlFor={selectId}
          className="block text-[11px] font-bold text-ink uppercase tracking-wider mb-1.5"
        >
          {label}
        </label>
      )}
      <select
        id={selectId}
        ref={ref}
        className={`w-full rounded-xl bg-surface border text-sm text-ink py-2.5 px-3.5 transition-colors focus:outline-none focus:ring-2 disabled:bg-subtle disabled:text-ink-muted disabled:cursor-not-allowed ${
          error
            ? 'border-negative focus:ring-negative/25 focus:border-negative'
            : 'border-border-main hover:border-border-strong focus:ring-brand/25 focus:border-brand'
        } ${className}`}
        {...props}
      >
        {options
          ? options.map((opt) => (
              <option key={opt.value} value={opt.value}>
                {opt.label}
              </option>
            ))
          : children}
      </select>
      {error && <p className="text-xs text-negative mt-1.5 font-medium">{error}</p>}
      {!error && helperText && <p className="text-xs text-ink-muted mt-1.5">{helperText}</p>}
    </div>
  );
});

Select.displayName = 'Select';
