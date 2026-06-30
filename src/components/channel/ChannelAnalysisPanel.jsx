import { useState } from 'react'
import { useChannelAnalysis } from '../../hooks/useChannelAnalysis'
import { getInsightRemaining, getInsightDailyLimit } from '../../utils/insightLimit'
import { useT } from '../../i18n/useT'

const REC_STYLES = {
  highly_recommended: 'bg-emerald-100 text-emerald-700 dark:bg-emerald-500/15 dark:text-emerald-300',
  recommended: 'bg-blue-100 text-blue-700 dark:bg-blue-500/15 dark:text-blue-300',
  neutral: 'bg-zinc-200 text-zinc-700 dark:bg-zinc-700 dark:text-zinc-300',
  not_recommended: 'bg-red-100 text-red-700 dark:bg-red-500/15 dark:text-red-300',
}

function Field({ label, value }) {
  if (value === undefined || value === null || value === '') return null
  return (
    <p className="text-sm text-zinc-700 dark:text-zinc-200">
      <span className="font-medium text-zinc-500 dark:text-zinc-400">{label}: </span>
      {value}
    </p>
  )
}

function ListField({ label, items }) {
  if (!Array.isArray(items) || items.length === 0) return null
  return (
    <div className="text-sm">
      <p className="font-medium text-zinc-500 dark:text-zinc-400">{label}</p>
      <ul className="mt-1 list-disc space-y-0.5 pl-5 text-zinc-700 dark:text-zinc-200">
        {items.map((it, i) => (
          <li key={i}>{it}</li>
        ))}
      </ul>
    </div>
  )
}

function LLMCard({ title, children }) {
  return (
    <div className="rounded-xl border border-zinc-200 bg-white p-4 dark:border-zinc-700 dark:bg-zinc-800/50">
      <h5 className="mb-2 text-xs font-semibold uppercase tracking-wide text-zinc-400 dark:text-zinc-500">
        {title}
      </h5>
      <div className="space-y-1.5">{children}</div>
    </div>
  )
}

export default function ChannelAnalysisPanel({ channel }) {
  const { report, loading, error, fromCache, analyze, reset } = useChannelAnalysis()
  const [expanded, setExpanded] = useState(false)
  const { t, lang } = useT()

  if (!channel) return null

  const remaining = getInsightRemaining()
  const limit = getInsightDailyLimit()

  const handleToggle = () => {
    if (!expanded) {
      setExpanded(true)
      analyze(
        channel.channelId,
        {
          channelId: channel.channelId,
          title: channel.title,
          category: channel.category,
          subscriberCount: channel.subscriberCount,
          viewCount: channel.viewCount,
          videoCount: channel.videoCount,
          avgViews: channel.avgViews,
          engagementRate: channel.engagementRate,
          tags: channel.tags,
          description: channel.description,
        },
        lang,
        t('ai.limitReached'),
      )
    } else {
      setExpanded(false)
      reset()
    }
  }

  const filter = report?.filter
  const gpt = report?.analysisGPT
  const claude = report?.analysisClaude
  const gemini = report?.analysisGemini
  const synth = report?.synthesisReport
  const trustPct = filter ? Math.round((filter.score || 0) * 100) : 0
  const recLabel = synth?.recommendation
    ? t(`analysis.rec.${synth.recommendation}`)
    : null

  return (
    <div className="mt-4 border-t border-zinc-200 pt-4 dark:border-zinc-800">
      <div className="flex items-center justify-between">
        <button
          onClick={handleToggle}
          disabled={remaining === 0 && !expanded}
          className="rounded-lg bg-gradient-to-r from-indigo-600 to-cyan-600 px-4 py-2 text-sm font-medium text-white transition-opacity hover:opacity-90 disabled:opacity-40"
        >
          {expanded ? t('analysis.close') : t('analysis.open')}
        </button>
        <span className="text-xs text-zinc-400 dark:text-zinc-500">
          {t('ai.remaining', { remaining, limit })}
        </span>
      </div>

      {expanded && (
        <div className="mt-4 space-y-4">
          {loading && !report && (
            <div className="flex items-center gap-2 text-sm text-zinc-500 dark:text-zinc-400">
              <span className="inline-block h-4 w-4 animate-spin rounded-full border-2 border-indigo-500 border-t-transparent" />
              {t('analysis.analyzing')}
            </div>
          )}

          {error && <p className="text-sm text-red-600 dark:text-red-400">{error}</p>}

          {report && (
            <>
              {fromCache && (
                <span className="text-xs text-zinc-400 dark:text-zinc-500">{t('analysis.cached')}</span>
              )}

              {/* Trust score */}
              {filter && (
                <div className="rounded-xl border border-zinc-200 bg-zinc-50 p-4 dark:border-zinc-700 dark:bg-zinc-800/50">
                  <div className="flex items-center justify-between">
                    <h5 className="text-sm font-semibold text-zinc-700 dark:text-zinc-300">
                      {t('analysis.trust')}
                    </h5>
                    <span className="text-sm font-semibold text-zinc-900 dark:text-white">{trustPct}/100</span>
                  </div>
                  <div className="mt-2 h-2 w-full overflow-hidden rounded-full bg-zinc-200 dark:bg-zinc-700">
                    <div
                      className="h-full rounded-full bg-gradient-to-r from-indigo-500 to-cyan-500"
                      style={{ width: `${trustPct}%` }}
                    />
                  </div>
                  {filter.reason && (
                    <p className="mt-2 text-sm text-zinc-600 dark:text-zinc-300">{filter.reason}</p>
                  )}
                  {Array.isArray(filter.flags) && filter.flags.length > 0 && (
                    <div className="mt-2 flex flex-wrap gap-1.5">
                      {filter.flags.map((flag) => (
                        <span
                          key={flag}
                          className="rounded-full bg-red-100 px-2 py-0.5 text-xs text-red-700 dark:bg-red-500/15 dark:text-red-300"
                        >
                          {flag}
                        </span>
                      ))}
                    </div>
                  )}
                </div>
              )}

              {/* Per-LLM cards */}
              <div className="grid gap-3 sm:grid-cols-2">
                {gpt && (
                  <LLMCard title={t('analysis.gpt')}>
                    <Field label={t('analysis.contentType')} value={gpt.contentType} />
                    <Field label={t('analysis.audience')} value={gpt.targetAudience} />
                    <Field label={t('analysis.summary')} value={gpt.summary} />
                    <ListField label={t('analysis.strengths')} items={gpt.strengths} />
                  </LLMCard>
                )}
                {claude && (
                  <LLMCard title={t('analysis.claude')}>
                    <Field label={t('analysis.strategy')} value={claude.strategy} />
                    <Field label={t('analysis.uniqueValue')} value={claude.uniqueValue} />
                    <Field label={t('analysis.growth')} value={claude.growthPotential} />
                    <ListField label={t('analysis.risks')} items={claude.risks} />
                  </LLMCard>
                )}
                {gemini && (
                  <LLMCard title={t('analysis.gemini')}>
                    <Field label={t('analysis.category')} value={gemini.primaryCategory} />
                    <Field label={t('analysis.tone')} value={gemini.contentTone} />
                    <Field
                      label={t('analysis.confidence')}
                      value={
                        typeof gemini.confidence === 'number'
                          ? `${Math.round(gemini.confidence * 100)}%`
                          : undefined
                      }
                    />
                  </LLMCard>
                )}
              </div>

              {/* Synthesis */}
              {synth && (
                <div className="rounded-xl border border-indigo-200 bg-indigo-50 p-4 dark:border-indigo-500/30 dark:bg-indigo-500/10">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <h5 className="text-sm font-semibold text-zinc-700 dark:text-zinc-200">
                      {t('analysis.synthesis')}
                    </h5>
                    <div className="flex items-center gap-2">
                      {typeof synth.overallScore === 'number' && (
                        <span className="text-sm font-bold text-zinc-900 dark:text-white">
                          {synth.overallScore}/100
                        </span>
                      )}
                      {recLabel && (
                        <span
                          className={`rounded-full px-2.5 py-0.5 text-xs font-medium ${
                            REC_STYLES[synth.recommendation] || REC_STYLES.neutral
                          }`}
                        >
                          {recLabel}
                        </span>
                      )}
                    </div>
                  </div>
                  {synth.executiveSummary && (
                    <p className="mt-2 text-sm leading-relaxed text-zinc-700 dark:text-zinc-200">
                      {synth.executiveSummary}
                    </p>
                  )}
                  <div className="mt-3 space-y-3">
                    <ListField label={t('analysis.insights')} items={synth.keyInsights} />
                    <ListField label={t('analysis.recommendations')} items={synth.recommendations} />
                  </div>
                </div>
              )}
            </>
          )}
        </div>
      )}
    </div>
  )
}
