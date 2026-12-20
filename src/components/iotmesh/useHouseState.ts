import { useCallback, useEffect, useMemo, useState } from "react";
import { toast } from "sonner";
import { useAuth } from "@/contexts/AuthContext";
import { ControlData, DEFAULT_CONTROLS, firebaseService } from "@/lib/firebase";
import { haptic } from "@/lib/haptic";
import { sounds } from "@/lib/sounds";
import { HouseLightState, LightControlKey } from "./types";

const DEMO_INITIAL_STATE: HouseLightState = {
  room1Light: true,
  room2Light: false,
  room3Light: true,
  lobbyLight: true,
  room1Fan: true,
  room1FanSpeed: 2,
  lock: true,
  nightMode: true,
};

const LIGHT_KEYS: LightControlKey[] = [
  "room1Light",
  "room2Light",
  "room3Light",
  "lobbyLight",
];

function triggerSwitchFeedback(turningOn: boolean) {
  try {
    if (turningOn) {
      sounds.toggleOn(); // 440 -> 660 Hz
    } else {
      sounds.toggleOff(); // 440 -> 330 Hz
    }
  } catch {
    // Ignore Web Audio errors if user gesture hasn't unlocked AudioContext yet
  }
  haptic.light(); // 50 ms vibration
}

export function useHouseState() {
  const { user } = useAuth();
  const isAuthenticated = Boolean(user);
  const [demoState, setDemoState] = useState<HouseLightState>(DEMO_INITIAL_STATE);
  const [liveControls, setLiveControls] = useState<ControlData>(DEFAULT_CONTROLS);
  const [flarePulse, setFlarePulse] = useState<number>(0);

  // Subscribe to Firebase RTDB only when authenticated; visitors stay strictly in Demo mode.
  useEffect(() => {
    if (!isAuthenticated) return;
    const unsub = firebaseService.listenToControlStates((data) => {
      setLiveControls(data);
    });
    return () => unsub();
  }, [isAuthenticated]);

  const state: HouseLightState = useMemo(
    () =>
      isAuthenticated
        ? {
            room1Light: Boolean(liveControls.room1Light),
            room2Light: Boolean(liveControls.room2Light),
            room3Light: Boolean(liveControls.room3Light),
            lobbyLight: Boolean(liveControls.lobbyLight),
            room1Fan: Boolean(liveControls.room1Fan),
            room1FanSpeed: Number(liveControls.room1FanSpeed ?? 0),
            lock: Boolean(liveControls.lock),
            nightMode: Boolean(liveControls.nightMode),
          }
        : demoState,
    [demoState, isAuthenticated, liveControls]
  );

  const triggerBloomFlare = useCallback(() => {
    setFlarePulse((n) => n + 1);
  }, []);

  const toggleLight = useCallback(
    (key: LightControlKey) => {
      const nextValue = !state[key];
      triggerSwitchFeedback(nextValue);
      triggerBloomFlare();

      if (isAuthenticated) {
        void firebaseService.updateSwitchState(key, nextValue).catch((err: Error) => {
          toast.error(err?.message || "Failed to update switch state");
        });
      } else {
        setDemoState((prev) => ({ ...prev, [key]: nextValue }));
      }
    },
    [isAuthenticated, state, triggerBloomFlare]
  );

  const anyLightOn = LIGHT_KEYS.some((k) => state[k]);

  const toggleAllLights = useCallback(() => {
    const nextValue = !anyLightOn;
    triggerSwitchFeedback(nextValue);
    triggerBloomFlare();

    if (isAuthenticated) {
      void firebaseService
        .updateMultipleSwitches({
          room1Light: nextValue,
          room2Light: nextValue,
          room3Light: nextValue,
          lobbyLight: nextValue,
        })
        .catch((err: Error) => {
          toast.error(err?.message || "Failed to update lights");
        });
    } else {
      setDemoState((prev) => ({
        ...prev,
        room1Light: nextValue,
        room2Light: nextValue,
        room3Light: nextValue,
        lobbyLight: nextValue,
      }));
    }
  }, [anyLightOn, isAuthenticated, triggerBloomFlare]);

  const toggleDayNight = useCallback(() => {
    const nextNight = !state.nightMode;
    triggerSwitchFeedback(nextNight);
    triggerBloomFlare();

    if (isAuthenticated) {
      void firebaseService.updateSwitchState("nightMode", nextNight).catch((err: Error) => {
        toast.error(err?.message || "Failed to update mode");
      });
    } else {
      setDemoState((prev) => ({ ...prev, nightMode: nextNight }));
    }
  }, [isAuthenticated, state.nightMode, triggerBloomFlare]);

  const cycleFanSpeed = useCallback(() => {
    const currentEffective = state.room1Fan ? state.room1FanSpeed : 0;
    const nextSpeed = (currentEffective + 1) % 4;
    const nextFanOn = nextSpeed > 0;
    triggerSwitchFeedback(nextFanOn);

    if (isAuthenticated) {
      void firebaseService
        .updateMultipleSwitches({
          room1Fan: nextFanOn,
          room1FanSpeed: nextSpeed,
        })
        .catch((err: Error) => {
          toast.error(err?.message || "Failed to update fan speed");
        });
    } else {
      setDemoState((prev) => ({
        ...prev,
        room1Fan: nextFanOn,
        room1FanSpeed: nextSpeed,
      }));
    }
  }, [isAuthenticated, state.room1Fan, state.room1FanSpeed]);

  const effectiveFanSpeed = state.room1Fan ? Math.max(0, Math.min(3, state.room1FanSpeed)) : 0;

  return {
    state,
    anyLightOn,
    effectiveFanSpeed,
    isAuthenticated,
    isDemoMode: !isAuthenticated,
    flarePulse,
    toggleLight,
    toggleAllLights,
    toggleDayNight,
    cycleFanSpeed,
  };
}
