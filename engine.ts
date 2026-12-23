import { legacy, type Piece } from "./objects";
import { layout, paths } from "./geometry";
import atlas from "./art.png?inline";
import workorder from "./workorder.svg?inline";
import field from "./field.json";
import fieldArt from "./field.png?inline";
import rows from "./cards.json";
import rules from "./rules.json";
export const types = rows.map((r) => r[1]);
const originals = rows.flatMap(([type, role, ...list], g) =>
  list.map((s, i) => {
    const [name, desc] = s.split("|");
    return { id: String(g) + i, type, role, name, desc, g, i };
  })
);
export const cards = [
  ...originals,
  {
    id: "46",
    g: 4,
    i: 6,
    type: rows[4][0],
    role: types[4],
    name: "현장 작업표 이행",
    desc: "승인된 작업표의 문서 번호와 해당 단계, 담당자, 완료 기록을 남긴다.",
  },
  ...field.map(([id, name, desc], index) => {
    const g = Number(id[0]),
      [type, role] = rows[g];
    return { id, name, desc, type, role, g, i: index };
  }),
].sort((a, b) => a.g - b.g);
export const sprite = (c: (typeof cards)[number]) =>
  c.id === "46"
    ? { extra: false, position: "center" }
    : field.some(([id]) => id === c.id)
    ? {
        extra: true,
        position:
          ((c.i % 4) * 100) / 3 + "% " + (Math.floor(c.i / 4) * 100) / 3 + "%",
      }
    : { extra: false, position: c.i * 20 + "% " + (c.g * 100) / 7 + "%" };
export type Token = {
  kind: string;
  label: string;
  op: string;
  value: string;
  unit: string;
};
export type Item = {
  id: string;
  x: number;
  y: number;
  flip?: boolean;
  tokens?: Token[];
  memo?: string;
};
export const memoLines = (item: Item) =>
  (item.memo || "")
    .split("\n")
    .map((x) => x.trim())
    .filter(Boolean);
export const describe = (t: Token) =>
  t.label + " " + t.op + " " + t.value + " " + t.unit;
export const card = (id: string) => cards.find((c) => c.id === id)!;
export function plan(items: Item[]) {
  const sorted = items
    .slice()
    .sort((a, b) => a.x - b.x || a.y - b.y)
    .map((i) => card(i.id));
  const groups = types.map((_, g) => sorted.filter((c) => c.g === g));
  const has = (s: string) => sorted.some((c) => c.id === s || c.type === s);
  const errors = groups.flatMap((a, i) =>
    !a.length && ![5, 7].includes(i) ? [types[i] + " 필요"] : []
  );
  const links = (rules as [string[], string[], string][]).flatMap(
    ([trigger, needs, why]) =>
      trigger.every(has)
        ? needs.map((n) => {
            const c = cards.find((c) => c.type === n) || card(n);
            const label = n === c.type ? c.role : c.name;
            if (!has(n)) errors.push(why + " · " + label + " 필요");
            return {
              from: card(trigger[0]).g,
              to: c.g,
              n,
              label,
              why,
              missing: !has(n),
            };
          })
        : []
  );
  if (
    has("41") &&
    has("44") &&
    sorted.indexOf(card("44")) < sorted.indexOf(card("41"))
  )
    errors.push("차단 후에 트래픽을 복구하세요");
  const summary = groups
    .slice(0, 3)
    .map((a, i) => a.map((c) => c.name).join(", ") || types[i] + " 미정");
  const details = (g: number) =>
    groups[g]
      .map((c, i) => (g === 4 ? i + 1 + ". " : "") + c.name + " — " + c.desc)
      .join("\n");
  const names = (g: number) =>
    groups[g].map((c) => c.name).join(g === 4 ? " → " : ", ");
  const overview = [
    summary[2] +
      "에서 다음 대상에 변경을 적용합니다. 대상은 " +
      summary[0] +
      "이며 작업 내용은 " +
      summary[1] +
      "입니다.",
    names(3) && "시작 전 확인 사항은 " + names(3) + "입니다.",
    names(4) && "작업 순서는 " + names(4) + "입니다.",
    names(5) && "작업 중 다음 위험에 대비합니다. " + names(5) + ".",
    names(6) && "완료 여부는 다음 항목으로 판단합니다. " + names(6) + ".",
    names(7) &&
      "검증에 실패하면 원복 조건을 확인하고 다음 복구 방법을 검토합니다. " +
        names(7) +
        ".",
  ]
    .filter(Boolean)
    .join(" ");
  return {
    groups,
    links,
    errors,
    sections: {
      "덱 조합 설명": overview,
      "작업 개요 및 목적":
        summary[2] +
        " / " +
        summary[0] +
        " / " +
        summary[1] +
        "\n" +
        details(1),
      "담당자 및 작업 일정": "담당자 미정 · 일정 미정",
      "작업 대상 및 영향 범위": details(0) + "\n" + details(2),
      "사전 준비": details(3),
      "작업 절차": details(4),
      ...Object.fromEntries(
        groups[4].map((c) => [
          "단계 상세 · " + c.name,
          c.desc + "\n담당자 미정 / 예상 시간 미정\n완료 조건 미정",
        ])
      ),
      "위험 및 대응": details(5),
      ...Object.fromEntries(
        groups[5].map((c) => [
          "원복 판단 · " + c.name,
          "중단 기준 미정 / 원복 방법 미정" +
            (names(7) ? "\n원복 후보 — " + names(7) : ""),
        ])
      ),
      "결과 검증": details(6),
      "원복 조건 및 절차": details(7),
      "최종 승인 및 변경 이력": "승인 대기 / 변경 이력 미기재",
    },
  };
}
export function report(
  title: string,
  sections: Record<string, string>,
  items: Item[],
  pieces: Piece[] = legacy(items)
) {
  const { groups, links } = plan(items);
  const esc = (s: string) =>
    s.replaceAll("&", "&amp;").replaceAll("<", "&lt;").replaceAll(">", "&gt;");
  const figure = (c: (typeof cards)[number], i: number) =>
    `<figure><small>${esc(c.role)} · ${
      i + 1
    }</small><div role="img" aria-label="${esc(c.name)}" class="${
      c.id === "46" ? "workorder" : sprite(c).extra ? "field" : ""
    }" style="background-position:${
      sprite(c).position
    }"></div><figcaption>${esc(c.name)}</figcaption></figure>`;
  const pieceHtml = (entries: Piece[], name: string) => {
    if (!entries.length) return "";
    const tokens = entries.flatMap((p) => (p.token ? [describe(p.token)] : []));
    const notes = entries
      .filter((p) => !p.token)
      .map((p) => {
        const lines = (p.memo || "").split("\n").filter((l) => l.trim());
        return (
          (lines.length
            ? "<ul>" +
              lines.map((l) => "<li>" + esc(l) + "</li>").join("") +
              "</ul>"
            : "") +
          (p.details
            ? "<h4>작업 상세 내역</h4><p>" + esc(p.details) + "</p>"
            : "")
        );
      })
      .filter(Boolean);
    if (!notes.length && !tokens.length) return "";
    return (
      '<div class="attached"><strong>' +
      esc(name) +
      "</strong> " +
      tokens.map((v) => "<b>" + esc(v) + "</b>").join(" ") +
      notes.join("<hr>") +
      "</div>"
    );
  };
  const attachments = (indices: number[]) =>
    indices
      .flatMap((g) =>
        groups[g].map((c) =>
          pieceHtml(
            pieces.filter((p) => p.owner === c.id),
            c.name
          )
        )
      )
      .join("");
  const strip = (indices: number[]) =>
    "<aside>" +
    indices.map((g) => groups[g].map(figure).join("")).join("") +
    "</aside>";
  const sectionGroups: Record<string, number[]> = {
    "덱 조합 설명": [0, 1, 2, 3, 4, 5, 6, 7],
    "작업 개요 및 목적": [1],
    "작업 대상 및 영향 범위": [0, 2],
    "사전 준비": [3],
    "작업 절차": [],
    "위험 및 대응": [5],
    "결과 검증": [6],
    "원복 조건 및 절차": [7],
  };
  const diagram = `<svg viewBox="-15 -15 1330 620" role="img" aria-label="덱 배치도" style="display:block;background:#12342f;width:100%;font:19px sans-serif">
  ${paths
    .map(
      (d) => `<path d="${d}" stroke="#dfb979" stroke-width="3" fill="none"/>`
    )
    .join("")}
  ${layout
    .map(
      (
        [x, y, w, h],
        g
      ) => `<g transform="translate(${x} ${y})"><rect width="${w}" height="${h}" rx="12" fill="#112721" stroke="#d0ab67"/><text x="15" y="36" fill="#ffd38d" font-size="23">${
        types[g]
      }</text>
  ${
    groups[g]
      .map(
        (c, i) =>
          `<text x="${g === 4 ? 16 + Math.floor(i % 3) * 260 : 16}" y="${
            g === 4
              ? 102 + Math.floor(i / 3) * 76
              : 64 +
                i * Math.min(32, (h - 80) / Math.max(1, groups[g].length - 1))
          }" font-size="${groups[g].length > 9 ? 15 : 19}" fill="white">${
            i + 1
          }　${esc(c.name)}${
            g === 4 && i + 1 < groups[g].length ? " →" : ""
          }</text>`
      )
      .join("") || '<text x="15" y="84" fill="#bfc5bc">해당 없음</text>'
  }</g>`
    )
    .join("")}</svg>`;
  const relation = links
    .map((l) => esc(l.why + " → " + l.label + (l.missing ? " (필요)" : " ✓")))
    .join("　·　");
  const extras = (k: string) => {
    if (k === "결과 검증")
      return groups[6]
        .map(
          (c) => `<label><input type="checkbox"> ${esc(c.name)} 확인</label> `
        )
        .join("");
    return "";
  };
  const step = (k: string) =>
    groups[4].findIndex((c) => k === "단계 상세 · " + c.name);
  return `<!doctype html><html lang="ko"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>${esc(
    title
  )}</title><style>
 *{box-sizing:border-box;print-color-adjust:exact;-webkit-print-color-adjust:exact}body{margin:auto;max-width:1000px;color:#223e38;background:#faf8f2;font:16px/1.7 sans-serif;overflow-wrap:anywhere}header{padding:30px 5%;background:#123b35;color:#ead09a;letter-spacing:2px}h1{color:#fff9e8;letter-spacing:0;margin:6px 0;font-size:26px}section{padding:16px 5%;break-inside:avoid}h2{font-size:19px;border-bottom:1px solid #ccbb96;padding-bottom:6px}p{white-space:pre-wrap}aside{display:flex;flex-wrap:wrap;gap:10px}figure{margin:0;padding:5px;width:103px;background:#101d20;border:1px solid #bd9556;border-radius:8px;text-align:center;color:#ffe3ad;font-size:12px;break-inside:avoid}figure div{background:url("${atlas}") 0 0/600% 800%;aspect-ratio:1;margin:5px 0}figcaption{font-weight:bold;color:white}section:first-of-type{background:#eae8dc}section:first-of-type figure{width:98px}
figure div.workorder{background:url("${workorder}") center/cover}figure div.field{background-image:url("${fieldArt}");background-size:400% 400%}.attached{margin:12px 0;padding:10px 15px;border-left:3px solid #b38138;background:#fff0be;break-inside:avoid}.attached b{display:inline-block;background:#204940;color:white;border-radius:8px;margin:3px;padding:3px 9px}.attached ul{margin:4px}
 </style><body><header>PLAN DECK　 /　 인프라 작업계획서<h1>${esc(
   title
 )}</h1>카드 ${items.length}장　·　작업 절차 ${
    groups[4].length
  }단계</header><section><h2>작업 구성도</h2>${diagram}<p>${relation}</p>${pieceHtml(
    pieces.filter((p) => !p.owner),
    "테이블 기물 및 공통 메모"
  )}</section>${Object.entries(sections)
    .map(
      ([k, v]) =>
        "<section><h2>" +
        (step(k) >= 0
          ? "STEP " + (step(k) + 1) + "　" + esc(groups[4][step(k)].name)
          : esc(k)) +
        "</h2>" +
        (step(k) >= 0
          ? figure(groups[4][step(k)], step(k))
          : strip(sectionGroups[k] || [])) +
        (step(k) >= 0
          ? pieceHtml(
              pieces.filter((p) => p.owner === groups[4][step(k)].id),
              groups[4][step(k)].name
            )
          : attachments(k === "덱 조합 설명" ? [] : sectionGroups[k] || [])) +
        extras(k) +
        "<p>" +
        esc(v || "—") +
        "</p></section>"
    )
    .join("")}</body></html>`;
}
export function download(
  title: string,
  sections: Record<string, string>,
  items: Item[],
  pieces: Piece[] = legacy(items)
) {
  const html = report(title, sections, items, pieces);
  const a = document.createElement("a");
  a.href = URL.createObjectURL(
    new Blob([html], { type: "text/html;charset=utf-8" })
  );
  a.download = title + ".html";
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 5000);
}
