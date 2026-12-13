// Gmail-style message view used by phishing / tutorial missions.
import { Reply, Forward, Star, Paperclip } from "lucide-react";

export default function EmailViewer({ view }) {
  return (
    <div className="bg-white rounded-xl overflow-hidden border border-[#30363D]">
      <div className="px-6 py-4 border-b border-gray-200">
        <h2 className="text-gray-900 text-lg font-semibold leading-snug">{view.subject}</h2>
      </div>
      <div className="px-6 py-4 flex items-start gap-3 border-b border-gray-100">
        <div className="w-10 h-10 rounded-full bg-blue-600 text-white flex items-center justify-center font-bold flex-shrink-0">
          {view.fromName?.charAt(0)?.toUpperCase() || "?"}
        </div>
        <div className="flex-1 min-w-0">
          <p className="text-gray-900 text-sm font-semibold">{view.fromName}</p>
          <p className="text-gray-500 text-xs break-all">&lt;{view.from}&gt;</p>
          <p className="text-gray-400 text-xs mt-0.5">to me · {view.time}</p>
        </div>
        <Star size={16} className="text-gray-300" />
      </div>
      <pre className="px-6 py-5 text-gray-800 text-sm whitespace-pre-wrap font-sans leading-relaxed min-h-48">
        {view.body}
      </pre>
      {view.attachments?.length > 0 && (
        <div className="px-6 pb-4 flex gap-2 flex-wrap">
          {view.attachments.map((name) => (
            <span key={name} className="flex items-center gap-1 text-xs bg-gray-100 text-gray-700 px-2 py-1 rounded">
              <Paperclip size={12} /> {name}
            </span>
          ))}
        </div>
      )}
      <div className="px-6 py-3 border-t border-gray-100 flex gap-2 text-gray-400 text-xs">
        <span className="flex items-center gap-1 border border-gray-200 rounded-full px-3 py-1"><Reply size={12} /> Reply</span>
        <span className="flex items-center gap-1 border border-gray-200 rounded-full px-3 py-1"><Forward size={12} /> Forward</span>
      </div>
    </div>
  );
}
