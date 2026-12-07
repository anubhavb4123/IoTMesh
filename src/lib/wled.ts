// ═════════════════════════════════════════════════════════════════
// IoTMesh - ESP32 WLED Pixel LED Controller Service
// Target default address: http://192.168.29.40/
// ═════════════════════════════════════════════════════════════════

export const DEFAULT_WLED_IP = "http://192.168.29.40";
const STORAGE_KEY = "iotmesh_wled_endpoint";

export interface WledSegment {
  id: number;
  start: number;
  stop: number;
  len: number;
  on: boolean;
  bri: number;
  cct?: number;
  col: WledColor[];
  fx: number;
  sx: number; // speed 0-255
  ix: number; // intensity 0-255
  pal: number;
  sel?: boolean;
  rev?: boolean;
  mi?: boolean;
}

export interface WledState {
  on: boolean;
  bri: number; // 0-255
  transition?: number;
  ps: number; // active preset (-1 if none)
  pl: number; // active playlist
  nl?: {
    on: boolean;
    dur: number;
    mode: number;
    tbri: number;
    rem?: number;
  };
  udpn?: {
    send: boolean;
    recv: boolean;
  };
  lor?: number;
  mainseg?: number;
  seg: WledSegment[];
}

export interface WledInfo {
  ver: string;
  vid: number;
  leds: {
    count: number;
    pwr: number; // current draw in mA
    fps: number;
    maxpwr: number;
    maxseg: number;
  };
  name: string;
  udpport: number;
  live: boolean;
  lip: string;
  ws: number;
  fxcount: number;
  palcount: number;
  wifi?: {
    bssid?: string;
    rssi: number;
    signal: number;
    channel?: number;
  };
  fs?: {
    u: number;
    t: number;
    pmt: number;
  };
  ndc?: number;
  arch: string;
  core: string;
  freeheap: number;
  uptime: number;
  time?: string;
  opt?: number;
  brand: string;
  product: string;
  mac: string;
  ip: string;
}

export interface WledFullData {
  state: WledState;
  info: WledInfo;
  effects: string[];
  palettes: string[];
}

export type WledColor = [number, number, number, number?];

export interface WledSegmentUpdate {
  id: number;
  on?: boolean;
  col?: WledColor[];
  fx?: number;
  sx?: number;
  ix?: number;
  pal?: number;
}

export interface WledTimerSlot {
  en: number; // 1 = enabled, 0 = disabled
  hour: number; // 0-23 (or 255 = Sunrise, 254 = Sunset)
  min: number; // 0-59 (or -120..120 offset for Sunrise/Sunset)
  macro: number; // Preset ID (1..250)
  dow: number; // Bitmask: Mon=1, Tue=2, Wed=4, Thu=8, Fri=16, Sat=32, Sun=64 (127 = everyday)
  start?: { mon: number; day: number };
  end?: { mon: number; day: number };
}

export interface WledNtpConfig {
  en: boolean;
  host?: string;
  tz: number; // 14 = IST (India), 0 = GMT/UTC
  offset: number; // UTC offset in seconds
  ampm?: boolean;
  ln?: number;
  lt?: number;
}

export interface WledConfig {
  if?: {
    ntp?: WledNtpConfig;
  };
  timers?: {
    cntdwn?: { goal: number[]; macro: number };
    ins?: WledTimerSlot[];
  };
  light?: {
    nl?: {
      mode: number;
      dur: number;
      tbri: number;
      macro?: number;
    };
  };
}

export interface WledConfigUpdate {
  if?: {
    ntp?: Partial<WledNtpConfig>;
  };
  timers?: {
    ins: WledTimerSlot[];
  };
}

export interface WledUpdate {
  on?: boolean;
  bri?: number;
  time?: number;
  seg?: WledSegmentUpdate[];
  ps?: number;
  psave?: number;
  pdel?: number;
  n?: string;
  o?: boolean;
  nl?: { on: boolean; dur?: number; mode?: number; tbri?: number };
}

export interface WledPreset {
  id: number;
  name: string;
  on?: boolean;
  bri?: number;
}

export const WLED_PRESET_TURN_ON = 249;
export const WLED_PRESET_TURN_OFF = 250;
export const WLED_MAX_TIMER_SLOTS = 64;

// Curated color swatches
export const COLOR_SWATCHES = [
  { name: "Warm White", hex: "#FFA756", rgb: [255, 167, 86] as [number, number, number] },
  { name: "Neutral White", hex: "#FFF2DD", rgb: [255, 242, 221] as [number, number, number] },
  { name: "Cool Daylight", hex: "#EAF2FF", rgb: [234, 242, 255] as [number, number, number] },
  { name: "Crimson Red", hex: "#FF1744", rgb: [255, 23, 68] as [number, number, number] },
  { name: "Flame Orange", hex: "#FF6D00", rgb: [255, 109, 0] as [number, number, number] },
  { name: "Cyber Amber", hex: "#FFD600", rgb: [255, 214, 0] as [number, number, number] },
  { name: "Emerald Green", hex: "#00E676", rgb: [0, 230, 118] as [number, number, number] },
  { name: "Electric Cyan", hex: "#00E5FF", rgb: [0, 229, 255] as [number, number, number] },
  { name: "Deep Cobalt", hex: "#2979FF", rgb: [41, 121, 255] as [number, number, number] },
  { name: "Neon Purple", hex: "#D500F9", rgb: [213, 0, 249] as [number, number, number] },
  { name: "Hot Pink", hex: "#FF4081", rgb: [255, 64, 129] as [number, number, number] },
  { name: "Candlelight", hex: "#FF9329", rgb: [255, 147, 41] as [number, number, number] },
];

export function sanitizeWledUrl(input: string): string {
  const value = input.trim();
  try {
    const url = new URL(value.includes("://") ? value : `http://${value}`);
    if (
      ["http:", "https:"].includes(url.protocol) &&
      !url.username && !url.password && !url.search && !url.hash
    ) {
      return url.href.replace(/\/+$/, "");
    }
  } catch {
    // Invalid URL.
  }
  throw new Error("Enter a WLED IP address, hostname, or HTTP(S) URL.");
}

export function getWledEndpoint(): string {
  try {
    return sanitizeWledUrl(localStorage.getItem(STORAGE_KEY) || DEFAULT_WLED_IP);
  } catch {
    return DEFAULT_WLED_IP;
  }
}

export function setWledEndpoint(url: string): string {
  const clean = sanitizeWledUrl(url);
  if (typeof window !== "undefined") {
    localStorage.setItem(STORAGE_KEY, clean);
  }
  return clean;
}

export function resetWledEndpoint(): string {
  if (typeof window !== "undefined") {
    localStorage.removeItem(STORAGE_KEY);
  }
  return DEFAULT_WLED_IP;
}

// Convert Hex to RGB
export function hexToRgb(hex: string): [number, number, number] {
  let c = hex.replace("#", "");
  if (c.length === 3) {
    c = c.split("").map((ch) => ch + ch).join("");
  }
  const num = parseInt(c, 16);
  if (isNaN(num)) return [255, 255, 255];
  return [(num >> 16) & 255, (num >> 8) & 255, num & 255];
}

// Convert RGB to Hex
export function rgbToHex(r: number, g: number, b: number): string {
  const clamp = (v: number) => Math.max(0, Math.min(255, Math.round(v)));
  const toHex = (n: number) => clamp(n).toString(16).padStart(2, "0");
  return `#${toHex(r)}${toHex(g)}${toHex(b)}`;
}

function isWledState(value: unknown): value is WledState {
  if (!value || typeof value !== "object") return false;
  const state = value as Partial<WledState>;
  return typeof state.on === "boolean" && typeof state.bri === "number" && Array.isArray(state.seg);
}

export function getMainSegment(state: WledState | undefined) {
  return state?.seg.find((segment) => segment.id === state.mainseg) ?? state?.seg[0];
}

// JS Date.getDay(): 0=Sun, 1=Mon, ..., 6=Sat
// WLED dow bitmask: Mon=1, Tue=2, Wed=4, Thu=8, Fri=16, Sat=32, Sun=64
const JS_DAY_TO_WLED_BIT = [64, 1, 2, 4, 8, 16, 32] as const;

export function daysToWledDow(jsDays: number[]): number {
  let mask = 0;
  for (const day of jsDays) {
    const bit = JS_DAY_TO_WLED_BIT[day];
    if (bit) mask |= bit;
  }
  return mask;
}

export function wledDowToDays(dow: number): number[] {
  const days: number[] = [];
  for (let jsDay = 0; jsDay < 7; jsDay++) {
    if ((dow & JS_DAY_TO_WLED_BIT[jsDay]) !== 0) {
      days.push(jsDay);
    }
  }
  return days;
}

export function formatWledDowSummary(dow: number): string {
  const mask = dow & 127;
  if (mask === 127) return "Daily";
  if (mask === 31) return "Mon – Fri";
  if (mask === 96) return "Sat & Sun";
  if (mask === 0) return "No days";
  const ordered: [number, string][] = [
    [1, "Mon"],
    [2, "Tue"],
    [4, "Wed"],
    [8, "Thu"],
    [16, "Fri"],
    [32, "Sat"],
    [64, "Sun"],
  ];
  return ordered
    .filter(([bit]) => (mask & bit) !== 0)
    .map(([, label]) => label)
    .join(", ");
}

export function formatWledTime12H(hour: number, min: number): string {
  if (hour === 255) {
    if (min === 0) return "Sunrise";
    return min > 0 ? `Sunrise +${min}m` : `Sunrise ${min}m`;
  }
  if (hour === 254) {
    if (min === 0) return "Sunset";
    return min > 0 ? `Sunset +${min}m` : `Sunset ${min}m`;
  }
  const normalizedHour = ((hour % 24) + 24) % 24;
  const ampm = normalizedHour >= 12 ? "PM" : "AM";
  const h12 = normalizedHour % 12 === 0 ? 12 : normalizedHour % 12;
  return `${String(h12).padStart(2, "0")}:${String(Math.max(0, Math.min(59, min))).padStart(2, "0")} ${ampm}`;
}

export function formatCountdownSeconds(totalSeconds: number): string {
  const sec = Math.max(0, Math.floor(totalSeconds));
  const h = Math.floor(sec / 3600);
  const m = Math.floor((sec % 3600) / 60);
  const s = sec % 60;
  if (h > 0) return `${h}h ${m}m ${s}s`;
  if (m > 0) return `${m}m ${s}s`;
  return `${s}s`;
}

export function getRemainingTimerSeconds(
  nl: WledState["nl"] | undefined,
  dataUpdatedAt?: number,
  nowMs: number = Date.now(),
): number {
  if (!nl?.on) return 0;
  const elapsedSec = dataUpdatedAt ? Math.max(0, Math.floor((nowMs - dataUpdatedAt) / 1000)) : 0;
  // WLED can briefly report negative nl.rem immediately after POST before the next loop() tick.
  const baseRem = typeof nl.rem === "number" && nl.rem >= 0 ? nl.rem : Math.max(1, nl.dur || 1) * 60;
  return Math.max(0, baseRem - elapsedSec);
}

export function parseWledDeviceTimeMs(timeStr?: string): number | null {
  if (!timeStr) return null;
  const match = timeStr.trim().match(/^(\d{4})-(\d{1,2})-(\d{1,2}),\s*(\d{1,2}):(\d{1,2}):(\d{1,2})$/);
  if (!match) return null;
  const [, y, m, d, hh, mm, ss] = match;
  return new Date(Number(y), Number(m) - 1, Number(d), Number(hh), Number(mm), Number(ss)).getTime();
}

export function getDesiredNtpConfig(): WledNtpConfig {
  const tzName = typeof Intl !== "undefined" ? Intl.DateTimeFormat().resolvedOptions().timeZone : "";
  const isIndia = tzName === "Asia/Kolkata" || tzName === "Asia/Calcutta";
  if (isIndia) {
    return {
      en: true,
      host: "0.wled.pool.ntp.org",
      tz: 14, // WLED built-in IST (India)
      offset: 0,
      ampm: false,
    };
  }
  return {
    en: true,
    host: "0.wled.pool.ntp.org",
    tz: 0,
    offset: -new Date().getTimezoneOffset() * 60,
    ampm: false,
  };
}

export function isClockOutOfSync(info?: WledInfo, ntp?: WledNtpConfig): boolean {
  if (!info) return false;
  if (ntp && !ntp.en) return true;
  const desired = getDesiredNtpConfig();
  if (ntp && (ntp.tz !== desired.tz || ntp.offset !== desired.offset)) return true;
  const deviceMs = parseWledDeviceTimeMs(info.time);
  if (deviceMs === null) return true;
  return Math.abs(Date.now() - deviceMs) > 90_000;
}

export class WledClient {
  constructor(private readonly endpoint: string) {}

  private async request<T>(
    path: string,
    signal?: AbortSignal,
    body?: Record<string, unknown>,
  ): Promise<T> {
    const useDevProxy = import.meta.env?.DEV && this.endpoint === DEFAULT_WLED_IP &&
      ["localhost", "127.0.0.1", "[::1]"].includes(window.location.hostname);
    const url = `${useDevProxy ? "/api/wled" : this.endpoint}${path}`;
    const timeout = AbortSignal.timeout(4000);
    try {
      const response = await fetch(url, {
        method: body ? "POST" : "GET",
        headers: body ? { "Content-Type": "application/json" } : undefined,
        body: body ? JSON.stringify(body) : undefined,
        credentials: "omit",
        cache: "no-store",
        signal: signal ? AbortSignal.any([signal, timeout]) : timeout,
      });
      if (!response.ok) throw new Error(`WLED returned HTTP ${response.status}.`);
      return await response.json() as T;
    } catch (error) {
      if (timeout.aborted) throw new Error(`Connection to ${this.endpoint} timed out.`);
      if (error instanceof TypeError && !signal?.aborted) {
        throw new Error(`Could not connect to WLED at ${this.endpoint}.`);
      }
      if (error instanceof SyntaxError) throw new Error("The address did not return WLED JSON.");
      throw error;
    }
  }

  async getFull(signal?: AbortSignal): Promise<WledFullData> {
    const data = await this.request<WledFullData>("/json", signal);
    if (!isWledState(data?.state) || typeof data.info?.ver !== "string") {
      throw new Error("The address did not return WLED device information.");
    }
    return {
      ...data,
      effects: Array.isArray(data.effects) ? data.effects : [],
      palettes: Array.isArray(data.palettes) ? data.palettes : [],
    };
  }

  async getPresets(signal?: AbortSignal): Promise<WledPreset[]> {
    const data = await this.request<Record<string, { n?: string; on?: boolean; bri?: number } | null>>("/presets.json", signal);
    return Object.entries(data).flatMap(([key, preset]) => {
      const id = Number(key);
      if (!Number.isInteger(id) || id < 1 || id > 250 || !preset) return [];
      return [{ id, name: preset.n || `Preset ${id}`, on: preset.on, bri: preset.bri }];
    });
  }

  async getConfig(signal?: AbortSignal): Promise<WledConfig> {
    const data = await this.request<WledConfig>("/json/cfg", signal);
    if (!data || typeof data !== "object") {
      throw new Error("WLED did not return device configuration.");
    }
    return data;
  }

  async updateConfig(update: WledConfigUpdate): Promise<void> {
    const response = await this.request<{ success?: boolean }>(
      "/json/cfg",
      undefined,
      update as unknown as Record<string, unknown>,
    );
    if (response?.success === false) {
      throw new Error("WLED rejected the configuration update.");
    }
  }

  async updateState(update: WledUpdate): Promise<WledState> {
    const response = await this.request<Partial<WledState> & { state?: WledState; success?: boolean }>(
      "/json/state", undefined, { ...update, v: true } as unknown as Record<string, unknown>,
    );
    if (isWledState(response)) return response;
    if (isWledState(response?.state)) return response.state;

    // Some firmware returns only an acknowledgment even for a verbose request.
    if (response?.success === true) {
      const state = await this.request<unknown>("/json/state");
      if (isWledState(state)) return state;
    }
    throw new Error("WLED did not confirm its state.");
  }

  async syncClockAndTimezone(currentNtp?: WledNtpConfig): Promise<void> {
    const desired = getDesiredNtpConfig();
    if (
      !currentNtp ||
      currentNtp.en !== desired.en ||
      currentNtp.tz !== desired.tz ||
      currentNtp.offset !== desired.offset ||
      currentNtp.ampm !== desired.ampm
    ) {
      await this.updateConfig({ if: { ntp: desired } });
    }
    await this.updateState({ time: Math.floor(Date.now() / 1000) });
  }

  async savePresetWithPayload(
    id: number,
    name: string,
    payload: Omit<WledUpdate, "psave" | "o" | "n">,
    previousState?: WledState,
  ): Promise<void> {
    await this.updateState({
      ...payload,
      o: true,
      psave: id,
      n: name,
    });
    if (previousState && typeof payload.on === "boolean" && previousState.on !== payload.on) {
      await this.updateState({
        on: previousState.on,
        ...(previousState.on ? { bri: previousState.bri } : {}),
      });
    }
  }

  async saveCurrentStateAsPreset(id: number, name: string): Promise<void> {
    await this.updateState({
      psave: id,
      n: name,
    });
  }

  async deletePreset(id: number): Promise<void> {
    await this.updateState({ pdel: id });
  }

  async ensureActionPreset(action: "on" | "off", currentState?: WledState): Promise<number> {
    const presets = await this.getPresets();
    const targetId = action === "on" ? WLED_PRESET_TURN_ON : WLED_PRESET_TURN_OFF;
    if (presets.some((p) => p.id === targetId)) {
      return targetId;
    }
    if (action === "on") {
      await this.savePresetWithPayload(
        targetId,
        "IoTMesh Turn ON",
        { on: true, bri: 255 },
        currentState,
      );
    } else {
      await this.savePresetWithPayload(
        targetId,
        "IoTMesh Turn OFF",
        { on: false },
        currentState,
      );
    }
    return targetId;
  }
}
