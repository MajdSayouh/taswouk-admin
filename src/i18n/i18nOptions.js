// Language setup, shared by i18n.js and its test (owner, 2026-12-14): Arabic unless the user
// picked English, which is kept in localStorage («i18nextLng») and used on the next visit.
// No fixed `lng`: it overrides the detector, so every reload went back to Arabic.

export const LANGUAGE_STORAGE_KEY = 'i18nextLng'

export const i18nOptions = {
  fallbackLng: 'ar',
  supportedLngs: ['ar', 'en'],
  defaultNS: 'common',
  ns: ['common', 'pages'],
  interpolation: { escapeValue: false },
  detection: {
    order: ['localStorage'],
    caches: ['localStorage'],
    lookupLocalStorage: LANGUAGE_STORAGE_KEY,
  },
}
