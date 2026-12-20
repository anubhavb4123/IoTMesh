import { Fan, Lock, LockOpen, Moon, RotateCcw, Sun } from "lucide-react";
import { HouseLightState, LightControlKey, RoomFocusKey } from "./types";

interface LightPanelProps {
  houseState: HouseLightState;
  anyLightOn: boolean;
  effectiveFanSpeed: number;
  activeRoom: RoomFocusKey;
  isDemoMode: boolean;
  onToggleAllLights: () => void;
  onToggleRoomLight: (key: LightControlKey, focus: RoomFocusKey) => void;
  onResetCamera: () => void;
  onToggleDayNight: () => void;
  onCycleFanSpeed: () => void;
}

const ROOM_BUTTONS: {
  label: string;
  lightKey: LightControlKey;
  focusKey: RoomFocusKey;
}[] = [
  { label: "Room 1", lightKey: "room1Light", focusKey: "room1" },
  { label: "Room 2", lightKey: "room2Light", focusKey: "room2" },
  { label: "Room 3", lightKey: "room3Light", focusKey: "room3" },
  { label: "Lobby", lightKey: "lobbyLight", focusKey: "lobby" },
];

export function LightPanel({
  houseState,
  anyLightOn,
  effectiveFanSpeed,
  activeRoom,
  isDemoMode,
  onToggleAllLights,
  onToggleRoomLight,
  onResetCamera,
  onToggleDayNight,
  onCycleFanSpeed,
}: LightPanelProps) {
  return (
    <div className="fixed bottom-4 left-1/2 z-30 -translate-x-1/2 flex flex-col items-center gap-1.5 w-[calc(100%-1.5rem)] max-w-max">
      <div
        className="flex flex-wrap items-center justify-center gap-1 rounded-full border border-white/15 bg-black/55 px-2 py-1.5 backdrop-blur-xl shadow-[0_12px_40px_rgba(0,0,0,0.55)]"
        role="toolbar"
        aria-label="3D Smart House Controls"
      >
        {/* All Lights */}
        <button
          type="button"
          onClick={onToggleAllLights}
          className={`rounded-full px-3 py-1.5 text-[11px] uppercase tracking-[0.14em] transition-all duration-300 ${
            anyLightOn
              ? "bg-[#ffb457] text-black font-medium shadow-[0_0_16px_rgba(255,180,87,0.45)]"
              : "text-white/75 hover:text-white hover:bg-white/10"
          }`}
        >
          All Lights
        </button>

        {/* Room Toggles + Camera Focus */}
        {ROOM_BUTTONS.map(({ label, lightKey, focusKey }) => {
          const isLit = houseState[lightKey];
          const isFocused = activeRoom === focusKey;
          return (
            <button
              key={lightKey}
              type="button"
              onClick={() => onToggleRoomLight(lightKey, focusKey)}
              className={`inline-flex items-center gap-1.5 rounded-full px-3 py-1.5 text-[11px] uppercase tracking-[0.14em] transition-all duration-300 ${
                isLit
                  ? "bg-white/15 text-white border border-[#ffb457]/60"
                  : "text-white/65 hover:text-white hover:bg-white/10 border border-transparent"
              } ${isFocused ? "ring-1 ring-[#ffb457]/70" : ""}`}
            >
              <span
                className="h-1.5 w-1.5 rounded-full transition-colors duration-300"
                style={{
                  backgroundColor: isLit ? "#ffb457" : "rgba(255,255,255,0.28)",
                  boxShadow: isLit ? "0 0 8px #ffb457" : "none",
                }}
              />
              {label}
            </button>
          );
        })}

        <span className="hidden sm:inline-block h-4 w-px bg-white/15 mx-0.5" />

        {/* Day / Night toggle */}
        <button
          type="button"
          onClick={onToggleDayNight}
          aria-label={houseState.nightMode ? "Switch to Day lighting" : "Switch to Night lighting"}
          className="inline-flex items-center gap-1.5 rounded-full px-3 py-1.5 text-[11px] uppercase tracking-[0.14em] text-white/80 hover:text-white hover:bg-white/10 transition-colors"
        >
          {houseState.nightMode ? (
            <>
              <Moon className="h-3.5 w-3.5 text-[#ffb457]" />
              <span className="hidden sm:inline">Night</span>
            </>
          ) : (
            <>
              <Sun className="h-3.5 w-3.5 text-[#ffb457]" />
              <span className="hidden sm:inline">Day</span>
            </>
          )}
        </button>

        {/* Room 1 Fan Speed chip */}
        <button
          type="button"
          onClick={onCycleFanSpeed}
          title="Cycle Room 1 Fan Speed (0-3)"
          className="hidden md:inline-flex items-center gap-1.5 rounded-full px-2.5 py-1.5 text-[11px] uppercase tracking-[0.12em] text-white/75 hover:text-white hover:bg-white/10 transition-colors"
        >
          <Fan
            className="h-3.5 w-3.5"
            style={{
              color: effectiveFanSpeed > 0 ? "#ffb457" : "rgba(255,255,255,0.45)",
            }}
          />
          <span>{effectiveFanSpeed}</span>
        </button>

        {/* Door lock status pill */}
        <span
          className="hidden md:inline-flex items-center gap-1 rounded-full px-2.5 py-1.5 text-[10px] uppercase tracking-[0.14em] text-white/70"
          title="Live Door Lock State"
        >
          {houseState.lock ? (
            <Lock className="h-3 w-3 text-[#ffb457]" />
          ) : (
            <LockOpen className="h-3 w-3 text-emerald-400" />
          )}
          <span>{houseState.lock ? "Locked" : "Open"}</span>
        </span>

        {/* Reset camera framing when focused on a room */}
        {activeRoom !== "overview" && (
          <button
            type="button"
            onClick={onResetCamera}
            aria-label="Reset camera to full house view"
            className="inline-flex items-center justify-center rounded-full p-1.5 text-white/70 hover:text-white hover:bg-white/10 transition-colors"
          >
            <RotateCcw className="h-3.5 w-3.5" />
          </button>
        )}
      </div>

      <p className="text-[10px] uppercase tracking-[0.16em] text-white/55 text-center">
        {isDemoMode
          ? "Demo — log in to control your real home"
          : "Live Sync · home/room1/controls"}
      </p>
    </div>
  );
}
