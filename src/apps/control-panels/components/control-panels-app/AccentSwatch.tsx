/** Small color chip shown in accent Select menus. */
export function AccentSwatch({ color }: { color: string }) {
  return (
    <span
      aria-hidden="true"
      className="relative inline-block h-4 w-4 flex-shrink-0 overflow-hidden rounded-full border-0"
      style={{
        background: color,
        boxShadow:
          "0 2px 3px rgba(0,0,0,0.2), 0 1px 1px rgba(0,0,0,0.3), inset 0 0 0 0.5px rgba(0,0,0,0.3), inset 0 1px 2px rgba(0,0,0,0.4), inset 0 2px 3px 1px rgba(255,255,255,0.22)",
      }}
    >
      <span
        className="pointer-events-none absolute left-1/2 z-[2] -translate-x-1/2"
        style={{
          top: "2px",
          height: "26%",
          width: "calc(100% - 7.5px)",
          borderRadius: "9999px 9999px 3px 3px",
          background:
            "linear-gradient(rgba(255,255,255,0.9), rgba(255,255,255,0.3))",
          filter: "blur(0.2px)",
        }}
      />
      <span
        className="pointer-events-none absolute left-1/2 z-[1] -translate-x-1/2"
        style={{
          bottom: "1px",
          height: "38%",
          width: "calc(100% - 4px)",
          borderRadius: "4px 4px 9999px 9999px",
          background:
            "linear-gradient(rgba(255,255,255,0.15), rgba(255,255,255,0.55))",
          filter: "blur(0.3px)",
        }}
      />
    </span>
  );
}
