export type BallColor = "yellow" | "blue" | "red" | "gray" | "green";
export const BALL_HEX: Record<BallColor, string> = { yellow: "#ffc342", blue: "#2272eb", red: "#e42939", gray: "#6b7684", green: "#02855a" };
export const INK = "#191f28";
export const NUMBER_FONT = `ui-rounded, "SF Pro Rounded", "Gothic A1", system-ui, sans-serif`;

export const ballColor = (n: number): BallColor =>
  n <= 10 ? "yellow" : n <= 20 ? "blue" : n <= 30 ? "red" : n <= 40 ? "gray" : "green";
