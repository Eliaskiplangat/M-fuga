// The app is in English only. Text still goes through tr() so that {placeholders} get filled in.
export type Lang = 'en'

export function translate(_lang: string | undefined, key: string, vars?: Record<string, string | number>) {
  let s = key
  if (vars) for (const k in vars) s = s.split(`{${k}}`).join(String(vars[k]))
  return s
}

export const tr = (key: string, vars?: Record<string, string | number>) => translate('en', key, vars)
