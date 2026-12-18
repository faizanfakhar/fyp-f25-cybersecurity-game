// Captions (subtitles) for speech and sound cues, bottom centre,
// above the controls. Only shown when Subtitles are on.
import { useCaptionStore } from "../store/captionStore";

export default function Captions() {
  const captions = useCaptionStore((s) => s.captions);
  if (!captions.length) return null;
  return (
    <div className="absolute bottom-28 left-1/2 z-40 flex w-[min(92vw,640px)] -translate-x-1/2 flex-col items-center gap-1" aria-live="polite" role="log" aria-label="Captions">
      {captions.map((c) => (
        <p key={c.id} className={`rounded-md bg-black/85 px-3 py-1.5 text-center text-sm leading-snug ${c.kind === "sound" ? "italic text-amber-200" : "text-white"}`}>
          {c.speaker && <span className="font-semibold text-sky-300">{c.speaker}: </span>}
          {c.text}
        </p>
      ))}
    </div>
  );
}
