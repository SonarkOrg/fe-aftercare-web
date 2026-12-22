import { CommunicationNature, CommunicationRequest, RecipientKind } from '../../../models/communication.model';
import { businessToday } from '../../../shared/link.util';
import { looksLikeNam } from '../../../shared/ramq.util';

/** The fields of one art. 265 register entry, shared by the register drawer and the third-party export (PRIV-A-11). */
export type RegisterField = 'communicatedOn' | 'nature' | 'natureDetail' | 'recipientKind' | 'recipientName' | 'purpose' | 'justification';
export const REGISTER_FIELDS: RegisterField[] = ['communicatedOn', 'nature', 'natureDetail', 'recipientKind', 'recipientName', 'purpose', 'justification'];
/** Free-text fields: a health insurance number must never be typed into them (the API refuses it too). */
export const REGISTER_FREE_TEXT: RegisterField[] = ['natureDetail', 'recipientName', 'purpose', 'justification'];

export interface RegisterForm {
  communicatedOn: string; nature: CommunicationNature | ''; natureDetail: string; recipientKind: RecipientKind | '';
  recipientName: string; purpose: string; justification: string;
}
export type RegisterErrors = Partial<Record<RegisterField, string>>;

export function emptyRegisterForm(): RegisterForm {
  return { communicatedOn: businessToday(), nature: '', natureDetail: '', recipientKind: '', recipientName: '', purpose: '', justification: '' };
}

/** The wire body of POST /communications and of `register` in POST /export: texts trimmed, the detail only for « Other ». */
export function registerBody(f: RegisterForm, correctsId: number | null = null): CommunicationRequest {
  const detail = f.nature === 'OTHER' ? f.natureDetail.trim() : '';
  return {
    communicatedOn: f.communicatedOn, nature: f.nature as CommunicationNature, natureDetail: detail || null,
    recipientKind: f.recipientKind as RecipientKind, recipientName: f.recipientName.trim(), purpose: f.purpose.trim(),
    justification: f.justification.trim(), correctsId
  };
}

/** The free-text fields that look like a health number (client-side check; the API is authoritative). */
export function namFields(f: RegisterForm): RegisterField[] {
  return REGISTER_FREE_TEXT.filter(k => looksLikeNam(f[k]));
}

/**
 * Splits field texts into those shown under a register field and the rest (for a banner). `prefix` is stripped first
 * (« register. » in the export answer).
 */
export function splitFieldTexts(texts: Record<string, string>, prefix = ''): { errors: RegisterErrors; other: string[] } {
  const errors: RegisterErrors = {};
  const other: string[] = [];
  for (const [key, text] of Object.entries(texts)) {
    const field = prefix && key.startsWith(prefix) ? key.slice(prefix.length) : prefix ? '' : key;
    if ((REGISTER_FIELDS as string[]).includes(field)) {
      errors[field as RegisterField] = text;
    } else {
      other.push(text);
    }
  }
  return { errors, other };
}
