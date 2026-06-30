import { useState, useCallback } from 'react'
import { canRequestInsight, incrementInsightCount } from '../utils/insightLimit'

export function useChannelAnalysis() {
  const [report, setReport] = useState(null)
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState(null)
  const [fromCache, setFromCache] = useState(false)

  const analyze = useCallback(async (channelId, channelData, lang = 'en', limitMessage) => {
    if (!canRequestInsight()) {
      setError(limitMessage || 'Daily AI limit reached.')
      return
    }

    setLoading(true)
    setError(null)
    setReport(null)
    setFromCache(false)

    try {
      const res = await fetch('/api/analyze-channel', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ channelId, channelData, lang }),
      })

      const data = await res.json().catch(() => ({}))
      if (!res.ok || !data.success) {
        throw new Error(data.error || 'Analysis failed')
      }

      setFromCache(res.headers.get('X-Cache') === 'HIT')
      incrementInsightCount()
      setReport(data.report)
    } catch (err) {
      setError(err.message)
    } finally {
      setLoading(false)
    }
  }, [])

  const reset = useCallback(() => {
    setReport(null)
    setError(null)
    setFromCache(false)
  }, [])

  return { report, loading, error, fromCache, analyze, reset }
}
