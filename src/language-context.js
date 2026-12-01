import { createContext } from 'react'

export const languageNames = {
  ru: 'Русский',
  ky: 'Кыргызча',
  en: 'English',
}

export const LanguageContext = createContext({
  language: 'ru',
  setLanguage: () => {},
  t: (text) => text,
})
