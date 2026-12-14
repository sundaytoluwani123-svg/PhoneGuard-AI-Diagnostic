import React, { useState } from 'react';
import { AlertOctagon, Bot, Send, ShieldCheck, Sparkles, Wrench } from 'lucide-react';
import type { ScanReport, TelemetrySnapshot, TroubleshootingResponse } from '../../packages/shared-types/index';
import { runRuleBasedTroubleshooting, SYMPTOM_PRESETS } from '../../packages/diagnostic-engine/index';

interface AiAdviceViewProps {
  latestScan: ScanReport | null;
  liveTelemetry: TelemetrySnapshot | null;
  isOnline: boolean;
}

export const AiAdviceView: React.FC<AiAdviceViewProps> = ({ latestScan, liveTelemetry, isOnline }) => {
  const telemetryContext = latestScan?.telemetry ?? liveTelemetry;
  const [query, setQuery] = useState('');
  const [messages, setMessages] = useState<TroubleshootingResponse[]>(() => [
    runRuleBasedTroubleshooting('My battery drains quickly.', telemetryContext),
  ]);
  const [loadingAi, setLoadingAi] = useState(false);
  const [aiError, setAiError] = useState<string | null>(null);

  const handleRuleDiagnosis = (promptText: string) => {
    const trimmed = promptText.trim();
    if (!trimmed) return;
    setAiError(null);
    const result = {
      ...runRuleBasedTroubleshooting(trimmed, telemetryContext),
      id: `rb-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
    };
    setMessages((prev) => [result, ...prev]);
    setQuery('');
  };

  const handleServerAiAnalysis = async (promptText: string) => {
    const trimmed = promptText.trim();
    if (!trimmed) return;
    if (!isOnline) {
      setAiError('You are offline. Showing local rule-based diagnostic guidance instead.');
      handleRuleDiagnosis(trimmed);
      return;
    }

    setLoadingAi(true);
    setAiError(null);
    try {
      const res = await fetch('/api/ai/diagnose', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ query: trimmed, telemetry: telemetryContext }),
      });
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || 'AI service returned an error.');
      }
      setMessages((prev) => [data as TroubleshootingResponse, ...prev]);
      setQuery('');
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Unable to reach AI explainer.';
      setAiError(`${msg} Offline rule-based analysis applied below.`);
      handleRuleDiagnosis(trimmed);
    } finally {
      setLoadingAi(false);
    }
  };

  const scoreLabel = latestScan?.overallScore !== null && latestScan?.overallScore !== undefined
    ? `${latestScan.overallScore}% (${latestScan.category})`
    : 'Baseline Active';

  return (
    <div className="space-y-6">
      {/* Header + Device Score Context */}
      <div className="rounded-3xl pg-card p-6 flex flex-col md:flex-row md:items-center justify-between gap-5">
        <div className="flex items-start gap-4">
          <div className="w-14 h-14 rounded-2xl bg-[#38BDF8]/15 border border-[#38BDF8]/30 flex items-center justify-center text-[#00E5FF] shrink-0">
            <Bot className="w-7 h-7" />
          </div>
          <div>
            <h1 className="text-2xl font-bold tracking-tight text-slate-900 dark:text-white">
              AI Repair &amp; Care Advice
            </h1>
            <p className="mt-1 text-sm text-slate-500 dark:text-[#94A3B8]">
              Works offline via PhoneGuard&apos;s rule-based triage engine, with optional server-side AI explanation
              when connected.
            </p>
          </div>
        </div>

        <div className="rounded-2xl bg-slate-100 dark:bg-[#090D16] border border-slate-200 dark:border-[#1E2D42] px-4 py-3 flex items-center gap-3 shrink-0">
          <ShieldCheck className="w-5 h-5 text-[#22C55E]" />
          <div className="text-xs">
            <div className="text-slate-500 dark:text-[#94A3B8]">Attached Scan Context</div>
            <div className="font-bold text-slate-900 dark:text-white tabular-nums">{scoreLabel}</div>
          </div>
        </div>
      </div>

      {/* Symptom Input + Quick Presets */}
      <section className="rounded-3xl pg-card p-5 space-y-4">
        <form
          onSubmit={(e) => {
            e.preventDefault();
            handleRuleDiagnosis(query);
          }}
          className="space-y-3"
        >
          <label htmlFor="symptom-input" className="block text-sm font-bold text-slate-900 dark:text-white">
            Describe your smartphone symptom
          </label>
          <div className="flex flex-col sm:flex-row gap-2.5">
            <input
              id="symptom-input"
              type="text"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="e.g., My phone is vibrating but not displaying anything..."
              className="flex-1 min-w-0 rounded-xl border border-slate-300 dark:border-[#1E2D42] bg-white dark:bg-[#090D16] px-4 py-3 min-h-[48px] text-sm text-slate-900 dark:text-white placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-[#38BDF8]"
            />
            <button
              type="submit"
              disabled={!query.trim()}
              className="inline-flex items-center justify-center gap-2 rounded-xl bg-[#38BDF8] px-5 py-3 min-h-[48px] text-sm font-bold text-[#090D16] hover:bg-[#00E5FF] disabled:bg-slate-200 dark:disabled:bg-slate-800 disabled:text-slate-500 dark:disabled:text-slate-400 cursor-pointer disabled:cursor-not-allowed whitespace-nowrap shrink-0"
            >
              <Send className="w-4 h-4" />
              <span>Analyze Offline</span>
            </button>
            <button
              type="button"
              disabled={!query.trim() || loadingAi}
              onClick={() => handleServerAiAnalysis(query)}
              className="inline-flex items-center justify-center gap-2 rounded-xl border border-[#38BDF8]/40 bg-[#38BDF8]/10 px-4 py-3 min-h-[48px] text-sm font-semibold text-sky-700 dark:text-[#38BDF8] hover:bg-[#38BDF8]/20 disabled:border-slate-300 dark:disabled:border-slate-800 disabled:bg-transparent disabled:text-slate-400 cursor-pointer disabled:cursor-not-allowed whitespace-nowrap shrink-0"
            >
              <Sparkles className="w-4 h-4" />
              <span>{loadingAi ? 'Thinking...' : 'Ask Server AI'}</span>
            </button>
          </div>
        </form>

        <div>
          <p className="text-xs font-medium text-slate-500 dark:text-[#94A3B8] mb-2">Common symptom presets:</p>
          <div className="flex flex-wrap gap-2">
            {SYMPTOM_PRESETS.map((preset) => (
              <button
                key={preset.id}
                type="button"
                onClick={() => handleRuleDiagnosis(preset.prompt)}
                className="rounded-xl border border-slate-200 dark:border-[#1E2D42] bg-slate-100 dark:bg-[#090D16]/70 px-3 py-2 min-h-[40px] text-xs font-medium text-slate-700 dark:text-slate-200 hover:border-[#38BDF8] cursor-pointer"
              >
                {preset.label}
              </button>
            ))}
          </div>
        </div>

        {aiError && (
          <div className="rounded-xl bg-amber-500/10 border border-amber-500/30 px-4 py-2.5 text-xs text-amber-800 dark:text-amber-200">
            {aiError}
          </div>
        )}
      </section>

      {/* Diagnostic Advice Cards */}
      <div className="space-y-4">
        {messages.map((res) => (
          <article key={res.id} className="rounded-3xl pg-card p-5 sm:p-6 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 dark:border-[#1E2D42] pb-3">
              <div>
                <h2 className="text-base font-bold text-slate-900 dark:text-white">&ldquo;{res.query}&rdquo;</h2>
                <div className="mt-1 flex flex-wrap items-center gap-2 text-xs text-slate-500 dark:text-[#94A3B8]">
                  <span>Classification: {res.classification}</span>
                  <span aria-hidden="true">·</span>
                  <span>Severity: {res.severity}</span>
                  <span aria-hidden="true">·</span>
                  <span>Source: {res.source === 'gemini-ai' ? 'AI Explainer' : 'Offline Rule Engine'}</span>
                </div>
              </div>
            </div>

            {res.safetyAlert && (
              <div className="rounded-2xl bg-red-500/15 border border-red-500/40 p-4 flex items-start gap-3 text-sm text-red-900 dark:text-red-100">
                <AlertOctagon className="w-5 h-5 text-[#EF4444] shrink-0 mt-0.5" />
                <p className="font-semibold">{res.safetyAlert}</p>
              </div>
            )}

            <div className="grid grid-cols-1 md:grid-cols-3 gap-4 text-xs">
              <div className="rounded-2xl bg-slate-100 dark:bg-[#090D16]/70 p-4">
                <h3 className="font-bold text-slate-900 dark:text-white mb-2">Measured Telemetry</h3>
                <ul className="space-y-1.5 text-slate-600 dark:text-[#94A3B8]">
                  {res.measuredObservations.map((o) => (
                    <li key={o}>• {o}</li>
                  ))}
                </ul>
              </div>
              <div className="rounded-2xl bg-slate-100 dark:bg-[#090D16]/70 p-4">
                <h3 className="font-bold text-slate-900 dark:text-white mb-2">User-Reported Symptoms</h3>
                <ul className="space-y-1.5 text-slate-600 dark:text-[#94A3B8]">
                  {res.reportedSymptoms.map((s) => (
                    <li key={s}>• {s}</li>
                  ))}
                </ul>
              </div>
              <div className="rounded-2xl bg-slate-100 dark:bg-[#090D16]/70 p-4">
                <h3 className="font-bold text-slate-900 dark:text-white mb-2">Inferred Possible Causes</h3>
                <ul className="space-y-1.5 text-slate-600 dark:text-[#94A3B8]">
                  {res.inferredCauses.map((c) => (
                    <li key={c}>• {c}</li>
                  ))}
                </ul>
              </div>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-4 text-sm">
              <div className="rounded-2xl bg-amber-500/10 border border-amber-500/25 p-4 space-y-2">
                <h3 className="font-bold text-slate-900 dark:text-white flex items-center gap-2">
                  <Wrench className="w-4 h-4 text-[#F59E0B]" />
                  Safe Troubleshooting Steps
                </h3>
                <ol className="space-y-1.5 text-xs sm:text-sm text-slate-700 dark:text-slate-200 list-decimal list-inside">
                  {res.safeSteps.map((step) => (
                    <li key={step}>{step}</li>
                  ))}
                </ol>
              </div>

              <div className="rounded-2xl bg-slate-100 dark:bg-[#090D16]/70 p-4 space-y-2.5 text-xs sm:text-sm">
                <div>
                  <span className="font-bold text-slate-900 dark:text-white">Recommended Next Action: </span>
                  <span className="text-slate-600 dark:text-[#94A3B8]">{res.recommendedNextAction}</span>
                </div>
                <div>
                  <span className="font-bold text-slate-900 dark:text-white">When to Seek Repair: </span>
                  <span className="text-slate-600 dark:text-[#94A3B8]">{res.whenToSeekRepair}</span>
                </div>
              </div>
            </div>

            {res.followUpQuestions.length > 0 && (
              <div className="pt-1">
                <p className="text-xs font-semibold text-slate-500 dark:text-[#94A3B8] mb-2">
                  Follow-up questions to narrow diagnosis:
                </p>
                <div className="flex flex-wrap gap-2">
                  {res.followUpQuestions.map((fq) => (
                    <button
                      key={fq}
                      type="button"
                      onClick={() => setQuery(`${res.query} (${fq} )`)}
                      className="text-left rounded-xl border border-slate-200 dark:border-[#1E2D42] px-3 py-1.5 text-xs text-sky-700 dark:text-[#38BDF8] hover:border-[#38BDF8] cursor-pointer"
                    >
                      {fq}
                    </button>
                  ))}
                </div>
              </div>
            )}
          </article>
        ))}
      </div>
    </div>
  );
};
