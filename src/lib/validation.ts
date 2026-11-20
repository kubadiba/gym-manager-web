export function validatePhone(v: string): string | undefined {
  const digits = v.replace(/\D/g, '');
  if (!v.trim()) return 'Введіть номер телефону';
  if (digits.length < 10 || digits.length > 13) return 'Введіть номер у форматі +380 67 123 45 67';
  return undefined;
}

export function validateEmail(v: string, required = false): string | undefined {
  if (!v.trim()) return required ? 'Введіть email' : undefined;
  if (!/^\S+@\S+\.\S+$/.test(v.trim())) return 'Введіть email у форматі name@example.com';
  return undefined;
}

export function required(v: string, msg: string): string | undefined {
  return v.trim() ? undefined : msg;
}

export function positiveNumber(v: string, msg: string, allowZero = false): string | undefined {
  const n = Number(v);
  if (v.trim() === '' || Number.isNaN(n) || (allowZero ? n < 0 : n <= 0)) return msg;
  return undefined;
}

export const hasErrors = (e: Record<string, string | undefined>) => Object.values(e).some(Boolean);

/** Empty string → null for optional text fields */
export const orNull = (v: string) => (v.trim() ? v.trim() : null);
