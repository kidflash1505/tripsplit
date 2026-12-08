const CURRENCY_MINOR_UNIT_DIGITS: Record<string, number> = {
  USD: 2,
  EUR: 2,
  GBP: 2,
  INR: 2,
  CAD: 2,
  AUD: 2,
  CHF: 2,
  SGD: 2,
  JPY: 0,
  KRW: 0,
  VND: 0,
  BHD: 3,
  KWD: 3,
  OMR: 3,
};

const WHOLE_INTEGER_FORMATTER = new Intl.NumberFormat('en-US');
const CURRENCY_DIGITS_CACHE = new Map<string, number>(Object.entries(CURRENCY_MINOR_UNIT_DIGITS));
const CURRENCY_AFFIX_CACHE = new Map<string, { prefix: string; suffix: string }>();

export function normalizeCurrencyCode(currency: string): string {
  const normalized = currency.trim().toUpperCase();
  return /^[A-Z]{3}$/.test(normalized) ? normalized : 'USD';
}

export function getCurrencyMinorUnitDigits(currency: string): number {
  const code = normalizeCurrencyCode(currency);
  const cached = CURRENCY_DIGITS_CACHE.get(code);
  if (cached !== undefined) {
    return cached;
  }

  try {
    const resolved = new Intl.NumberFormat('en-US', {
      style: 'currency',
      currency: code,
    }).resolvedOptions();
    const digits = resolved.maximumFractionDigits ?? 2;
    CURRENCY_DIGITS_CACHE.set(code, digits);
    return digits;
  } catch {
    CURRENCY_DIGITS_CACHE.set(code, 2);
    return 2;
  }
}

export function parseStrictMinorUnits(
  value: number | string | null | undefined,
  options?: {
    allowNegative?: boolean;
    allowZero?: boolean;
    fieldLabel?: string;
  },
): number {
  const label = options?.fieldLabel ?? 'Minor-unit currency amount';
  const allowNegative = options?.allowNegative ?? false;
  const allowZero = options?.allowZero ?? true;

  if (value === null || value === undefined || value === '') {
    throw new RangeError(`${label} is required.`);
  }

  let minorBigInt: bigint;

  if (typeof value === 'string') {
    const trimmed = value.trim();
    if (!/^-?\d+$/.test(trimmed)) {
      throw new RangeError(`${label} "${value}" is not a valid whole integer.`);
    }
    minorBigInt = BigInt(trimmed);
  } else if (typeof value === 'number') {
    if (!Number.isFinite(value) || !Number.isInteger(value)) {
      throw new RangeError(`${label} must be a finite whole integer in minor currency units.`);
    }
    if (!Number.isSafeInteger(value)) {
      throw new RangeError(`${label} exceeds safe JavaScript integer precision.`);
    }
    minorBigInt = BigInt(value);
  } else {
    throw new RangeError(`${label} has an unsupported type.`);
  }

  const maxSafeBig = BigInt(Number.MAX_SAFE_INTEGER);
  if (minorBigInt > maxSafeBig || minorBigInt < -maxSafeBig) {
    throw new RangeError(`${label} exceeds safe JavaScript integer precision.`);
  }

  if (!allowNegative && minorBigInt < 0n) {
    throw new RangeError(`${label} cannot be negative.`);
  }

  if (!allowZero && minorBigInt === 0n) {
    throw new RangeError(`${label} must be greater than zero.`);
  }

  const numeric = Number(minorBigInt);
  return numeric === 0 ? 0 : numeric;
}

export function toSafeIntegerMinor(value: number | string | null | undefined): number {
  if (value === null || value === undefined || value === '') {
    return 0;
  }

  return parseStrictMinorUnits(value, {
    allowNegative: true,
    allowZero: true,
    fieldLabel: 'Currency minor-unit amount',
  });
}

export function parseMajorInputToMinorUnits(
  rawInput: string,
  currency: string,
): { minorUnits: number | null; error: string | null } {
  const trimmed = rawInput.trim();
  const code = normalizeCurrencyCode(currency);
  const digits = getCurrencyMinorUnitDigits(code);

  if (trimmed === '') {
    return { minorUnits: 0, error: null };
  }

  if (trimmed.startsWith('-')) {
    return { minorUnits: null, error: 'Budget cannot be negative.' };
  }

  if (digits === 0) {
    if (!/^\d+$/.test(trimmed)) {
      return {
        minorUnits: null,
        error: `${code} does not use decimal subunits. Enter a whole number (for example, 350000).`,
      };
    }

    const minorBigInt = BigInt(trimmed);
    if (minorBigInt > BigInt(Number.MAX_SAFE_INTEGER)) {
      return { minorUnits: null, error: 'Budget amount is too large.' };
    }

    return { minorUnits: Number(minorBigInt), error: null };
  }

  if (!/^\d+(?:\.\d+)?$/.test(trimmed)) {
    return {
      minorUnits: null,
      error: `Enter a valid non-negative amount in ${code} (up to ${digits} decimal places).`,
    };
  }

  const [wholePart, fracPart = ''] = trimmed.split('.');
  if (fracPart.length > digits) {
    return {
      minorUnits: null,
      error: `${code} supports at most ${digits} decimal places.`,
    };
  }

  const paddedFrac = fracPart.padEnd(digits, '0');
  const minorBigInt = BigInt(`${wholePart}${paddedFrac}`);
  if (minorBigInt > BigInt(Number.MAX_SAFE_INTEGER)) {
    return { minorUnits: null, error: 'Budget amount is too large.' };
  }

  return { minorUnits: Number(minorBigInt), error: null };
}

function getCurrencyAffixes(
  currency: string,
  digits: number,
): { prefix: string; suffix: string } {
  const code = normalizeCurrencyCode(currency);
  const cacheKey = `${code}:${digits}`;
  const cached = CURRENCY_AFFIX_CACHE.get(cacheKey);
  if (cached) {
    return cached;
  }

  let result: { prefix: string; suffix: string };
  try {
    const parts = new Intl.NumberFormat('en-US', {
      style: 'currency',
      currency: code,
      minimumFractionDigits: digits,
      maximumFractionDigits: digits,
    }).formatToParts(0);

    const integerIndex = parts.findIndex((part) => part.type === 'integer');
    if (integerIndex === -1) {
      result = { prefix: `${code} `, suffix: '' };
    } else {
      const prefix = parts
        .slice(0, integerIndex)
        .filter((part) => part.type !== 'minusSign' && part.type !== 'plusSign')
        .map((part) => part.value)
        .join('');

      let lastNumericIndex = integerIndex;
      for (let i = integerIndex + 1; i < parts.length; i += 1) {
        const { type } = parts[i];
        if (type === 'decimal' || type === 'fraction' || type === 'integer') {
          lastNumericIndex = i;
        }
      }

      const suffix = parts
        .slice(lastNumericIndex + 1)
        .map((part) => part.value)
        .join('');

      result = { prefix, suffix };
    }
  } catch {
    result = { prefix: `${code} `, suffix: '' };
  }

  CURRENCY_AFFIX_CACHE.set(cacheKey, result);
  return result;
}

export function formatMinorUnitsBigInt(
  amountMinor: bigint,
  currency: string,
  options?: { showSign?: boolean },
): string {
  const code = normalizeCurrencyCode(currency);
  const digits = getCurrencyMinorUnitDigits(code);

  const isNegative = amountMinor < 0n;
  const isPositive = amountMinor > 0n;
  const sign = isNegative ? '-' : options?.showSign && isPositive ? '+' : '';

  const absMinor = isNegative ? -amountMinor : amountMinor;
  const divisor = 10n ** BigInt(digits);
  const whole = absMinor / divisor;
  const frac = absMinor % divisor;

  const formattedWhole = WHOLE_INTEGER_FORMATTER.format(whole);
  const formattedDigits =
    digits > 0 ? `${formattedWhole}.${frac.toString().padStart(digits, '0')}` : formattedWhole;

  const { prefix, suffix } = getCurrencyAffixes(code, digits);
  return `${sign}${prefix}${formattedDigits}${suffix}`;
}

export function formatMinorUnits(
  amountMinor: number | bigint,
  currency: string,
  options?: { showSign?: boolean },
): string {
  if (typeof amountMinor === 'bigint') {
    return formatMinorUnitsBigInt(amountMinor, currency, options);
  }

  const normalized = parseStrictMinorUnits(amountMinor, {
    allowNegative: true,
    allowZero: true,
    fieldLabel: 'Currency display amount',
  });
  return formatMinorUnitsBigInt(BigInt(normalized), currency, options);
}

export function getCurrencyStep(currency: string): string {
  const digits = getCurrencyMinorUnitDigits(currency);
  if (digits === 0) {
    return '1';
  }
  return `0.${'0'.repeat(digits - 1)}1`;
}

export function getCurrencyPlaceholder(currency: string): string {
  const digits = getCurrencyMinorUnitDigits(currency);
  if (digits === 0) {
    return 'e.g. 350000';
  }
  if (digits === 3) {
    return 'e.g. 1200.000';
  }
  return 'e.g. 3500.00';
}
