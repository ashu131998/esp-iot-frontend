/**
 * A factory's logo, as the website draws it (h-10 max-w-[8rem] object-contain): 40 high, as wide as its own shape
 * needs, at most 128, never boxed in empty space. Its shape is remembered for the app's life, so it never jumps.
 */
import { Image } from 'expo-image';
import { useState } from 'react';

const HEIGHT = 40;
const MAX_WIDTH = 128;
const ratios = new Map<string, number>();

export function FactoryLogo({ uri }: { uri: string }) {
  const [ratio, setRatio] = useState(() => ratios.get(uri) ?? 1);
  const width = Math.min(MAX_WIDTH, Math.max(HEIGHT * 0.5, HEIGHT * ratio));
  return (
    <Image
      source={{ uri }}
      style={{ height: HEIGHT, width }}
      contentFit="contain"
      cachePolicy="disk"
      accessibilityIgnoresInvertColors
      onLoad={(e) => {
        const next = e.source.width > 0 && e.source.height > 0 ? e.source.width / e.source.height : 1;
        ratios.set(uri, next);
        setRatio(next);
      }}
    />
  );
}
