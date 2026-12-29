export interface HudPalette {
  cyan: number;
  green: number;
  yellow: number;
  red: number;
  orange: number;
  white: number;
  muted: number;
  dark: number;
  purple: number;
}

/** Colour-blind safe palette: state is also always shown as text. */
export function palette(colorblind: boolean): HudPalette {
  if (colorblind) {
    return {
      cyan: 0x66e0ff,
      green: 0x9fe8ff,
      yellow: 0xffe066,
      red: 0xff7a00,
      orange: 0xffb000,
      white: 0xffffff,
      muted: 0xb0c4de,
      dark: 0x060b18,
      purple: 0xd7a8ff,
    };
  }
  return {
    cyan: 0x22e6ff,
    green: 0x3dffa2,
    yellow: 0xffd166,
    red: 0xff3b5c,
    orange: 0xff8a3d,
    white: 0xeaf4ff,
    muted: 0x8ca3c4,
    dark: 0x060b18,
    purple: 0xb58cff,
  };
}

export function css(hex: number): string {
  return `#${hex.toString(16).padStart(6, "0")}`;
}
