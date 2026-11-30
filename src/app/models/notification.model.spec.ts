import { CORE_EN } from '../i18n/dict/core.en';
import { CORE_FR } from '../i18n/dict/core.fr';
import { ENUM_VALUES } from '../i18n/enum-values';
import { ContactPreferencesRequest, NotificationTemplate, RegrantBasis } from './notification.model';

/** PRIV-A-45: the notice template and the re-grant basis are known to the web, with fr-CA and en-CA labels. */
describe('notification model (A-45)', () => {
  const fr = CORE_FR as unknown as Record<string, string>;
  const en = CORE_EN as unknown as Record<string, string>;

  it('lists CONTACT_CHANGED_NOTICE as a template with different fr and en labels', () => {
    const t: NotificationTemplate = 'CONTACT_CHANGED_NOTICE';
    expect(ENUM_VALUES.notificationTemplate).toContain(t);
    expect(fr['enum.notificationTemplate.CONTACT_CHANGED_NOTICE']).toBeTruthy();
    expect(en['enum.notificationTemplate.CONTACT_CHANGED_NOTICE']).toBeTruthy();
    expect(fr['enum.notificationTemplate.CONTACT_CHANGED_NOTICE']).not.toBe(en['enum.notificationTemplate.CONTACT_CHANGED_NOTICE']);
  });

  it('accepts the optional regrantBasis and confirmed members on the request', () => {
    const basis: RegrantBasis = 'PATIENT_IN_PERSON';
    const body: ContactPreferencesRequest = { preferredChannel: 'EMAIL', language: null, contactConsent: 'GRANTED', regrantBasis: basis, confirmed: true };
    expect(body.regrantBasis).toBe('PATIENT_IN_PERSON');
  });

  it('has an fr and en label for the field errors the API sends', () => {
    for (const k of ['error.field.regrantBasisRequired', 'error.field.confirmedRequired']) {
      expect(fr[k]).withContext('fr ' + k).toBeTruthy();
      expect(en[k]).withContext('en ' + k).toBeTruthy();
      expect(fr[k]).not.toBe(en[k]);
    }
  });
});
