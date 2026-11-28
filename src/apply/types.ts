export type FieldType = 'text' | 'email' | 'tel' | 'date' | 'number' | 'textarea' | 'yesno' | 'select' | 'membership';

export interface FormField {
  key: string;
  label: string;
  type: FieldType;
  required: boolean;
  enabled: boolean;
  options?: string[];          // for select
  showIf?: { key: string; equals: string };
  maxlength?: number;
  placeholder?: string;
  inputmode?: string;
  default?: string;
  help?: string;
  custom?: boolean;            // added by an officer
}

export interface FormSection { id: string; title: string; fields: FormField[] }
export interface MembershipType { name: string; enabled: boolean; description: string }

export interface AppConfig {
  chapter_name: string;
  motto: string;
  intro_title: string;
  intro: string;
  dues_first_year: number | null;
  /** Added to first-year dues when the applicant adds a social member. */
  social_member_dues?: number | null;
  dues_text: string;
  application_fee_active: number | null;
  application_fee_social: number | null;
  payable_to: string;
  payment_note: string;
  patch_policy: string;
  acknowledgement: string;
  contact_titles: string[];
  links: { label: string; url: string }[];
  membership_types: MembershipType[];
  sections: FormSection[];
  invite_sms?: string;
}

export interface Contact { title: string; name: string; phone: string | null; email: string | null }

export interface ApplyLoad {
  status: 'invited' | 'submitted' | 'accepted' | 'rejected';
  expired: boolean;
  config: AppConfig;
  contacts: Contact[];
  prefill: Record<string, string>;
}

export type ProspectStatus = 'invited' | 'submitted' | 'accepted' | 'rejected' | 'withdrawn';
export interface Prospect {
  id: string;
  first_name: string;
  last_name: string;
  phone: string | null;
  email: string | null;
  token: string;
  status: ProspectStatus;
  invited_by: string | null;
  invited_at: string;
  submitted_at: string | null;
  membership_type: string | null;
  decided_by: string | null;
  decided_at: string | null;
  decision_note: string | null;
  roster_id: string | null;
  notes: string | null;
}

export interface Application {
  id: string;
  prospect_id: string;
  answers: Record<string, string>;
  signature_url: string;
  signed_name: string;
  signed_at: string;
  form_snapshot: { config: AppConfig; contacts: Contact[] };
  user_agent: string | null;
  ip: string | null;
}

export const DEFAULT_INVITE_SMS =
  "Hi {first}, you're invited to join the MN Red Knights Chapter 8! Read about the club and fill out your membership application here: {link}";

/** First-year dues for this application: base dues plus a social member if they added one. */
export function duesFor(c: AppConfig, a: Record<string, string>) {
  const base = c.dues_first_year ?? null;
  const social = a.add_social === 'Yes' && c.social_member_dues != null ? Number(c.social_member_dues) : 0;
  return { base, social, total: base == null ? null : Number(base) + social };
}
export const money = (n: number) => `$${n.toFixed(2)}`;

export const visible = (f: FormField, a: Record<string, string>) =>
  f.enabled !== false && (!f.showIf || a[f.showIf.key] === f.showIf.equals);
