interface Props {
  status: "running" | "stopped" | "warming" | "warm" | "cold";
  size?: "sm" | "md";
}

const config = {
  running: { bg: "#052e16", text: "#22c55e", border: "#14532d", label: "Running" },
  stopped: { bg: "#1c1917", text: "#94a3b8", border: "#292524", label: "Stopped" },
  warming: { bg: "#451a03", text: "#f59e0b", border: "#78350f", label: "Warming..." },
  warm: { bg: "#052e16", text: "#22c55e", border: "#14532d", label: "Warm" },
  cold: { bg: "#1e293b", text: "#64748b", border: "#334155", label: "Cold" },
};

export default function StatusBadge({ status, size = "sm" }: Props) {
  const c = config[status];
  const px = size === "sm" ? "px-2 py-0.5" : "px-3 py-1";
  const text = size === "sm" ? "text-[11px]" : "text-[12px]";

  return (
    <span
      className={`inline-flex items-center gap-1.5 rounded-full font-medium ${px} ${text}`}
      style={{ background: c.bg, color: c.text, border: `1px solid ${c.border}` }}
    >
      <span
        className={`w-1.5 h-1.5 rounded-full ${
          status === "warming" ? "animate-pulse" : ""
        }`}
        style={{ background: c.text }}
      />
      {c.label}
    </span>
  );
}
