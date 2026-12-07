// 即時動態：臺北市公車動態資訊開放資料（Data.Taipei）
// 只用車輛位置（GetBusData）與停靠站（GetBusEvent）。
// 開放資料沒有政大校車的預估到站時間；車上人數與擁擠度數值不會變動、車輛規格與總務處公告不符，所以都不使用。
import { useEffect, useState } from "react";

const BASE = "https://tcgbusfs.blob.core.windows.net/blobbus/";
const POLL_MS = 20_000;
const GPS_MAX_AGE = 3 * 60_000; // 車機超過 3 分鐘沒回報就當作離線
const STOP_MAX_AGE = 5 * 60_000; // 停靠站紀錄超過 5 分鐘就不顯示位置

type Dir = "up" | "down";
export type LiveBus = { no: string; dir: Dir; stop: string; onStop: boolean };
export type Live = { buses: LiveBus[]; mock: boolean } | null;

// 用車子所在的站牌判斷路線與方向，不用車牌（同一輛車一天內會換路線）。
// 站牌 ID（取自 nccu.5284.com.tw）→ 正式版的站名。每條路線、每個方向的 ID 都不同。
// 3 路下山在動態系統裡多了「行政大樓（風雩樓）」「達賢圖書館」兩站，依正式版路線一律視為抵達行政大樓。
const S = (no: string, dir: Dir, list: [number, string][]) =>
  list.map(([id, name]) => [id, { no, dir, name }] as const);
const STOP = new Map<number, { no: string; dir: Dir; name: string }>([
  ...S("1", "up", [[127374, "行政大樓"], [129747, "百年樓"], [129748, "藝文中心"], [127375, "好漢坡"]]),
  ...S("1", "down", [[127373, "好漢坡"], [181244, "藝文中心"], [181245, "百年樓"], [181246, "行政大樓"]]),
  ...S("2", "up", [[129749, "行政大樓"], [129750, "百年樓"], [127378, "藝文中心"], [127376, "好漢坡"], [215373, "自強一二三舍"], [181248, "山居學習中心"], [205983, "自強十舍"], [205507, "研創中心"], [205506, "六期運動場"]]),
  ...S("2", "down", [[205508, "研創中心"], [181249, "好漢坡"], [181250, "藝文中心"], [181251, "百年樓"], [181252, "行政大樓"]]),
  ...S("3", "up", [[127380, "行政大樓"], [129751, "百年樓"], [205512, "藝文中心"], [127381, "好漢坡"], [215374, "自強一二三舍"], [194576, "山居學習中心"]]),
  ...S("3", "down", [[181259, "好漢坡"], [205513, "藝文中心"], [181261, "百年樓"], [204875, "行政大樓"], [205534, "行政大樓"], [205535, "行政大樓"]]),
]);

type BusData = { BusID: string; DutyStatus: string; BusStatus: string; DataTime: string };
type BusEvent = { BusID: string; StopID: string; CarOnStop: string; DataTime: string };

// 資料時間是臺北時間，不依使用者手機的時區
const age = (t: string) => Date.now() - new Date(t.replace(" ", "T") + "+08:00").getTime();

async function load<T>(name: string): Promise<T[]> {
  const res = await fetch(`${BASE}${name}.gz`, { cache: "no-store" });
  if (!res.ok || !res.body) throw new Error(`${name} ${res.status}`);
  // 伺服器回傳原始 gzip 檔，要在瀏覽器解壓
  const text = await new Response(res.body.pipeThrough(new DecompressionStream("gzip"))).text();
  return JSON.parse(text.replace(/^﻿/, "")).BusInfo ?? [];
}

export async function fetchLive(): Promise<LiveBus[]> {
  const [gps, events] = await Promise.all([load<BusData>("GetBusData"), load<BusEvent>("GetBusEvent")]);
  const eventOf = new Map(events.map((e) => [e.BusID, e]));
  const out: LiveBus[] = [];
  for (const g of gps) {
    if (g.DutyStatus === "2" || g.BusStatus === "99") continue; // 已收班、非營運
    if (!(age(g.DataTime) < GPS_MAX_AGE)) continue;
    const e = eventOf.get(g.BusID);
    if (!e || !(age(e.DataTime) < STOP_MAX_AGE)) continue;
    const st = STOP.get(Number(e.StopID));
    if (!st) continue; // 不在政大校車站點（例如跑其他路線）
    out.push({ no: st.no, dir: st.dir, stop: st.name, onStop: e.CarOnStop === "1" });
  }
  return out;
}

/** 測試模式用的模擬位置：每條營運中的路線各放一輛上山、一輛下山的車，隨測試時間移動 */
export function mockLive(routes: { no: string; stops: string[]; down: string[] }[], now: number): LiveBus[] {
  return routes.flatMap((r, i) => [
    { no: r.no, dir: "up" as const, stop: r.stops[(now + i) % r.stops.length], onStop: now % 2 === 0 },
    { no: r.no, dir: "down" as const, stop: r.down[(now + i + 2) % r.down.length], onStop: now % 3 === 0 },
  ]);
}

/** 營運時間內、頁面在前景時每 20 秒更新；抓不到或瀏覽器不支援時回傳 null，頁面照原本的班表顯示 */
export function useLive(enabled: boolean): Live {
  const [live, setLive] = useState<Live>(null);
  useEffect(() => {
    if (!enabled || typeof DecompressionStream === "undefined") {
      setLive(null);
      return;
    }
    let alive = true;
    let timer: ReturnType<typeof setTimeout> | undefined;
    const tick = async () => {
      clearTimeout(timer);
      if (document.visibilityState !== "visible") return; // 背景時不抓，回到前景再抓
      try {
        const buses = await fetchLive();
        if (alive) setLive({ buses, mock: false });
      } catch {
        if (alive) setLive(null);
      }
      if (alive) timer = setTimeout(tick, POLL_MS);
    };
    const onVisible = () => document.visibilityState === "visible" && tick();
    document.addEventListener("visibilitychange", onVisible);
    tick();
    return () => {
      alive = false;
      clearTimeout(timer);
      document.removeEventListener("visibilitychange", onVisible);
    };
  }, [enabled]);
  return live;
}
