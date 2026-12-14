import i18n from 'i18next'
import { initReactI18next } from 'react-i18next'
import LanguageDetector from 'i18next-browser-languagedetector'
import ar from '../locales/ar/common.json'
import en from '../locales/en/common.json'
import arPages from '../locales/ar/pages.json'
import enPages from '../locales/en/pages.json'
import { i18nOptions } from './i18nOptions.js'

void i18n
  .use(LanguageDetector)
  .use(initReactI18next)
  .init({
    ...i18nOptions,
    resources: {
      ar: { common: ar, pages: arPages },
      en: { common: en, pages: enPages },
    },
  })

export default i18n
