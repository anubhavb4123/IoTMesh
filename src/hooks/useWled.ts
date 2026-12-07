import { useEffect, useMemo, useRef, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  WledClient,
  WLED_MAX_TIMER_SLOTS,
  WLED_PRESET_TURN_OFF,
  WLED_PRESET_TURN_ON,
  getMainSegment,
  getRemainingTimerSeconds,
  getWledEndpoint,
  isClockOutOfSync,
  resetWledEndpoint,
  setWledEndpoint,
  type WledFullData,
  type WledSegmentUpdate,
  type WledTimerSlot,
  type WledUpdate,
} from "@/lib/wled";
import { sounds } from "@/lib/sounds";
import { haptic } from "@/lib/haptic";
import { toast } from "sonner";

function getErrorMessage(error: unknown): string {
  return error instanceof Error ? error.message : String(error);
}

export interface StartWledTimerParams {
  durationMinutes: number;
  mode: number; // 0=Instant, 1=Fade, 2=Color Fade, 3=Sunrise
  targetBri: number; // 0-255
  turnOnFirst?: boolean;
}

export interface CreateWledScheduleParams {
  hour: number;
  min: number;
  dow: number;
  actionType: "on" | "off" | "preset" | "current";
  presetId?: number;
  newPresetName?: string;
}

export function useWled({ includePresets = false, includeConfig = false } = {}) {
  const [endpoint, setEndpointState] = useState(getWledEndpoint);
  const [nowMs, setNowMs] = useState(() => Date.now());
  const [scheduleBusy, setScheduleBusy] = useState(false);
  const autoSyncedEndpointRef = useRef<string | null>(null);
  const zeroRefreshTriggeredRef = useRef(false);

  const queryClient = useQueryClient();
  const queryKey = useMemo(() => ["wled", endpoint] as const, [endpoint]);
  const configQueryKey = useMemo(() => ["wled-config", endpoint] as const, [endpoint]);
  const presetsQueryKey = useMemo(() => ["wled-presets", endpoint] as const, [endpoint]);
  const client = useMemo(() => new WledClient(endpoint), [endpoint]);

  const device = useQuery({
    queryKey,
    queryFn: ({ signal }) => client.getFull(signal),
    retry: false,
    refetchInterval: 5000,
  });

  const presets = useQuery({
    queryKey: presetsQueryKey,
    queryFn: ({ signal }) => client.getPresets(signal),
    enabled: includePresets && device.isSuccess,
    retry: false,
  });

  const config = useQuery({
    queryKey: configQueryKey,
    queryFn: ({ signal }) => client.getConfig(signal),
    enabled: includeConfig && device.isSuccess,
    retry: false,
  });

  const mutation = useMutation({
    scope: { id: `wled:${endpoint}` },
    mutationFn: (update: WledUpdate) => client.updateState(update),
    onSuccess: async (confirmedState) => {
      await queryClient.cancelQueries({ queryKey, exact: true });
      queryClient.setQueryData<WledFullData>(queryKey, (previous) =>
        previous ? { ...previous, state: confirmedState } : previous,
      );
    },
    onError: () => {
      void queryClient.invalidateQueries({ queryKey, exact: true });
    },
  });

  const state = device.data?.state;
  const info = device.data?.info;
  const effects = device.data?.effects ?? [];
  const palettes = device.data?.palettes ?? [];
  const segment = getMainSegment(state);
  const currentEffectId = segment?.fx ?? 0;
  const currentPaletteId = segment?.pal ?? 0;
  const connected = device.isSuccess;
  const primaryColor = segment?.col?.[0] ?? [255, 160, 0];
  const schedules: WledTimerSlot[] = config.data?.timers?.ins ?? [];
  const ntpConfig = config.data?.if?.ntp;
  const clockNeedsSync = connected && isClockOutOfSync(info, ntpConfig);

  // Smooth 1s countdown ticker while WLED hardware timer (nl) is active
  const timerActive = connected && !!state?.nl?.on;
  useEffect(() => {
    if (!timerActive) {
      zeroRefreshTriggeredRef.current = false;
      return;
    }
    setNowMs(Date.now());
    const id = setInterval(() => {
      setNowMs(Date.now());
    }, 1000);
    return () => clearInterval(id);
  }, [timerActive]);

  const remainingTimerSeconds = timerActive
    ? getRemainingTimerSeconds(state?.nl, device.dataUpdatedAt, nowMs)
    : 0;

  // Refresh state right when countdown reaches 0 so UI reflects power/brightness change
  useEffect(() => {
    if (timerActive && remainingTimerSeconds === 0 && !zeroRefreshTriggeredRef.current) {
      zeroRefreshTriggeredRef.current = true;
      const t = setTimeout(() => {
        void queryClient.invalidateQueries({ queryKey, exact: true });
      }, 600);
      return () => clearTimeout(t);
    }
  }, [timerActive, remainingTimerSeconds, queryClient, queryKey]);

  // Auto-sync NTP & timezone once per connected session when config is loaded
  useEffect(() => {
    if (
      !includeConfig ||
      !connected ||
      !config.isSuccess ||
      autoSyncedEndpointRef.current === endpoint
    ) {
      return;
    }
    autoSyncedEndpointRef.current = endpoint;
    if (isClockOutOfSync(info, config.data?.if?.ntp)) {
      void client
        .syncClockAndTimezone(config.data?.if?.ntp)
        .then(async () => {
          await Promise.all([
            queryClient.invalidateQueries({ queryKey: configQueryKey, exact: true }),
            queryClient.invalidateQueries({ queryKey, exact: true }),
          ]);
        })
        .catch(() => {
          // Non-fatal; user can still click Sync Clock manually
        });
    }
  }, [includeConfig, connected, config.isSuccess, endpoint, info, config.data?.if?.ntp, queryClient, client, configQueryKey, queryKey]);

  const refresh = () => {
    void device.refetch();
    if (includePresets && connected) void presets.refetch();
    if (includeConfig && connected) void config.refetch();
  };

  const updateEndpoint = (value: string) => {
    try {
      const next = setWledEndpoint(value);
      autoSyncedEndpointRef.current = null;
      setEndpointState(next);
      if (next === endpoint) refresh();
      return true;
    } catch (error) {
      toast.error(getErrorMessage(error));
      return false;
    }
  };

  const resetEndpoint = () => {
    const next = resetWledEndpoint();
    autoSyncedEndpointRef.current = null;
    setEndpointState(next);
    if (next === endpoint) refresh();
    return next;
  };

  const send = async (update: WledUpdate, failureMessage: string) => {
    if (!connected) return false;
    try {
      await mutation.mutateAsync(update);
      return true;
    } catch (error) {
      toast.error(failureMessage, { description: getErrorMessage(error) });
      return false;
    }
  };

  const updateSegment = (
    update: Omit<WledSegmentUpdate, "id">,
    failureMessage: string,
  ) => {
    if (!segment) return Promise.resolve(false);
    return send({ seg: [{ ...update, id: segment.id }] }, failureMessage);
  };

  const togglePower = async () => {
    if (!state || mutation.isPending) return;
    haptic.medium();
    sounds.click();
    const on = !state.on;
    const applied = await send({ on }, "Failed to change LED power");
    if (applied) {
      if (on) sounds.toggleOn();
      else sounds.toggleOff();
    } else {
      haptic.error();
    }
  };

  const setScene = async (scene: {
    color: [number, number, number];
    effect: string;
    speed: number;
    intensity: number;
    brightness: number;
  }) => {
    if (!segment) return false;
    const effect = effects.findIndex((name) => name.toLowerCase() === scene.effect.toLowerCase());
    return send({
      on: true,
      bri: scene.brightness,
      seg: [{
        id: segment.id,
        on: true,
        col: [scene.color],
        fx: Math.max(0, effect),
        sx: scene.speed,
        ix: scene.intensity,
        pal: 0,
      }],
    }, "Failed to apply lighting scene");
  };

  const scheduleFollowUpTimerPoll = () => {
    setTimeout(() => {
      void queryClient.invalidateQueries({ queryKey, exact: true });
    }, 350);
  };

  const startTimer = async ({
    durationMinutes,
    mode,
    targetBri,
    turnOnFirst = false,
  }: StartWledTimerParams): Promise<boolean> => {
    if (!connected) return false;
    const dur = Math.max(1, Math.min(255, Math.round(durationMinutes)));
    const tbri = Math.max(0, Math.min(255, Math.round(targetBri)));
    // WLED cancels nl immediately if current bri == tbri, so auto-OFF timers need the strip ON first.
    const shouldTurnOn = turnOnFirst || (tbri === 0 && !state?.on);
    if (state?.nl?.on) {
      // Reset WLED's internal nightlightStartTime so the new duration starts cleanly from now.
      const resetOk = await send({ nl: { on: false } }, "Failed to reset active Pixel LED timer");
      if (!resetOk) return false;
      await new Promise((resolve) => setTimeout(resolve, 150));
    }
    const payload: WledUpdate = {
      ...(shouldTurnOn ? { on: true, ...(state?.bri === 0 ? { bri: 255 } : {}) } : {}),
      nl: { on: true, dur, mode, tbri },
    };
    const ok = await send(payload, "Failed to start Pixel LED timer");
    if (ok) {
      zeroRefreshTriggeredRef.current = false;
      scheduleFollowUpTimerPoll();
      haptic.medium();
      sounds.success();
    }
    return ok;
  };

  const extendTimer = async (additionalMinutes: number): Promise<boolean> => {
    if (!connected || !state?.nl?.on) return false;
    const currentRemainingMin = Math.max(1, Math.ceil(remainingTimerSeconds / 60));
    const nextDur = Math.max(1, Math.min(255, currentRemainingMin + additionalMinutes));
    const mode = state.nl.mode ?? 0;
    const tbri = state.nl.tbri ?? 0;
    const resetOk = await send({ nl: { on: false } }, "Failed to extend Pixel LED timer");
    if (!resetOk) return false;
    await new Promise((resolve) => setTimeout(resolve, 150));
    const ok = await send(
      {
        nl: {
          on: true,
          dur: nextDur,
          mode,
          tbri,
        },
      },
      "Failed to extend Pixel LED timer",
    );
    if (ok) {
      zeroRefreshTriggeredRef.current = false;
      scheduleFollowUpTimerPoll();
      haptic.tick();
      sounds.success();
      toast.success(`Extended Pixel LED timer (${nextDur}m total)`);
    }
    return ok;
  };

  const cancelTimer = async (): Promise<boolean> => {
    if (!connected) return false;
    const ok = await send({ nl: { on: false } }, "Failed to cancel Pixel LED timer");
    if (ok) {
      scheduleFollowUpTimerPoll();
      haptic.medium();
      sounds.click();
      toast.success("Pixel LED timer cancelled");
    }
    return ok;
  };

  const syncClock = async (): Promise<boolean> => {
    if (!connected || scheduleBusy) return false;
    setScheduleBusy(true);
    try {
      const freshCfg = await client.getConfig();
      await client.syncClockAndTimezone(freshCfg.if?.ntp);
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: configQueryKey, exact: true }),
        queryClient.invalidateQueries({ queryKey, exact: true }),
      ]);
      haptic.tick();
      sounds.success();
      toast.success("ESP32 clock & timezone synced");
      return true;
    } catch (error) {
      toast.error("Failed to sync ESP32 clock", { description: getErrorMessage(error) });
      return false;
    } finally {
      setScheduleBusy(false);
    }
  };

  const saveCurrentPreset = async (name: string): Promise<number | null> => {
    if (!connected || scheduleBusy) return null;
    setScheduleBusy(true);
    try {
      const existing = await client.getPresets();
      const used = new Set(existing.map((p) => p.id));
      let nextId = 1;
      while (nextId <= 248 && used.has(nextId)) nextId++;
      if (nextId > 248) throw new Error("Maximum WLED preset limit (248) reached.");

      const cleanName = name.trim() || `Look ${nextId}`;
      await client.saveCurrentStateAsPreset(nextId, cleanName);
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: presetsQueryKey, exact: true }),
        queryClient.invalidateQueries({ queryKey, exact: true }),
      ]);
      sounds.success();
      haptic.medium();
      toast.success(`Saved preset "${cleanName}" (#${nextId})`);
      return nextId;
    } catch (error) {
      toast.error("Failed to save preset", { description: getErrorMessage(error) });
      return null;
    } finally {
      setScheduleBusy(false);
    }
  };

  const deletePreset = async (id: number): Promise<boolean> => {
    if (!connected || scheduleBusy) return false;
    setScheduleBusy(true);
    try {
      await client.deletePreset(id);
      await queryClient.invalidateQueries({ queryKey: presetsQueryKey, exact: true });
      haptic.tick();
      sounds.click();
      toast.success(`Deleted preset #${id}`);
      return true;
    } catch (error) {
      toast.error("Failed to delete preset", { description: getErrorMessage(error) });
      return false;
    } finally {
      setScheduleBusy(false);
    }
  };

  const createSchedule = async ({
    hour,
    min,
    dow,
    actionType,
    presetId,
    newPresetName,
  }: CreateWledScheduleParams): Promise<boolean> => {
    if (!connected || scheduleBusy) return false;
    if ((dow & 127) === 0) {
      toast.error("Select at least one day of the week");
      return false;
    }

    setScheduleBusy(true);
    try {
      const freshCfg = await client.getConfig();
      const currentSlots = freshCfg.timers?.ins ?? [];
      if (currentSlots.length >= WLED_MAX_TIMER_SLOTS) {
        throw new Error(`WLED supports at most ${WLED_MAX_TIMER_SLOTS} schedules.`);
      }

      if (isClockOutOfSync(info, freshCfg.if?.ntp)) {
        await client.syncClockAndTimezone(freshCfg.if?.ntp);
      }

      let macro = 0;
      if (actionType === "on") {
        macro = await client.ensureActionPreset("on", state);
      } else if (actionType === "off") {
        macro = await client.ensureActionPreset("off", state);
      } else if (actionType === "current") {
        const existing = await client.getPresets();
        const used = new Set(existing.map((p) => p.id));
        let nextId = 1;
        while (nextId <= 248 && used.has(nextId)) nextId++;
        if (nextId > 248) throw new Error("Maximum WLED preset limit (248) reached.");
        const cleanName = newPresetName?.trim() || `Schedule Look ${nextId}`;
        await client.saveCurrentStateAsPreset(nextId, cleanName);
        macro = nextId;
      } else if (actionType === "preset" && presetId && presetId >= 1) {
        macro = presetId;
      }

      if (macro < 1) {
        throw new Error("Please select a valid preset or action.");
      }

      const nextSlot: WledTimerSlot = {
        en: 1,
        hour,
        min,
        macro,
        dow: dow & 127,
        start: { mon: 1, day: 1 },
        end: { mon: 12, day: 31 },
      };

      await client.updateConfig({
        timers: {
          ins: [...currentSlots, nextSlot],
        },
      });

      await Promise.all([
        queryClient.invalidateQueries({ queryKey: configQueryKey, exact: true }),
        queryClient.invalidateQueries({ queryKey: presetsQueryKey, exact: true }),
        queryClient.invalidateQueries({ queryKey, exact: true }),
      ]);

      haptic.medium();
      sounds.success();
      toast.success("Pixel LED hardware schedule saved on ESP32");
      return true;
    } catch (error) {
      haptic.error();
      sounds.error();
      toast.error("Failed to save Pixel LED schedule", { description: getErrorMessage(error) });
      return false;
    } finally {
      setScheduleBusy(false);
    }
  };

  const mutateScheduleSlots = async (
    transform: (slots: WledTimerSlot[]) => WledTimerSlot[],
    successMessage: string,
    failureMessage: string,
  ): Promise<boolean> => {
    if (!connected || scheduleBusy) return false;
    setScheduleBusy(true);
    try {
      const freshCfg = await client.getConfig();
      const nextSlots = transform(freshCfg.timers?.ins ?? []);
      await client.updateConfig({ timers: { ins: nextSlots } });
      await queryClient.invalidateQueries({ queryKey: configQueryKey, exact: true });
      haptic.tick();
      sounds.click();
      toast.success(successMessage);
      return true;
    } catch (error) {
      toast.error(failureMessage, { description: getErrorMessage(error) });
      return false;
    } finally {
      setScheduleBusy(false);
    }
  };

  const toggleSchedule = (index: number, enabled: boolean) =>
    mutateScheduleSlots(
      (slots) =>
        slots.map((slot, i) => (i === index ? { ...slot, en: enabled ? 1 : 0 } : slot)),
      enabled ? "Pixel LED schedule enabled" : "Pixel LED schedule paused",
      "Failed to update schedule",
    );

  const updateSchedule = async (index: number, updated: WledTimerSlot): Promise<boolean> => {
    if (!connected || scheduleBusy) return false;
    setScheduleBusy(true);
    try {
      if (updated.macro === WLED_PRESET_TURN_ON) {
        await client.ensureActionPreset("on", state);
      } else if (updated.macro === WLED_PRESET_TURN_OFF) {
        await client.ensureActionPreset("off", state);
      }
      const freshCfg = await client.getConfig();
      const nextSlots = (freshCfg.timers?.ins ?? []).map((slot, i) =>
        i === index ? { ...updated, dow: updated.dow & 127 } : slot,
      );
      await client.updateConfig({ timers: { ins: nextSlots } });
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: configQueryKey, exact: true }),
        queryClient.invalidateQueries({ queryKey: presetsQueryKey, exact: true }),
      ]);
      haptic.tick();
      sounds.click();
      toast.success("Pixel LED schedule updated");
      return true;
    } catch (error) {
      toast.error("Failed to update schedule", { description: getErrorMessage(error) });
      return false;
    } finally {
      setScheduleBusy(false);
    }
  };

  const deleteSchedule = (index: number) =>
    mutateScheduleSlots(
      (slots) => slots.filter((_, i) => i !== index),
      "Pixel LED schedule deleted",
      "Failed to delete schedule",
    );

  const triggerScheduleNow = async (slot: WledTimerSlot): Promise<boolean> => {
    if (!connected) return false;
    const ok = await send({ ps: slot.macro }, "Failed to trigger schedule preset");
    if (ok) {
      haptic.medium();
      sounds.success();
      toast.success(`Executed Preset #${slot.macro}`);
    }
    return ok;
  };

  return {
    endpoint,
    state,
    info,
    segment,
    effects,
    palettes,
    presets: presets.data,
    presetsError: presets.isError,
    config: config.data,
    schedules,
    ntpConfig,
    clockNeedsSync,
    remainingTimerSeconds,
    connected,
    loading: device.isFetching,
    busy: mutation.isPending,
    scheduleBusy,
    error: device.error?.message,
    lastSeen: device.dataUpdatedAt ? new Date(device.dataUpdatedAt) : null,
    primaryColor,
    currentEffectId,
    currentEffectName: effects[currentEffectId] || `Effect ${currentEffectId}`,
    currentPaletteId,
    currentPaletteName: palettes[currentPaletteId] || `Palette ${currentPaletteId}`,
    togglePower,
    setBrightness: (bri: number) => send({ bri }, "Failed to set brightness"),
    setColor: (r: number, g: number, b: number) =>
      updateSegment({ col: [[r, g, b]] }, "Failed to set LED color"),
    setEffect: (fx: number) => updateSegment({ fx }, "Failed to set effect"),
    setSpeed: (sx: number) => updateSegment({ sx }, "Failed to set animation speed"),
    setIntensity: (ix: number) => updateSegment({ ix }, "Failed to set effect intensity"),
    setPalette: (pal: number) => updateSegment({ pal }, "Failed to set palette"),
    setPreset: (ps: number) => send({ ps }, "Failed to apply preset"),
    setNightlight: () =>
      startTimer({ durationMinutes: 30, mode: 1, targetBri: 0 }),
    startTimer,
    extendTimer,
    cancelTimer,
    syncClock,
    saveCurrentPreset,
    deletePreset,
    createSchedule,
    toggleSchedule,
    updateSchedule,
    deleteSchedule,
    triggerScheduleNow,
    setScene,
    updateEndpoint,
    resetEndpoint,
    refresh,
  };
}

export function useWledSlider(value: number, commit: (value: number) => Promise<boolean>) {
  const [draft, setDraft] = useState<number | null>(null);
  const revision = useRef(0);

  return {
    value: draft ?? value,
    onValueChange: ([next]: number[]) => {
      revision.current++;
      setDraft(next);
    },
    onValueCommit: async ([next]: number[]) => {
      // Radix calls the commit callback before onValueChange for keyboard input.
      await Promise.resolve();
      const id = revision.current;
      await commit(next);
      if (revision.current === id) setDraft(null);
    },
    onPointerCancel: () => {
      revision.current++;
      setDraft(null);
    },
  };
}
