import { useState } from "react";
import { Link } from "react-router-dom";
import {
  WLED_PRESET_TURN_OFF,
  WLED_PRESET_TURN_ON,
  daysToWledDow,
  formatCountdownSeconds,
  formatWledDowSummary,
  formatWledTime12H,
  wledDowToDays,
  type WledTimerSlot,
} from "@/lib/wled";
import type { useWled } from "@/hooks/useWled";
import { cn } from "@/lib/utils";
import { haptic } from "@/lib/haptic";
import { sounds } from "@/lib/sounds";
import { toast } from "sonner";
import {
  Clock,
  Timer,
  Plus,
  Play,
  Trash2,
  X,
  Power,
  Zap,
  Moon,
  Sparkles,
  RefreshCw,
  Pencil,
  CheckCircle2,
  AlertTriangle,
  ExternalLink,
} from "lucide-react";

type WledHookResult = ReturnType<typeof useWled>;

interface WledSchedulerPanelProps {
  wled: WledHookResult;
  showStudioLink?: boolean;
}

type TimerActionMode = "off_instant" | "off_fade" | "dim_nightlight" | "on_instant";
type ScheduleActionType = "on" | "off" | "current" | "preset";

const WLED_DAY_BUTTONS: { jsDay: number; bit: number; short: string; label: string }[] = [
  { jsDay: 1, bit: 1, short: "M", label: "Mon" },
  { jsDay: 2, bit: 2, short: "T", label: "Tue" },
  { jsDay: 3, bit: 4, short: "W", label: "Wed" },
  { jsDay: 4, bit: 8, short: "T", label: "Thu" },
  { jsDay: 5, bit: 16, short: "F", label: "Fri" },
  { jsDay: 6, bit: 32, short: "S", label: "Sat" },
  { jsDay: 0, bit: 64, short: "S", label: "Sun" },
];

function describeNlTimer(nl?: { on: boolean; dur: number; mode: number; tbri: number }): {
  title: string;
  isTurnOn: boolean;
} {
  if (!nl) return { title: "Timer", isTurnOn: false };
  if (nl.tbri === 0) {
    if (nl.mode === 1) return { title: "Fade Out to OFF", isTurnOn: false };
    if (nl.mode === 2) return { title: "Color Fade to OFF", isTurnOn: false };
    return { title: "Turn OFF (Instant)", isTurnOn: false };
  }
  if (nl.mode === 3) return { title: "Sunrise Fade ON", isTurnOn: true };
  if (nl.mode === 0 && nl.tbri >= 200) return { title: "Turn ON (Instant)", isTurnOn: true };
  return {
    title: `Fade to ${Math.round((nl.tbri / 255) * 100)}% Bri`,
    isTurnOn: nl.tbri > 0,
  };
}

function getTimerPresetParams(action: TimerActionMode): { mode: number; targetBri: number } {
  switch (action) {
    case "off_instant":
      return { mode: 0, targetBri: 0 };
    case "off_fade":
      return { mode: 1, targetBri: 0 };
    case "dim_nightlight":
      return { mode: 1, targetBri: 26 };
    case "on_instant":
      return { mode: 0, targetBri: 255 };
  }
}

export function WledSchedulerPanel({ wled, showStudioLink = false }: WledSchedulerPanelProps) {
  const {
    endpoint,
    state,
    info,
    presets,
    schedules,
    clockNeedsSync,
    remainingTimerSeconds,
    connected,
    busy,
    scheduleBusy,
    startTimer,
    extendTimer,
    cancelTimer,
    syncClock,
    createSchedule,
    toggleSchedule,
    updateSchedule,
    deleteSchedule,
    triggerScheduleNow,
  } = wled;

  // Countdown Timer builder state
  const [timerAction, setTimerAction] = useState<TimerActionMode>("off_instant");
  const [timerDuration, setTimerDuration] = useState<number>(30);
  const [turnOnFirst, setTurnOnFirst] = useState<boolean>(false);

  // Schedule modal state (create or edit)
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [editingIndex, setEditingIndex] = useState<number | null>(null);
  const [formHour12, setFormHour12] = useState<number>(7);
  const [formMinute, setFormMinute] = useState<number>(0);
  const [formAmPm, setFormAmPm] = useState<"AM" | "PM">("PM");
  const [formRepeat, setFormRepeat] = useState<"everyday" | "weekdays" | "weekends" | "custom">("everyday");
  const [formSelectedJsDays, setFormSelectedJsDays] = useState<number[]>([1, 2, 3, 4, 5]);
  const [formActionType, setFormActionType] = useState<ScheduleActionType>("on");
  const [formPresetId, setFormPresetId] = useState<number>(1);
  const [formNewPresetName, setFormNewPresetName] = useState<string>("");

  const userPresets = (presets ?? []).filter(
    (p) => p.id !== WLED_PRESET_TURN_ON && p.id !== WLED_PRESET_TURN_OFF,
  );

  const nl = state?.nl;
  const isTimerActive = connected && !!nl?.on;
  const totalTimerSec = Math.max(1, (nl?.dur || 1) * 60);
  const timerProgress = isTimerActive
    ? Math.min(100, Math.max(0, ((totalTimerSec - remainingTimerSeconds) / totalTimerSec) * 100))
    : 0;
  const timerDesc = describeNlTimer(nl);

  const handleStartCustomTimer = async () => {
    const { mode, targetBri } = getTimerPresetParams(timerAction);
    const ok = await startTimer({
      durationMinutes: timerDuration,
      mode,
      targetBri,
      turnOnFirst: timerAction !== "on_instant" && turnOnFirst,
    });
    if (ok) {
      const label =
        timerAction === "off_instant"
          ? "Turn OFF"
          : timerAction === "off_fade"
            ? "Fade Out"
            : timerAction === "dim_nightlight"
              ? "Dim to 10%"
              : "Turn ON";
      toast.success(`Pixel LED Timer Started · ${label} in ${timerDuration}m`);
    }
  };

  const handleQuickTimer = async (minutes: number) => {
    const { mode, targetBri } = getTimerPresetParams(timerAction);
    const ok = await startTimer({
      durationMinutes: minutes,
      mode,
      targetBri,
      turnOnFirst: timerAction !== "on_instant" && !state?.on,
    });
    if (ok) {
      toast.success(`Pixel LED timer set for ${minutes} minute${minutes === 1 ? "" : "s"}`);
    }
  };

  const openNewScheduleModal = () => {
    haptic.tick();
    sounds.click();
    setEditingIndex(null);
    setFormHour12(7);
    setFormMinute(0);
    setFormAmPm("PM");
    setFormRepeat("everyday");
    setFormSelectedJsDays([1, 2, 3, 4, 5]);
    setFormActionType("on");
    setFormPresetId(userPresets[0]?.id ?? 1);
    setFormNewPresetName("");
    setIsModalOpen(true);
  };

  const openEditScheduleModal = (index: number, slot: WledTimerSlot) => {
    haptic.tick();
    sounds.click();
    setEditingIndex(index);

    const h24 = slot.hour >= 0 && slot.hour <= 23 ? slot.hour : 19;
    setFormAmPm(h24 >= 12 ? "PM" : "AM");
    const h12 = h24 % 12 === 0 ? 12 : h24 % 12;
    setFormHour12(h12);
    setFormMinute(Math.max(0, Math.min(59, slot.min)));

    const mask = slot.dow & 127;
    if (mask === 127) {
      setFormRepeat("everyday");
      setFormSelectedJsDays([0, 1, 2, 3, 4, 5, 6]);
    } else if (mask === 31) {
      setFormRepeat("weekdays");
      setFormSelectedJsDays([1, 2, 3, 4, 5]);
    } else if (mask === 96) {
      setFormRepeat("weekends");
      setFormSelectedJsDays([0, 6]);
    } else {
      setFormRepeat("custom");
      setFormSelectedJsDays(wledDowToDays(mask));
    }

    if (slot.macro === WLED_PRESET_TURN_ON) {
      setFormActionType("on");
    } else if (slot.macro === WLED_PRESET_TURN_OFF) {
      setFormActionType("off");
    } else {
      setFormActionType("preset");
      setFormPresetId(slot.macro || 1);
    }
    setFormNewPresetName("");
    setIsModalOpen(true);
  };

  const handleScheduleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    let hour24 = formHour12;
    if (formAmPm === "PM" && hour24 < 12) hour24 += 12;
    if (formAmPm === "AM" && hour24 === 12) hour24 = 0;

    let dow = 127;
    if (formRepeat === "weekdays") dow = 31;
    else if (formRepeat === "weekends") dow = 96;
    else if (formRepeat === "custom") dow = daysToWledDow(formSelectedJsDays);

    if (editingIndex !== null) {
      const existing = schedules[editingIndex];
      if (!existing) return;
      let macro = existing.macro;
      if (formActionType === "on") macro = WLED_PRESET_TURN_ON;
      else if (formActionType === "off") macro = WLED_PRESET_TURN_OFF;
      else if (formActionType === "preset") macro = formPresetId;

      const ok = await updateSchedule(editingIndex, {
        ...existing,
        hour: hour24,
        min: formMinute,
        dow,
        macro,
      });
      if (ok) setIsModalOpen(false);
      return;
    }

    const ok = await createSchedule({
      hour: hour24,
      min: formMinute,
      dow,
      actionType: formActionType,
      presetId: formPresetId,
      newPresetName: formNewPresetName,
    });
    if (ok) setIsModalOpen(false);
  };

  const resolveMacroDisplay = (macro: number): { label: string; tone: "on" | "off" | "preset" } => {
    if (macro === WLED_PRESET_TURN_ON) return { label: "Turn ON", tone: "on" };
    if (macro === WLED_PRESET_TURN_OFF) return { label: "Turn OFF", tone: "off" };
    const found = presets?.find((p) => p.id === macro);
    return { label: found ? found.name : `Preset #${macro}`, tone: "preset" };
  };

  return (
    <div className="clay-card p-6 space-y-6">
      {/* ── HEADER & HARDWARE CLOCK STATUS ── */}
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div>
          <div className="flex items-center gap-2.5 flex-wrap">
            <h2 className="text-sm font-bold uppercase tracking-wider font-mono text-[#18191c] flex items-center gap-2">
              <Clock className="w-4 h-4 text-indigo-600" />
              Pixel Light Timers & Hardware Scheduling
            </h2>
            <span className="px-2.5 py-0.5 rounded-full text-[10px] font-mono font-bold bg-emerald-50 text-emerald-700 border border-emerald-200">
              Runs 24/7 on ESP32
            </span>
          </div>
          <p className="text-xs text-[#797a82] mt-1">
            Timers and schedules are saved directly inside your ESP32 WLED controller ({endpoint.replace(/^https?:\/\//, "")}), so they execute automatically even when your browser or PC is off.
          </p>
        </div>

        <div className="flex items-center gap-2 flex-wrap shrink-0">
          {/* Device Clock Pill */}
          {connected && (
            <button
              type="button"
              onClick={syncClock}
              disabled={scheduleBusy}
              title="Sync ESP32 clock and timezone with your local time"
              className={cn(
                "px-3 py-1.5 rounded-full text-[11px] font-mono font-bold border flex items-center gap-1.5 transition-all cursor-pointer",
                clockNeedsSync
                  ? "bg-amber-50 text-amber-800 border-amber-300 hover:bg-amber-100"
                  : "bg-white/80 text-[#18191c] border-black/[0.08] hover:bg-white",
              )}
            >
              {clockNeedsSync ? (
                <AlertTriangle className="w-3.5 h-3.5 text-amber-600" />
              ) : (
                <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600" />
              )}
              <span>{info?.time ? `ESP32: ${info.time}` : "Sync Clock"}</span>
              <RefreshCw className={cn("w-3 h-3 text-[#797a82]", scheduleBusy && "animate-spin")} />
            </button>
          )}

          {showStudioLink && (
            <Link
              to="/wled"
              className="px-3 py-1.5 rounded-full text-xs font-bold bg-white/80 hover:bg-white border border-black/[0.08] text-[#18191c] flex items-center gap-1.5 transition-all"
            >
              <span>Pixel Studio</span>
              <ExternalLink className="w-3 h-3" />
            </Link>
          )}
        </div>
      </div>

      {/* ── MAIN 2-COLUMN GRID: COUNTDOWN TIMER (LEFT) & CLOCK SCHEDULES (RIGHT) ── */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        {/* ═══ LEFT 5 COLS: HARDWARE COUNTDOWN TIMER ═══ */}
        <div className="lg:col-span-5 rounded-3xl p-5 bg-white/75 border border-black/[0.06] space-y-4 flex flex-col justify-between">
          <div className="space-y-4">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <div className="w-8 h-8 rounded-xl bg-amber-500/15 text-amber-600 flex items-center justify-center">
                  <Timer className="w-4 h-4" />
                </div>
                <div>
                  <h3 className="text-sm font-extrabold text-[#18191c]">Countdown Timer</h3>
                  <p className="text-[11px] text-[#797a82]">Auto-off, fade out, or delayed turn-on</p>
                </div>
              </div>
              {isTimerActive && (
                <span className="inline-flex items-center gap-1.5 px-2 py-0.5 rounded-full text-[10px] font-mono font-bold bg-amber-100 text-amber-800 border border-amber-300">
                  <span className="w-1.5 h-1.5 rounded-full bg-amber-500 animate-ping" />
                  ACTIVE
                </span>
              )}
            </div>

            {/* Active Timer Live Card */}
            {isTimerActive && (
              <div className="p-4 rounded-2xl bg-[#18191c] text-white space-y-3 shadow-md">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-[10px] font-mono uppercase tracking-wider text-neutral-400">
                    {timerDesc.title}
                  </span>
                  <span className="text-[10px] font-mono font-bold text-amber-300">
                    {Math.round(timerProgress)}%
                  </span>
                </div>

                <div className="flex items-baseline justify-between gap-2">
                  <p className="text-2xl sm:text-3xl font-black font-mono tracking-tight">
                    {formatCountdownSeconds(remainingTimerSeconds)}
                  </p>
                  <span className="text-[11px] font-mono text-neutral-400">
                    of {nl?.dur}m
                  </span>
                </div>

                <div className="w-full h-1.5 rounded-full bg-white/15 overflow-hidden">
                  <div
                    className="h-full bg-amber-400 rounded-full transition-all duration-500"
                    style={{ width: `${timerProgress}%` }}
                  />
                </div>

                <div className="flex items-center justify-between gap-2 pt-1">
                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      disabled={busy}
                      onClick={() => extendTimer(5)}
                      className="px-2.5 py-1 rounded-lg bg-white/10 hover:bg-white/20 text-[11px] font-mono font-bold transition-colors"
                    >
                      +5m
                    </button>
                    <button
                      type="button"
                      disabled={busy}
                      onClick={() => extendTimer(15)}
                      className="px-2.5 py-1 rounded-lg bg-white/10 hover:bg-white/20 text-[11px] font-mono font-bold transition-colors"
                    >
                      +15m
                    </button>
                  </div>

                  <button
                    type="button"
                    disabled={busy}
                    onClick={cancelTimer}
                    className="px-3 py-1 rounded-lg bg-rose-500/20 hover:bg-rose-500/30 text-rose-200 border border-rose-400/30 text-[11px] font-bold flex items-center gap-1 transition-colors"
                  >
                    <X className="w-3.5 h-3.5" />
                    <span>Cancel</span>
                  </button>
                </div>
              </div>
            )}

            {/* Timer Action Mode */}
            <div className="space-y-1.5">
              <label className="text-[10px] font-mono font-bold uppercase tracking-wider text-[#797a82]">
                When Timer Finishes
              </label>
              <div className="grid grid-cols-2 gap-1.5">
                {[
                  { id: "off_instant" as const, label: "Turn OFF", icon: Power },
                  { id: "off_fade" as const, label: "Fade Out", icon: Moon },
                  { id: "dim_nightlight" as const, label: "Dim to 10%", icon: Sparkles },
                  { id: "on_instant" as const, label: "Turn ON", icon: Zap },
                ].map((opt) => {
                  const Icon = opt.icon;
                  const active = timerAction === opt.id;
                  return (
                    <button
                      key={opt.id}
                      type="button"
                      onClick={() => {
                        haptic.tick();
                        setTimerAction(opt.id);
                      }}
                      className={cn(
                        "py-2 px-2.5 rounded-xl text-xs font-bold border flex items-center gap-1.5 transition-all",
                        active
                          ? "bg-[#18191c] text-white border-[#18191c] shadow-sm"
                          : "bg-[#edece8]/70 text-[#55565d] border-black/[0.05] hover:bg-white hover:text-[#18191c]",
                      )}
                    >
                      <Icon className="w-3.5 h-3.5 shrink-0" />
                      <span className="truncate">{opt.label}</span>
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Duration Presets & Custom Input */}
            <div className="space-y-2">
              <div className="flex items-center justify-between text-xs">
                <label
                  htmlFor="wled-timer-minutes"
                  className="text-[10px] font-mono font-bold uppercase tracking-wider text-[#797a82]"
                >
                  Duration (Minutes)
                </label>
                <span className="font-mono font-bold text-[#18191c]">{timerDuration}m</span>
              </div>

              <div className="grid grid-cols-4 gap-1.5">
                {[1, 5, 15, 30, 45, 60, 120, 180].map((mins) => (
                  <button
                    key={mins}
                    type="button"
                    onClick={() => {
                      haptic.tick();
                      setTimerDuration(mins);
                    }}
                    className={cn(
                      "py-1.5 rounded-xl text-xs font-mono font-bold transition-all",
                      timerDuration === mins
                        ? "bg-[#18191c] text-white shadow-sm"
                        : "bg-[#edece8] text-[#55565d] hover:bg-white border border-black/[0.04]",
                    )}
                  >
                    {mins >= 60 ? `${mins / 60}h` : `${mins}m`}
                  </button>
                ))}
              </div>

              <div className="flex items-center gap-2 pt-1">
                <input
                  id="wled-timer-minutes"
                  type="range"
                  min={1}
                  max={255}
                  value={timerDuration}
                  onChange={(e) => setTimerDuration(Number(e.target.value))}
                  className="flex-1 accent-[#18191c] cursor-pointer"
                />
                <input
                  type="number"
                  aria-label="Custom timer duration in minutes"
                  min={1}
                  max={255}
                  value={timerDuration}
                  onChange={(e) => {
                    const val = parseInt(e.target.value, 10);
                    if (!Number.isNaN(val)) {
                      setTimerDuration(Math.max(1, Math.min(255, val)));
                    }
                  }}
                  className="w-16 px-2 py-1 rounded-xl bg-white border border-black/[0.08] text-xs font-mono font-bold text-center text-[#18191c]"
                />
              </div>
            </div>

            {/* Auto Turn ON first option */}
            {timerAction !== "on_instant" && (
              <label className="flex items-center gap-2.5 p-2.5 rounded-xl bg-[#edece8]/70 border border-black/[0.05] cursor-pointer">
                <input
                  type="checkbox"
                  checked={turnOnFirst}
                  onChange={(e) => setTurnOnFirst(e.target.checked)}
                  className="w-4 h-4 rounded accent-[#18191c] cursor-pointer"
                />
                <span className="text-xs font-semibold text-[#18191c]">
                  Turn LEDs ON now, then run timer
                </span>
              </label>
            )}
          </div>

          <div className="space-y-2 pt-1">
            <button
              type="button"
              disabled={!connected || busy}
              onClick={handleStartCustomTimer}
              className="w-full py-2.5 rounded-2xl bg-[#18191c] text-white text-xs font-bold hover:bg-neutral-800 transition-colors shadow-sm disabled:opacity-50 flex items-center justify-center gap-2 cursor-pointer"
            >
              <Timer className="w-4 h-4 text-amber-400" />
              <span>{isTimerActive ? "Update Countdown Timer" : "Start Countdown Timer"}</span>
            </button>

            <div className="flex items-center justify-between gap-1.5">
              <span className="text-[10px] font-mono text-[#797a82]">Quick Start:</span>
              <div className="flex items-center gap-1">
                {[5, 15, 30, 60].map((m) => (
                  <button
                    key={m}
                    type="button"
                    disabled={!connected || busy}
                    onClick={() => handleQuickTimer(m)}
                    className="px-2 py-1 rounded-lg bg-[#edece8] hover:bg-[#dedcd5] text-[10px] font-mono font-bold text-[#18191c] disabled:opacity-50 transition-colors"
                  >
                    {m}m
                  </button>
                ))}
              </div>
            </div>
          </div>
        </div>

        {/* ═══ RIGHT 7 COLS: HARDWARE CLOCK SCHEDULES ═══ */}
        <div className="lg:col-span-7 rounded-3xl p-5 bg-white/75 border border-black/[0.06] space-y-4 flex flex-col justify-between">
          <div className="space-y-4">
            <div className="flex items-center justify-between gap-3 flex-wrap">
              <div className="flex items-center gap-2">
                <div className="w-8 h-8 rounded-xl bg-indigo-500/15 text-indigo-600 flex items-center justify-center">
                  <Clock className="w-4 h-4" />
                </div>
                <div>
                  <h3 className="text-sm font-extrabold text-[#18191c]">
                    Clock Schedules ({schedules.length})
                  </h3>
                  <p className="text-[11px] text-[#797a82]">
                    Daily & weekly on/off routines stored in ESP32 flash
                  </p>
                </div>
              </div>

              <button
                type="button"
                disabled={!connected || scheduleBusy}
                onClick={openNewScheduleModal}
                className="px-3.5 py-2 rounded-full bg-[#18191c] text-white text-xs font-bold hover:bg-neutral-800 transition-colors shadow-sm disabled:opacity-50 flex items-center gap-1.5 cursor-pointer"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>New Schedule</span>
              </button>
            </div>

            {schedules.length === 0 ? (
              <div className="rounded-2xl border border-dashed border-black/[0.12] bg-[#edece8]/50 p-8 text-center space-y-3">
                <Clock className="w-8 h-8 text-[#9b9a94] mx-auto" />
                <div className="space-y-1">
                  <p className="text-xs font-bold text-[#18191c]">
                    No Pixel Light schedules configured yet
                  </p>
                  <p className="text-[11px] text-[#797a82] max-w-sm mx-auto">
                    Create a daily schedule (for example, turn ON at 6:30 PM and turn OFF at 11:30 PM). It runs directly on your ESP32.
                  </p>
                </div>
                <button
                  type="button"
                  disabled={!connected || scheduleBusy}
                  onClick={openNewScheduleModal}
                  className="px-4 py-2 rounded-full bg-[#18191c] text-white text-xs font-bold inline-flex items-center gap-1.5 hover:bg-neutral-800 disabled:opacity-50"
                >
                  <Plus className="w-3.5 h-3.5" />
                  <span>Create First Schedule</span>
                </button>
              </div>
            ) : (
              <div className="grid gap-3 sm:grid-cols-2">
                {schedules.map((slot, idx) => {
                  const isEnabled = slot.en !== 0;
                  const actionInfo = resolveMacroDisplay(slot.macro);

                  return (
                    <div
                      key={`${idx}-${slot.hour}-${slot.min}-${slot.macro}`}
                      className={cn(
                        "p-4 rounded-2xl border bg-white transition-all space-y-3 shadow-sm",
                        isEnabled ? "border-black/[0.08]" : "border-black/[0.04] opacity-65 bg-neutral-50",
                      )}
                    >
                      {/* Top row: Time + Enable Toggle */}
                      <div className="flex items-center justify-between gap-2">
                        <div className="flex items-baseline gap-1.5">
                          <span className="text-lg font-black font-mono tracking-tight text-[#18191c]">
                            {formatWledTime12H(slot.hour, slot.min)}
                          </span>
                        </div>

                        <button
                          type="button"
                          role="switch"
                          aria-checked={isEnabled}
                          aria-label={`Toggle schedule at ${formatWledTime12H(slot.hour, slot.min)}`}
                          disabled={!connected || scheduleBusy}
                          onClick={() => toggleSchedule(idx, !isEnabled)}
                          className={cn(
                            "clay-switch shrink-0 cursor-pointer",
                            isEnabled && "checked !bg-[#18191c]",
                          )}
                        >
                          <span
                            className={cn(
                              "clay-switch-thumb",
                              isEnabled && "translate-x-5 !bg-white",
                            )}
                          />
                        </button>
                      </div>

                      {/* Action / Preset Badge */}
                      <div className="flex items-center justify-between gap-2 p-2.5 rounded-xl bg-[#edece8] border border-black/[0.04]">
                        <span className="text-[11px] font-bold text-[#18191c] truncate">
                          Action
                        </span>
                        <span
                          className={cn(
                            "px-2.5 py-0.5 rounded-full text-[10px] font-mono font-bold truncate max-w-[160px]",
                            actionInfo.tone === "on"
                              ? "bg-emerald-100 text-emerald-800 border border-emerald-300"
                              : actionInfo.tone === "off"
                                ? "bg-rose-100 text-rose-800 border border-rose-300"
                                : "bg-indigo-100 text-indigo-800 border border-indigo-300",
                          )}
                        >
                          {actionInfo.label}
                        </span>
                      </div>

                      {/* Days of Week */}
                      <div className="space-y-1.5">
                        <p className="text-[10px] font-mono font-bold text-[#797a82]">
                          Repeats: {formatWledDowSummary(slot.dow)}
                        </p>
                        <div className="flex items-center gap-1">
                          {WLED_DAY_BUTTONS.map((d) => {
                            const active = (slot.dow & d.bit) !== 0;
                            return (
                              <span
                                key={d.label}
                                className={cn(
                                  "flex-1 py-0.5 text-center rounded text-[9px] font-mono font-bold",
                                  active
                                    ? "bg-[#18191c] text-white"
                                    : "bg-[#edece8] text-[#9b9a94]",
                                )}
                              >
                                {d.short}
                              </span>
                            );
                          })}
                        </div>
                      </div>

                      {/* Footer controls: Test, Edit, Delete */}
                      <div className="pt-2 border-t border-black/[0.05] flex items-center justify-between text-[11px] font-bold">
                        <div className="flex items-center gap-3">
                          <button
                            type="button"
                            disabled={!connected || busy}
                            onClick={() => triggerScheduleNow(slot)}
                            className="text-[#55565d] hover:text-[#18191c] flex items-center gap-1 transition-colors"
                          >
                            <Play className="w-3 h-3 fill-current" />
                            <span>Test</span>
                          </button>

                          <button
                            type="button"
                            disabled={!connected || scheduleBusy}
                            onClick={() => openEditScheduleModal(idx, slot)}
                            className="text-[#55565d] hover:text-[#18191c] flex items-center gap-1 transition-colors"
                          >
                            <Pencil className="w-3 h-3" />
                            <span>Edit</span>
                          </button>
                        </div>

                        <button
                          type="button"
                          disabled={!connected || scheduleBusy}
                          onClick={() => deleteSchedule(idx)}
                          className="text-rose-600 hover:text-rose-700 flex items-center gap-1 transition-colors"
                        >
                          <Trash2 className="w-3 h-3" />
                          <span>Delete</span>
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </div>
      </div>

      {/* ── CREATE / EDIT SCHEDULE MODAL ── */}
      {isModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/40 backdrop-blur-sm animate-in fade-in duration-200">
          <div className="w-full max-w-lg rounded-3xl bg-[#edece8] border border-black/[0.08] shadow-2xl p-6 space-y-5 max-h-[90vh] overflow-y-auto">
            <div className="flex items-center justify-between">
              <div>
                <h3 className="text-base font-extrabold text-[#18191c]">
                  {editingIndex !== null ? "Edit Pixel LED Schedule" : "New Pixel LED Schedule"}
                </h3>
                <p className="text-[11px] text-[#797a82]">
                  Saved directly on ESP32 · Runs automatically at your chosen time
                </p>
              </div>
              <button
                type="button"
                onClick={() => setIsModalOpen(false)}
                className="w-7 h-7 rounded-full bg-white/80 hover:bg-white flex items-center justify-center text-[#797a82] hover:text-[#18191c]"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleScheduleSubmit} className="space-y-4">
              {/* Time Picker */}
              <div className="space-y-1.5">
                <label className="text-xs font-bold text-[#18191c]">Execution Time</label>
                <div className="flex items-center gap-2">
                  <select
                    aria-label="Hour"
                    value={formHour12}
                    onChange={(e) => setFormHour12(parseInt(e.target.value, 10))}
                    className="flex-1 rounded-xl bg-white border border-black/[0.08] px-3 py-2 text-sm font-bold font-mono text-[#18191c] outline-none cursor-pointer"
                  >
                    {Array.from({ length: 12 }, (_, i) => i + 1).map((h) => (
                      <option key={h} value={h}>
                        {String(h).padStart(2, "0")}
                      </option>
                    ))}
                  </select>

                  <span className="font-bold text-lg text-[#797a82]">:</span>

                  <select
                    aria-label="Minute"
                    value={formMinute}
                    onChange={(e) => setFormMinute(parseInt(e.target.value, 10))}
                    className="flex-1 rounded-xl bg-white border border-black/[0.08] px-3 py-2 text-sm font-bold font-mono text-[#18191c] outline-none cursor-pointer"
                  >
                    {Array.from({ length: 60 }, (_, i) => i).map((m) => (
                      <option key={m} value={m}>
                        {String(m).padStart(2, "0")}
                      </option>
                    ))}
                  </select>

                  <div className="flex rounded-xl bg-white border border-black/[0.08] p-0.5">
                    {(["AM", "PM"] as const).map((period) => (
                      <button
                        key={period}
                        type="button"
                        onClick={() => setFormAmPm(period)}
                        className={cn(
                          "px-3 py-1.5 rounded-lg text-xs font-bold font-mono transition-all",
                          formAmPm === period
                            ? "bg-[#18191c] text-white shadow-sm"
                            : "text-[#55565d]",
                        )}
                      >
                        {period}
                      </button>
                    ))}
                  </div>
                </div>
              </div>

              {/* Recurrence */}
              <div className="space-y-1.5">
                <label className="text-xs font-bold text-[#18191c]">Repeat On</label>
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-1.5">
                  {[
                    { id: "everyday" as const, label: "Everyday" },
                    { id: "weekdays" as const, label: "Mon – Fri" },
                    { id: "weekends" as const, label: "Weekends" },
                    { id: "custom" as const, label: "Custom" },
                  ].map((rec) => (
                    <button
                      key={rec.id}
                      type="button"
                      onClick={() => setFormRepeat(rec.id)}
                      className={cn(
                        "py-1.5 px-2 rounded-xl text-xs font-bold transition-all",
                        formRepeat === rec.id
                          ? "bg-[#18191c] text-white shadow-sm"
                          : "bg-white text-[#55565d] hover:bg-neutral-100",
                      )}
                    >
                      {rec.label}
                    </button>
                  ))}
                </div>

                {formRepeat === "custom" && (
                  <div className="pt-2 flex items-center justify-between gap-1">
                    {WLED_DAY_BUTTONS.map((d) => {
                      const selected = formSelectedJsDays.includes(d.jsDay);
                      return (
                        <button
                          key={d.label}
                          type="button"
                          onClick={() => {
                            if (selected) {
                              setFormSelectedJsDays(formSelectedJsDays.filter((x) => x !== d.jsDay));
                            } else {
                              setFormSelectedJsDays([...formSelectedJsDays, d.jsDay]);
                            }
                          }}
                          className={cn(
                            "flex-1 py-1.5 rounded-lg text-xs font-bold font-mono transition-all",
                            selected
                              ? "bg-indigo-600 text-white shadow-sm"
                              : "bg-white text-[#55565d] hover:bg-neutral-100",
                          )}
                        >
                          {d.label}
                        </button>
                      );
                    })}
                  </div>
                )}
              </div>

              {/* Target Action */}
              <div className="space-y-2">
                <label className="text-xs font-bold text-[#18191c]">Pixel LED Action</label>
                <div className="grid grid-cols-2 gap-2">
                  <button
                    type="button"
                    onClick={() => setFormActionType("on")}
                    className={cn(
                      "py-2.5 px-3 rounded-xl text-xs font-bold border flex items-center justify-center gap-2 transition-all",
                      formActionType === "on"
                        ? "bg-emerald-600 text-white border-emerald-700 shadow-sm"
                        : "bg-white text-[#55565d] border-black/[0.06] hover:bg-neutral-50",
                    )}
                  >
                    <Zap className="w-3.5 h-3.5" />
                    <span>Turn ON</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => setFormActionType("off")}
                    className={cn(
                      "py-2.5 px-3 rounded-xl text-xs font-bold border flex items-center justify-center gap-2 transition-all",
                      formActionType === "off"
                        ? "bg-rose-500 text-white border-rose-600 shadow-sm"
                        : "bg-white text-[#55565d] border-black/[0.06] hover:bg-neutral-50",
                    )}
                  >
                    <Power className="w-3.5 h-3.5" />
                    <span>Turn OFF</span>
                  </button>

                  {editingIndex === null && (
                    <button
                      type="button"
                      onClick={() => setFormActionType("current")}
                      className={cn(
                        "py-2.5 px-3 rounded-xl text-xs font-bold border flex items-center justify-center gap-2 transition-all",
                        formActionType === "current"
                          ? "bg-[#18191c] text-white border-[#18191c] shadow-sm"
                          : "bg-white text-[#55565d] border-black/[0.06] hover:bg-neutral-50",
                      )}
                    >
                      <Sparkles className="w-3.5 h-3.5" />
                      <span>Use Current Look</span>
                    </button>
                  )}

                  {userPresets.length > 0 && (
                    <button
                      type="button"
                      onClick={() => setFormActionType("preset")}
                      className={cn(
                        "py-2.5 px-3 rounded-xl text-xs font-bold border flex items-center justify-center gap-2 transition-all",
                        formActionType === "preset"
                          ? "bg-indigo-600 text-white border-indigo-700 shadow-sm"
                          : "bg-white text-[#55565d] border-black/[0.06] hover:bg-neutral-50",
                      )}
                    >
                      <Clock className="w-3.5 h-3.5" />
                      <span>Saved Preset</span>
                    </button>
                  )}
                </div>

                {formActionType === "current" && editingIndex === null && (
                  <input
                    type="text"
                    placeholder="Optional preset name (e.g. Evening Warm Glow)"
                    value={formNewPresetName}
                    onChange={(e) => setFormNewPresetName(e.target.value)}
                    className="w-full rounded-xl bg-white border border-black/[0.08] px-3 py-2 text-xs font-bold text-[#18191c] outline-none focus:border-[#18191c]"
                  />
                )}

                {formActionType === "preset" && userPresets.length > 0 && (
                  <select
                    aria-label="Select WLED preset"
                    value={formPresetId}
                    onChange={(e) => setFormPresetId(parseInt(e.target.value, 10))}
                    className="w-full rounded-xl bg-white border border-black/[0.08] px-3 py-2 text-xs font-bold text-[#18191c] outline-none"
                  >
                    {userPresets.map((p) => (
                      <option key={p.id} value={p.id}>
                        #{p.id}: {p.name}
                      </option>
                    ))}
                  </select>
                )}
              </div>

              <div className="pt-2 flex items-center justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setIsModalOpen(false)}
                  className="px-4 py-2 rounded-xl text-xs font-bold bg-[#dedcd5] hover:bg-[#d0cecd] text-[#18191c] transition-colors"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={scheduleBusy}
                  className="clay-btn-dark px-5 py-2 text-xs font-bold shadow-md disabled:opacity-50"
                >
                  {scheduleBusy
                    ? "Saving to ESP32..."
                    : editingIndex !== null
                      ? "Update Schedule"
                      : "Save Hardware Schedule"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
