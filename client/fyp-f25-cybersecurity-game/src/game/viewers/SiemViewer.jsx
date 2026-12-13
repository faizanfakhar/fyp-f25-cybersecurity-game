// SIEM log event card used by the corporate mission.
import { FileText, Globe, KeyRound, Shield, ShieldOff, Terminal } from "lucide-react";

const SEVERITY = {
  info: { label: "INFO", cls: "text-blue-400 bg-blue-500/10 border-blue-500/30" },
  warning: { label: "WARNING", cls: "text-yellow-400 bg-yellow-500/10 border-yellow-500/30" },
  critical: { label: "CRITICAL", cls: "text-red-400 bg-red-500/10 border-red-500/30" },
};
const ICONS = {
  "DNS Query": Globe, "Auth Failure": KeyRound, "Auth Success": KeyRound,
  "Firewall Allow": Shield, "Firewall Block": ShieldOff,
  "Endpoint Process": Terminal, "File System": FileText,
};

export default function SiemViewer({ view }) {
  const sev = SEVERITY[view.severity] || SEVERITY.info;
  const Icon = ICONS[view.type] || Terminal;
  return (
    <div className="bg-[#0D1117] border border-[#30363D] rounded-xl font-mono overflow-hidden">
      <div className="flex items-center gap-3 px-5 py-3 bg-[#161B22] border-b border-[#30363D]">
        <Icon size={16} className="text-cyan-400" />
        <span className="text-[#E6EDF3] text-sm">{view.type}</span>
        <span className={`ml-auto px-2 py-0.5 rounded border text-xs ${sev.cls}`}>{sev.label}</span>
      </div>
      <div className="p-5 space-y-4">
        <p className="text-white text-base font-sans font-semibold">{view.summary}</p>
        <dl className="grid grid-cols-3 gap-3 text-xs">
          {[["Time", view.time], ["Source", view.source], ["User", view.user]].map(([k, v]) => (
            <div key={k} className="bg-[#161B22] rounded-lg p-3 border border-[#30363D]">
              <dt className="text-[#8B949E] mb-1">{k}</dt>
              <dd className="text-[#E6EDF3] break-all">{v}</dd>
            </div>
          ))}
        </dl>
        <p className="text-[#C9D1D9] text-sm leading-relaxed font-sans">{view.detail}</p>
      </div>
    </div>
  );
}
