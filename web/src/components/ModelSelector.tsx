import { useCallback, useEffect, useState } from "react";
import { AlertTriangle, CheckCircle2, Loader2, Cpu } from "lucide-react";
import { MODELS, loadEngine, modelOption } from "../ocr/engines";
import type { ModelId, OcrEngine } from "../ocr/types";

type Status = "idle" | "loading" | "loaded" | "error";

/**
 * Model picker. Only one engine is kept in memory: loading a new model
 * disposes the previous one so the tab does not accumulate wasm instances.
 */
export default function ModelSelector({
  onEngineChange,
  onModelChange,
}: {
  onEngineChange: (engine: OcrEngine | null) => void;
  onModelChange?: (id: ModelId) => void;
}) {
  const [selected, setSelected] = useState<ModelId>("pp-ocrv6");
  const [status, setStatus] = useState<Status>("idle");
  const [message, setMessage] = useState<string | null>(null);
  const [engine, setEngine] = useState<OcrEngine | null>(null);

  const load = useCallback(
    async (id: ModelId) => {
      setMessage(null);
      const opt = modelOption(id);
      if (!opt.ready) {
        setStatus("error");
        setMessage(opt.blockedReason ?? "model not available yet");
        return;
      }
      if (opt.cloud) {
        // Nothing loads into this tab for a cloud model. Free the wasm engine
        // so the tab does not keep a model resident it is not using.
        if (engine) {
          await engine.dispose();
          setEngine(null);
          onEngineChange(null);
        }
        setStatus(opt.ready ? "loaded" : "error");
        setMessage(opt.ready ? null : opt.blockedReason ?? "not available");
        onModelChange?.(id);
        return;
      }
      setStatus("loading");
      try {
        if (engine) {
          await engine.dispose();
          setEngine(null);
          onEngineChange(null);
        }
        const next = await loadEngine(id);
        setEngine(next);
        onEngineChange(next);
        setStatus("loaded");
        onModelChange?.(id);
      } catch (err) {
        setStatus("error");
        setMessage(err instanceof Error ? err.message : String(err));
        onEngineChange(null);
      }
    },
    [engine, onEngineChange, onModelChange]
  );

  // default model loads automatically so the first drop just works
  useEffect(() => {
    onModelChange?.("pp-ocrv6");
    void load("pp-ocrv6");
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const opt = modelOption(selected);

  return (
    <div className="rounded-lg border border-slate-200 bg-slate-50 p-3">
      <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
        <label className="flex items-center gap-1 text-xs font-medium uppercase tracking-wide text-slate-500">
          <Cpu size={14} /> OCR model
        </label>
        <select
          value={selected}
          onChange={(e) => {
            setSelected(e.target.value as ModelId);
            setStatus(engine && engine.id === e.target.value ? "loaded" : "idle");
            setMessage(null);
          }}
          className="min-w-0 flex-1 rounded-md border border-slate-300 bg-white px-2 py-1.5 text-sm text-slate-800"
        >
          {MODELS.map((m) => (
            <option key={m.id} value={m.id}>
              {m.label} · {m.detail}
              {m.ready ? "" : " (not loadable yet)"}
            </option>
          ))}
        </select>
        <button
          onClick={() => void load(selected)}
          disabled={status === "loading"}
          className="inline-flex items-center justify-center gap-1 rounded-md bg-slate-900 px-3 py-1.5 text-xs font-medium text-white hover:bg-slate-700 disabled:opacity-50"
        >
          {status === "loading" ? <Loader2 size={13} className="animate-spin" /> : null}
          {status === "loading" ? "Loading" : opt.cloud ? "Use provider" : "Load model"}
        </button>
        <span
          className="inline-flex items-center gap-1 text-xs"
          title={status === "loaded" ? "Model loaded in this tab" : undefined}
        >
          {status === "loaded" && (
            <>
              <CheckCircle2 size={14} className="text-emerald-600" />
              <span className="text-emerald-700">
                {opt.cloud ? "Selected · runs on the server" : `Loaded${engine ? ` · ~${engine.footprintMb} MB` : ""}`}
              </span>
            </>
          )}
          {status === "error" && (
            <>
              <AlertTriangle size={14} className="text-red-600" />
              <span className="text-red-600">Not loaded</span>
            </>
          )}
          {status === "idle" && <span className="text-slate-400">Not loaded</span>}
        </span>
      </div>
      {!opt.ready && status !== "error" && (
        <p className="mt-2 text-xs text-slate-500">{opt.blockedReason}</p>
      )}
      {message && (
        <p className="mt-2 flex items-start gap-1 text-xs text-red-600">
          <AlertTriangle size={12} className="mt-0.5 shrink-0" /> {message}
        </p>
      )}
      <p className="mt-2 text-xs text-slate-500">
        {opt.cloud
          ? "Cloud models send page images off this machine. Nothing is sent until you tick the consent box for a lease."
          : "One engine is held in memory at a time. Loading a different model disposes the previous one."}
      </p>
    </div>
  );
}
