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
        <label htmlFor={inputId} className="block text-[11px] font-bold text-[#0B1238] uppercase tracking-wider mb-1.5">
          {label}
        </label>
      )}
      <div className="relative flex items-center">
        {leftIcon && (
          <span className="absolute left-3.5 text-[#64748B] pointer-events-none flex items-center">
            {leftIcon}
          </span>
        )}
        <input
          id={inputId}
          ref={ref}
          className={`w-full rounded-xl bg-white border text-sm text-[#0B1238] placeholder-[#64748B]/75 transition-colors focus:outline-none focus:ring-2 disabled:bg-[#F0F7FF] disabled:text-[#64748B] disabled:cursor-not-allowed ${
            leftIcon ? 'pl-10' : 'pl-3.5'
          } ${rightIcon ? 'pr-10' : 'pr-3.5'} py-2.5 ${
            error
              ? 'border-[#E11D48] focus:ring-[#E11D48]/25 focus:border-[#E11D48]'
              : 'border-[#D4E7FA] hover:border-[#9CC8F5] focus:ring-[#0284C7]/25 focus:border-[#0284C7]'
          } ${className}`}
          {...props}
        />
        {rightIcon && (
          <span className="absolute right-3.5 text-[#64748B] pointer-events-none flex items-center">
            {rightIcon}
          </span>
        )}
      </div>
      {error && <p className="text-xs text-[#BE123C] mt-1.5 font-medium">{error}</p>}
      {!error && helperText && <p className="text-xs text-[#64748B] mt-1.5">{helperText}</p>}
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
        <label htmlFor={selectId} className="block text-[11px] font-bold text-[#0B1238] uppercase tracking-wider mb-1.5">
          {label}
        </label>
      )}
      <select
        id={selectId}
        ref={ref}
        className={`w-full rounded-xl bg-white border text-sm text-[#0B1238] py-2.5 px-3.5 transition-colors focus:outline-none focus:ring-2 disabled:bg-[#F0F7FF] disabled:text-[#64748B] disabled:cursor-not-allowed ${
          error
            ? 'border-[#E11D48] focus:ring-[#E11D48]/25 focus:border-[#E11D48]'
            : 'border-[#D4E7FA] hover:border-[#9CC8F5] focus:ring-[#0284C7]/25 focus:border-[#0284C7]'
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
      {error && <p className="text-xs text-[#BE123C] mt-1.5 font-medium">{error}</p>}
      {!error && helperText && <p className="text-xs text-[#64748B] mt-1.5">{helperText}</p>}
    </div>
  );
});

Select.displayName = 'Select';
