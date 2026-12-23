import { card, types, type Item } from "./engine";
import { layout } from "./geometry";
export function board(items: Item[], mobile: boolean) {
  return types.map((role, g) => {
    const stack = items
      .filter((a) => card(a.id).g === g)
      .sort((a, b) => a.x - b.x || a.y - b.y);
    const rank = [1, 2, 0, 3, 4, 5, 6, 7][g];
    const [left, top, width, height] = mobile
      ? g === 4
        ? [0, 558, 490, 224]
        : g === 7
        ? [256, 806, 234, 250]
        : g === 5
        ? [0, 806, 234, 250]
        : g === 6
        ? [0, 1080, 490, 250]
        : [(rank % 2) * 256, Math.floor(rank / 2) * 278, 234, 250]
      : layout[g];
    const n = stack.length,
      line = g === 4,
      cascade = g >= 5;
    const scale = line
      ? Math.min((width - 14) / Math.max(1, n) / 173, (height - 54) / 216)
      : cascade
      ? Math.min(0.91, (height - 46 - 23 * (n - 1)) / 216)
      : Math.min((height - 60) / 216, n > 3 ? 0.85 : 1.15);
    const step = line
      ? Math.min(180, (width - 12) / Math.max(1, n))
      : cascade
      ? 23
      : Math.min(49, (width - 154 * scale - 20) / Math.max(1, n - 1));
    const positions = stack.map((a, i) => {
      const k = i - (n - 1) / 2;
      return {
        ...a,
        x: left + width / 2 - 77 + (cascade ? 0 : k * step),
        y:
          top +
          height / 2 +
          17 -
          108 +
          (cascade ? k * step : line ? 0 : Math.abs(k) * 3),
        scale,
        angle: line || cascade ? 0 : k * 4,
        index: i + 1,
      };
    });
    return {
      role,
      g,
      left,
      top,
      width,
      height,
      stack,
      positions,
      step,
      cascade,
    };
  });
}
