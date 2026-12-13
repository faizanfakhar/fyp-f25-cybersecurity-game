// Browser window with a bank login page, used by the banking mission.
import { useState } from "react";
import { AlertTriangle, Eye, EyeOff, Globe, Lock, RefreshCw } from "lucide-react";

function BrowserBar({ view }) {
  return (
    <div className="bg-[#2D2D2D] rounded-t-xl border border-[#444] overflow-hidden">
      <div className="flex items-center gap-2 px-4 py-2.5 bg-[#3C3C3C] border-b border-[#444]">
        <div className="flex items-center gap-1.5">
          <div className="w-3 h-3 rounded-full bg-red-500" />
          <div className="w-3 h-3 rounded-full bg-yellow-500" />
          <div className="w-3 h-3 rounded-full bg-green-500" />
        </div>
        <div className="flex-1 flex items-center gap-2 bg-[#1E1E1E] rounded-lg px-3 py-1.5 ml-2 min-w-0">
          {view.ssl ? <Lock className="text-green-400 flex-shrink-0" size={12} /> : <AlertTriangle className="text-red-400 flex-shrink-0" size={12} />}
          <span className={`text-xs font-medium flex-shrink-0 ${view.ssl ? "text-green-400" : "text-red-400"}`}>{view.sslText}</span>
          <span className="text-[#8B949E] text-xs ml-1 truncate">{view.url}</span>
        </div>
        <RefreshCw className="text-[#8B949E]" size={14} />
        <Globe className="text-[#8B949E]" size={14} />
      </div>
      <div className="flex items-center bg-[#2D2D2D] px-4 pt-2">
        <div className="flex items-center gap-2 bg-[#1E1E1E] rounded-t-lg px-4 py-1.5 border-t border-l border-r border-[#444]">
          <span className="text-sm">🏦</span>
          <span className="text-[#E6EDF3] text-xs">{view.pageTitle}</span>
        </div>
      </div>
    </div>
  );
}

export default function WebPageViewer({ view }) {
  const [showPass, setShowPass] = useState(false);
  return (
    <div>
      <BrowserBar view={view} />
      <div className="bg-white rounded-b-xl overflow-hidden">
        <div style={{ backgroundColor: view.logoColor }} className="px-8 py-4 flex items-center gap-3">
          <div className="w-10 h-10 bg-white rounded-lg flex items-center justify-center text-xl">🏦</div>
          <div>
            <p className="text-white font-bold text-lg">{view.bankName}</p>
            <p className="text-white/70 text-xs">Internet Banking</p>
          </div>
        </div>
        <div className="px-8 py-6 max-w-md mx-auto">
          <h3 className="text-gray-900 text-xl font-bold mb-1">{view.welcomeText}</h3>
          <p className="text-gray-500 text-sm mb-4">{view.subText}</p>
          {view.notice && (
            <div className="bg-red-50 border border-red-200 text-red-700 text-sm rounded-lg px-4 py-3 mb-4">{view.notice}</div>
          )}
          <div className="space-y-3">
            {view.fields.map((field) => {
              const secret = /password|pin/i.test(field);
              return (
                <div key={field}>
                  <label className="block text-gray-700 text-xs font-medium mb-1">{field}</label>
                  <div className="relative">
                    <input
                      type={secret && !showPass ? "password" : "text"}
                      disabled
                      placeholder={`Enter ${field}`}
                      className="w-full border border-gray-300 rounded-lg px-3 py-2 text-sm text-gray-800 bg-gray-50"
                    />
                    {secret && (
                      <button type="button" onClick={() => setShowPass((v) => !v)} aria-label="Toggle visibility"
                        className="absolute right-2 top-2 text-gray-400">
                        {showPass ? <EyeOff size={16} /> : <Eye size={16} />}
                      </button>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
          <div style={{ backgroundColor: view.logoColor }} className="mt-5 text-white text-center text-sm font-semibold py-2.5 rounded-lg opacity-90">
            Login
          </div>
        </div>
        <p className="text-center text-gray-400 text-xs pb-4">{view.footer}</p>
      </div>
    </div>
  );
}
