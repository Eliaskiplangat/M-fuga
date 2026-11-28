import { useSyncExternalStore } from 'react'
import { getLang, subscribeLang, type Lang } from './i18n'

// The server (and the first client render) always use English so the page hydrates cleanly.
export const useLang = () => useSyncExternalStore(subscribeLang, getLang, () => 'en' as Lang)
