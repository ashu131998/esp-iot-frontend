import Svg, { Path, Rect } from 'react-native-svg';

/** FloorBeat's mark, as the app's icon draws it (the website's DashboardAppMark): its pulse on the dark blue. */
export function BrandMark({ size = 56 }: { size?: number }) {
  return (
    <Svg width={size} height={size} viewBox="0 0 64 64" accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
      <Rect width={64} height={64} rx={16} fill="#0f172a" />
      <Path d="M25.84 15.09A18 18 0 1 0 38.16 15.09" fill="none" stroke="#fff" strokeWidth={5.5} strokeLinecap="round" />
      <Path d="M7 32h18l3.5-6 7 12 3.5-6h18" fill="none" stroke="#f5561e" strokeWidth={4} strokeLinecap="round" strokeLinejoin="round" />
    </Svg>
  );
}
