import { HouseRenderCollection, RenderAsset } from "./types";

const WIDTHS = [800, 1200, 1600, 2400] as const;

const BLUR_DATA_URLS: Record<string, string> = {
  "aerial-dusk":
    "data:image/webp;base64,UklGRnwAAABXRUJQVlA4IHAAAADQBACdASoUABkAPtFUokuoJKMhsAgBABoJZQDJECHcckBHmgjma1R9vml4hyijoAD+9oYJ/4tlqLaNFE+DJd4CrfnL0fWHhIZB7hZfJ18jjIJ8VqTEKom6J5cl68fpxVkVd1xztM61NPHbd++VXoAA",
  "bedroom-studio":
    "data:image/webp;base64,UklGRsAAAABXRUJQVlA4ILQAAAAQBQCdASoUABkAPtFao02oJSMiKA1RABoJQBWGW0gwVthTZK3RQwn3AiLtlBIau06QAP7tCtNN1TzueWEzrF3k9wZAIZecM9T4ahvdbw4xhj9KIs+ShQIwjlFNe5FdXqw3Ym5XFkBwwzY7FGb2QMjTfrHEzIZK+rjCTR7n5JJ2mQPwXR8/tU4/ffAt4taUR04DZQs6NYYzR8tuxiXAVt4YZBRr0UWruOVQbCpC9uIj9S7ogAA=",
  "facade-cantilever":
    "data:image/webp;base64,UklGRrQAAABXRUJQVlA4IKgAAABQBQCdASoUABkAPtFepk6oJSMiKAqpABoJZQC4qBGaZXOluwit3gfsM48E/ysHp6Bs9AAA/tKuNxtrKgatv1zbon4MmEPJusOYhrks7dVtmz84rXW2Z13ZHGOsoPn/xZWhNpSQSJeXwBQeNEc7DVMMtbHyMhRRGA29kdyuMxsLR7gTVvhevxjAp3zbiXHTLtdPe1vSKSmDB2Kt0fS074w1XBpPIveZAAA=",
  "hero-dusk":
    "data:image/webp;base64,UklGRpIAAABXRUJQVlA4IIYAAAAwBACdASoUABkAPtFepEyoJaOiMBgIAQAaCWUAwvgQ6QmAtNwQV6LIdAAA/vaGC1T5jIxhgPV6VZzPlvWWsM+6ufr45cBuqURHrW7Y/mbJs7/cNHVndJiPsZgcV9eEyydUUeBfab+dp8hCKV12pVPS4Y4zIBIApQoJOUxHcM+ftK55eQAAAA==",
  "kitchen-lobby":
    "data:image/webp;base64,UklGRuoAAABXRUJQVlA4IN4AAAAQBgCdASoUABkAPtFWpU2oJCMiMBgIAQAaCWIArDMl+0q/15n67YBudQPJzXpHwhY2MP9f0DbOK4AA/vDq6f/pAlqwqSbrhibKTma0pd1Q/DAzlt+KImkOxV9UuxrdD4SOwAsg0p+HyXP2NuqOjeLDnVOetqC3lfidrd64Xbe5IquROKlYZ6DYjWNbUMUxD8o/BFn2ET1RkbLl5hckaVhFQIWudSL6Y0XQS1J4fAUTvVI6Hkn+cBlxn+cce3CjUl8ZiM8XBv/T3FcI8StjWKHfOroiBHTIYdb96EzkAAA=",
  "living-room":
    "data:image/webp;base64,UklGRswAAABXRUJQVlA4IMAAAADQBACdASoUABkAPtFaqE4oJSQiKAqpABoJQBYj2hgw73THcw4MM5YwMDFt8JJ+AAD+7pop4GuXKZPYrP3S5lG+Uh4PknFHHUMTqb2a7MIJUZ/eFx3Cm6KZlnscpvGazFgoKvpsXHAausxPQpSV/MQWdeVPI2J89ww6dDkr26w4WMQHyl6KVuB7EWUFoaag6dVBZOXsoNvCV/+Xtijrjr4jMSEn4ZB24J2d9bqi9FnWq/utCAoBN0WF282g2LMAAAA=",
  "steps-entrance":
    "data:image/webp;base64,UklGRrIAAABXRUJQVlA4IKYAAABQBQCdASoUABkAPtFWpU0oJKOiMBgIAQAaCWMAqlwQ70i74C880o9CFp3NdoU6PFTdvwAA/uPjoB+SH+8HdvJrR4ELhkLGteAD+hWcvUsz64SxukL4ucxpgDOHZ2e6447s0YemMHARDdzwThl2fMJAyb/R7/EC4PnM+pC0ZKkqvZHHYC4z3DByTUF4REQPpD28JtmE5Q78flN5Vb3hQJpyBgoTUagA",
  terrace:
    "data:image/webp;base64,UklGRsAAAABXRUJQVlA4ILQAAABQBQCdASoUABkAPtFSpU2oJCMiMBgIAQAaCWMAnSCpwTjSBj6Q5XDfSbKzXCTZKzIgjxAA/vESIViMq/lXoLtpNIbcnibtZ93aXivpLA640m+sIX1SJoaOEZursvZN8sZ+FT2YQlwpTYHhvhKfgxTgnvUSBhpbh+NB7DjOAYJpxwGbwfFCsHNhNkdXKWt4SFaZQ+m0XnJ0L6/WsXakyphArn4D7M/ZPSdAdMuU6OUPPTEAAAA=",
};

function makeRenderAsset(slug: string, alt: string): RenderAsset {
  return {
    slug,
    src: `/renders/${slug}-1600.webp`,
    srcSet: WIDTHS.map((w) => `/renders/${slug}-${w}.webp ${w}w`).join(", "),
    blurDataUrl: BLUR_DATA_URLS[slug] ?? BLUR_DATA_URLS["hero-dusk"],
    alt,
  };
}

export const HOUSE_RENDERS: HouseRenderCollection = {
  introCards: [
    makeRenderAsset("aerial-dusk", "IoTMesh hillside residence wide dusk elevation"),
    makeRenderAsset("facade-cantilever", "IoTMesh cantilevered concrete facade at twilight"),
    makeRenderAsset("steps-entrance", "Illuminated stone hillside steps and recessed timber entrance"),
    makeRenderAsset("living-room", "Furnished modern living room with warm 2700K interior lighting"),
    makeRenderAsset("kitchen-lobby", "Minimalist concrete and oak kitchen island and dining lobby"),
    makeRenderAsset("bedroom-studio", "Upper storey concrete and glass bedroom suite at dusk"),
    makeRenderAsset("terrace", "Cantilevered glass balcony terrace overlooking blue-hour dusk"),
    makeRenderAsset("hero-dusk", "IoTMesh smart home hero twilight elevation"),
  ],
  exploreCard: makeRenderAsset(
    "facade-cantilever",
    "Architectural smart home concrete and glass elevation at twilight"
  ),
  roomCards: [
    {
      id: "living",
      label: "Living Room",
      subtitle: "Room 01 · Climate, Lighting & Fan Speed",
      asset: makeRenderAsset("living-room", "IoTMesh Living Room interior render"),
    },
    {
      id: "kitchen",
      label: "Kitchen & Lobby",
      subtitle: "Common Node · Relay Bank & Load Telemetry",
      asset: makeRenderAsset("kitchen-lobby", "IoTMesh Kitchen and Lobby interior render"),
    },
    {
      id: "terrace",
      label: "Terrace",
      subtitle: "Upper Deck · Rain, Pressure & Perimeter",
      asset: makeRenderAsset("terrace", "IoTMesh Upper Balcony Terrace render"),
    },
  ],
  stepperCards: [
    makeRenderAsset("living-room", "Step 01 Sense — Environmental room sensors"),
    makeRenderAsset("hero-dusk", "Step 02 Connect — Distributed Wi-Fi cloud sync"),
    makeRenderAsset("kitchen-lobby", "Step 03 Control — Relay and load automation"),
    makeRenderAsset("terrace", "Step 04 Automate — Weather and night scenes"),
    makeRenderAsset("steps-entrance", "Step 05 Protect — Perimeter lock and Telegram alerts"),
  ],
  footerPhoto: makeRenderAsset(
    "aerial-dusk",
    "IoTMesh two-storey concrete and glass smart home at dusk"
  ),
};
