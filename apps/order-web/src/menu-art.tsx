import type { CSSProperties } from "react";

const POSITIONS: Record<string, [number, number]> = {
  coke_350: [0, 0],
  water: [33.333, 0],
  sprite_350: [66.667, 0],
  samosa: [100, 0],
  chicken_biryani: [0, 100],
  veg_burger: [33.333, 100],
  nachos: [66.667, 100],
  popcorn_salted: [100, 100],
};

export default function MenuArt({ itemId }: { itemId: string }) {
  const [x, y] = POSITIONS[itemId] ?? [50, 50];
  const style = {
    backgroundPosition: `${x}% ${y}%`,
  } satisfies CSSProperties;

  return <div className="menu-art" style={style} aria-hidden="true" />;
}
