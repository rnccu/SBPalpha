import { useEffect, useMemo, useState, type ReactNode } from "react";
import { Accordion, AccordionItem, AccordionPanel, AccordionTrigger } from "@/components/ui/accordion";
import { Badge } from "@/components/ui/badge";
import { Tabs, TabsList, TabsTab } from "@/components/ui/tabs";
import { cn } from "@/lib/utils";
import { BUS_DATA, HOLI, INFO, INFO_WK, MODE_NOTE, SOURCE_URL, type Info, type Route } from "./data";
import { compute, fmt, TOKEN, tokens, timesOf, toMins, type Computed } from "./logic";
import { TestPanel, type Override } from "./TestPanel";
import { mockLive, useLive, type LiveBus } from "./live";
import logoDark from "./assets/nccusa-logo-dark.png";
import logoLight from "./assets/nccusa-logo-light.png";

const TEST_MODE = false || new URLSearchParams(location.search).has("test");

type Mode = "weekday" | "weekend";

/* ---------- 共用小元件 ---------- */

export function Phr({ text }: { text: string }) {
  return (
    <>
      {tokens(text).map((p, i) =>
        TOKEN.test(p) ? (
          <span key={i} className="whitespace-nowrap">
            {p}
          </span>
        ) : (
          p
        ),
      )}
    </>
  );
}

export function Nw({ children }: { children: ReactNode }) {
  return <span className="whitespace-nowrap">{children}</span>;
}

/** 品牌手冊的標籤列：中文＋英文小標，下面一條細線 */
export function SectionLabel({ zh, en, aside, className }: { zh: string; en: string; aside?: ReactNode; className?: string }) {
  return (
    <div className={cn("mx-5 flex items-baseline gap-2 border-b border-rule-strong pb-2 text-[13px] leading-5", className)}>
      <h2 className="flex items-baseline gap-2 font-normal">
        <span className="font-medium">{zh}</span>
        <span lang="en" className="text-muted-foreground">{en}</span>
      </h2>
      {aside && <span className="ms-auto text-muted-foreground">{aside}</span>}
    </div>
  );
}

export function RouteNo({ no, tone }: { no: string; tone: "solid" | "reverse" | "closed" }) {
  return (
    <span
      aria-hidden="true"
      className={cn(
        "grid size-11 shrink-0 place-items-center rounded-md font-sans text-[1.375rem] font-semibold leading-none tnum",
        tone === "solid" && "bg-primary text-primary-foreground",
        tone === "reverse" && "bg-white text-nccu-blue",
        tone === "closed" && "border border-dashed border-current",
      )}
    >
      {no}
    </span>
  );
}

/* ---------- 即時班次 ---------- */

export function StatusBadge({ text, onBlue }: { text: string; onBlue: boolean }) {
  const now = text === "即將發車" || text === "發車中";
  return (
    <Badge
      size="lg"
      className={cn(
        "rounded-sm px-2 font-medium",
        now && "bg-now text-white",
        text === "營運中" && "bg-white text-nccu-blue",
        (text === "候車中" || text === "未發車") && "border-current bg-transparent text-current",
        text === "已收班" && "bg-muted text-muted-foreground",
        onBlue && !now && text !== "營運中" && "border-white/60",
      )}
    >
      {text}
    </Badge>
  );
}

type Mark = "stop" | "soon";

/** 停靠站旁的即時位置標示 */
function Here({ mark }: { mark: Mark }) {
  return (
    <Badge variant="outline" size="sm" className="self-center rounded-sm border-current bg-transparent px-1 text-current dark:bg-transparent">
      <span className="sr-only">公車</span>
      {mark === "stop" ? "停靠中" : "即將進站"}
    </Badge>
  );
}

/**
 * 把即時位置換成整條路線（去程接返程）上的標示：
 * 車停在某站 → 該站「停靠中」；車離開某站往下一站 → 後面兩站「即將進站」，直到抵達下一站才改成停靠中。
 */
function marksOf(route: Route, loop: string[], buses: LiveBus[]): (Mark | undefined)[] {
  const last = route.stops.length - 1; // 折返站在去程最後一站
  const marks: (Mark | undefined)[] = [];
  for (const b of buses) {
    const pos = b.dir === "up" ? route.stops.indexOf(b.stop)
      : b.stop === route.turn ? last
      : route.down.indexOf(b.stop) < 0 ? -1 : last + route.down.indexOf(b.stop);
    if (pos < 0) continue;
    if (b.onStop) marks[pos] = "stop";
    else for (const n of [pos + 1, pos + 2]) if (n < loop.length && marks[n] !== "stop") marks[n] = "soon";
  }
  return marks;
}

export function RouteRow({ route, c, open, now, buses }: { route: Route; c: Computed; open: boolean; now: number; buses?: LiveBus[] | null }) {
  const soon = c.state === "soon";
  const closed = c.state === "closed";

  const notYet = route.isDemand && c.isClosed && now < 450;
  const headTime = c.isClosed ? (notYet ? "尚未營運" : "末班車已過") : route.isDemand ? "機動發車" : c.bus!;
  const headIsWord = c.isClosed || route.isDemand;

  const big = c.isClosed ? "--:--" : route.isDemand ? "機動發車" : c.bus!;

  const sub = soon ? "text-primary-foreground/75" : "text-muted-foreground";

  // 停靠站列出完整路線：去程接返程（返程第一站就是折返站，不重複）
  const loop = [...route.stops, ...route.down.slice(1)];
  // 即時動態：收班時不顯示
  const mine = !c.isClosed && buses ? buses.filter((b) => b.no === route.no) : null;
  const marks = mine ? marksOf(route, loop, mine) : [];

  return (
    <AccordionItem
      value={route.id}
      className={cn(
        "border-border transition-colors duration-200",
        soon && "border-white/25 bg-primary text-primary-foreground dark:border-white/25",
        closed && "text-muted-foreground",
      )}
    >
      <AccordionTrigger
        className={cn(
          "items-center gap-3 rounded-none px-5 py-4 text-base focus-visible:ring-inset",
          "[&>[data-slot=accordion-indicator]]:translate-y-0",
        )}
      >
        <RouteNo no={route.no} tone={closed ? "closed" : soon ? "reverse" : "solid"} />
        <span className="grid min-w-0 flex-1 leading-snug">
          <span className={cn("text-sm", sub)}>{route.name}</span>
          <span className="text-lg font-bold">{route.dest}</span>
        </span>
        <span className="grid justify-items-end">
          {open ? (
            <Badge
              variant="outline"
              size="lg"
              className={cn(
                "rounded-sm border-current bg-transparent px-2 text-current dark:bg-transparent",
              )}
            >
              {c.queue}
            </Badge>
          ) : (
            <span
              className={cn(
                "whitespace-nowrap tnum",
                headIsWord ? "text-base font-medium" : "font-sans text-[1.625rem] font-semibold leading-none",
              )}
            >
              {!headIsWord && <span className="sr-only">下一班 </span>}
              {headTime}
            </span>
          )}
        </span>
      </AccordionTrigger>

      <AccordionPanel className={cn("grid gap-4 px-5 pb-5 text-base", soon ? "text-primary-foreground" : closed ? "text-muted-foreground" : "text-foreground")}>
        <div>
          <div className="flex flex-wrap items-end justify-between gap-x-4 gap-y-2">
            <span
              aria-hidden={c.isClosed || route.isDemand ? true : undefined}
              className={cn(
                "whitespace-nowrap tnum leading-none",
                route.isDemand ? "text-[2.25rem] font-bold" : "font-sans text-time font-semibold",
              )}
            >
              {big}
            </span>
            {!route.isDemand && !c.isClosed && (
              <span className="grid justify-items-end text-sm leading-6">
                <span className={sub}>後續班次</span>
                <span className="font-sans tnum font-medium">
                  {c.later.length ? c.later.join("　") : "末班已過"}
                </span>
              </span>
            )}
          </div>
        </div>

        <div>
          <div className={cn("mb-2 flex items-baseline border-b pb-1 text-[13px]", sub, soon ? "border-white/30" : "border-border")}>
            <span id={`stops-${route.id}`}>停靠站</span>
            {mine && <span className="ms-auto">即時位置</span>}
          </div>
          <ol
            role="list"
            aria-labelledby={`stops-${route.id}`}
            className="grid grid-flow-col grid-cols-2 gap-x-4 gap-y-1 text-sm leading-6"
            style={{ gridTemplateRows: `repeat(${Math.ceil(loop.length / 2)}, auto)` }}
          >
            {loop.map((s, i) => {
              const turn = i === route.stops.length - 1;
              return (
                <li key={i} className="flex items-baseline gap-2">
                  <span aria-hidden="true" className={cn("w-5 shrink-0 text-end font-sans text-xs tnum", sub)}>{i + 1}</span>
                  {/* 窄螢幕放不下時，即時標示換到站名下一行 */}
                  <span className="flex min-w-0 flex-wrap items-baseline gap-x-2">
                    <span className={cn("whitespace-nowrap", turn && "font-bold", turn && !soon && "text-brand-ink")}>{s}</span>
                    {turn && <span className="sr-only">（折返站）</span>}
                    {marks[i] && <Here mark={marks[i]!} />}
                  </span>
                </li>
              );
            })}
          </ol>
          {route.stopNote && (
            <p className={cn("mt-2 text-sm leading-6", sub)}>
              <Phr text={route.stopNote} />
            </p>
          )}
        </div>
      </AccordionPanel>
    </AccordionItem>
  );
}

/* ---------- 班次資訊 ---------- */

export function Timetable({ times, now, live }: { times: string[]; now: number; live: boolean }) {
  const next = live ? times.find((t) => toMins(t) + 3 >= now) : undefined;
  return (
    <ul role="list" className="mt-1 grid grid-cols-[repeat(auto-fill,minmax(4.25rem,1fr))] gap-1">
      {times.map((t) => {
        const past = live && toMins(t) + 3 < now;
        return (
          <li
            key={t}
            className={cn(
              "rounded-sm py-2 text-center font-sans text-[15px] tnum",
              t === next ? "bg-now font-semibold text-white" : past ? "text-muted-foreground" : "bg-muted",
            )}
          >
            {t === next && <span className="sr-only">下一班 </span>}
            {t}
            {past && <span className="sr-only">，已過</span>}
          </li>
        );
      })}
    </ul>
  );
}

function Peaks({ peaks, now, live }: { peaks: string[]; now: number; live: boolean }) {
  return (
    <ul role="list" className="mt-1 grid grid-cols-[repeat(auto-fill,minmax(8.25rem,1fr))] gap-1">
      {peaks.map((p) => {
        const [a, b] = p.split("–").map(toMins);
        const cur = live && now >= a && now <= b;
        const past = live && now > b;
        return (
          <li
            key={p}
            className={cn(
              "rounded-sm py-2 text-center font-sans text-[15px] tnum",
              cur ? "bg-now font-semibold text-white" : past ? "text-muted-foreground" : "bg-muted",
            )}
          >
            {cur && <span className="sr-only">目前尖峰 </span>}
            <span aria-hidden="true">{p}</span>
            <span className="sr-only">{p.replace("–", " 至 ")}</span>
            {past && <span className="sr-only">，已過</span>}
          </li>
        );
      })}
    </ul>
  );
}

export function Row({ k, full, children }: { k: string; full?: boolean; children: ReactNode }) {
  return (
    <div className={cn("grid gap-x-3 gap-y-2 border-t border-border py-3", full ? "grid-cols-1" : "grid-cols-[5em_minmax(0,1fr)] items-baseline")}>
      <dt className="text-[13px] font-medium text-muted-foreground">{k}</dt>
      <dd className="min-w-0">{children}</dd>
    </div>
  );
}

function InfoRow({ r, now, live }: { r: Info; now: number; live: boolean }) {
  return (
    <AccordionItem value={r.id} className="border-border">
      <AccordionTrigger level={4} className="items-center gap-3 rounded-none px-5 py-4 text-base focus-visible:ring-inset [&>[data-slot=accordion-indicator]]:translate-y-0">
        <RouteNo no={r.no} tone="solid" />
        <span className="grid min-w-0 flex-1 leading-snug">
          <span className="text-sm text-muted-foreground">{r.name}</span>
          <span className="text-lg font-bold">
            <Nw>{r.ends[0]} <span aria-hidden="true">–</span><span className="sr-only">到</span></Nw> <Nw>{r.ends[1]}</Nw>
          </span>
        </span>
        <span className="whitespace-nowrap font-sans text-sm font-medium tnum">
          <span aria-hidden="true">{r.hours[0]}–{r.hours[1]}</span>
          <span className="sr-only">{r.hours[0]} 至 {r.hours[1]}</span>
        </span>
      </AccordionTrigger>
      <AccordionPanel className="px-5 pb-5 text-base text-foreground">
        <dl>
          <Row k="服務時間">
            <Nw>{r.days}</Nw> <Nw><span aria-hidden="true">{r.hours[0]}–{r.hours[1]}</span><span className="sr-only">{r.hours[0]} 至 {r.hours[1]}</span></Nw>
          </Row>
          <Row k="行駛路線" full>
            <div className="grid gap-2">
              {r.path.map(([tag, stops]) => (
                <p key={tag} className="flex flex-wrap items-baseline gap-y-1">
                  <Badge variant="outline" className="me-2 rounded-sm border-current bg-transparent text-brand-ink dark:bg-transparent">
                    {tag}
                  </Badge>
                  {stops.map((s, i) => (
                    <span key={i} className="whitespace-nowrap">
                      {i > 0 && <span className="mx-2 text-[0.8em] text-muted-foreground" aria-hidden="true">→</span>}
                      {i > 0 && <span className="sr-only">、</span>}
                      <span className={cn(s === r.turn && "font-bold text-brand-ink")}>{s}</span>
                      {s === r.turn && <span className="sr-only">（折返站）</span>}
                    </span>
                  ))}
                </p>
              ))}
            </div>
          </Row>
          <Row k="發車時間（行政大樓）" full>
            {r.peaks ? (
              <>
                {r.freq!.map(([k, v]) => (
                  <div key={k}>
                    <Phr text={`${k}：${v}`} />
                  </div>
                ))}
                <div className="mt-2 text-sm text-muted-foreground">尖峰時段</div>
                <Peaks peaks={r.peaks} now={now} live={live} />
              </>
            ) : (
              <>
                <Timetable times={timesOf(r.timesFrom!)} now={now} live={live} />
                {r.freqNote && (
                  <div className="mt-2 grid gap-1 text-sm">
                    {r.freqNote.map((f) => (
                      <span key={f}>
                        <Phr text={f} />
                      </span>
                    ))}
                  </div>
                )}
              </>
            )}
            {live && (
              <div aria-hidden="true" className="mt-2 flex flex-wrap gap-x-4 gap-y-1 text-xs text-muted-foreground">
                <span className="inline-flex items-center gap-2">
                  <i className="inline-block size-2.5 rounded-[2px] bg-now" />
                  {r.peaks ? "目前尖峰時段" : "下一班"}
                </span>
                <span>灰字：已過</span>
              </div>
            )}
          </Row>
          <Row k="搭乘提醒">
            <strong className="block border-s-2 border-brand-ink ps-3 font-bold">不可坐過折返站。</strong>
          </Row>
          {r.note && (
            <Row k="說明">
              <Phr text={r.note} />
            </Row>
          )}
        </dl>
      </AccordionPanel>
    </AccordionItem>
  );
}

/* ---------- 乘車資訊 ---------- */

const RIDE: { k: string; key?: boolean; body: ReactNode }[] = [
  {
    k: "收費", key: true,
    body: (
      <>
        <span className="block font-sans text-[1.75rem] font-semibold leading-tight">2 元</span>
        <Phr text="教職員工憑證免費搭乘。" />
      </>
    ),
  },
  { k: "搭乘對象", body: <Phr text="本校學生、教職員工、退休人員及校友。目前暫不提供本校師生及教職員工以外之民眾搭乘。" /> },
  {
    k: "停駛",
    body: (
      <ul className="grid list-none gap-2">
        <li><Phr text="天然災害（如颱風）地方政府宣布停班時，校園接駁公車停止行駛。" /></li>
        <li><Phr text="農曆春節假期暫停服務；寒暑假另行公告。" /></li>
      </ul>
    ),
  },
  { k: "補班日", body: <Phr text="遇行政院人事行政總處補行上班日，依平常上課日班表行駛。" /> },
  { k: "無障礙", key: true, body: <Phr text="車號 KKA-0967 為無障礙公車，可由公車動態系統查詢車號。" /> },
  { k: "禮讓座位", body: <Phr text="請禮讓座位給有需要的人（如退休人員）。" /> },
  {
    k: "聯絡電話",
    body: (
      <ul className="grid list-none gap-2">
        <li><Nw>校內服務電話：</Nw><a className="whitespace-nowrap text-brand-ink underline underline-offset-4" href="tel:+886229393091,62108">29393091 分機 62108</a></li>
        <li><Nw>欣欣客運客服專線：</Nw><a className="whitespace-nowrap text-brand-ink underline underline-offset-4" href="tel:+886223699696,245">23699696 轉 245</a></li>
      </ul>
    ),
  },
  { k: "異動公告", body: <Phr text="行車路線及時刻表如有更動，將公佈於總務處網頁。" /> },
];

/* ---------- 頁面 ---------- */

function useNow(override: Override) {
  const [tick, setTick] = useState(() => new Date());
  useEffect(() => {
    const id = setInterval(() => setTick(new Date()), 15000);
    return () => clearInterval(id);
  }, []);
  const isWeekend = override.on ? override.weekend : tick.getDay() === 0 || tick.getDay() === 6;
  const now = override.on ? override.mins : tick.getHours() * 60 + tick.getMinutes();
  return { now, isWeekend };
}

export default function App() {
  const [override, setOverride] = useState<Override>({ on: false, mins: 720, weekend: false });
  const { now, isWeekend } = useNow(override);
  const [manual, setManual] = useState<Record<string, boolean>>({});
  const [infoMode, setInfoMode] = useState<Mode | null>(null);
  const [infoOpen, setInfoOpen] = useState<string[]>([]);
  const [sectOpen, setSectOpen] = useState<string[]>([]);

  const routes = isWeekend ? BUS_DATA.weekend : BUS_DATA.weekday;
  const computed = useMemo(() => routes.map((r) => ({ r, c: compute(r, isWeekend, now) })), [routes, isWeekend, now]);
  const openIds = computed.filter(({ r, c }) => !(manual[r.id] ?? c.autoCollapsed)).map(({ r }) => r.id);
  const running = computed.filter(({ c }) => !c.isClosed).map(({ r }) => r.no);

  // 有路線營運時才抓即時動態；測試模式改用模擬位置，因為真實資料對不上測試時間
  const real = useLive(running.length > 0 && !override.on);
  const buses = override.on ? mockLive(computed.filter(({ c }) => !c.isClosed).map(({ r }) => r), now) : real?.buses ?? null;

  const today: Mode = isWeekend ? "weekend" : "weekday";
  const mode = infoMode ?? today;
  const live = mode === today;

  const changeOverride = (next: Override) => {
    setOverride(next);
    setManual({}); // 換時間後讓自動收合規則重新生效
  };

  return (
    <div className="mx-auto min-h-dvh max-w-[640px] select-none pb-[env(safe-area-inset-bottom)] pt-[env(safe-area-inset-top)]">
      <header className="mx-5 mb-2 pt-5">
        <div className="flex items-baseline gap-3 pb-3">
          <h1 className="whitespace-nowrap font-serif text-[clamp(1.375rem,6.4vw,1.75rem)] font-bold leading-none text-brand-ink dark:text-foreground">
            NCCU Shuttle
          </h1>
          <p role="status" className="ms-auto whitespace-nowrap text-[clamp(13px,3.8vw,15px)] font-medium text-muted-foreground">
            {isWeekend ? "假日" : "平日"} {running.length ? `${running.join("、")} 路營運中` : "今日全線已收班"}
          </p>
        </div>
        {override.on && (
          <p className="pt-2 text-end text-sm text-muted-foreground">
            測試時間 <span className="font-sans font-semibold text-foreground tnum">{fmt(now)}</span>
          </p>
        )}
      </header>

      {TEST_MODE && <TestPanel override={override} now={now} isWeekend={isWeekend} onChange={changeOverride} />}

      <main>
        <SectionLabel zh="即時班次" en="Departures" aside="行政大樓發車" className="mb-3" />
        <Accordion
          multiple
          value={openIds}
          onValueChange={(vals) => {
            const v = vals as string[];
            setManual((m) => {
              const next = { ...m };
              for (const { r } of computed) {
                const wasOpen = openIds.includes(r.id);
                const isOpen = v.includes(r.id);
                if (wasOpen !== isOpen) next[r.id] = !isOpen;
              }
              return next;
            });
          }}
        >
          {computed.map(({ r, c }) => (
            <RouteRow key={r.id} route={r} c={c} open={openIds.includes(r.id)} now={now} buses={buses} />
          ))}
        </Accordion>

      <Accordion multiple value={sectOpen} onValueChange={(v) => setSectOpen(v as string[])} className="mt-10">
        <SectionLabel zh="班表與規定" en="Timetable & Rules" className="mb-3" />
        <AccordionItem value="info" className="border-border">
          <AccordionTrigger className="items-center rounded-none px-5 py-5 focus-visible:ring-inset [&>[data-slot=accordion-indicator]]:size-5 [&>[data-slot=accordion-indicator]]:translate-y-0">
            <span className="grid gap-1">
              <span className="font-serif text-2xl font-bold leading-tight text-brand-ink dark:text-foreground">班次資訊</span>
              <span className="text-sm font-normal text-muted-foreground">{mode === "weekend" ? HOLI : "星期一至五上課日"}</span>
            </span>
          </AccordionTrigger>
          <AccordionPanel className="select-text pb-6 text-base text-foreground">
            <div className="px-5 pb-4">
              <Tabs value={mode} onValueChange={(v) => setInfoMode(v as Mode)}>
                <TabsList className="w-full" size="lg">
                  <TabsTab value="weekday">平日</TabsTab>
                  <TabsTab value="weekend">假日</TabsTab>
                </TabsList>
              </Tabs>
            </div>
            <Accordion
              key={mode}
              multiple
              value={infoOpen}
              onValueChange={(v) => setInfoOpen(v as string[])}
              className="border-y border-border"
            >
              {(mode === "weekend" ? INFO_WK : INFO).map((r) => (
                <InfoRow key={r.id} r={r} now={now} live={live} />
              ))}
            </Accordion>
            <div className="grid gap-2 px-5 pt-4">
              {MODE_NOTE[mode] && (
                <p className="text-sm leading-6">
                  <Phr text={MODE_NOTE[mode]} />
                </p>
              )}
              <p className="text-[13px] text-muted-foreground">
                資料來源：
                <a className="text-brand-ink underline underline-offset-4" href={SOURCE_URL} target="_blank" rel="noopener">
                  總務處公告（115-1）<span className="sr-only">（另開新視窗）</span>
                </a>
              </p>
              <p className="text-[13px] text-muted-foreground">
                即時位置：
                <a className="text-brand-ink underline underline-offset-4" href="https://data.taipei/" target="_blank" rel="noopener">
                  臺北市公車動態資訊（開放資料）<span className="sr-only">（另開新視窗）</span>
                </a>
                ，約有 1 分鐘延遲，僅供參考。
              </p>
            </div>
          </AccordionPanel>
        </AccordionItem>

        <AccordionItem value="ride" className="border-border">
          <AccordionTrigger className="items-center rounded-none px-5 py-5 focus-visible:ring-inset [&>[data-slot=accordion-indicator]]:size-5 [&>[data-slot=accordion-indicator]]:translate-y-0">
            <span className="grid gap-1">
              <span className="font-serif text-2xl font-bold leading-tight text-brand-ink dark:text-foreground">乘車資訊</span>
              <span className="text-sm font-normal text-muted-foreground">收費、停駛、無障礙公車、聯絡電話</span>
            </span>
          </AccordionTrigger>
          <AccordionPanel className="select-text px-5 pb-6 text-base text-foreground">
            <dl>
              {RIDE.map((r) => (
                <Row key={r.k} k={r.k}>
                  {r.key ? <div className="border-s-2 border-brand-ink ps-3">{r.body}</div> : r.body}
                </Row>
              ))}
            </dl>
            <p className="border-t border-border pt-3 text-[13px] text-muted-foreground">資料來源：總務處事務組</p>
          </AccordionPanel>
        </AccordionItem>
      </Accordion>
      </main>

      <footer className="flex items-center gap-3 px-5 pb-10 pt-10">
        <img src={logoLight} alt="" className="h-12 w-auto dark:hidden" />
        <img src={logoDark} alt="" className="hidden h-12 w-auto dark:block" />
        <span className="grid leading-tight">
          <span className="text-[15px] font-bold">政大學生會</span>
          <span lang="en" className="font-sans text-[13px] font-medium text-muted-foreground">NCCUSA</span>
          <span className="mt-1 text-[13px] text-muted-foreground">© {new Date().getFullYear()} 政大學生會</span>
        </span>
      </footer>
    </div>
  );
}
