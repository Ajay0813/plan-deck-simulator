import type { Piece } from "./objects";
import { create } from "zustand";
import { persist } from "zustand/middleware";
import type { Item } from "./engine";
const theme = {
  name: "비취의 서고",
  finish: "가죽",
  light: 18,
  still: false,
  bg: "#15453f",
  ink: "#deba78",
  back: "#113337",
  pattern: "격자",
  mark: "✧",
  photo: "",
  cover: "",
};
export const themes = [
  theme,
  {
    ...theme,
    name: "한밤의 천문대",
    finish: "별빛",
    bg: "#24365a",
    back: "#181e3e",
    ink: "#c1cfea",
    mark: "☽",
    pattern: "광선",
  },
  {
    ...theme,
    name: "황혼의 와인",
    finish: "금속",
    bg: "#542532",
    back: "#391425",
    mark: "✥",
    pattern: "고리",
  },
  {
    ...theme,
    name: "상아빛 설계도",
    finish: "양피지",
    bg: "#bfac84",
    ink: "#ffe2a6",
    back: "#564638",
    mark: "⚙",
    pattern: "고리",
    light: 28,
  },
  {
    ...theme,
    name: "흑요석 기관실",
    finish: "흑요석",
    bg: "#282830",
    back: "#221d21",
    ink: "#eba473",
    mark: "✴",
    pattern: "광선",
    light: 12,
  },
];
export type Theme = typeof theme;
export type Deck = {
  name: string;
  items: Item[];
  pieces?: Piece[];
  notes: Record<string, string>;
};
export const blank: Deck = { name: "새 작업계획", items: [], notes: {} };
const initial = {
  deck: blank,
  saved: [] as Deck[],
  theme,
  custom: [] as Theme[],
};
let ready: IDBDatabase | undefined;
const db = new Promise<IDBDatabase>((resolve, reject) => {
  const req = indexedDB.open("plan-deck", 1);
  req.onupgradeneeded = () => req.result.createObjectStore("data");
  req.onsuccess = () => resolve((ready = req.result));
  req.onerror = () => reject(req.error);
});
async function io(fn: (s: IDBObjectStore) => IDBRequest) {
  const connection = ready ?? (await db);
  return new Promise<any>((resolve, reject) => {
    const tx = connection.transaction("data", "readwrite");
    const request = fn(tx.objectStore("data"));
    tx.oncomplete = () => resolve(request.result);
    tx.onabort = () => reject(tx.error);
  });
}
const warn = () =>
  alert("브라우저 저장소를 확인하세요. 변경 사항이 저장되지 않을 수 있습니다.");
export const useData = create<typeof initial>()(
  persist(() => initial, {
    name: "workspace",
    merge: (value, current) => {
      const data = { ...current, ...(value as typeof initial) };
      const { deck, saved } = data;
      if (
        (deck.items.length ||
          deck.pieces?.length ||
          deck.name !== blank.name ||
          Object.keys(deck.notes).length) &&
        !saved.some((d) => JSON.stringify(d) === JSON.stringify(deck))
      )
        data.saved = [deck, ...saved];
      return { ...data, deck: blank };
    },
    storage: {
      getItem: async (k) => {
        try {
          const stored = await io((s) => s.get(k));
          const pending = localStorage.getItem(k + "-pending");
          if (!pending) return stored;
          const restored = {
            state: { ...(stored?.state || initial), ...JSON.parse(pending) },
            version: 0,
          };
          await io((s) => s.put(restored, k));
          if (localStorage.getItem(k + "-pending") === pending)
            localStorage.removeItem(k + "-pending");
          return restored;
        } catch {
          warn();
          return null;
        }
      },
      setItem: async (k, v) => {
        const journal = k + "-pending";
        const snapshot = JSON.stringify({
          deck: v.state.deck,
          saved: v.state.saved,
        });
        try {
          localStorage.setItem(journal, snapshot);
        } catch {
          localStorage.removeItem(journal);
        }
        await io((s) => s.put(v, k))
          .then(() => {
            if (localStorage.getItem(journal) === snapshot)
              localStorage.removeItem(journal);
          })
          .catch(warn);
      },
      removeItem: (k) => io((s) => s.delete(k)),
    },
  })
);
