import workorder from "./workorder.svg?inline";
import fieldArt from "./field.png?inline";
import { TablePieces } from "./pieces";
import { legacy, describePiece } from "./objects";
import { Dice5 } from "lucide-react";
import { sprite } from "./engine";
import { paths } from "./geometry";
import { board as arrange } from "./board";
import {
  Castle,
  Swords,
  Orbit,
  ScrollText,
  Route,
  TriangleAlert,
  Eye,
  Hourglass,
  Layers3,
} from "lucide-react";
const icons = [
  Castle,
  Swords,
  Orbit,
  ScrollText,
  Route,
  TriangleAlert,
  Eye,
  Hourglass,
];
import atlas from "./art.png?inline";
import { MotionConfig } from "motion/react";
import React, { useState as state, useRef, useEffect } from "react";
import { createRoot } from "react-dom/client";
import { motion } from "motion/react";
import {
  Layers,
  FolderOpen,
  Palette,
  FileText,
  Pencil,
  Plus,
  Minus,
  Scan,
  Search,
  X,
  Check,
  Download,
  RotateCw,
  Trash2,
  Copy,
  ChevronDown,
  ChevronUp,
  Save,
} from "lucide-react";
import {
  card,
  cards,
  types,
  plan,
  download,
  report,
  type Item,
} from "./engine";
import { useData, blank, themes, type Theme, type Deck } from "./store";
import "./style.css";
const hues = [
  "#7cdece",
  "#ffb675",
  "#a1d993",
  "#99bfff",
  "#d5afff",
  "#ff9183",
  "#89e0df",
  "#f6c687",
];
const vars = (t: Theme) =>
  ({
    "--bg": t.bg,
    "--ink": t.ink,
    "--lit": (t.light ?? 20) + "%",

    "--back": t.back,
    "--photo": t.photo ? "url(" + t.photo + ")" : "none",
  } as React.CSSProperties);
function Back({ t }: { t: Theme }) {
  return (
    <div
      className={"back " + t.pattern}
      style={
        t.cover
          ? { backgroundImage: "url(" + t.cover + ")", backgroundSize: "cover" }
          : {}
      }
    >
      <span>{t.mark}</span>
    </div>
  );
}
function Face({ id, index }: { id: string; index?: number }) {
  const c = card(id);
  return (
    <div
      className={"face family" + c.g}
      style={{ "--tone": hues[c.g] } as React.CSSProperties}
    >
      <small>
        {index ? String(index).padStart(2, "0") : "✦"}　
        {index ? c.name : c.type.toUpperCase()}　✦
      </small>
      <div
        className={
          id === "46" ? "art workorder" : sprite(c).extra ? "art field" : "art"
        }
        style={{ backgroundPosition: sprite(c).position }}
      />
      <strong>{c.name}</strong>
      <em>─ {["♜", "✦", "◎", "✧", "⇢", "△", "◈", "↶"][c.g]} ─</em>
    </div>
  );
}
function Sky() {
  return (
    <svg
      viewBox="-500 -500 1000 1000"
      className="sky"
      stroke="currentColor"
      fill="none"
    >
      {[140, 237, 245, 352, 428, 442, 472].map((r) => (
        <circle key={r} r={r} />
      ))}
      {Array.from({ length: 120 }, (_, i) => (
        <path
          key={i}
          transform={"rotate(" + i * 3 + ")"}
          d={
            i % 10
              ? "M0 -443V-451"
              : "M0 -429V-482 M-8 -460L0 -471L8 -460L0 -449Z M0 -420L210 0L0 420L-210 0Z"
          }
        />
      ))}
    </svg>
  );
}
function App() {
  const { deck, saved, theme, custom } = useData(),
    set = useData.setState;
  const { name, items, notes } = deck;
  const pieces = deck.pieces ?? legacy(items);
  const summary = (item: Item) =>
    pieces
      .filter((p) => p.owner === item.id)
      .map(describePiece)
      .join("\n");
  const [inventory, inspect] = state(false);
  const dialog = useRef<HTMLDialogElement>(null);
  const [modal, show] = state(""),
    [picked, pick] = state(""),
    [group, filter] = state(-1),
    [query, search] = state(""),
    [fold, toggle] = state(false),
    [draft, edit] = state(theme),
    [preview, read] = state(false);
  useEffect(() => {
    if (modal) dialog.current?.showModal();
  }, [modal]);
  const board = useRef<HTMLDivElement>(null),
    gesture = useRef<any>(null);
  const [view, move] = state({ x: 0, y: 0, z: 0.8 }),
    [active, select] = state(""),
    [live, drag] = state<Item | null>(null);
  const { x, y, z } = view;
  const { errors, sections, links, groups } = plan(items);
  const needed = links.filter((l) => l.missing);
  const request = (g: number) => needed.filter((l) => l.to === g);
  const output = Object.fromEntries(
    Object.entries(sections).map(([k, v]) => [k, notes[k] ?? v])
  );
  const update = (d: Partial<Deck>) => set({ deck: { ...deck, ...d } });
  function change(next: Item[]) {
    const after = plan(next).sections;
    const keep = Object.fromEntries(
      Object.entries(notes).filter(
        ([k]) => Reflect.get(after, k) === Reflect.get(sections, k)
      )
    );
    if (
      Object.keys(keep).length !== Object.keys(notes).length &&
      !confirm("구성이 바뀐 항목의 직접 편집 내용을 새로 생성할까요?")
    )
      return false;
    const title = (a: Item[]) =>
      [0, 1]
        .map((g) =>
          a
            .filter((i) => card(i.id).g === g)
            .sort((a, b) => a.x - b.x)
            .map((i) => card(i.id).name)
            .join(", ")
        )

        .join(" ")
        .trim() || blank.name;
    update({
      pieces: pieces.map((p, i) => {
        if (!p.owner || next.some((a) => a.id === p.owner)) return p;
        const a = shown.find((a) => a.id === p.owner);
        return {
          ...p,
          owner: undefined,
          x: a
            ? (a.x + 77 + (i % 2 === 0 ? -38 : 38)) / (cols === 2 ? 490 : 1300)
            : p.x,
          y: a ? (a.y + 60 + (i % 4) * 30) / (cols === 2 ? 1330 : 590) : p.y,
        };
      }),
      items: next.map(({ tokens, memo, ...a }) => a),
      notes: keep,
      name: name === title(items) ? title(next) : name,
    });
    return true;
  }
  const [cols, columns] = state(window.innerWidth < 650 ? 2 : 4);
  const rail = useRef<HTMLDivElement>(null);
  useEffect(() => {
    rail.current?.scrollTo(0, 0);
  }, [group, query]);
  const [source, highlight] = state(-1),
    [hint, notify] = state("");
  useEffect(() => {
    if (!hint) return;
    const timer = setTimeout(() => notify(""), 2200);
    return () => clearTimeout(timer);
  }, [hint]);
  function fit() {
    const b = board.current!,
      n = b.clientWidth < 650 ? 2 : 4;
    columns(n);
    const w = n === 2 ? 490 : 1300,
      h = n === 2 ? 1330 : 590;
    const scale = Math.max(
      0.08,
      Math.min(
        1.25,
        (b.clientWidth - (n === 2 ? 22 : 190)) / w,
        (b.clientHeight - (n === 2 ? 182 : 92)) / h
      )
    );
    move({
      x: (b.clientWidth - w * scale) / 2,
      y: (b.clientHeight - h * scale) / 2 + (n === 2 ? -18 : 24),
      z: scale,
    });
  }
  useEffect(() => {
    const o = new ResizeObserver(() => fit());
    o.observe(board.current!);
    const off = useData.persist.onFinishHydration(() => fit());
    const key = (e: KeyboardEvent) => {
      if (e.key === "Escape") show("");
    };
    window.addEventListener("keydown", key);
    return () => {
      off();
      o.disconnect();
      window.removeEventListener("keydown", key);
    };
  }, []);
  function zoom(n: number) {
    const b = board.current!,
      cx = b.clientWidth / 2,
      cy = b.clientHeight / 2,
      k = Math.min(2, Math.max(0.06, z * n)) / z;
    move({ x: cx + (x - cx) * k, y: cy + (y - cy) * k, z: z * k });
  }
  function detail(id: string) {
    pick(id);
    show("카드 정보");
  }
  const zones = arrange(items, cols === 2);
  const [expanded, expand] = state(0);
  function accepts(id: string, pos: { x: number; y: number }) {
    const zone = zones[card(id).g];
    const ok =
      pos.x >= zone.left &&
      pos.x <= zone.left + zone.width &&
      pos.y >= zone.top &&
      pos.y <= zone.top + zone.height;
    if (!ok) notify(zone.role + " 영역에 놓아 주세요");
    return ok;
  }
  function reorder(id: string, index: number) {
    const zone = zones[card(id).g];
    const stack = zone.stack.filter((a) => a.id !== id);
    stack.splice(
      index,
      0,
      zone.stack.find((a) => a.id === id) || { id, x: 0, y: 0 }
    );
    const next = [
      ...items.filter((a) => card(a.id).g !== zone.g),
      ...stack.map((a, x) => ({ ...a, x, y: 0 })),
    ];
    if (change(next)) {
      select(id);
      show("");
    }
  }
  function add(id: string, pos?: { x: number; y: number }) {
    if (pos && !accepts(id, pos)) return;
    if (items.some((a) => a.id === id)) return detail(id);
    reorder(id, zones[card(id).g].stack.length);
  }
  const shown = zones.flatMap((zone) =>
    zone.positions.map((a) => (live?.id === a.id ? { ...a, ...live } : a))
  );
  function begin(e: React.PointerEvent, item?: Item) {
    if (e.button !== 0) return;
    e.stopPropagation();
    e.currentTarget.setPointerCapture(e.pointerId);
    gesture.current = { item, start: view, u: e.clientX, v: e.clientY };
    select(item?.id || "");
  }
  function track(e: React.PointerEvent) {
    const g = gesture.current;
    if (!g) return;
    const dx = e.clientX - g.u,
      dy = e.clientY - g.v;
    if (!g.moved && Math.hypot(dx, dy) < 5) return;
    g.moved = true;
    if (!g.item) return move({ ...view, x: g.start.x + dx, y: g.start.y + dy });
    drag(
      (g.next = {
        ...g.item,
        x: g.item.x + dx / z,
        y: g.item.y + dy / z,
      })
    );
  }
  function end() {
    const g = gesture.current;
    gesture.current = null;
    drag(null);
    if (g?.next) {
      const id = g.item.id,
        zone = zones[card(id).g];
      if (accepts(id, { x: g.next.x + 77, y: g.next.y + 108 }))
        reorder(
          id,
          zone.positions.reduce(
            (best, a, i) =>
              Math.abs(zone.cascade ? a.y - g.next.y : a.x - g.next.x) <
              Math.abs(
                zone.cascade
                  ? zone.positions[best].y - g.next.y
                  : zone.positions[best].x - g.next.x
              )
                ? i
                : best,
            0
          )
        );
    } else if (g?.item) detail(g.item.id);
  }
  const selected = items.find((i) => i.id === picked);
  const library = cards.filter(
    (c) =>
      (group < 0 || group === c.g) &&
      (
        c.name +
        c.type +
        c.role +
        c.desc +
        ({
          "06": "도커",
          "07": "가상머신",
          "08": "bare metal",
          "18": "전원 연결",
        }[c.id] || "")
      )
        .toLowerCase()
        .includes(query.toLowerCase())
  );
  function archive() {
    if (
      (items.length || pieces.length) &&
      !saved.some((d) => JSON.stringify(d) === JSON.stringify(deck))
    )
      set({ saved: [deck, ...saved] });
  }
  function open(d: Deck) {
    set({ deck: d });
    fit();
    show("");
    select("");
  }
  function save() {
    if (!name.trim()) return alert("덱 이름을 입력하세요");
    const i = saved.findIndex((d) => d.name === name);
    if (i >= 0 && !confirm("같은 이름의 저장본을 갱신할까요?")) return;
    set({ saved: [deck, ...saved.filter((d) => d.name !== name)] });
  }
  return (
    <MotionConfig reducedMotion={theme.still ? "always" : "user"}>
      <main
        data-finish={theme.finish || "가죽"}
        className={
          (errors.length ? "" : "complete ") + (theme.still ? "still" : "")
        }
        style={vars(theme)}
      >
        <style>
          {'.art{background-image:url("' +
            atlas +
            '")}.art.field{background-size:400% 400%;background-image:url("' +
            fieldArt +
            '")}.art.workorder{background-size:cover;background-image:url("' +
            workorder +
            '")}'}
        </style>
        <header>
          <b className="brand">
            <span>✧</span> Plan Deck
          </b>
          <i />
          <button title="토큰과 메모" onClick={() => inspect(true)}>
            <Dice5 />
            기물
          </button>
          <button onClick={() => show("내 덱")}>
            <FolderOpen />내 덱
          </button>
          <button
            onClick={() => {
              edit(theme);
              show("테마 스튜디오");
            }}
          >
            <Palette />
            테마 스튜디오
          </button>
          <button
            className="gold"
            onClick={() => {
              read(false);
              show("작업계획서");
            }}
          >
            <FileText />
            작업계획서
          </button>
        </header>
        <div className="table">
          <div
            className="board"
            tabIndex={0}
            aria-label="작업 보드, 방향키로 화면 이동"
            onKeyDown={(e) => {
              const dirs: Record<string, number[]> = {
                ArrowLeft: [55, 0],
                ArrowRight: [-55, 0],
                ArrowUp: [0, 55],
                ArrowDown: [0, -55],
              };
              const d = dirs[e.key];
              if (d) {
                e.preventDefault();
                move({ x: x + d[0], y: y + d[1], z });
              }
            }}
            ref={board}
            onWheel={(e) => zoom(Math.exp(-e.deltaY * 0.0015))}
            onPointerDown={(e) => begin(e)}
            onPointerMove={track}
            onPointerUp={end}
            onPointerCancel={() => {
              gesture.current = null;
              drag(null);
            }}
            onDragOver={(e) => e.preventDefault()}
            onDrop={(e) => {
              e.preventDefault();
              const id = e.dataTransfer.getData("card");
              if (card(id)) {
                const r = board.current!.getBoundingClientRect();
                add(id, {
                  x: (e.clientX - r.left - x) / z,
                  y: (e.clientY - r.top - y) / z,
                });
              }
            }}
          >
            <Sky />
            <div
              className="world"
              style={{
                transform:
                  "translate(" + x + "px," + y + "px) scale(" + z + ")",
              }}
            >
              {cols === 4 && (
                <svg className="traces" width="1300" height="590">
                  {paths.map((d) => (
                    <path key={d} d={d} />
                  ))}
                </svg>
              )}
              <svg
                className="signals"
                width={cols === 4 ? 1300 : 490}
                height={cols === 4 ? 590 : 1330}
              >
                {links
                  .filter((l) => l.missing || card(active)?.g === l.from)
                  .map(({ from, to, missing, n }, i) => {
                    const a = zones[from],
                      b = zones[to];
                    if (from === to) return null;
                    const start = a.left + a.width / 2,
                      end = b.left + b.width / 2,
                      mid = cols === 4 ? 308 : a.top + a.height + 12;
                    return (
                      <path
                        key={from + n + i}
                        stroke={missing ? "#ffd087" : "#95f1c0"}
                        d={
                          cols === 4
                            ? "M" +
                              start +
                              " " +
                              (a.top < 315 ? a.top + a.height : a.top) +
                              "V" +
                              (mid + (i % 4) * 6) +
                              "H" +
                              end +
                              "V" +
                              (b.top < 315 ? b.top + b.height : b.top)
                            : "M" +
                              (a.left + a.width / 2) +
                              " " +
                              mid +
                              "H245V" +
                              (b.top - 10) +
                              "H" +
                              end +
                              "V" +
                              b.top
                        }
                      />
                    );
                  })}
              </svg>
              {zones.map(({ role, g, left, top, width, height, stack }) => (
                <React.Fragment key={g}>
                  <button
                    key={role}
                    className={
                      "zone z" +
                      g +
                      " " +
                      (request(g).length ? "required " : "") +
                      (stack.length ? "filled " : "") +
                      ((live
                        ? card(live.id).g
                        : source >= 0
                        ? source
                        : group) === g
                        ? "focus"
                        : "")
                    }
                    title={request(g)
                      .map((l) => l.why + " → " + l.label)
                      .join(", ")}
                    style={
                      {
                        left,
                        top,
                        width,
                        height,
                        "--tone": hues[g],
                      } as React.CSSProperties
                    }
                    onPointerDown={(e) => e.stopPropagation()}
                    onClick={() => {
                      filter(g);
                      search("");
                      if (request(g).length)
                        notify(
                          request(g)
                            .map((l) => l.why + " → " + l.label)
                            .join(" · ")
                        );
                      toggle(false);
                    }}
                  >
                    <b>
                      <small>
                        {["Ⅱ", "Ⅲ", "Ⅰ", "Ⅳ", "Ⅴ", "Ⅶ", "Ⅵ", "Ⅷ"][g]}
                      </small>
                      {request(g).length ? "! " : ""}
                      {role}
                      <small>
                        {stack.length
                          ? "　"
                          : [5, 7].includes(g) &&
                            !errors.some((e) => e.includes(role + " 필요"))
                          ? "조건부"
                          : "필수"}
                      </small>
                    </b>
                    {!stack.length && (
                      <>
                        {g === 4 ? (
                          <div className="sequence">
                            {[1, 2, 3, 4].map((i) => (
                              <span key={i}>
                                0{i}
                                <Plus />
                              </span>
                            ))}
                          </div>
                        ) : (
                          <>
                            <span className="crest">
                              {React.createElement(icons[g])}
                            </span>
                            <em>
                              {cards.find((c) => c.g === g)?.type.toUpperCase()}
                            </em>
                            <Plus />
                          </>
                        )}
                      </>
                    )}
                  </button>
                  {stack.length > 0 && (
                    <button
                      className="spread"
                      aria-label={role + " 펼치기"}
                      style={{ left: left + width - 77, top: top + 3 }}
                      onPointerDown={(e) => e.stopPropagation()}
                      onClick={() => {
                        expand(g);
                        show("묶음 펼치기");
                      }}
                    >
                      <Layers3 />
                      {stack.length}장
                    </button>
                  )}
                </React.Fragment>
              ))}
              {zones[4].positions.slice(1).map((a, i) => (
                <span
                  aria-hidden="true"
                  className="timelineArrow"
                  key={a.id}
                  style={{
                    left: a.x + 77 - zones[4].step / 2,
                    top: a.y + 108,
                    fontSize: Math.min(25, zones[4].step * 0.14),
                  }}
                >
                  ➜
                </span>
              ))}
              {shown.map((a) => (
                <motion.button
                  data-anchor={a.id}
                  aria-label={card(a.id).name + " 정보"}
                  initial={{ opacity: 0, scale: 0.86 }}
                  animate={{
                    opacity: 1,
                    scale: live?.id === a.id ? 1.04 : a.scale,
                    rotate: live?.id === a.id ? 5 : a.angle,
                    rotateY: a.flip ? 180 : 0,
                  }}
                  whileHover={
                    live
                      ? {}
                      : { scale: Math.max(1, a.scale), rotate: 0, y: -9 }
                  }
                  transition={{ type: "spring", stiffness: 270, damping: 24 }}
                  className={
                    (live?.id === a.id ? "moving " : "") +
                    "tile " +
                    (active === a.id ? "active" : "")
                  }
                  key={a.id}
                  style={{ left: a.x, top: a.y }}
                  title={[card(a.id).name, summary(a)].join("\n")}
                  onPointerDown={(e) => begin(e, a)}
                  onClick={(e) => {
                    if (!e.detail) detail(a.id);
                  }}
                >
                  <Face id={a.id} index={a.index} />

                  <Back t={theme} />
                </motion.button>
              ))}
            </div>
          </div>
          <TablePieces
            items={shown}
            pieces={pieces}
            change={(pieces) =>
              update({
                pieces,
                items: items.map(({ memo, tokens, ...a }) => a),
              })
            }
            view={view}
            mobile={cols === 2}
            inventory={inventory}
            close={() => inspect(false)}
          />
          <div className="title">
            <button onClick={() => show("덱 이름")}>
              {name || "제목 없음"} <Pencil size={14} />
            </button>
            <button
              className={errors.length ? "warning" : "ok"}
              onClick={() => show("구성 검증")}
            >
              {errors.length ? "◇ 검토 필요 " + errors.length : "✓ 구성 완료"}
              　·　{items.length}장
            </button>
          </div>
          {hint && (
            <div role="status" className="toast">
              {hint}
            </div>
          )}
          {needed.length > 0 && (
            <button
              className="next"
              aria-live="polite"
              onClick={() => {
                filter(needed[0].to);
                search(
                  cards.some((c) => c.id === needed[0].n) ? needed[0].label : ""
                );
                toggle(false);
              }}
            >
              ◆ {needed[0].why} → {needed[0].label} 필요
              {needed.length > 1 ? " +" + (needed.length - 1) : ""}
            </button>
          )}
          <nav aria-label="보드 도구">
            <button title="확대" onClick={() => zoom(1.15)}>
              <Plus />
            </button>
            <small>{Math.round(z * 100)}%</small>
            <button title="축소" onClick={() => zoom(1 / 1.15)}>
              <Minus />
            </button>
            <button title="화면 맞춤" onClick={() => fit()}>
              <Scan />
            </button>
            <button
              title="모두 뒤집기"
              onClick={() =>
                update({
                  items: items.map((a) => ({
                    ...a,
                    flip: !items.every((b) => b.flip),
                  })),
                })
              }
            >
              <RotateCw />
            </button>
          </nav>
        </div>
        <footer>
          <div className="row">
            <b>
              <Layers />
              카드 보관함
            </b>
            <small>{cards.length}</small>
            <div className="tabs">
              {["전체", ...types].map((v, i) => (
                <button
                  key={v}
                  className={group === i - 1 ? "on" : ""}
                  onClick={() => {
                    filter(i - 1);
                    search("");
                    toggle(false);
                  }}
                >
                  {v}
                </button>
              ))}
            </div>
            <label className="search">
              <Search />
              <input
                placeholder="카드 검색"
                value={query}
                onChange={(e) => {
                  search(e.target.value);
                  toggle(false);
                }}
              />
            </label>
            <button
              aria-label="보관함 접기 또는 펼치기"
              onClick={() => toggle(!fold)}
            >
              {fold ? <ChevronUp /> : <ChevronDown />}
            </button>
          </div>
          {!fold && (
            <div
              className="rail"
              ref={rail}
              onWheel={(e) => {
                if (Math.abs(e.deltaY) > Math.abs(e.deltaX))
                  e.currentTarget.scrollLeft += e.deltaY;
              }}
            >
              {library.map((c) => (
                <button
                  key={c.id}
                  aria-label={
                    c.name +
                    (items.some((a) => a.id === c.id) ? " 보기" : " 추가")
                  }
                  className={
                    needed.some((l) => l.n === c.id || l.n === c.type)
                      ? "wanted"
                      : ""
                  }
                  title={c.desc}
                  draggable
                  onDragStart={(e) => {
                    highlight(c.g);
                    e.dataTransfer.setData("card", c.id);
                  }}
                  onDragEnd={() => highlight(-1)}
                  onClick={() => add(c.id)}
                  onContextMenu={(e) => {
                    e.preventDefault();
                    detail(c.id);
                  }}
                >
                  <Face id={c.id} />
                  {items.some((a) => a.id === c.id) && (
                    <u>
                      <Check size={14} />
                    </u>
                  )}
                </button>
              ))}
              {!library.length && "검색 결과가 없습니다"}
            </div>
          )}
        </footer>
        {modal && (
          <div
            className="shade"
            onMouseDown={(e) => {
              if (e.target === e.currentTarget) show("");
            }}
          >
            <dialog
              ref={dialog}
              aria-label={modal}
              onCancel={() => show("")}
              onClick={(e) => {
                if (e.target === dialog.current) show("");
              }}
            >
              <article className={modal === "작업계획서" ? "wide" : ""}>
                <div className="row">
                  <h2>{modal}</h2>
                  <i />
                  <button aria-label="닫기" onClick={() => show("")}>
                    <X />
                  </button>
                </div>
                {modal === "덱 이름" && (
                  <form
                    onSubmit={(e) => {
                      e.preventDefault();
                      show("");
                    }}
                  >
                    <input
                      required
                      autoFocus
                      defaultValue={name}
                      onChange={(e) => update({ name: e.target.value })}
                    />
                    <button className="gold">완료</button>
                  </form>
                )}
                {modal === "내 덱" && (
                  <>
                    <input
                      value={name}
                      onChange={(e) => update({ name: e.target.value })}
                    />
                    <div className="row">
                      <button className="gold" onClick={save}>
                        <Save />
                        저장
                      </button>
                      <button
                        onClick={() => {
                          archive();
                          open({ ...deck, name: name + " 복사본" });
                        }}
                      >
                        <Copy />
                        복제
                      </button>
                      <button
                        onClick={() => {
                          archive();
                          open(blank);
                        }}
                      >
                        <Plus />새 덱
                      </button>
                    </div>
                    <h3>저장된 덱</h3>
                    {!saved.length && "이 브라우저에 저장된 덱이 없습니다."}
                    {saved.map((d, i) => (
                      <div className="row" key={i}>
                        <button
                          onClick={() => {
                            archive();
                            open(d);
                          }}
                        >
                          {d.name} · {d.items.length}장
                        </button>
                        <i />
                        <button
                          aria-label="삭제"
                          onClick={() =>
                            confirm("저장본을 삭제할까요?") &&
                            set({ saved: saved.filter((_, j) => i !== j) })
                          }
                        >
                          <Trash2 />
                        </button>
                      </div>
                    ))}
                  </>
                )}
                {modal === "묶음 펼치기" && (
                  <>
                    <h3>{types[expanded]}</h3>
                    <div className="piles">
                      {zones[expanded].stack.map((a, i) => (
                        <button key={a.id} onClick={() => detail(a.id)}>
                          <Face id={a.id} index={i + 1} />
                        </button>
                      ))}
                    </div>
                    <button
                      onClick={() => {
                        filter(expanded);
                        toggle(false);
                        search("");
                        show("");
                      }}
                    >
                      + 카드 추가
                    </button>
                  </>
                )}
                {modal === "카드 정보" && (
                  <>
                    <Face id={picked} />
                    <h3>
                      {card(picked).role} · {card(picked).name}
                    </h3>
                    <p>{card(picked).desc}</p>
                    {selected && <p>{summary(selected)}</p>}
                    {selected && zones[card(picked).g].stack.length > 1 && (
                      <div className="order">
                        {zones[card(picked).g].stack.map((a, i, stack) => (
                          <div className="row" key={a.id}>
                            <button
                              className={picked === a.id ? "on" : ""}
                              onClick={() => pick(a.id)}
                            >
                              {i + 1}. {card(a.id).name}
                            </button>
                            <i />
                            <button
                              disabled={!i}
                              onClick={() => reorder(a.id, i - 1)}
                            >
                              앞으로
                            </button>
                            <button
                              disabled={i === stack.length - 1}
                              onClick={() => reorder(a.id, i + 1)}
                            >
                              뒤로
                            </button>
                          </div>
                        ))}
                      </div>
                    )}
                    {selected ? (
                      <div className="row">
                        <button
                          onClick={() => {
                            update({
                              items: items.map((a) =>
                                a === selected ? { ...a, flip: !a.flip } : a
                              ),
                            });
                            show("");
                          }}
                        >
                          <RotateCw />
                          뒤집기
                        </button>
                        <button
                          onClick={() => {
                            if (change(items.filter((a) => a !== selected)))
                              show("");
                          }}
                        >
                          <Trash2 />
                          테이블에서 제거
                        </button>
                      </div>
                    ) : (
                      <button className="gold" onClick={() => add(picked)}>
                        테이블에 추가
                      </button>
                    )}
                  </>
                )}
                {["작업계획서", "구성 검증"].includes(modal) && (
                  <>
                    {errors.length ? (
                      <div className="warning">
                        {errors.map((e) => (
                          <p key={e}>◇ {e}</p>
                        ))}
                      </div>
                    ) : (
                      <p className="ok">
                        ✓ 필수 카드와 조합 규칙을 충족했습니다.
                      </p>
                    )}
                    <p>
                      각 영역의 카드는 추가한 순서로 반영됩니다. 카드 정보에서
                      순서를 바꿀 수 있습니다.
                    </p>
                  </>
                )}
                {modal === "작업계획서" && (
                  <>
                    <div className="row">
                      <button onClick={() => read(!preview)}>
                        {preview ? "편집" : "미리보기"}
                      </button>
                      <button
                        disabled={!!errors.length}
                        className="gold"
                        onClick={() => download(name, output, items, pieces)}
                      >
                        <Download />
                        HTML 다운로드
                      </button>
                    </div>
                    {preview && (
                      <iframe
                        title="계획서 미리보기"
                        sandbox=""
                        srcDoc={report(name, output, items, pieces)}
                      />
                    )}
                    <h2 hidden={preview}>{name}</h2>
                    {!preview &&
                      Object.entries(output).map(([k, v]) => (
                        <section key={k}>
                          <h3>{k}</h3>
                          {preview ? (
                            <p>{v || "—"}</p>
                          ) : (
                            <>
                              {k.startsWith("원복 판단 ·") &&
                                groups[7].length > 0 && (
                                  <div className="row">
                                    원복 방법 선택
                                    {groups[7].map((c) => (
                                      <button
                                        key={c.id}
                                        onClick={() =>
                                          update({
                                            notes: {
                                              ...notes,
                                              [k]:
                                                v
                                                  .replace(/원복 방법 미정/, "")
                                                  .replace(
                                                    /\n원복 (후보|방법) — .*/,
                                                    ""
                                                  )
                                                  .trim()
                                                  .replace(/\/\s*$/, "") +
                                                "\n원복 방법 — " +
                                                c.name,
                                            },
                                          })
                                        }
                                      >
                                        {c.name}
                                      </button>
                                    ))}
                                  </div>
                                )}
                              <textarea
                                aria-label={k}
                                rows={Math.max(2, v.split("\n").length + 1)}
                                value={v}
                                onChange={(e) =>
                                  update({
                                    notes: { ...notes, [k]: e.target.value },
                                  })
                                }
                              />
                              {k in notes && (
                                <button
                                  onClick={() => {
                                    const n = { ...notes };
                                    delete n[k];
                                    update({ notes: n });
                                  }}
                                >
                                  자동 생성값 복원
                                </button>
                              )}
                            </>
                          )}
                        </section>
                      ))}
                  </>
                )}
                {modal === "테마 스튜디오" && (
                  <Studio {...{ draft, edit, custom, show }} />
                )}
              </article>
            </dialog>
          </div>
        )}
      </main>
    </MotionConfig>
  );
}
function Studio({
  draft: t,
  edit,
  custom,
  show,
}: {
  draft: Theme;
  edit: (t: Theme) => void;
  custom: Theme[];
  show: (s: string) => void;
}) {
  const patch = (v: Partial<Theme>) => edit({ ...t, ...v });
  return (
    <>
      <div data-finish={t.finish || "가죽"} className="sample" style={vars(t)}>
        <Face id="01" />
        <Back t={t} />
      </div>
      <div className="row">
        <label>
          재질{" "}
          <select
            value={t.finish || "가죽"}
            onChange={(e) => patch({ finish: e.target.value })}
          >
            {["가죽", "별빛", "금속", "양피지", "흑요석"].map((f) => (
              <option key={f}>{f}</option>
            ))}
          </select>
        </label>
        <label>
          조명{" "}
          <input
            type="range"
            min="0"
            max="50"
            value={t.light ?? 20}
            onChange={(e) => patch({ light: Number(e.target.value) })}
          />
        </label>
      </div>
      <label>
        <input
          style={{ width: "auto" }}
          type="checkbox"
          checked={!!t.still}
          onChange={(e) => patch({ still: e.target.checked })}
        />{" "}
        애니메이션 줄이기
      </label>
      <div className="row presets">
        {[...themes, ...custom].map((v, i) => (
          <button key={i} onClick={() => edit(v)}>
            {v.name}
          </button>
        ))}
      </div>
      <input
        aria-label="테마 이름"
        value={t.name}
        onChange={(e) => patch({ name: e.target.value })}
      />
      <div className="row">
        {(["bg", "back", "ink"] as const).map((k, i) => (
          <label key={k}>
            {["테이블", "뒷면", "테두리"][i]}
            <input
              type="color"
              value={t[k]}
              onChange={(e) => patch({ [k]: e.target.value })}
            />
          </label>
        ))}
        <select
          aria-label="뒷면 패턴"
          value={t.pattern}
          onChange={(e) => patch({ pattern: e.target.value })}
        >
          {["격자", "고리", "광선"].map((p) => (
            <option key={p}>{p}</option>
          ))}
        </select>
        <select
          aria-label="뒷면 문양"
          value={t.mark}
          onChange={(e) => patch({ mark: e.target.value })}
        >
          {[..."✧☽✥♜⚙✴"].map((p) => (
            <option key={p}>{p}</option>
          ))}
        </select>
      </div>
      {(["photo", "cover"] as const).map((k, i) => (
        <label key={k}>
          {i ? "카드 뒷면" : "테이블 배경"}
          {t[k] && (
            <button onClick={() => patch({ [k]: "" })}>이미지 해제</button>
          )}
          <input
            type="file"
            accept="image/png,image/jpeg,image/webp"
            onChange={(e) => {
              const f = e.target.files?.[0];
              if (!f) return;
              const r = new FileReader();
              r.onload = () => patch({ [k]: r.result });
              r.readAsDataURL(f);
            }}
          />
        </label>
      ))}
      <div className="row">
        <button
          onClick={() => {
            useData.setState({ theme: t });
            show("");
          }}
        >
          적용
        </button>
        <button
          className="gold"
          disabled={!t.name.trim()}
          onClick={() => {
            useData.setState({
              theme: t,
              custom: [t, ...custom.filter((v) => v.name !== t.name)],
            });
            show("");
          }}
        >
          프리셋 저장 및 적용
        </button>
      </div>
    </>
  );
}
createRoot(document.getElementById("root")!).render(<App />);
