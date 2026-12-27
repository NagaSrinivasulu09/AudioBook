export const designTokens = {
  colors: {
    canvas: "#faf8f5",
    surface: "#ffffff",
    surfaceWarm: "#f4f1ea",
    ink: "#1c1b1f",
    inkMuted: "#5f5b66",
    border: "#e6e1d8",
    accent: "#5548d9",
    accentHover: "#4639c2",
    accentSoft: "#efedfc",
    success: "#1f7a4d",
    warning: "#b4690e",
    danger: "#c63636",
  },
  typography: {
    sans: "Inter, system-ui, -apple-system, sans-serif",
    serif: "Newsreader, Georgia, serif",
  },
  heights: {
    buttonSm: "2.25rem",
    buttonMd: "2.625rem",
    buttonLg: "2.875rem",
    input: "2.75rem",
  },
  radii: {
    sm: "0.375rem",
    md: "0.625rem",
    lg: "0.875rem",
    xl: "1.25rem",
  },
  durations: {
    fast: 140,
    normal: 220,
  },
} as const;
