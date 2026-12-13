// Patient-record access request card used by the healthcare mission.
import { Activity, Clock, Lock, Stethoscope, User } from "lucide-react";

const Row = ({ icon: Icon, label, value }) => (
  <div className="flex gap-3 py-2.5 border-b border-[#30363D] last:border-0">
    <Icon size={15} className="text-pink-400 mt-0.5 flex-shrink-0" />
    <div className="min-w-0">
      <p className="text-[#8B949E] text-xs">{label}</p>
      <p className="text-[#E6EDF3] text-sm break-words">{value}</p>
    </div>
  </div>
);

export default function AccessViewer({ view }) {
  return (
    <div className="bg-[#161B22] border border-[#30363D] rounded-xl overflow-hidden">
      <div className="px-5 py-3 bg-pink-500/10 border-b border-[#30363D] flex items-center gap-2">
        <Stethoscope size={16} className="text-pink-400" />
        <span className="text-white text-sm font-semibold">Record access request</span>
        <span className="ml-auto text-[#8B949E] text-xs flex items-center gap-1"><Clock size={12} /> {view.time}</span>
      </div>
      <div className="px-5 py-2">
        <Row icon={User} label="Requester" value={`${view.requester} — ${view.role} (${view.dept})`} />
        <Row icon={Activity} label="Patient" value={`${view.patient} · ${view.patientName}`} />
        <Row icon={Stethoscope} label="Data requested" value={view.record} />
        <Row icon={Clock} label="Stated reason" value={view.reason} />
        <Row icon={Lock} label="Source · Authentication" value={`${view.source} · ${view.auth}`} />
      </div>
    </div>
  );
}
