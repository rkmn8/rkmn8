// Public (no sign-in) calls for the membership application page.
import type { ApplyLoad, AppConfig } from './types';
import defaults from './defaults.json';

const url = import.meta.env.VITE_SUPABASE_URL as string | undefined;
const key = import.meta.env.VITE_SUPABASE_ANON_KEY as string | undefined;
const demo = !url || !key;

async function call<T>(body: object): Promise<T> {
  const res = await fetch(`${url}/functions/v1/apply`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', apikey: key! },
    body: JSON.stringify(body),
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data.error ?? 'Something went wrong. Please try again.');
  return data as T;
}

export function loadApplication(token: string): Promise<ApplyLoad> {
  if (demo) {
    return Promise.resolve({
      status: 'invited', expired: false, config: defaults as unknown as AppConfig,
      contacts: [
        { title: 'President', name: 'Sample President', phone: '(612) 555-0100', email: 'president@example.com' },
        { title: 'Vice-President', name: 'Sample VP', phone: '(612) 555-0101', email: 'vp@example.com' },
      ],
      prefill: { first_name: 'Sam', last_name: 'Prospect', cell_phone: '(612) 555-0199', email: '' },
    });
  }
  return call({ action: 'load', token });
}

export function submitApplication(token: string, payload: {
  answers: Record<string, string>; signed_name: string; signature: string; agree: boolean;
}): Promise<{ ok: true }> {
  if (demo) return new Promise((r) => setTimeout(() => r({ ok: true }), 400));
  return call({ action: 'submit', token, ...payload });
}
