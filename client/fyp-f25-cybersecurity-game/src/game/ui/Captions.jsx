// Captions (subtitles) for speech and sound cues. Only shown when
// Subtitles are on. Floating: bottom centre, above the controls.
// Inside a modal card (encounter/common.jsx Card) they sit at the
// card's top instead, so on a short phone screen they never cover
// the message or the options being judged.
import { useEffect } from "react";
import { useCaptionStore } from "../store/captionStore";

function Lines({ captions }) {
  return captions.map((c) => (
    <p key={c.id} className={`rounded-md bg-black/85 px-3 py-1.5 text-center text-sm leading-snug ${c.kind === "sound" ? "italic text-amber-200" : "text-white"}`}>
      {c.speaker && <span className="font-semibold text-sky-300">{c.speaker}: </span>}
      {c.text}
    </p>
  ));
}

/** Captions at the top of a modal card; the floating ones hide meanwhile. */
export function CardCaptions() {
  const captions = useCaptionStore((s) => s.captions);
  useEffect(() => {
    useCaptionStore.getState().hostOpened();
    return () => useCaptionStore.getState().hostClosed();
  }, []);
  if (!captions.length) return null;
  return (
    <div className="sticky top-0 z-10 -mx-5 -mt-5 mb-3 flex flex-col items-center gap-1 bg-slate-900/95 px-5 pb-2 pt-3" aria-live="polite" role="log" aria-label="Captions">
      <Lines captions={captions} />
    </div>
  );
}

export default function Captions() {
  const captions = useCaptionStore((s) => s.captions);
  const inCard = useCaptionStore((s) => s.hosts > 0);
  if (!captions.length || inCard) return null;
  return (
    <div className="absolute bottom-28 left-1/2 z-40 flex w-[min(92vw,640px)] -translate-x-1/2 flex-col items-center gap-1" aria-live="polite" role="log" aria-label="Captions">
      <Lines captions={captions} />
    </div>
  );
}
