import React, { useLayoutEffect, useRef, useState } from "react";
import { Maximize, Minus, Plus } from "lucide-react";
import { Detail, type InspectionRecord } from "./Detail.tsx";
import "./inspection.css";
export type { InspectionRecord };

type Camera = { x: number; y: number; z: number };
type Selection = {
  id: string;
  card?: string;
  time: number;
  before: Camera;
  fitted: boolean;
  viewportWidth: number;
  viewportHeight: number;
  button: HTMLButtonElement;
};
export interface ReplayViewportProps {
  seconds: number;
  records: readonly InspectionRecord[];
  width?: number;
  height?: number;
  pause: () => void;
  seek: (seconds: number) => void;
  step: (direction: -1 | 1) => void;
  toggle: () => void;
  children: (controls: {
    zoom: number;
    cardProps: (id: string, card?: string) => React.ButtonHTMLAttributes<HTMLButtonElement>;
  }) => React.ReactNode;
}

export function ReplayViewport({
  seconds,
  records,
  width = 1170,
  height = 518,
  pause,
  seek,
  step,
  toggle,
  children,
}: ReplayViewportProps) {
  const stage = useRef<HTMLDivElement>(null);
  const [camera, set] = useState<Camera>({ x: 0, y: 0, z: 1 });
  const [selection, select] = useState<Selection | null>(null);
  const drag = useRef<{ id: number; x: number; y: number } | null>(null);
  const active =
    selection &&
    selection.time === seconds &&
    records.some((r) => r.id === selection.id)
      ? selection
      : null;
  const fitted = useRef(true);
  function fit() {
    fitted.current = true;
    const el = stage.current!;
    const z = Math.max(
      0.01,
      Math.min(
        1.14,
        (el.clientWidth - 32) / width,
        (el.clientHeight - 32) / height,
      ),
    );
    set({
      x: (el.clientWidth - width * z) / 2,
      y: (el.clientHeight - height * z) / 2,
      z,
    });
  }
  useLayoutEffect(() => {
    fit();
    window.addEventListener("resize", fit);
    return () => window.removeEventListener("resize", fit);
  }, [width, height]);
  // When a second keyboard step removes the previously focused card,
  // the browser drops focus on body. Leave external controls untouched.
  const focusedCard = useRef<HTMLButtonElement | null>(null);
  useLayoutEffect(() => {
    const button = focusedCard.current;
    if (button && !button.isConnected) {
      focusedCard.current = null;
      if (document.activeElement === document.body) stage.current?.focus({preventScroll: true});
    }
  }, [seconds]);
  const restoring = useRef(false);
  const refitOnClose = useRef(false);
  useLayoutEffect(() => {
    if (!selection && refitOnClose.current) {
      refitOnClose.current = false;
      fit();
    }
  }, [selection]);
  function close() {
    if (!selection) return;
    // The panel has already unmounted on a seek, but may still occupy
    // the grid on Escape. Fit only after the full stage is available.
    if (selection.viewportWidth !== window.innerWidth || selection.viewportHeight !== window.innerHeight)
      refitOnClose.current = true;
    else { fitted.current = selection.fitted; set(selection.before); }
    select(null);
    const button = selection.button;
    if (
      stage.current!.parentElement!.contains(document.activeElement) ||
      document.activeElement === document.body
    ) {
      restoring.current = true;
      (button.isConnected && !button.disabled ? button : stage.current!).focus({
        preventScroll: true,
      });
      restoring.current = false;
    }
  }
  useLayoutEffect(() => {
    if (selection && !active) close();
  }, [selection, active]);
  function reveal(button: HTMLButtonElement, center: boolean) {
    const el = stage.current!;
    const box = button.getBoundingClientRect(),
      view = el.getBoundingClientRect();
    if (
      !center &&
      box.left >= view.left + 10 &&
      box.right <= view.right - 10 &&
      box.top >= view.top + 10 &&
      box.bottom <= view.bottom - 10
    )
      return;
    // Fit the focused card and its focus ring even at high zoom.
    const ratio = Math.max(
          0.01,
          Math.min(
            1,
            (view.width - 32) / box.width,
            (view.height - 32) / box.height,
          ),
        );
    fitted.current = false;
    const x = box.left + box.width / 2 - view.left;
    const y = box.top + box.height / 2 - view.top;
    set((c) => ({
      z: c.z * ratio,
      x: view.width / 2 + (c.x - x) * ratio,
      y: view.height / 2 + (c.y - y) * ratio,
    }));
  }
  useLayoutEffect(() => {
    if (active) {
      if (fitted.current) fit();
      else reveal(active.button, true);
    }
  }, [active]);
  function zoom(
    factor: number,
    x = stage.current!.clientWidth / 2,
    y = stage.current!.clientHeight / 2,
  ) {
    fitted.current = false;
    set((c) => {
      const z = Math.min(3, Math.max(0.1, c.z * factor));
      return { z, x: x + ((c.x - x) * z) / c.z, y: y + ((c.y - y) * z) / c.z };
    });
  }
  useLayoutEffect(() => {
    const el = stage.current!;
    function wheel(e: WheelEvent) {
      e.preventDefault();
      const rect = el.getBoundingClientRect();
      zoom(
        Math.exp(-e.deltaY * (e.deltaMode ? 16 : 1) * 0.0015),
        e.clientX - rect.left,
        e.clientY - rect.top,
      );
    }
    el.addEventListener("wheel", wheel, { passive: false });
    return () => el.removeEventListener("wheel", wheel);
  }, []);
  function pan(dx: number, dy: number) {
    fitted.current = false;
    set((c) => ({ ...c, x: c.x + dx, y: c.y + dy }));
  }
  useLayoutEffect(() => {
    function key(e: KeyboardEvent) {
      if (
        e.defaultPrevented ||
        e.altKey ||
        e.metaKey ||
        e.ctrlKey ||
        e.isComposing
      )
        return;
      const target = e.target as HTMLElement;
      if (
        target.closest(
          "dialog,input,textarea,select,[contenteditable=true],[role=slider]",
        )
      )
        return;
      const k = e.key.toLowerCase();
      if (k === "escape" && active) close();
      else if (k === "f") fit();
      else if (k === "+" || k === "=") zoom(1.15);
      else if (k === "-") zoom(1 / 1.15);
      else if (k === "arrowleft" || k === "arrowright") {
        const d = k === "arrowleft" ? -1 : 1;
        if (e.shiftKey) pan(-55 * d, 0);
        else step(d);
      } else if (
        (k === "arrowdown" || k === "arrowup") &&
        (e.shiftKey || stage.current?.contains(target))
      )
        pan(0, k === "arrowdown" ? -55 : 55);
      else if (k === " " && !target.closest("button,a,[role=button]")) toggle();
      else return;
      e.preventDefault();
    }
    window.addEventListener("keydown", key);
    return () => window.removeEventListener("keydown", key);
  });
  return (
    <div className="rpi">
      <div
        className="rpi-stage"
        ref={stage}
        tabIndex={0}
        role="region"
        aria-label="리플레이 테이블. Shift 방향키 이동, 좌우 이전 다음, 더하기 빼기 확대 축소, F 전체 보기"
        onPointerDown={(e) => {
          if (
            e.button ||
            !e.isPrimary ||
            (e.target as Element).closest("button,a,input,[data-no-pan]")
          )
            return;
          e.currentTarget.focus({ preventScroll: true });
          e.currentTarget.setPointerCapture(e.pointerId);
          drag.current = { id: e.pointerId, x: e.clientX, y: e.clientY };
        }}
        onPointerMove={(e) => {
          const p = drag.current;
          if (p?.id !== e.pointerId) return;
          pan(e.clientX - p.x, e.clientY - p.y);
          p.x = e.clientX;
          p.y = e.clientY;
        }}
        onLostPointerCapture={() => (drag.current = null)}
      >
        <div
          className="rpi-world"
          data-density={
            camera.z < 0.68 ? "title" : camera.z < 0.9 ? "compact" : "full"
          }
          style={{
            width,
            height,
            transform:
              "translate(" +
              camera.x +
              "px," +
              camera.y +
              "px) scale(" +
              camera.z +
              ")",
          }}
        >
          {children({
            zoom: camera.z,
            cardProps: (id, card) => ({
              "aria-expanded": active?.id === id && active.card === card,
              onBlur: (e) => {
                if (e.relatedTarget || e.currentTarget.isConnected) focusedCard.current = null;
              },
              onFocus: (e) => {
                focusedCard.current = e.currentTarget;
                if (!restoring.current && e.currentTarget.matches(":focus-visible"))
                  reveal(e.currentTarget, false);
              },
              onClick: (e) => {
                if (!records.some((r) => r.id === id)) return;
                pause();
                select({
                  id, card,
                  time: seconds,
                  fitted: active?.fitted ?? fitted.current,
                  before: active?.before ?? camera,
                  viewportWidth: active?.viewportWidth ?? window.innerWidth,
                  viewportHeight: active?.viewportHeight ?? window.innerHeight,
                  button: e.currentTarget,
                });
              },
            }),
          })}
        </div>
      </div>
      <div className="rpi-tools">
        <button type="button" aria-label="축소" onClick={() => zoom(1 / 1.15)}>
          <Minus size={16} />
        </button>
        <span>{Math.round(camera.z * 100)}%</span>
        <button type="button" aria-label="확대" onClick={() => zoom(1.15)}>
          <Plus size={16} />
        </button>
        <button type="button" aria-label="전체 보기" title="전체 보기 (F)" onClick={fit}>
          <Maximize size={16} />
        </button>
      </div>
      {active && (
        <Detail
          key={JSON.stringify([active.card, active.id])}
          records={records}
          id={active.id}
          card={active.card}
          seek={seek}
          close={close}
        />
      )}
    </div>
  );
}
