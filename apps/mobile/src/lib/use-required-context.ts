import { use, type Context } from 'react';

export function useRequiredContext<T>(context: Context<T | null>, provider: string): T {
  const value = use(context);
  if (value === null) throw new Error(`Missing ${provider}`);
  return value;
}
