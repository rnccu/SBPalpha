import { StrictMode, useCallback, useEffect, useLayoutEffect, useRef, useState } from "react";
import { createRoot } from "react-dom/client";
import useEmblaCarousel from "embla-carousel-react";

import { GlassBadge, GlassCard, GlassTabs } from "@/components/liquid-glass";
import "./demo.css";

// ── 示範資料：站名取自現有班表；here 的鍵是第幾站（0 起算），位置是假資料 ──
type Dir = "up" | "dn";
type Status = "停靠中" | "將進站" | "進站中";
type Route = {
  no: string;
  dest: string;
  next: string;
  nl: string;
  up: string[];
  dn: string[];
  here: Record<Dir, Record<number, Status>>;
  noteDn?: string;
};
const R: Route[] = [
  {
    no: "1", dest: "往 好漢坡", next: "隨叫隨到", nl: "發車方式",
    up: ["行政大樓", "百年樓", "藝文中心", "好漢坡"],
    dn: ["好漢坡", "藝文中心", "百年樓", "行政大樓"],
    here: { up: { 1: "停靠中" }, dn: {} },
  },
  {
    no: "2", dest: "往 六期運動場", next: "09:20", nl: "下一班",
    up: ["行政大樓", "百年樓", "藝文中心", "好漢坡", "自強一二三舍", "山居學習中心", "自強十舍", "研創中心", "六期運動場"],
    dn: ["六期運動場", "研創中心", "好漢坡", "藝文中心", "百年樓", "行政大樓"],
    here: { up: { 2: "將進站" }, dn: { 2: "進站中" } },
    noteDn: "返程不經山居學習中心、自強十舍。",
  },
  {
    no: "3", dest: "往 山居學習中心", next: "09:30", nl: "下一班",
    up: ["行政大樓", "百年樓", "藝文中心", "好漢坡", "自強一二三舍", "山居學習中心"],
    dn: ["山居學習中心", "好漢坡", "藝文中心", "百年樓", "行政大樓"],
    here: { up: {}, dn: { 1: "停靠中" } },
  },
];
const ROUTE_TABS = R.map((r, i) => ({ value: String(i), label: `${r.no} 路` }));
const DIR_TABS = [
  { value: "up" as const, label: "去程" },
  { value: "dn" as const, label: "返程" },
];
type Mode = "fit" | "max";
const MODE_TABS = [
  { value: "fit" as const, label: "高度貼合卡片" },
  { value: "max" as const, label: "固定最高" },
];
// 停靠中、進站中＝車就在這站，用政大紅；將進站＝還沒到，用政大藍
const BADGE: Record<Status, string> = { 停靠中: "bg-[var(--red)]", 進站中: "bg-[var(--red)]", 將進站: "bg-[var(--blue)]" };

// ── 背景：三條平塗色的路線與站點，讓玻璃有東西可以折射（套件規定背景只能是純色 DOM，不能用漸層或圖片）──
function Backdrop() {
  const lines = [
    { top: 96, color: "var(--blue)" },
    { top: 232, color: "var(--red)" },
    { top: 368, color: "var(--amber)" },
  ];
  return (
    <div aria-hidden className="pointer-events-none absolute inset-0 -z-10 overflow-hidden">
      {lines.map((l, k) => (
        <div key={k} className="absolute inset-x-0 flex items-center" style={{ top: l.top, height: 24 }}>
          <span className="absolute inset-x-0 h-3" style={{ background: l.color }} />
          <div className="relative flex w-full justify-around" style={{ paddingLeft: k * 24 }}>
            {Array.from({ length: 8 }, (_, i) => (
              <span key={i} className="size-6 rounded-full border-[5px] bg-[var(--bg)]" style={{ borderColor: l.color }} />
            ))}
          </div>
        </div>
      ))}
    </div>
  );
}

function Card({ r, dir, onDir, cardRef }: { r: Route; dir: Dir; onDir: (d: Dir) => void; cardRef: (el: HTMLDivElement | null) => void }) {
  const stops = r[dir];
  const here = r.here[dir];
  return (
    <GlassCard
      aria-label={`政大 ${r.no} 路`}
      role="group"
      className="rounded-[31px] p-[19px] will-change-transform"
      style={{ transformOrigin: "50% 0" }}
    >
      <div ref={cardRef}>
        <div className="mb-3.5 flex items-center gap-3">
          {/* 卡片圓角 31 − 內距 19 = 12，路線號碼方塊與卡片同心 */}
          <div className="grid size-[46px] shrink-0 place-items-center rounded-[12px] bg-[var(--blue)] text-2xl font-bold text-white">{r.no}</div>
          <div className="min-w-0">
            <b className="block text-[17px]">政大 {r.no} 路</b>
            <span className="text-[13px] opacity-70">{r.dest}</span>
          </div>
          <div className="ms-auto text-right">
            <em className="block text-xs not-italic opacity-70">{r.nl}</em>
            <strong className="text-xl tabular-nums text-[var(--ink)]">{r.next}</strong>
          </div>
        </div>

        {/* 每張卡片各自的去程／返程（玻璃鏡片會滑過去） */}
        <GlassTabs aria-label={`政大 ${r.no} 路方向`} size="lg" value={dir} onValueChange={onDir} options={DIR_TABS} className="w-full *:flex-1" />

        <p className="mt-2.5 mb-0.5 text-[13px] opacity-70">
          {stops[0]} → {stops[stops.length - 1]}・{stops.length} 站
        </p>
        <div className="panel" key={dir}>
          <ol className="m-0 list-none p-0">
            {stops.map((s, k) => (
              <li key={s} className="flex min-h-10 items-center gap-2.5 border-b border-[var(--line)] text-base last:border-b-0">
                <i className="w-4 text-xs not-italic tabular-nums opacity-60">{k + 1}</i>
                <span className="flex-1 whitespace-nowrap">{s}</span>
                {here[k] && (
                  <GlassBadge className={`w-[76px] text-white ${BADGE[here[k]]}`} dotColor="rgb(255 255 255 / .6)">
                    {here[k]}
                  </GlassBadge>
                )}
              </li>
            ))}
          </ol>
          {dir === "dn" && r.noteDn && <p className="mt-2 mb-0 text-[13px] opacity-70">{r.noteDn}</p>}
        </div>
      </div>
    </GlassCard>
  );
}

function App() {
  const [emblaRef, api] = useEmblaCarousel({ align: "center", containScroll: false, startIndex: 1 });
  const [route, setRoute] = useState(1);
  const [dirs, setDirs] = useState<Dir[]>(() => R.map(() => "up"));
  const [mode, setMode] = useState<Mode>("fit");

  const viewport = useRef<HTMLDivElement>(null);
  const inner = useRef<(HTMLDivElement | null)[]>([]);
  const slides = useRef<(HTMLDivElement | null)[]>([]);
  const H = useRef<number[]>([0, 0, 0]);
  const pos = useRef(1);
  const modeRef = useRef<Mode>(mode);
  modeRef.current = mode;

  // 卡片自然高度＝內容高度＋上下內距 19×2
  const measure = () => inner.current.forEach((e, i) => e && (H.current[i] = e.offsetHeight + 38));

  // 外框高度：貼合模式時在相鄰兩張卡片的高度之間依滑動位置線性插值；固定模式取最高
  const fit = useCallback((p: number) => {
    const q = Math.min(2, Math.max(0, p));
    const h = H.current;
    const max = Math.max(...h);
    const height = modeRef.current === "max" ? max : h.reduce((s, hi, i) => s + (1 - Math.min(1, Math.abs(q - i))) * hi, 0);
    if (viewport.current) viewport.current.style.height = `${height}px`;
    slides.current.forEach((s, i) => {
      const card = s?.firstElementChild as HTMLElement | null;
      if (!s || !card) return;
      card.style.minHeight = modeRef.current === "max" ? `${max}px` : "";
      // 比外框高的卡片（滑走中的長卡片）在外框底部切齊；放得下的卡片多留 60px 給玻璃的陰影。
      // 兩者之間連續過渡，卡片剛好等高時不會突然冒出或吃掉陰影。
      const d = (modeRef.current === "max" ? max : h[i]) - height;
      const bottom = d <= 0 ? -60 : d - 60 * Math.max(0, 1 - d / 20);
      s.style.clipPath = `inset(-60px -60px ${bottom}px -60px)`;
    });
  }, []);

  const animate = () => {
    const v = viewport.current;
    if (!v) return;
    v.classList.add("anim");
    window.setTimeout(() => v.classList.remove("anim"), 350);
  };

  // 滑動中：卡片透明度、縮放與外框高度逐格更新（直接寫 DOM，不經過 React 重繪）
  const onScroll = useCallback(() => {
    if (!api) return;
    const s = api.scrollSnapList();
    const p = (api.scrollProgress() - s[0]) / (Math.abs(s[1] - s[0]) || 1);
    pos.current = p;
    slides.current.forEach((el, i) => {
      const card = el?.firstElementChild as HTMLElement | null;
      if (!card) return;
      const t = Math.min(1, Math.abs(p - i));
      card.style.opacity = String(1 - 0.45 * t);
      card.style.transform = `scale(${1 - 0.03 * t})`;
    });
    fit(p);
  }, [api, fit]);

  useEffect(() => {
    if (!api) return;
    const onSelect = () => setRoute(api.selectedScrollSnap());
    api.on("select", onSelect).on("scroll", onScroll).on("reInit", onScroll);
    onSelect();
    onScroll();
    return () => {
      api.off("select", onSelect).off("scroll", onScroll).off("reInit", onScroll);
    };
  }, [api, onScroll]);

  // 內容高度改變（切去程／返程、字型載入、視窗寬度）時重新量
  useLayoutEffect(() => {
    const ro = new ResizeObserver(() => {
      measure();
      fit(pos.current);
    });
    inner.current.forEach((e) => e && ro.observe(e));
    return () => ro.disconnect();
  }, [fit]);

  useLayoutEffect(() => {
    measure();
    fit(pos.current);
  }, [mode, fit]);

  // 左右鍵換路線；焦點在分段控制上時交給它自己處理（它用左右鍵換選項）
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.target as HTMLElement).closest?.('[role="radiogroup"], input, textarea')) return;
      if (e.key === "ArrowLeft") api?.scrollPrev();
      if (e.key === "ArrowRight") api?.scrollNext();
    };
    addEventListener("keydown", onKey);
    return () => removeEventListener("keydown", onKey);
  }, [api]);

  return (
    <main className="relative isolate min-h-dvh pb-[max(env(safe-area-inset-bottom),24px)] pt-[max(env(safe-area-inset-top),16px)] text-neutral-900 dark:text-white">
      <header className="px-5 pt-2 pb-3.5">
        <h1 className="m-0 text-[22px] font-bold text-[var(--ink)]">恩嘻嘻優校車在哪裡</h1>
        <p className="mt-1 mb-0 text-[13px] text-[var(--muted)]">左右滑動切換路線（Liquid Glass × Embla）</p>
      </header>

      <div className="flex items-center justify-between gap-3 px-5 pb-3">
        <span className="text-[13px] text-[var(--muted)]">外框高度</span>
        <GlassTabs
          aria-label="外框高度"
          size="md"
          value={mode}
          onValueChange={(m) => {
            animate();
            setMode(m);
          }}
          options={MODE_TABS}
        />
      </div>

      <div className="px-5 pb-3.5">
        <GlassTabs aria-label="路線" size="lg" value={String(route)} onValueChange={(v) => api?.scrollTo(Number(v))} options={ROUTE_TABS} className="w-full *:flex-1" />
      </div>

      <div className="relative">
        <Backdrop />
        {/* 只裁切左右：上下不裁，玻璃卡片的陰影才不會被切掉 */}
        <div ref={(el) => { viewport.current = el; emblaRef(el); }} className="viewport overflow-x-clip overscroll-x-contain">
          <div className="flex touch-pan-y items-start select-none [backface-visibility:hidden]">
            {R.map((r, i) => (
              <div
                key={r.no}
                ref={(el) => { slides.current[i] = el; }}
                className="min-w-0 flex-[0_0_88%] pl-3 first:pl-5 last:mr-3"
              >
                <Card
                  r={r}
                  dir={dirs[i]}
                  cardRef={(el) => { inner.current[i] = el; }}
                  onDir={(d) => {
                    animate();
                    setDirs((prev) => prev.map((x, k) => (k === i ? d : x)));
                  }}
                />
              </div>
            ))}
          </div>
        </div>
      </div>

      <div className="mt-2 flex justify-center">
        {R.map((r, i) => (
          <button
            key={r.no}
            type="button"
            aria-label={`第 ${r.no} 路`}
            aria-current={i === route ? "true" : undefined}
            onClick={() => api?.scrollTo(i)}
            className="grid size-11 cursor-pointer place-items-center border-0 bg-transparent p-0"
          >
            <span className={`h-2 rounded-full transition-[width,background-color] duration-300 ${i === route ? "w-6 bg-[var(--blue)]" : "w-2 bg-black/15 dark:bg-white/20"}`} />
          </button>
        ))}
      </div>

      <p className="mx-5 mt-3 text-center text-xs text-[var(--muted)]">
        示範資料：站名取自現有班表，位置標示為假資料。玻璃元件來自 Liquid Glass UI（MIT）。
      </p>
    </main>
  );
}

createRoot(document.getElementById("root")!).render(
  <StrictMode>
    <App />
  </StrictMode>,
);
