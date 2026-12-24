"use client";

import { useRef, useState } from "react";
import { CATEGORY_LABEL, UI, URGENCY_LABEL, type UiLang } from "@/lib/i18n";
import { BUSINESS_PRESETS, SAMPLE_MESSAGES } from "@/lib/samples";
import {
  MAX_CONTEXT_LENGTH,
  MAX_MESSAGE_LENGTH,
  type Analysis,
  type ReplyRequest,
  type StreamEvent,
} from "@/lib/types";

type Status = "idle" | "loading" | "streaming" | "done" | "error";

const URGENCY_STYLE: Record<Analysis["urgency"], string> = {
  low: "bg-emerald-100 text-emerald-800 dark:bg-emerald-900/40 dark:text-emerald-300",
  medium: "bg-amber-100 text-amber-800 dark:bg-amber-900/40 dark:text-amber-300",
  high: "bg-rose-100 text-rose-800 dark:bg-rose-900/40 dark:text-rose-300",
};

const CATEGORY_ICON: Record<Analysis["category"], string> = {
  complaint: "⚠️",
  appointment: "📅",
  pricing: "💬",
  question: "❓",
  other: "📨",
};

export default function ReplyAssistant() {
  const [uiLang, setUiLang] = useState<UiLang>("en");
  const t = UI[uiLang];

  const [presetId, setPresetId] = useState(BUSINESS_PRESETS[0].id);
  const [businessName, setBusinessName] = useState(BUSINESS_PRESETS[0].name);
  const [businessType, setBusinessType] = useState(BUSINESS_PRESETS[0].type);
  const [businessContext, setBusinessContext] = useState(BUSINESS_PRESETS[0].context);
  const [message, setMessage] = useState("");
  const [tone, setTone] = useState<ReplyRequest["tone"]>("formal");
  const [replyLanguage, setReplyLanguage] = useState<ReplyRequest["replyLanguage"]>("auto");

  const [status, setStatus] = useState<Status>("idle");
  const [analysis, setAnalysis] = useState<Analysis | null>(null);
  const [reply, setReply] = useState("");
  const [error, setError] = useState("");
  const [demo, setDemo] = useState(false);
  const [remaining, setRemaining] = useState<number | null>(null);
  const [copied, setCopied] = useState(false);
  const abortRef = useRef<AbortController | null>(null);

  const busy = status === "loading" || status === "streaming";

  function applyPreset(id: string) {
    const preset = BUSINESS_PRESETS.find((p) => p.id === id);
    if (!preset) return;
    setPresetId(id);
    setBusinessName(preset.name);
    setBusinessType(preset.type);
    setBusinessContext(preset.context);
  }

  async function generate() {
    abortRef.current?.abort();
    const controller = new AbortController();
    abortRef.current = controller;

    setStatus("loading");
    setAnalysis(null);
    setReply("");
    setError("");
    setCopied(false);

    const payload: ReplyRequest = { message, businessName, businessType, businessContext, tone, replyLanguage };

    try {
      const res = await fetch("/api/reply", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
        signal: controller.signal,
      });

      if (!res.ok || !res.body) {
        const data = await res.json().catch(() => null);
        throw new Error(data?.error ?? `Request failed (${res.status})`);
      }

      const reader = res.body.getReader();
      const decoder = new TextDecoder();
      let buffer = "";
      let finished = false;

      while (true) {
        const { value, done } = await reader.read();
        if (done) break;
        buffer += decoder.decode(value, { stream: true });

        let newline: number;
        while ((newline = buffer.indexOf("\n")) !== -1) {
          const raw = buffer.slice(0, newline).trim();
          buffer = buffer.slice(newline + 1);
          if (!raw) continue;

          const event = JSON.parse(raw) as StreamEvent;
          if (event.type === "meta") {
            setAnalysis(event.analysis);
            setDemo(event.demo);
            setRemaining(event.remaining);
            setStatus("streaming");
          } else if (event.type === "delta") {
            setReply((prev) => prev + event.text);
          } else if (event.type === "done") {
            finished = true;
            setStatus("done");
          } else if (event.type === "error") {
            throw new Error(event.message);
          }
        }
      }

      if (!finished) throw new Error("The connection closed before the draft was finished.");
    } catch (err) {
      if (controller.signal.aborted) {
        setStatus("done");
        return;
      }
      setError(err instanceof Error ? err.message : String(err));
      setStatus("error");
    }
  }

  function stop() {
    abortRef.current?.abort();
  }

  async function copyReply() {
    await navigator.clipboard.writeText(reply);
    setCopied(true);
    setTimeout(() => setCopied(false), 1500);
  }

  const canSubmit = message.trim().length >= 5 && businessName.trim() && businessType.trim() && !busy;

  return (
    <div className="mx-auto w-full max-w-6xl px-4 py-8 sm:px-6 lg:py-12">
      <header className="mb-8 flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
        <div>
          <h1 className="text-3xl font-semibold tracking-tight">
            Reply<span className="text-indigo-600 dark:text-indigo-400">Desk</span>
          </h1>
          <p className="mt-2 max-w-xl text-zinc-600 dark:text-zinc-400">{t.tagline}</p>
        </div>
        <div className="inline-flex self-start rounded-lg border border-zinc-200 p-1 text-sm dark:border-zinc-800" role="group" aria-label="Interface language">
          {(["en", "tr"] as const).map((lang) => (
            <button
              key={lang}
              type="button"
              onClick={() => setUiLang(lang)}
              aria-pressed={uiLang === lang}
              className={`rounded-md px-3 py-1 font-medium transition ${
                uiLang === lang ? "bg-zinc-900 text-white dark:bg-zinc-100 dark:text-zinc-900" : "text-zinc-600 hover:text-zinc-900 dark:text-zinc-400 dark:hover:text-zinc-100"
              }`}
            >
              {lang.toUpperCase()}
            </button>
          ))}
        </div>
      </header>

      <div className="grid gap-6 lg:grid-cols-2">
        {/* Input column */}
        <form
          className="space-y-6"
          onSubmit={(e) => {
            e.preventDefault();
            if (canSubmit) generate();
          }}
        >
          <section className={card}>
            <h2 className={sectionTitle}>{t.business}</h2>
            <div className="space-y-4">
              <label className="block">
                <span className={labelText}>{t.preset}</span>
                <select className={input} value={presetId} onChange={(e) => applyPreset(e.target.value)}>
                  {BUSINESS_PRESETS.map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.name} · {p.type}
                    </option>
                  ))}
                </select>
              </label>
              <div className="grid gap-4 sm:grid-cols-2">
                <label className="block">
                  <span className={labelText}>{t.businessName}</span>
                  <input className={input} value={businessName} maxLength={80} onChange={(e) => setBusinessName(e.target.value)} />
                </label>
                <label className="block">
                  <span className={labelText}>{t.businessType}</span>
                  <input className={input} value={businessType} maxLength={80} onChange={(e) => setBusinessType(e.target.value)} />
                </label>
              </div>
              <label className="block">
                <span className={labelText}>{t.businessContext}</span>
                <textarea
                  className={`${input} min-h-24 resize-y`}
                  value={businessContext}
                  maxLength={MAX_CONTEXT_LENGTH}
                  onChange={(e) => setBusinessContext(e.target.value)}
                />
                <span className="mt-1 block text-xs text-zinc-500">{t.businessContextHint}</span>
              </label>
            </div>
          </section>

          <section className={card}>
            <h2 className={sectionTitle}>{t.message}</h2>
            <div className="mb-3 flex flex-wrap items-center gap-2 text-sm">
              <span className="text-zinc-500">{t.tryExample}</span>
              {SAMPLE_MESSAGES.map((s) => (
                <button
                  key={s.label}
                  type="button"
                  onClick={() => setMessage(s.text)}
                  className="rounded-full border border-zinc-200 px-3 py-1 text-zinc-700 transition hover:border-indigo-400 hover:text-indigo-700 dark:border-zinc-700 dark:text-zinc-300 dark:hover:border-indigo-500 dark:hover:text-indigo-300"
                >
                  {s.label}
                </button>
              ))}
            </div>
            <textarea
              className={`${input} min-h-36 resize-y`}
              placeholder={t.messagePlaceholder}
              value={message}
              maxLength={MAX_MESSAGE_LENGTH}
              onChange={(e) => setMessage(e.target.value)}
              aria-label={t.message}
            />
            <div className="mt-1 text-right text-xs text-zinc-500">{t.chars(message.length, MAX_MESSAGE_LENGTH)}</div>

            <div className="mt-4 grid gap-4 sm:grid-cols-2">
              <fieldset>
                <legend className={labelText}>{t.tone}</legend>
                <Segmented
                  value={tone}
                  onChange={setTone}
                  options={[
                    { value: "formal", label: t.formal },
                    { value: "friendly", label: t.friendly },
                  ]}
                />
              </fieldset>
              <label className="block">
                <span className={labelText}>{t.replyLanguage}</span>
                <select
                  className={input}
                  value={replyLanguage}
                  onChange={(e) => setReplyLanguage(e.target.value as ReplyRequest["replyLanguage"])}
                >
                  <option value="auto">{t.auto}</option>
                  <option value="en">{t.english}</option>
                  <option value="tr">{t.turkish}</option>
                </select>
              </label>
            </div>

            <div className="mt-6 flex items-center gap-3">
              <button
                type="submit"
                disabled={!canSubmit}
                className="inline-flex items-center gap-2 rounded-lg bg-indigo-600 px-5 py-2.5 font-medium text-white shadow-sm transition hover:bg-indigo-500 disabled:cursor-not-allowed disabled:opacity-50"
              >
                {busy && <Spinner />}
                {busy ? t.generating : t.generate}
              </button>
              {busy && (
                <button type="button" onClick={stop} className="rounded-lg px-4 py-2.5 text-sm font-medium text-zinc-600 hover:text-zinc-900 dark:text-zinc-400 dark:hover:text-zinc-100">
                  {t.stop}
                </button>
              )}
              {remaining !== null && !busy && <span className="text-xs text-zinc-500">{t.remaining(remaining)}</span>}
            </div>
          </section>
        </form>

        {/* Output column */}
        <div className="space-y-6" aria-live="polite">
          {error && (
            <div className="rounded-xl border border-rose-200 bg-rose-50 p-4 text-sm text-rose-800 dark:border-rose-900 dark:bg-rose-950/40 dark:text-rose-300" role="alert">
              {error}
            </div>
          )}

          {demo && analysis && (
            <div className="rounded-xl border border-amber-200 bg-amber-50 px-4 py-2 text-sm text-amber-800 dark:border-amber-900 dark:bg-amber-950/40 dark:text-amber-300">
              {t.demo}
            </div>
          )}

          {!analysis && !error && (
            <div className={`${card} flex min-h-64 items-center justify-center text-center text-zinc-500`}>
              {status === "loading" ? (
                <span className="inline-flex items-center gap-2">
                  <Spinner /> {t.generating}
                </span>
              ) : (
                t.empty
              )}
            </div>
          )}

          {analysis && (
            <section className={card}>
              <h2 className={sectionTitle}>{t.analysis}</h2>
              <div className="flex flex-wrap gap-3">
                <span className="inline-flex items-center gap-1.5 rounded-full bg-indigo-100 px-3 py-1 text-sm font-medium text-indigo-800 dark:bg-indigo-900/40 dark:text-indigo-300">
                  <span aria-hidden>{CATEGORY_ICON[analysis.category]}</span>
                  {t.category}: {CATEGORY_LABEL[uiLang][analysis.category]}
                </span>
                <span className={`inline-flex items-center rounded-full px-3 py-1 text-sm font-medium ${URGENCY_STYLE[analysis.urgency]}`}>
                  {t.urgency}: {URGENCY_LABEL[uiLang][analysis.urgency]}
                </span>
              </div>
              <dl className="mt-4 space-y-3 text-sm">
                <div>
                  <dt className="font-medium text-zinc-500">{t.summary}</dt>
                  <dd className="mt-0.5">{analysis.summary}</dd>
                </div>
                <div>
                  <dt className="font-medium text-zinc-500">{t.urgency}</dt>
                  <dd className="mt-0.5">{analysis.urgencyReason}</dd>
                </div>
                {analysis.suggestedActions.length > 0 && (
                  <div>
                    <dt className="font-medium text-zinc-500">{t.nextSteps}</dt>
                    <dd className="mt-1">
                      <ul className="list-inside list-disc space-y-0.5">
                        {analysis.suggestedActions.map((a) => (
                          <li key={a}>{a}</li>
                        ))}
                      </ul>
                    </dd>
                  </div>
                )}
              </dl>
            </section>
          )}

          {analysis && (
            <section className={card}>
              <div className="mb-3 flex items-center justify-between gap-3">
                <h2 className={`${sectionTitle} mb-0`}>{t.draft}</h2>
                <button
                  type="button"
                  onClick={copyReply}
                  disabled={!reply || busy}
                  className="rounded-lg border border-zinc-200 px-3 py-1 text-sm font-medium transition hover:border-indigo-400 disabled:opacity-40 dark:border-zinc-700"
                >
                  {copied ? t.copied : t.copy}
                </button>
              </div>
              <div className="whitespace-pre-wrap rounded-lg bg-zinc-50 p-4 leading-relaxed dark:bg-zinc-900">
                {reply}
                {status === "streaming" && <span className="ml-0.5 inline-block h-4 w-1.5 animate-pulse bg-indigo-500 align-middle" />}
              </div>
              <p className="mt-2 text-xs text-zinc-500">{t.draftHint}</p>
            </section>
          )}
        </div>
      </div>

      <footer className="mt-12 text-center text-xs text-zinc-500">{t.footer}</footer>
    </div>
  );
}

function Segmented<T extends string>({
  value,
  onChange,
  options,
}: {
  value: T;
  onChange: (v: T) => void;
  options: { value: T; label: string }[];
}) {
  return (
    <div className="mt-1 inline-flex w-full rounded-lg border border-zinc-200 p-1 dark:border-zinc-700">
      {options.map((o) => (
        <button
          key={o.value}
          type="button"
          onClick={() => onChange(o.value)}
          aria-pressed={value === o.value}
          className={`flex-1 rounded-md px-3 py-1.5 text-sm font-medium transition ${
            value === o.value ? "bg-indigo-600 text-white" : "text-zinc-600 hover:text-zinc-900 dark:text-zinc-400 dark:hover:text-zinc-100"
          }`}
        >
          {o.label}
        </button>
      ))}
    </div>
  );
}

function Spinner() {
  return <span className="inline-block h-4 w-4 animate-spin rounded-full border-2 border-current border-t-transparent" aria-hidden />;
}

const card = "rounded-xl border border-zinc-200 bg-white p-5 shadow-sm dark:border-zinc-800 dark:bg-zinc-950";
const sectionTitle = "mb-4 text-sm font-semibold uppercase tracking-wide text-zinc-500";
const labelText = "mb-1 block text-sm font-medium text-zinc-700 dark:text-zinc-300";
const input =
  "mt-1 block w-full rounded-lg border border-zinc-300 bg-white px-3 py-2 text-sm shadow-sm outline-none transition focus:border-indigo-500 focus:ring-2 focus:ring-indigo-500/20 dark:border-zinc-700 dark:bg-zinc-900";
