import { useEffect, useRef, useState } from "react";

const USAGE_OPTIONS = [
  {
    id: "hero",
    label: "Portada grande (banner de inicio)",
    maxWidth: 1920,
    quality: 0.82,
    hint: "Ideal para la foto principal arriba en PC o laptop.",
  },
  {
    id: "card",
    label: "Noticia o producto (tarjeta / tienda)",
    maxWidth: 1200,
    quality: 0.8,
    hint: "Buen balance para artículos, catálogos y secciones internas.",
  },
  {
    id: "thumb",
    label: "Miniatura (vista previa / lista)",
    maxWidth: 600,
    quality: 0.78,
    hint: "Muy liviana para listas, comentarios o conexiones lentas.",
  },
  {
    id: "custom",
    label: "Tamaño personalizado",
    maxWidth: null,
    quality: null,
    hint: "Ajusta el ancho y la nitidez a tu gusto.",
  },
];

const FORMATS = [
  { mime: "image/webp", ext: "webp", label: "WebP (recomendado)" },
  { mime: "image/jpeg", ext: "jpg", label: "JPEG" },
  { mime: "image/png", ext: "png", label: "PNG" },
];

const BACKDROPS = [
  { id: "checker", label: "Transparencia" },
  { id: "white", label: "Blanco" },
  { id: "dark", label: "Oscuro" },
];

function formatSize(bytes) {
  if (bytes === null || bytes === undefined) return "—";
  const mb = bytes / (1024 * 1024);
  if (mb >= 1) return `${Math.round(mb * 10) / 10} MB`;
  return `${Math.round(bytes / 1024)} KB`;
}

async function optimizeImage(file, { maxWidth, quality, mime }) {
  const bitmap = await createImageBitmap(file);
  const originalWidth = bitmap.width;
  const originalHeight = bitmap.height;

  const scale = Math.min(1, maxWidth / originalWidth);
  const width = Math.max(1, Math.round(originalWidth * scale));
  const height = Math.max(1, Math.round(originalHeight * scale));

  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;

  const ctx = canvas.getContext("2d");
  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = "high";
  ctx.drawImage(bitmap, 0, 0, width, height);
  bitmap.close();

  const blob = await new Promise((resolve, reject) => {
    canvas.toBlob(
      (b) => (b ? resolve(b) : reject(new Error("No se pudo generar la imagen"))),
      mime,
      mime === "image/png" ? undefined : quality
    );
  });

  return { blob, width, height, originalWidth, originalHeight };
}

export default function IllimaniOptimizerStudio() {
  const inputRef = useRef(null);
  const runIdRef = useRef(0);

  const [file, setFile] = useState(null);
  const [originalUrl, setOriginalUrl] = useState("");
  const [originalDims, setOriginalDims] = useState(null);

  const [usageId, setUsageId] = useState("card");
  const [maxWidth, setMaxWidth] = useState(1200);
  const [quality, setQuality] = useState(0.8);
  const [mime, setMime] = useState("image/webp");

  const [viewMode, setViewMode] = useState("after"); // "before" | "after" | "split"
  const [backdrop, setBackdrop] = useState("dark");
  const [showAdvanced, setShowAdvanced] = useState(false);

  const [isDragging, setIsDragging] = useState(false);
  const [isProcessing, setIsProcessing] = useState(false);
  const [error, setError] = useState("");
  const [result, setResult] = useState(null);

  const activeUsage = USAGE_OPTIONS.find((u) => u.id === usageId) || USAGE_OPTIONS[1];

  useEffect(() => {
    return () => {
      if (originalUrl) URL.revokeObjectURL(originalUrl);
    };
  }, [originalUrl]);

  useEffect(() => {
    return () => {
      if (result?.url) URL.revokeObjectURL(result.url);
    };
  }, [result?.url]);

  async function runOptimization(targetFile, cfg) {
    if (!targetFile) return;
    const currentRun = ++runIdRef.current;
    setIsProcessing(true);
    setError("");

    try {
      const out = await optimizeImage(targetFile, cfg);
      if (currentRun !== runIdRef.current) return;

      const format = FORMATS.find((f) => f.mime === cfg.mime) || FORMATS[0];
      const baseName = targetFile.name.replace(/\.[^.]+$/, "");
      const outName = `${baseName}-web.${format.ext}`;
      const url = URL.createObjectURL(out.blob);

      const savedPercent = Math.max(
        0,
        Math.round(((targetFile.size - out.blob.size) / targetFile.size) * 100)
      );

      setResult({
        name: outName,
        url,
        size: out.blob.size,
        width: out.width,
        height: out.height,
        savedPercent,
        ext: format.ext.toUpperCase(),
      });
    } catch (err) {
      if (currentRun !== runIdRef.current) return;
      setError(err.message || "Error al optimizar la imagen.");
    } finally {
      if (currentRun === runIdRef.current) setIsProcessing(false);
    }
  }

  useEffect(() => {
    if (!file) return;
    const timer = setTimeout(() => {
      runOptimization(file, { maxWidth, quality, mime });
    }, 120);
    return () => clearTimeout(timer);
  }, [file, maxWidth, quality, mime]);

  async function handleSelectFile(selected) {
    if (!selected) return;
    if (!selected.type.startsWith("image/")) {
      setError("Selecciona un archivo de imagen válido (JPG, PNG, WebP).");
      return;
    }

    setError("");
    setResult(null);
    setViewMode("after");

    const previewUrl = URL.createObjectURL(selected);
    setFile(selected);
    setOriginalUrl(previewUrl);

    try {
      const bmp = await createImageBitmap(selected);
      setOriginalDims({ width: bmp.width, height: bmp.height });
      bmp.close();
    } catch {
      setOriginalDims(null);
    }
  }

  function handleUsageChange(nextId) {
    setUsageId(nextId);
    const opt = USAGE_OPTIONS.find((u) => u.id === nextId);
    if (opt && opt.maxWidth !== null) {
      setMaxWidth(opt.maxWidth);
      setQuality(opt.quality);
    } else {
      setShowAdvanced(true);
    }
  }

  function handleDownload() {
    if (!result?.url) return;
    const a = document.createElement("a");
    a.href = result.url;
    a.download = result.name;
    document.body.appendChild(a);
    a.click();
    a.remove();
  }

  function handleClear() {
    runIdRef.current++;
    setFile(null);
    setOriginalUrl("");
    setOriginalDims(null);
    setResult(null);
    setError("");
    if (inputRef.current) inputRef.current.value = "";
  }

  const checkerStyle = {
    backgroundImage:
      "linear-gradient(45deg, #e5e7eb 25%, transparent 25%), linear-gradient(-45deg, #e5e7eb 25%, transparent 25%), linear-gradient(45deg, transparent 75%, #e5e7eb 75%), linear-gradient(-45deg, transparent 75%, #e5e7eb 75%)",
    backgroundSize: "20px 20px",
    backgroundPosition: "0 0, 0 10px, 10px -10px, -10px 0",
    backgroundColor: "#ffffff",
  };

  return (
    <div className="min-h-screen w-full bg-slate-100 text-slate-900 flex flex-col px-3 py-3 sm:px-5 sm:py-4 gap-3">
      {/* Cabecera compacta a ancho completo */}
      <header className="w-full flex flex-wrap items-center justify-between gap-3">
        <div>
          <p className="text-[11px] font-semibold uppercase tracking-widest text-indigo-600">
            Optimización web instantánea
          </p>
          <h1 className="text-xl sm:text-2xl font-bold tracking-tight text-slate-900 leading-tight">
            Illimani Optimizador
          </h1>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          {/* Selectores de fondo */}
          <div className="flex items-center gap-2">
            {BACKDROPS.map((b) => (
              <button
                key={b.id}
                type="button"
                title={b.label}
                onClick={() => setBackdrop(b.id)}
                className={`h-6 w-6 rounded-full border transition cursor-pointer ${
                  backdrop === b.id
                    ? "ring-2 ring-indigo-600 ring-offset-2 border-indigo-600"
                    : "border-slate-300"
                } ${b.id === "white" ? "bg-white" : b.id === "dark" ? "bg-slate-900" : ""}`}
                style={b.id === "checker" ? checkerStyle : undefined}
              />
            ))}
          </div>

          {file && (
            <div className="inline-flex rounded-xl bg-white p-1 shadow-sm border border-slate-200 text-xs font-medium">
              {[
                { id: "before", label: "Antes" },
                { id: "after", label: "Después" },
                { id: "split", label: "Comparar" },
              ].map((tab) => (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setViewMode(tab.id)}
                  className={`rounded-lg px-3 py-1.5 transition cursor-pointer ${
                    viewMode === tab.id
                      ? "bg-slate-900 text-white"
                      : "text-slate-600 hover:text-slate-900"
                  }`}
                >
                  {tab.label}
                </button>
              ))}
            </div>
          )}

          <span className="inline-flex items-center gap-2 rounded-full border border-indigo-200 bg-white px-3.5 py-1.5 text-xs font-semibold tracking-wider text-indigo-700 shadow-sm">
            <span className="h-2 w-2 rounded-full bg-emerald-500" />
            VIVE CODIGN
          </span>
        </div>
      </header>

      {/* Lienzo principal ocupando casi toda la pantalla */}
      <section
        onDragOver={(e) => {
          e.preventDefault();
          setIsDragging(true);
        }}
        onDragLeave={() => setIsDragging(false)}
        onDrop={(e) => {
          e.preventDefault();
          setIsDragging(false);
          handleSelectFile(e.dataTransfer.files?.[0]);
        }}
        className={`relative w-full flex-1 flex flex-col overflow-hidden rounded-2xl border bg-white shadow-sm transition ${
          isDragging
            ? "border-indigo-500 ring-4 ring-indigo-500/15"
            : "border-slate-200"
        }`}
      >
        <input
          ref={inputRef}
          type="file"
          accept="image/*"
          className="hidden"
          onChange={(e) => handleSelectFile(e.target.files?.[0])}
        />

        {!file ? (
          <div className="flex flex-1 min-h-[55vh] flex-col items-center justify-center p-8 text-center">
            <div className="mb-4 flex h-16 w-16 items-center justify-center rounded-2xl bg-indigo-50 text-indigo-600 border border-indigo-100">
              <svg
                className="h-8 w-8"
                fill="none"
                stroke="currentColor"
                strokeWidth="1.8"
                viewBox="0 0 24 24"
              >
                <path
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  d="M3 16.5v2.25A2.25 2.25 0 0 0 5.25 21h13.5A2.25 2.25 0 0 0 21 18.75V16.5m-13.5-9L12 3m0 0 4.5 4.5M12 3v13.5"
                />
              </svg>
            </div>
            <h2 className="text-lg font-semibold text-slate-900">
              Arrastra tu imagen aquí para verla optimizada
            </h2>
            <p className="mt-1 max-w-md text-sm text-slate-500">
              Acepta fotos 4K de 10+ MB. Al elegir dónde la usarás, verás el resultado aquí mismo.
            </p>
            <button
              type="button"
              onClick={() => inputRef.current?.click()}
              className="mt-5 rounded-xl bg-indigo-600 px-5 py-2.5 text-sm font-semibold text-white shadow-sm hover:bg-indigo-500 transition cursor-pointer"
            >
              Subir imagen
            </button>
          </div>
        ) : (
          <div
            className={`relative flex-1 flex items-center justify-center p-2 sm:p-3 min-h-[58vh] ${
              backdrop === "white"
                ? "bg-white"
                : backdrop === "dark"
                ? "bg-slate-900"
                : ""
            }`}
            style={backdrop === "checker" ? checkerStyle : undefined}
          >
            <button
              type="button"
              onClick={handleClear}
              title="Quitar imagen"
              className="absolute right-3 top-3 z-20 flex h-9 w-9 items-center justify-center rounded-full bg-slate-900/80 text-white hover:bg-slate-900 transition cursor-pointer"
            >
              ✕
            </button>

            {result && viewMode !== "before" && (
              <div className="absolute left-3 top-3 z-20 rounded-full bg-emerald-600 px-3 py-1 text-xs font-semibold text-white shadow">
                -{result.savedPercent}% peso • {formatSize(result.size)}
              </div>
            )}

            {isProcessing && (
              <div className="absolute bottom-3 left-3 z-20 rounded-full bg-slate-900/85 px-3 py-1 text-xs font-medium text-white">
                Calculando vista previa...
              </div>
            )}

            {viewMode === "before" && (
              <img
                src={originalUrl}
                alt="Original"
                className="max-h-[68vh] w-auto max-w-full rounded-xl object-contain"
              />
            )}

            {viewMode === "after" && (
              <img
                src={result?.url || originalUrl}
                alt="Optimizada"
                className="max-h-[68vh] w-auto max-w-full rounded-xl object-contain"
              />
            )}

            {viewMode === "split" && (
              <div className="grid w-full h-full grid-cols-1 md:grid-cols-2 gap-3 pt-10 pb-1 px-1">
                <div className="flex flex-col rounded-xl overflow-hidden bg-slate-950/30 border border-white/10">
                  <div className="flex items-center justify-between px-3 py-1.5 text-xs bg-slate-900/80 text-slate-200">
                    <span className="font-semibold">Original</span>
                    <span>
                      {formatSize(file.size)}
                      {originalDims ? ` • ${originalDims.width}×${originalDims.height}px` : ""}
                    </span>
                  </div>
                  <div className="flex-1 flex items-center justify-center p-2 min-h-[48vh]">
                    <img
                      src={originalUrl}
                      alt="Imagen original"
                      className="max-h-[60vh] w-full object-contain rounded-lg"
                    />
                  </div>
                </div>

                <div className="flex flex-col rounded-xl overflow-hidden bg-slate-950/30 border border-emerald-400/40">
                  <div className="flex items-center justify-between px-3 py-1.5 text-xs bg-emerald-950/90 text-emerald-200">
                    <span className="font-semibold">Nueva (optimizada)</span>
                    <span className="font-medium">
                      {result
                        ? `${formatSize(result.size)} • ${result.width}×${result.height}px`
                        : "Calculando..."}
                    </span>
                  </div>
                  <div className="flex-1 flex items-center justify-center p-2 min-h-[48vh]">
                    <img
                      src={result?.url || originalUrl}
                      alt="Imagen optimizada"
                      className="max-h-[60vh] w-full object-contain rounded-lg"
                    />
                  </div>
                </div>
              </div>
            )}
          </div>
        )}

        {file && (
          <div className="flex flex-wrap items-center justify-between gap-2 border-t border-slate-100 bg-slate-50/90 px-4 py-2 text-xs text-slate-600">
            <span>
              Original: <strong className="text-slate-900">{formatSize(file.size)}</strong>
              {originalDims ? ` (${originalDims.width}×${originalDims.height}px)` : ""}
            </span>
            <span>
              Optimizada:{" "}
              <strong className="text-emerald-700">
                {result ? formatSize(result.size) : "—"}
              </strong>
              {result ? ` (${result.width}×${result.height}px)` : ""}
            </span>
          </div>
        )}
      </section>

      {error && (
        <div className="w-full rounded-xl border border-rose-200 bg-rose-50 px-4 py-2.5 text-sm text-rose-700">
          {error}
        </div>
      )}

      {/* Barra inferior de controles a ancho completo */}
      <section className="w-full rounded-2xl border border-slate-200 bg-white p-3.5 sm:p-4 shadow-sm space-y-3">
        <div className="grid grid-cols-1 sm:grid-cols-12 gap-3 items-end">
          <div className="sm:col-span-5">
            <label className="block text-xs font-semibold text-slate-600 mb-1">
              ¿Dónde vas a usar la imagen?
            </label>
            <select
              value={usageId}
              onChange={(e) => handleUsageChange(e.target.value)}
              className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm font-medium text-slate-900 focus:border-indigo-500 focus:outline-none"
            >
              {USAGE_OPTIONS.map((opt) => (
                <option key={opt.id} value={opt.id}>
                  {opt.label}
                </option>
              ))}
            </select>
          </div>

          <div className="sm:col-span-4">
            <label className="block text-xs font-semibold text-slate-600 mb-1">
              Formato
            </label>
            <select
              value={mime}
              onChange={(e) => setMime(e.target.value)}
              className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm font-medium text-slate-900 focus:border-indigo-500 focus:outline-none"
            >
              {FORMATS.map((f) => (
                <option key={f.mime} value={f.mime}>
                  {f.label}
                </option>
              ))}
            </select>
          </div>

          <div className="sm:col-span-3 flex gap-2">
            <button
              type="button"
              onClick={handleDownload}
              disabled={!result || isProcessing}
              className="w-full rounded-xl bg-indigo-600 px-4 py-2 text-sm font-semibold text-white shadow-sm hover:bg-indigo-500 disabled:opacity-40 disabled:cursor-not-allowed transition cursor-pointer"
            >
              Descargar {result ? result.ext : ""}
            </button>
          </div>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-slate-500">
          <span>{activeUsage.hint}</span>
          <div className="flex items-center gap-3">
            {file && (
              <button
                type="button"
                onClick={() => inputRef.current?.click()}
                className="font-medium text-slate-700 hover:text-slate-900 underline cursor-pointer"
              >
                Cambiar foto
              </button>
            )}
            <button
              type="button"
              onClick={() => setShowAdvanced((v) => !v)}
              className="font-medium text-indigo-600 hover:text-indigo-500 cursor-pointer"
            >
              {showAdvanced ? "Ocultar ajustes" : "Ajustes finos"}
            </button>
          </div>
        </div>

        {showAdvanced && (
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 border-t border-slate-100 pt-3">
            <div>
              <label className="block text-xs font-medium text-slate-600 mb-1">
                Ancho máximo (px)
              </label>
              <input
                type="number"
                min="120"
                max="4096"
                step="20"
                value={maxWidth}
                onChange={(e) => {
                  setUsageId("custom");
                  setMaxWidth(Number(e.target.value) || 1200);
                }}
                className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm text-slate-900 focus:border-indigo-500 focus:outline-none"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-600 mb-1">
                Nitidez / peso: <strong>{Math.round(quality * 100)}%</strong>
              </label>
              <input
                type="range"
                min="0.35"
                max="0.98"
                step="0.02"
                value={quality}
                disabled={mime === "image/png"}
                onChange={(e) => {
                  setUsageId("custom");
                  setQuality(Number(e.target.value));
                }}
                className="mt-2 w-full accent-indigo-600 disabled:opacity-40"
              />
            </div>
          </div>
        )}
      </section>
    </div>
  );
}