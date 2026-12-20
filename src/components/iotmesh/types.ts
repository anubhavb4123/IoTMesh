export type RoomFocusKey = "overview" | "room1" | "room2" | "room3" | "lobby";

export type LightControlKey = "room1Light" | "room2Light" | "room3Light" | "lobbyLight";

export interface HouseLightState {
  room1Light: boolean;
  room2Light: boolean;
  room3Light: boolean;
  lobbyLight: boolean;
  room1Fan: boolean;
  room1FanSpeed: number; // 0..3
  lock: boolean;
  nightMode: boolean;
}

export interface CameraTargetPreset {
  id: RoomFocusKey;
  label: string;
  position: [number, number, number];
  target: [number, number, number];
}

export interface RenderAsset {
  slug: string;
  src: string;
  srcSet: string;
  blurDataUrl: string;
  alt: string;
}

export interface HouseRenderCollection {
  introCards: RenderAsset[];
  exploreCard: RenderAsset;
  roomCards: {
    id: string;
    label: string;
    subtitle: string;
    asset: RenderAsset;
  }[];
  stepperCards: RenderAsset[];
  footerPhoto: RenderAsset;
}

export const ROOM_CAMERA_PRESETS: Record<RoomFocusKey, CameraTargetPreset> = {
  overview: {
    id: "overview",
    label: "Overview",
    position: [12.4, 4.6, 14.8],
    target: [0, 2.5, 0],
  },
  room1: {
    id: "room1",
    label: "Room 1",
    // Unobstructed framing straight into the furnished living room
    position: [-2.6, 2.35, 7.6],
    target: [-3.2, 1.85, -0.4],
  },
  room2: {
    id: "room2",
    label: "Room 2",
    position: [-2.9, 5.2, 8.2],
    target: [-3.1, 4.6, -0.3],
  },
  room3: {
    id: "room3",
    label: "Room 3",
    position: [3.4, 5.2, 8.2],
    target: [2.8, 4.6, -0.3],
  },
  lobby: {
    id: "lobby",
    label: "Lobby",
    // Unobstructed framing into the kitchen island & dining lobby
    position: [3.5, 2.35, 7.8],
    target: [3.1, 1.85, -0.5],
  },
};
