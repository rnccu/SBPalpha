import { StrictMode, useCallback, useEffect, useLayoutEffect, useRef, useState, type ReactNode } from "react";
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

// 純 CSS 版的方向切換與標籤：外觀與玻璃版相近，但不佔 WebGL 與背景重畫。
// 滑動中、以及不是目前路線的卡片都用這一版，停穩後目前這張才換成玻璃版。
function PlainDirTabs({ label, value, onChange }: { label: string; value: Dir; onChange: (d: Dir) => void }) {
  return (
    <div
      role="radiogroup"
      aria-label={label}
      className="flex w-full items-center gap-1 rounded-full bg-black/[0.05] p-1 dark:bg-white/[0.08]"
      onKeyDown={(e) => {
        if (e.key === "ArrowLeft" || e.key === "ArrowRight") {
          e.preventDefault();
          onChange(e.key === "ArrowLeft" ? "up" : "dn");
        }
      }}
    >
      {DIR_TABS.map((o) => (
        <button
          key={o.value}
          type="button"
          role="radio"
          aria-checked={o.value === value}
          tabIndex={o.value === value ? 0 : -1}
          onClick={() => onChange(o.value)}
          className={`h-10 flex-1 cursor-pointer rounded-full text-sm font-semibold select-none focus-visible:ring-2 focus-visible:ring-[#3291FF] focus-visible:outline-none ${
            o.value === value ? "bg-white text-neutral-900 dark:bg-neutral-700 dark:text-white" : "text-neutral-500 dark:text-neutral-400"
          }`}
        >
          {o.label}
        </button>
      ))}
    </div>
  );
}

function PlainBadge({ status }: { status: Status }) {
  return (
    <span className={`inline-flex h-5 w-[76px] shrink-0 items-center justify-center rounded-full text-[11px] font-semibold text-white ${BADGE[status]}`}>{status}</span>
  );
}

// 玻璃版與純 CSS 版的交叉淡入（draws：玻璃版是否要等引擎畫出第一幀）：純 CSS 版一直在底下。玻璃版掛上後要等引擎畫出第一幀
// （元件會在自己身上標 data-glass-ready）才淡入，同時純 CSS 版淡出，所以不會看到突然冒出來。
// 玻璃版移除時（開始滑動）純 CSS 版立刻回到 100%，不做過渡，避免兩邊都半透明的空窗。
function Crossfade({ rich, plain, glass, className = "", draws = true }: { rich: boolean; plain: ReactNode; glass: ReactNode; className?: string; draws?: boolean }) {
  const box = useRef<HTMLDivElement>(null);
  const [ready, setReady] = useState(false);
  useLayoutEffect(() => {
    const el = box.current;
    if (!rich || !el) {
      setReady(false);
      return;
    }
    // 分段控制靜止時就是 CSS 外觀（玻璃鏡片只在選項移動時才出現），掛上去下一幀就可以換；
    // 標籤要等引擎畫出第一幀（data-glass-ready）。
    if (!draws) {
      const id = requestAnimationFrame(() => setReady(true));
      return () => cancelAnimationFrame(id);
    }
    const check = () => setReady(!!el.querySelector("[data-glass-ready]"));
    check();
    const mo = new MutationObserver(check);
    mo.observe(el, { attributes: true, attributeFilter: ["data-glass-ready"], subtree: true, childList: true });
    return () => mo.disconnect();
  }, [rich, draws]);
  const on = rich && ready;
  return (
    <div ref={box} className={`grid ${className}`}>
      <div
        className="[grid-area:1/1]"
        inert={on}
        style={{ opacity: on ? 0 : 1, transition: on ? "opacity 0.25s ease-out" : "none" }}
      >
        {plain}
      </div>
      {rich && (
        <div className="[grid-area:1/1]" inert={!on} style={{ opacity: on ? 1 : 0, transition: "opacity 0.25s ease-out" }}>
          {glass}
        </div>
      )}
    </div>
  );
}

function Card({
  r, dir, onDir, cardRef, rich,
}: {
  r: Route; dir: Dir; onDir: (d: Dir) => void; cardRef: (el: HTMLDivElement | null) => void; rich: boolean;
}) {
  const stops = r[dir];
  const here = r.here[dir];
  return (
    // 有色玻璃：只用卡片自己的底色，不讀背後的畫面，所以滑動時不會每幀重畫背景
    <GlassCard
      material="tinted"
      aria-label={`政大 ${r.no} 路`}
      role="group"
      className="rounded-[31px] border border-black/5 bg-white p-[19px] text-neutral-900 will-change-transform dark:border-white/15 dark:bg-[#0d1930] dark:text-white"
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
        <Crossfade
          rich={rich}
          draws={false}
          plain={<PlainDirTabs label={`政大 ${r.no} 路方向`} value={dir} onChange={onDir} />}
          glass={<GlassTabs aria-label={`政大 ${r.no} 路方向`} size="lg" value={dir} onValueChange={onDir} options={DIR_TABS} className="w-full *:flex-1" />}
        />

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
                  <Crossfade
                    rich={rich}
                    className="shrink-0"
                    plain={<PlainBadge status={here[k]} />}
                    glass={
                      <GlassBadge className={`w-[76px] text-white ${BADGE[here[k]]}`} dotColor="rgb(255 255 255 / .6)">
                        {here[k]}
                      </GlassBadge>
                    }
                  />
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
  const [moving, setMoving] = useState(false);

  const viewport = useRef<HTMLDivElement>(null);
  const inner = useRef<(HTMLDivElement | null)[]>([]);
  const slides = useRef<(HTMLDivElement | null)[]>([]);
  const H = useRef<number[]>([0, 0, 0]);
  const pos = useRef(1);
  const modeRef = useRef<Mode>(mode);
  modeRef.current = mode;

  // 卡片自然高度＝內容高度＋上下（內距 19＋邊框 1）×2
  const measure = () => inner.current.forEach((e, i) => e && (H.current[i] = e.offsetHeight + 40));

  // 外框高度：貼合模式時在相鄰兩張卡片的高度之間依滑動位置線性插值；固定模式取最高。
  // 每一項都先和上次寫入的值比對，沒有變就不寫：停下來的那幾幀不再觸發版面重算，玻璃也不必重量位置。
  const last = useRef({ h: -1, min: "", clip: ["", "", ""], op: ["", "", ""], tf: ["", "", ""] });
  const fit = useCallback((p: number) => {
    const q = Math.min(2, Math.max(0, p));
    const h = H.current;
    const max = Math.max(...h);
    const m = modeRef.current;
    const height = m === "max" ? max : h.reduce((sum, hi, i) => sum + (1 - Math.min(1, Math.abs(q - i))) * hi, 0);
    const L = last.current;
    if (viewport.current && Math.abs(height - L.h) >= 0.25) {
      L.h = height;
      viewport.current.style.height = `${height.toFixed(1)}px`;
    }
    const min = m === "max" ? `${max}px` : "";
    slides.current.forEach((s, i) => {
      const card = s?.firstElementChild as HTMLElement | null;
      if (!s || !card) return;
      if (L.min !== min) card.style.minHeight = min;
      // 比外框高的卡片（滑走中的長卡片）在外框底部切齊；放得下的卡片多留 60px 給玻璃的陰影。
      // 兩者之間連續過渡，卡片剛好等高時不會突然冒出或吃掉陰影。
      const d = (m === "max" ? max : h[i]) - height;
      const bottom = d <= 0 ? -60 : d - 60 * Math.max(0, 1 - d / 20);
      const clip = `inset(-60px -60px ${bottom.toFixed(1)}px -60px)`;
      if (L.clip[i] !== clip) {
        L.clip[i] = clip;
        s.style.clipPath = clip;
      }
    });
    L.min = min;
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
      const op = (Math.round((1 - 0.45 * t) * 200) / 200).toString();
      const tf = `scale(${(Math.round((1 - 0.03 * t) * 1000) / 1000).toString()})`;
      if (last.current.op[i] !== op) {
        last.current.op[i] = op;
        card.style.opacity = op;
      }
      if (last.current.tf[i] !== tf) {
        last.current.tf[i] = tf;
        card.style.transform = tf;
      }
    });
    fit(p);
  }, [api, fit]);

  useEffect(() => {
    if (!api) return;
    const onSelect = () => setRoute(api.selectedScrollSnap());
    // 開始動就切成純 CSS 版；停穩（settle）後目前這張才換回玻璃版
    const onMove = () => setMoving(true);
    const onSettle = () => setMoving(false);
    api.on("select", onSelect).on("scroll", onScroll).on("reInit", onScroll).on("scroll", onMove).on("settle", onSettle);
    onSelect();
    onScroll();
    return () => {
      api.off("select", onSelect).off("scroll", onScroll).off("reInit", onScroll).off("scroll", onMove).off("settle", onSettle);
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
                  rich={!moving && i === route}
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
