// Local stand-in for the Muse shell's safe-area scrim: a top gradient
// that keeps HUD text readable under a phone notch/status bar.
export function SafeAreaTopScrim({ backgroundColor }: { backgroundColor?: string }) {
  return (
    <div
      aria-hidden
      style={{
        position: "fixed", inset: "0 0 auto 0", height: "env(safe-area-inset-top, 0px)",
        background: backgroundColor ?? "transparent", pointerEvents: "none", zIndex: 40,
      }}
    />
  );
}
