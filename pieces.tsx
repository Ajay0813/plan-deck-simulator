import React, { useRef, useState, useEffect } from "react";
import {
  Dice5,
  Coins,
  Gauge,
  StickyNote,
  X,
  Trash2,
  Link2,
  Minus,
  Plus,
} from "lucide-react";
import { card, type Item, type Token } from "./engine";
import { specs, describePiece, type Piece } from "./objects";
type Anchor = Item & { scale: number };
const icons = [Dice5, Coins, Gauge, StickyNote];
const names = ["장비", "리소스", "메트릭", "메모지"];
const kind = (p: Piece) =>
  p.token ? specs.findIndex((t) => t.kind === p.token!.kind) : 3;
const lines = (p: Piece) => (p.memo || "").split("\n").filter((s) => s.trim());
function Model({ p, tray = false }: { p: Piece; tray?: boolean }) {
  const k = kind(p),
    t = p.token,
    Icon = icons[k];
  return (
    <span className={"model m" + k}>
      {tray ? (
        <Icon size={23} />
      ) : t ? (
        <>
          <Icon size={16} />
          <span>
            {t.op === "=" ? "" : t.op}
            {t.value}
            {t.unit}
          </span>
        </>
      ) : (
        <>
          <strong>{p.details ? "작업 메모" : "메모지"}</strong>
          {lines(p)
            .slice(0, 2)
            .map((l, i) => (
              <span key={i}>· {l}</span>
            ))}
          {p.details && <span>{p.details}</span>}
          {!lines(p).length && !p.details && <span>눌러서 작성</span>}
        </>
      )}
    </span>
  );
}
type Props = {
  items: Anchor[];
  pieces: Piece[];
  change: (next: Piece[]) => void;
  view: { x: number; y: number; z: number };
  mobile: boolean;
  inventory: boolean;
  close: () => void;
};
type Drag = {
  id: number;
  p: Piece;
  sx: number;
  sy: number;
  x: number;
  y: number;
  target?: string;
  moved: boolean;
};

export function TablePieces({
  items,
  pieces,
  change,
  view,
  mobile,
  inventory,
  close,
}: Props) {
  const layer = useRef<HTMLDivElement>(null);
  const [drag, setDrag] = useState<Drag | null>(null);
  const [edit, open] = useState<Piece | null>(null);
  const [fold, collapse] = useState(false);
  const dialog = useRef<HTMLDialogElement>(null);
  const { x, y, z } = view,
    w = mobile ? 490 : 1300,
    h = mobile ? 1330 : 590;
  const size = Math.max(mobile ? 0.61 : 0.72, Math.min(1.45, z));
  useEffect(() => {
    if (inventory || edit) dialog.current?.showModal();
  }, [inventory, edit?.key]);
  useEffect(() => {
    const cancel = (e: KeyboardEvent) => {
      if (e.key === "Escape") setDrag(null);
    };
    window.addEventListener("keydown", cancel);
    return () => window.removeEventListener("keydown", cancel);
  }, []);
  function dismiss() {
    open(null);
    close();
  }
  function put(p: Piece) {
    change([...pieces.filter((q) => q.key !== p.key), p]);
  }
  function fresh(i: number): Piece {
    const n = pieces.filter((q) => !q.owner).length;
    const r = layer.current!.getBoundingClientRect();
    return {
      key: crypto.randomUUID(),
      token: specs[i],
      x: (r.width * (0.32 + 0.12 * (n % 4)) - x) / (z * w),
      y: (r.height * (0.28 + (Math.floor(n / 4) % 3) * 0.17) - y) / (z * h),
    };
  }
  function position(p: Piece) {
    const a = items.find((i) => i.id === p.owner);
    if (!a) return { left: x + p.x * w * z, top: y + p.y * h * z };
    const list = pieces.filter(
      (q) => q.owner === p.owner && !!q.token === !!p.token
    );
    const n = list.indexOf(p);
    return {
      left:
        x +
        (a.x + 77 + (p.token ? -61 : 57) * a.scale) * z +
        (p.token ? -1 : 1) * Math.floor(n / 4) * 12,
      top:
        y +
        (a.y + 108) * z +
        size * (p.token ? -54 + (n % 4) * 35 : 34 - (n % 4) * 24),
    };
  }
  function start(e: React.PointerEvent, p: Piece) {
    if (e.button !== 0 || drag) return;
    e.stopPropagation();
    e.currentTarget.setPointerCapture(e.pointerId);
    setDrag({
      id: e.pointerId,
      p,
      sx: e.clientX,
      sy: e.clientY,
      x: e.clientX,
      y: e.clientY,
      moved: false,
    });
  }
  function hit(e: React.PointerEvent) {
    return (
      document
        .elementsFromPoint(e.clientX, e.clientY)
        .find((a) => a.hasAttribute("data-anchor"))
        ?.getAttribute("data-anchor") || undefined
    );
  }
  function motion(e: React.PointerEvent) {
    if (!drag || drag.id !== e.pointerId) return;
    if (!drag.moved && Math.hypot(e.clientX - drag.sx, e.clientY - drag.sy) < 5)
      return;
    setDrag({
      ...drag,
      x: e.clientX,
      y: e.clientY,
      target: hit(e),
      moved: true,
    });
  }
  function end(e: React.PointerEvent) {
    if (!drag || drag.id !== e.pointerId) return;
    setDrag(null);
    if (!drag.moved) {
      open(drag.p);
      return;
    }
    const r = layer.current!.getBoundingClientRect();
    if (
      e.clientX < r.left ||
      e.clientX > r.right ||
      e.clientY < r.top ||
      e.clientY > r.bottom
    )
      return;
    const owner = hit(e);
    const u = (e.clientX - r.left - x) / (z * w),
      v = (e.clientY - r.top - y) / (z * h);
    put({ ...drag.p, owner, x: u, y: v });
  }
  const focus = items.find((a) => a.id === drag?.target);
  const events = {
    onPointerMove: motion,
    onPointerUp: end,
    onPointerCancel: () => setDrag(null),
  };
  return (
    <div
      ref={layer}
      className={mobile && z < 0.55 ? "pieceLayer compact" : "pieceLayer"}
    >
      <div className={"tray " + (fold ? "fold" : "")}>
        <button
          aria-label={fold ? "기물 트레이 열기" : "기물 트레이 접기"}
          onClick={() => collapse(!fold)}
        >
          {fold ? <Plus /> : <Minus />}기물
        </button>
        {!fold &&
          names.map((name, i) => (
            <button
              key={name}
              title={name + " · 테이블이나 카드로 끌어 놓기"}
              aria-label={name + " 꺼내기"}
              {...events}
              onPointerDown={(e) => start(e, fresh(i))}
              onClick={(e) => {
                if (!e.detail) open(fresh(i));
              }}
            >
              <Model tray p={{ key: "", x: 0, y: 0, token: specs[i] }} />
              {name}
            </button>
          ))}
      </div>
      {pieces.map((p) => (
        <button
          type="button"
          key={p.key}
          aria-label={
            (p.owner ? card(p.owner).name : "테이블") + " · " + describePiece(p)
          }
          className={"object " + (p.owner ? "linked" : "")}
          title={describePiece(p)}
          style={{
            ...position(p),
            transform: "translate(-50%,-50%) scale(" + size + ")",
            opacity: drag?.moved && drag.p.key === p.key ? 0.2 : 1,
          }}
          {...events}
          onPointerDown={(e) => start(e, p)}
          onClick={(e) => {
            if (!e.detail) open(p);
          }}
        >
          <Model p={p} />
          {p.owner && <Link2 size={12} />}
        </button>
      ))}
      {drag?.moved && (
        <>
          {focus && (
            <span
              className="attachGlow"
              style={{
                left: x + (focus.x + 77) * z,
                top: y + (focus.y + 108) * z,
                width: 154 * focus.scale * z,
                height: 216 * focus.scale * z,
              }}
            />
          )}
          <div className="flying" style={{ left: drag.x, top: drag.y }}>
            <Model p={drag.p} />
            <span>
              {focus ? card(focus.id).name + "에 붙이기" : "테이블에 놓기"}
            </span>
          </div>
        </>
      )}
      {(edit || inventory) && (
        <dialog
          className="pieceDialog"
          ref={dialog}
          aria-label={edit ? "기물 설정" : "테이블 기물"}
          onCancel={dismiss}
          onClick={(e) => {
            if (e.target === dialog.current) dismiss();
          }}
        >
          <article className="wide">
            <div className="row">
              <h2>{edit ? names[kind(edit)] : "테이블 기물"}</h2>
              <i />
              <button aria-label="닫기" onClick={dismiss}>
                <X />
              </button>
            </div>
            {edit ? (
              <PieceForm
                key={edit.key}
                p={edit}
                items={items}
                existing={pieces.some((a) => a.key === edit.key)}
                save={(p) => {
                  put(p);
                  dismiss();
                }}
                remove={() => {
                  change(pieces.filter((p) => p.key !== edit.key));
                  dismiss();
                }}
              />
            ) : (
              <>
                <p>
                  트레이에서 기물을 끌어 놓으세요. 기물을 누르면 내용을 바꾸거나
                  다른 카드에 붙일 수 있습니다.
                </p>
                <div className="row">
                  {names.map((n, i) => (
                    <button key={n} onClick={() => open(fresh(i))}>
                      + {n}
                    </button>
                  ))}
                </div>
                {pieces.map((p) => (
                  <button
                    className="itemRow"
                    key={p.key}
                    onClick={() => open(p)}
                  >
                    <b>{p.owner ? card(p.owner).name : "테이블"}</b>
                    <span>{describePiece(p)}</span>
                  </button>
                ))}
              </>
            )}
          </article>
        </dialog>
      )}
    </div>
  );
}
function PieceForm({
  p,
  items,
  existing,
  save,
  remove,
}: {
  p: Piece;
  items: Item[];
  existing: boolean;
  save: (p: Piece) => void;
  remove: () => void;
}) {
  const [draft, set] = useState(p);
  const t = draft.token;
  function patch(data: Partial<Token>) {
    set({ ...draft, token: { ...t!, ...data } });
  }
  return (
    <form
      className="editor"
      onSubmit={(e) => {
        e.preventDefault();
        save({
          ...draft,
          memo: lines(draft).join("\n"),
          details: draft.details?.trim(),
        });
      }}
    >
      <label>
        놓을 곳　
        <select
          value={draft.owner || ""}
          onChange={(e) =>
            set({
              ...draft,
              owner: e.target.value || undefined,
              x: draft.owner && !e.target.value ? 0.5 : draft.x,
              y: draft.owner && !e.target.value ? 0.5 : draft.y,
            })
          }
        >
          <option value="">테이블</option>
          {items.map((i) => (
            <option key={i.id} value={i.id}>
              {card(i.id).role} · {card(i.id).name}
            </option>
          ))}
        </select>
      </label>
      {t ? (
        <>
          <p>작업계획에 사용할 수치를 입력하세요.</p>
          <div className="pieceRow">
            <strong>{t.kind}</strong>
            <input
              aria-label="항목"
              required
              pattern=".*\S.*"
              value={t.label}
              onChange={(e) => patch({ label: e.target.value })}
            />
            <select
              disabled={t.kind === "장비"}
              aria-label="비교"
              value={t.op}
              onChange={(e) => patch({ op: e.target.value })}
            >
              {["=", "≤", "<", "≥", ">"].map((op) => (
                <option key={op}>{op}</option>
              ))}
            </select>
            <input
              aria-label="수치"
              type="number"
              min={t.kind === "장비" ? 1 : t.kind === "리소스" ? 0 : undefined}
              required
              step={t.kind === "장비" ? 1 : "any"}
              value={t.value}
              onChange={(e) => patch({ value: e.target.value })}
            />
            <input
              aria-label="단위"
              list="units"
              required
              pattern=".*\S.*"
              value={t.unit}
              onChange={(e) => patch({ unit: e.target.value })}
            />
            <datalist id="units">
              {[
                "대",
                "개",
                "vCPU",
                "GiB",
                "TiB",
                "GB",
                "TB",
                "%",
                "ms",
                "초",
                "Mbps",
                "Gbps",
                "m",
                "U",
                "IOPS",
              ].map((u) => (
                <option key={u}>{u}</option>
              ))}
            </datalist>
          </div>
        </>
      ) : (
        <div className="pad">
          <label>
            자산 및 확인 목록
            <textarea
              aria-label="자산 및 확인 목록"
              rows={3}
              placeholder="한 줄에 한 항목씩 입력하세요"
              value={draft.memo || ""}
              onChange={(e) => set({ ...draft, memo: e.target.value })}
            />
          </label>
          <label>
            작업 상세 내역
            <textarea
              aria-label="작업 상세 내역"
              rows={6}
              placeholder="작업 방법, 담당자, 실행 순서, 완료 기준 등을 기록하세요"
              value={draft.details || ""}
              onChange={(e) => set({ ...draft, details: e.target.value })}
            />
          </label>
        </div>
      )}
      <div className="row">
        <button className="gold">{existing ? "저장" : "놓기"}</button>
        {existing && (
          <button
            type="button"
            onClick={() => {
              if (confirm("기물과 기록한 내용을 삭제할까요?")) remove();
            }}
          >
            <Trash2 />
            삭제
          </button>
        )}
      </div>
    </form>
  );
}
