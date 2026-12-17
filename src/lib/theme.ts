import { useColorScheme } from 'react-native';

export const brand = {
  paper: '#F4F2EE',
  ink: '#18161F',
  lime: '#D4FF3A',
  violet: '#5A3FD6',
  red: '#B4232F',
};

const light = {
  bg: brand.paper, ink: brand.ink, card: '#FFFFFF', line: '#DEDAD2', quiet: '#5D5966',
  violet: brand.violet, onViolet: '#FFFFFF', miss: brand.red, warn: '#FFF6D6',
};
const dark: typeof light = {
  bg: brand.ink, ink: brand.paper, card: '#24212E', line: '#3A3646', quiet: '#B4AFBF',
  violet: '#A996FF', onViolet: brand.ink, miss: '#FF8A92', warn: '#3A3320',
};
export type Colors = typeof light;

export function useColors(): Colors {
  return useColorScheme() === 'dark' ? dark : light;
}
