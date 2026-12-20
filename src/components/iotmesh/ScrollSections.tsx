import { useEffect, useRef, useState } from "react";
import { Link } from "react-router-dom";
import {
  ArrowUpRight,
  CircuitBoard,
  Cpu,
  DoorClosed,
  Gauge,
  Radar,
  Thermometer,
  Wifi,
  Wind,
} from "lucide-react";
import {
  createExploreCardZoomTimeline,
  createHardwareBlurTimeline,
  createProcessStepperTimeline,
  createThreeRowParallax,
  gsap,
} from "./animations";
import { ResponsiveRenderImage } from "./ResponsiveRenderImage";
import { HouseRenderCollection, RoomFocusKey } from "./types";

interface ScrollSectionsProps {
  renders: HouseRenderCollection;
  prefersReducedMotion: boolean;
  onFocusRoomFromSection: (room: RoomFocusKey) => void;
  onScrollToSection: (id: string) => void;
}

const PILLARS = [
  "Edge Node Sensing",
  "Sub-50ms Firebase Sync",
  "Zero-Latency Relay Control",
  "Autonomous Rule Engine",
  "Telegram Alerts & 2FA",
];

const PROCESS_STEPS = [
  {
    num: "01",
    title: "Sense",
    desc: "ESP32 and ESP8266 nodes sample DHT11, BMP180, MQ135, PIR, rain, and door states continuously.",
  },
  {
    num: "02",
    title: "Connect",
    desc: "Bi-directional Wi-Fi telemetry streams every state change to Firebase Realtime Database in milliseconds.",
  },
  {
    num: "03",
    title: "Control",
    desc: "Tactile 3D switching and dashboard relays command room lights, fan speeds, appliances, and door locks.",
  },
  {
    num: "04",
    title: "Automate",
    desc: "Deterministic edge and cloud rules trigger climate cooling, rain closures, and night-mode lockouts.",
  },
  {
    num: "05",
    title: "Protect",
    desc: "Instant Telegram alert broadcasts, hazardous gas warnings, and admin-gated 2FA lock security.",
  },
];

const HARDWARE_ITEMS = [
  {
    name: "ESP32 Hub",
    role: "Primary Coordinator",
    spec: "Dual-Core 240 MHz · Wi-Fi + BLE · OTA Firmware",
    bus: "Firebase RTDB",
    icon: Cpu,
  },
  {
    name: "ESP8266 Room Nodes",
    role: "Distributed Node",
    spec: "80 MHz Wi-Fi MCU · Isolated Relay & Sensor Banks",
    bus: "MQTT / RTDB",
    icon: Wifi,
  },
  {
    name: "Arduino Nano",
    role: "Co-Processor",
    spec: "ATmega328P · Analog Sensor & Relay Expansion",
    bus: "UART / I²C Bridge",
    icon: CircuitBoard,
  },
  {
    name: "DHT11",
    role: "Climate Sensor",
    spec: "Ambient Temperature 0–50 °C · Relative Humidity",
    bus: "Digital 1-Wire",
    icon: Thermometer,
  },
  {
    name: "BMP180",
    role: "Barometric Sensor",
    spec: "300–1100 hPa Pressure · Weather Trend Inference",
    bus: "I²C Bus",
    icon: Gauge,
  },
  {
    name: "MQ135",
    role: "Air Quality & Gas",
    spec: "CO₂, NH₃, Smoke & Combustible Vapor Thresholds",
    bus: "Analog ADC",
    icon: Wind,
  },
  {
    name: "PIR",
    role: "Motion Sensor",
    spec: "Passive Infrared Presence · Security Intrusion Log",
    bus: "GPIO Interrupt",
    icon: Radar,
  },
  {
    name: "Door Sensor",
    role: "Perimeter Lock",
    spec: "Magnetic Reed State & Servo Lock Actuation",
    bus: "PWM / GPIO",
    icon: DoorClosed,
  },
];

export function ScrollSections({
  renders,
  prefersReducedMotion,
  onFocusRoomFromSection,
  onScrollToSection,
}: ScrollSectionsProps) {
  const [activePillar, setActivePillar] = useState(0);

  const rootRef = useRef<HTMLDivElement>(null);
  const zoomTriggerRef = useRef<HTMLDivElement>(null);
  const zoomCardRef = useRef<HTMLDivElement>(null);
  const zoomBtnRef = useRef<HTMLButtonElement>(null);

  const threeRowTriggerRef = useRef<HTMLDivElement>(null);
  const threeRowCardRefs = useRef<(HTMLDivElement | null)[]>([]);

  const stepperSectionRef = useRef<HTMLElement>(null);
  const floatingCardRef = useRef<HTMLDivElement>(null);
  const floatingImgRefs = useRef<(HTMLDivElement | null)[]>([]);
  const stepRowRefs = useRef<(HTMLDivElement | null)[]>([]);
  const stepDescRefs = useRef<(HTMLParagraphElement | null)[]>([]);

  const hardwareRowRefs = useRef<(HTMLDivElement | null)[]>([]);

  useEffect(() => {
    const ctx = gsap.context(() => {
      if (zoomTriggerRef.current && zoomCardRef.current) {
        createExploreCardZoomTimeline({
          triggerEl: zoomTriggerRef.current,
          cardEl: zoomCardRef.current,
          buttonEl: zoomBtnRef.current,
          prefersReducedMotion,
        });
      }

      if (threeRowTriggerRef.current) {
        createThreeRowParallax(
          threeRowTriggerRef.current,
          threeRowCardRefs.current.filter(Boolean) as HTMLElement[],
          prefersReducedMotion
        );
      }

      if (stepperSectionRef.current && floatingCardRef.current) {
        createProcessStepperTimeline({
          sectionEl: stepperSectionRef.current,
          floatingCardEl: floatingCardRef.current,
          floatingImages: floatingImgRefs.current.filter(Boolean) as HTMLElement[],
          stepRows: stepRowRefs.current.filter(Boolean) as HTMLElement[],
          stepDescs: stepDescRefs.current.filter(Boolean) as HTMLElement[],
          prefersReducedMotion,
        });
      }

      createHardwareBlurTimeline(
        hardwareRowRefs.current.filter(Boolean) as HTMLElement[],
        prefersReducedMotion
      );
    }, rootRef);

    return () => ctx.revert();
  }, [prefersReducedMotion]);

  return (
    <div ref={rootRef} className="relative z-10">
      {/* 4a) LIGHT SECTION — Architectural Statement + Zooming Explore Card */}
      <section className="bg-[#f2f2f0] text-black pt-28 pb-20 sm:pt-36 sm:pb-28 px-5 sm:px-10 md:px-14">
        <div className="mx-auto max-w-6xl text-center">
          <p className="text-[11px] uppercase tracking-[0.24em] text-black/50">
            Architectural Automation
          </p>
          <h2 className="mt-5 font-light tracking-[-0.035em] text-black text-4xl sm:text-6xl md:text-[4.4rem] leading-[1.03]">
            Where Precision
            <br />
            Meets Intelligence
          </h2>
        </div>

        <div
          ref={zoomTriggerRef}
          className="mt-14 sm:mt-20 flex justify-center overflow-hidden"
        >
          <div
            ref={zoomCardRef}
            className="group relative w-full max-w-[1280px] aspect-[4/3] sm:aspect-[16/10] overflow-hidden bg-black shadow-[0_32px_90px_rgba(0,0,0,0.16)] will-change-transform"
          >
            <ResponsiveRenderImage
              asset={renders.exploreCard}
              sizes="(max-width: 768px) 95vw, 1280px"
              className="h-full w-full"
              imgClassName="transition-transform duration-700 ease-out group-hover:scale-[1.03]"
            />
            {/* Soft bottom-only dark gradient */}
            <div
              className="pointer-events-none absolute inset-x-0 bottom-0 h-1/3"
              style={{
                background:
                  "linear-gradient(to top, rgba(0,0,0,0.55) 0%, rgba(0,0,0,0) 100%)",
              }}
            />
            <button
              ref={zoomBtnRef}
              type="button"
              onClick={() => onScrollToSection("rooms")}
              className="absolute left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2 inline-flex items-center gap-2.5 bg-black/80 backdrop-blur-md text-white px-6 py-3 text-[11px] uppercase tracking-[0.22em] border border-white/20 transition-colors hover:bg-[#ffb457] hover:text-black hover:border-[#ffb457]"
            >
              <span>EXPLORE</span>
              <ArrowUpRight className="h-3.5 w-3.5" />
            </button>
          </div>
        </div>

        {/* Engineering Pillars + Mission Split */}
        <div className="mx-auto max-w-7xl mt-20 sm:mt-28 grid grid-cols-1 md:grid-cols-12 gap-10 items-start">
          <div className="md:col-span-5 space-y-2">
            {PILLARS.map((pillar, idx) => (
              <button
                key={pillar}
                type="button"
                onMouseEnter={() => setActivePillar(idx)}
                onClick={() => setActivePillar(idx)}
                className={`block text-left text-xl sm:text-2xl font-light tracking-[-0.02em] transition-colors duration-300 ${
                  activePillar === idx
                    ? "text-black"
                    : "text-black/30 hover:text-black/70"
                }`}
              >
                {pillar}
              </button>
            ))}
          </div>
          <div className="md:col-span-7 md:pl-12">
            <p className="text-xl sm:text-2xl md:text-[1.75rem] font-light leading-[1.38] tracking-[-0.02em] text-black/85 max-w-2xl">
              Our platform bridges embedded silicon and calm architectural living
              — sub-second telemetry, tactile 3D switching, and resilient safety
              across every room.
            </p>
          </div>
        </div>

        {/* 4b) THREE-IMAGE ROW — Living Room, Kitchen & Lobby, Terrace */}
        <div
          id="rooms"
          ref={threeRowTriggerRef}
          className="mx-auto max-w-[1440px] mt-20 sm:mt-28 grid grid-cols-1 md:grid-cols-3 gap-5 sm:gap-6 pb-8"
        >
          {renders.roomCards.map((card, idx) => {
            const targetFocus: RoomFocusKey =
              card.id === "living"
                ? "room1"
                : card.id === "kitchen"
                  ? "lobby"
                  : "room3";

            return (
              <div
                key={card.id}
                ref={(el) => {
                  threeRowCardRefs.current[idx] = el;
                }}
                onClick={() => onFocusRoomFromSection(targetFocus)}
                role="button"
                tabIndex={0}
                onKeyDown={(e) => {
                  if (e.key === "Enter" || e.key === " ") {
                    e.preventDefault();
                    onFocusRoomFromSection(targetFocus);
                  }
                }}
                className="group relative aspect-[4/5] overflow-hidden bg-black cursor-pointer will-change-transform"
              >
                <ResponsiveRenderImage
                  asset={card.asset}
                  sizes="(max-width: 768px) 95vw, 32vw"
                  className="h-full w-full"
                  imgClassName="transition-transform duration-700 ease-out group-hover:scale-105"
                />
                {/* Soft dark gradient only at the bottom for label legibility */}
                <div
                  className="pointer-events-none absolute inset-x-0 bottom-0 h-44 transition-opacity duration-500 group-hover:opacity-95"
                  style={{
                    background:
                      "linear-gradient(to top, rgba(0,0,0,0.85) 0%, rgba(0,0,0,0.35) 55%, rgba(0,0,0,0) 100%)",
                  }}
                />
                <div className="absolute inset-x-0 bottom-0 p-6 flex items-end justify-between">
                  <div>
                    <p className="text-[10px] uppercase tracking-[0.2em] text-white/70 translate-y-1 opacity-0 transition-all duration-300 group-hover:translate-y-0 group-hover:opacity-100">
                      {card.subtitle}
                    </p>
                    <h3 className="mt-1.5 text-2xl sm:text-[1.65rem] font-light tracking-[-0.02em] text-white uppercase">
                      {card.label}
                    </h3>
                  </div>
                  <span className="inline-flex h-9 w-9 items-center justify-center rounded-full border border-white/25 text-white transition-all duration-300 group-hover:border-[#ffb457] group-hover:bg-[#ffb457] group-hover:text-black">
                    <ArrowUpRight className="h-4 w-4" />
                  </span>
                </div>
              </div>
            );
          })}
        </div>
      </section>

      {/* 4c) PROCESS STEPPER ON PURE BLACK — 01 / Sense -> 05 / Protect */}
      <section
        id="automation"
        ref={stepperSectionRef}
        className="relative min-h-screen bg-black text-white flex flex-col justify-center overflow-hidden py-24 px-5 sm:px-10 md:px-16"
      >
        <p className="relative z-20 text-center text-[11px] uppercase tracking-[0.24em] text-white/45 mb-10 sm:mb-14">
          System Workflow
        </p>

        <div
          ref={floatingCardRef}
          className="pointer-events-none absolute left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2 z-10 w-[230px] sm:w-[320px] md:w-[360px] aspect-[4/5] overflow-hidden border border-white/10 shadow-[0_40px_100px_rgba(0,0,0,0.9)] will-change-transform"
        >
          {renders.stepperCards.map((asset, idx) => (
            <div
              key={asset.slug + idx}
              ref={(el) => {
                floatingImgRefs.current[idx] = el;
              }}
              className="absolute inset-0 h-full w-full opacity-0"
            >
              <ResponsiveRenderImage
                asset={asset}
                sizes="360px"
                className="h-full w-full"
              />
            </div>
          ))}
          <div className="pointer-events-none absolute inset-0 bg-black/30" />
        </div>

        <div className="relative z-20 mx-auto w-full max-w-4xl flex flex-col items-center text-center space-y-3 sm:space-y-4">
          {PROCESS_STEPS.map((step, idx) => (
            <div
              key={step.num}
              ref={(el) => {
                stepRowRefs.current[idx] = el;
              }}
              className="w-full py-1"
            >
              <h3 className="font-light tracking-[-0.035em] text-4xl sm:text-6xl md:text-[4.6rem] leading-[1.06] text-white">
                <span className="text-[#ffb457]/90">{step.num}</span>{" "}
                <span className="text-white/40">/</span> {step.title}
              </h3>
              <p
                ref={(el) => {
                  stepDescRefs.current[idx] = el;
                }}
                className="mx-auto mt-2 max-w-lg text-xs sm:text-sm font-light text-white/70 leading-relaxed"
              >
                {step.desc}
              </p>
            </div>
          ))}
        </div>
      </section>

      {/* 4d) "THE HARDWARE" LIST ON LIGHT BACKGROUND */}
      <section
        id="sensors"
        className="bg-[#f2f2f0] text-black py-24 sm:py-36 px-5 sm:px-10 md:px-14"
      >
        <div className="mx-auto max-w-7xl">
          <div className="flex flex-col md:flex-row md:items-end justify-between gap-6 pb-14 sm:pb-20 border-b border-black/15">
            <div>
              <p className="text-[11px] uppercase tracking-[0.24em] text-black/45 mb-4">
                Embedded Silicon &amp; Sensing
              </p>
              <h2 className="font-light tracking-[-0.035em] text-5xl sm:text-6xl md:text-[4.5rem] leading-[1.02]">
                The Hardware
              </h2>
            </div>
            <p className="max-w-sm text-sm sm:text-base font-light text-black/70 leading-relaxed">
              Every node is engineered for deterministic actuation, local fail-safe
              operation, and instant cloud synchronization.
            </p>
          </div>

          <div className="divide-y divide-black/12">
            {HARDWARE_ITEMS.map((item, idx) => {
              const Icon = item.icon;
              return (
                <div
                  key={item.name}
                  ref={(el) => {
                    hardwareRowRefs.current[idx] = el;
                  }}
                  className="grid grid-cols-1 md:grid-cols-12 items-center gap-4 sm:gap-6 py-7 sm:py-9 will-change-[filter,transform,opacity]"
                >
                  <div className="md:col-span-4 flex items-center gap-4">
                    <div className="flex h-12 w-12 shrink-0 items-center justify-center border border-black/15 bg-white/70 text-black">
                      <Icon className="h-5 w-5 stroke-[1.5]" />
                    </div>
                    <div>
                      <p className="text-[10px] uppercase tracking-[0.2em] text-black/45">
                        {item.role}
                      </p>
                      <h3 className="mt-0.5 text-xl sm:text-2xl font-light tracking-[-0.02em] text-black">
                        {item.name}
                      </h3>
                    </div>
                  </div>

                  <div className="md:col-span-5">
                    <p className="text-sm sm:text-base font-light text-black/75">
                      {item.spec}
                    </p>
                  </div>

                  <div className="md:col-span-3 md:text-right">
                    <span className="inline-flex items-center gap-2 text-[11px] uppercase tracking-[0.18em] text-black/60">
                      <span className="h-1.5 w-1.5 rounded-full bg-[#ffb457]" />
                      {item.bus}
                    </span>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      </section>

      {/* 4e) FOOTER / CONTACT SPLIT BLOCK */}
      <footer
        id="security"
        className="bg-black text-white grid grid-cols-1 lg:grid-cols-12 min-h-[78vh]"
      >
        <div className="lg:col-span-6 bg-[#f2f2f0] p-6 sm:p-12 md:p-16 flex flex-col justify-between">
          <div className="bg-white text-black p-8 sm:p-12 shadow-[0_24px_70px_rgba(0,0,0,0.08)]">
            <p className="text-[11px] uppercase tracking-[0.22em] text-black/45">
              Live Control &amp; 2FA Security
            </p>
            <h2 className="mt-4 font-light tracking-[-0.03em] text-3xl sm:text-5xl leading-[1.06]">
              Your home,
              <br />
              always in reach.
            </h2>
            <p className="mt-5 text-sm sm:text-base font-light text-black/70 max-w-md leading-relaxed">
              Sign in to control live ESP32 room relays, monitor real-time sensor
              telemetry, or subscribe to instant Telegram security alerts.
            </p>

            <div className="mt-9 flex flex-wrap gap-3">
              <Link
                to="/auth"
                className="inline-flex items-center gap-2.5 bg-black text-white px-6 py-3.5 text-[11px] uppercase tracking-[0.2em] font-medium transition-colors hover:bg-[#ffb457] hover:text-black"
              >
                <span>Open Dashboard</span>
                <ArrowUpRight className="h-3.5 w-3.5" />
              </Link>
              <Link
                to="/telegram"
                className="inline-flex items-center gap-2.5 border border-black/20 bg-transparent text-black px-6 py-3.5 text-[11px] uppercase tracking-[0.2em] font-medium transition-colors hover:border-black hover:bg-black/5"
              >
                <span>Join Telegram alerts</span>
                <ArrowUpRight className="h-3.5 w-3.5" />
              </Link>
            </div>
          </div>

          <div className="mt-10 pt-6 border-t border-black/10 flex flex-wrap items-center justify-between gap-4 text-[11px] uppercase tracking-[0.18em] text-black/50">
            <span>IoTMesh © {new Date().getFullYear()}</span>
            <div className="flex items-center gap-6">
              <Link to="/auth" className="hover:text-black transition-colors">
                Login
              </Link>
              <Link to="/telegram" className="hover:text-black transition-colors">
                Telegram
              </Link>
              <button
                type="button"
                onClick={() => onScrollToSection("explore")}
                className="hover:text-black transition-colors"
              >
                Back to top
              </button>
            </div>
          </div>
        </div>

        <div className="group lg:col-span-6 relative min-h-[380px] lg:min-h-full overflow-hidden bg-black">
          <ResponsiveRenderImage
            asset={renders.footerPhoto}
            sizes="(max-width: 1024px) 100vw, 50vw"
            className="h-full w-full"
            imgClassName="transition-transform duration-700 ease-out group-hover:scale-[1.02]"
          />
          <div
            className="pointer-events-none absolute inset-x-0 bottom-0 h-44"
            style={{
              background:
                "linear-gradient(to top, rgba(0,0,0,0.8) 0%, rgba(0,0,0,0) 100%)",
            }}
          />
          <div className="absolute bottom-8 left-8 right-8 flex items-end justify-between text-white/80">
            <div>
              <p className="text-[10px] uppercase tracking-[0.22em] text-[#ffb457]">
                IoTMesh Architecture
              </p>
              <p className="mt-1 text-sm font-light text-white/75">
                ESP32 · Firebase Realtime DB · Telegram Bot API
              </p>
            </div>
          </div>
        </div>
      </footer>
    </div>
  );
}
