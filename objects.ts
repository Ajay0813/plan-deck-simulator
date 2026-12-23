import type { Item, Token } from "./engine";
export type Piece = {
  key: string;
  x: number;
  y: number;
  owner?: string;
  token?: Token;
  memo?: string;
  details?: string;
};
export const specs: Token[] = [
  { kind: "장비", label: "장비", value: "1", unit: "대", op: "=" },
  { kind: "리소스", label: "메모리", value: "16", unit: "GiB", op: "=" },
  { kind: "메트릭", label: "CPU 사용률", value: "80", unit: "%", op: "≤" },
];
export function legacy(items: Item[]): Piece[] {
  return items.flatMap((a) =>
    [
      ...(a.tokens || []).map((token) => ({ token })),
      ...(a.memo ? [{ memo: a.memo }] : []),
    ].map((data, i) => ({
      ...data,
      key: a.id + "-" + i,
      owner: a.id,
      x: 0.45 + i * 0.05,
      y: 0.5,
    }))
  );
}
export const describePiece = (p: Piece) =>
  p.token
    ? [p.token.label, p.token.op, p.token.value, p.token.unit].join(" ")
    : [p.memo, p.details].filter(Boolean).join("\n") || "빈 메모지";
