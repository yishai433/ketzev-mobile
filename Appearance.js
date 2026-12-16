import { createContext, useContext } from 'react';

export const ThemeContext = createContext(false);
export const useDarkTheme = () => useContext(ThemeContext);
export const night = {
  text: '#edf5ef', muted: '#b5c7bc', accent: '#8ed6b5',
  surface: '#1a2a25', raised: '#253b32', line: '#455c50',
};

export function darkStyles(base, overrides) {
  const result = { ...base };
  for (const [key, style] of Object.entries(overrides)) result[key] = [base[key], style];
  return result;
}
