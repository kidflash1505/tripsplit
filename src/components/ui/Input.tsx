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
        <label htmlFor={inputId} className="block text-xs font-semibold text-[#11145A] uppercase tracking-wider mb-1.5">
          {label}
        </label>
      )}
      <div className="relative flex items-center">
        {leftIcon && (
          <span className="absolute left-3.5 text-[#172B4D]/50 pointer-events-none flex items-center">
            {leftIcon}
          </span>
        )}
        <input
          id={inputId}
          ref={ref}
          className={`w-full rounded-xl bg-white border text-sm text-[#172B4D] placeholder-[#172B4D]/40 transition-colors focus:outline-none focus:ring-2 focus:ring-[#11145A] focus:border-[#11145A] disabled:bg-[#F0F7FF] disabled:cursor-not-allowed ${
            leftIcon ? 'pl-10' : 'pl-3.5'
          } ${rightIcon ? 'pr-10' : 'pr-3.5'} py-2.5 ${
            error ? 'border-[#DC4C4C] focus:ring-[#DC4C4C]' : 'border-[#BCDDFC] hover:border-[#90C6F8]'
          } ${className}`}
          {...props}
        />
        {rightIcon && (
          <span className="absolute right-3.5 text-[#172B4D]/50 pointer-events-none flex items-center">
            {rightIcon}
          </span>
        )}
      </div>
      {error && <p className="text-xs text-[#DC4C4C] mt-1.5 font-medium">{error}</p>}
      {!error && helperText && <p className="text-xs text-[#172B4D]/60 mt-1.5">{helperText}</p>}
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
        <label htmlFor={selectId} className="block text-xs font-semibold text-[#11145A] uppercase tracking-wider mb-1.5">
          {label}
        </label>
      )}
      <select
        id={selectId}
        ref={ref}
        className={`w-full rounded-xl bg-white border text-sm text-[#172B4D] py-2.5 px-3.5 transition-colors focus:outline-none focus:ring-2 focus:ring-[#11145A] focus:border-[#11145A] disabled:bg-[#F0F7FF] disabled:cursor-not-allowed ${
          error ? 'border-[#DC4C4C] focus:ring-[#DC4C4C]' : 'border-[#BCDDFC] hover:border-[#90C6F8]'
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
      {error && <p className="text-xs text-[#DC4C4C] mt-1.5 font-medium">{error}</p>}
      {!error && helperText && <p className="text-xs text-[#172B4D]/60 mt-1.5">{helperText}</p>}
    </div>
  );
});

Select.displayName = 'Select';
