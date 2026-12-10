import { createClient } from '@/lib/supabase/server'

// Admin-only: anonymous usage counts for the last 14 days (numbers only, never shown publicly).
const LABELS: Record<string, string> = {
  visit: 'Visitors (any page)',
  home: 'Catalog home',
  category_filter: 'Category filter used',
  product: 'Product pages',
  request_pricing_open: 'Pricing form opened',
  request_pricing_sent: 'Pricing requests sent',
}

function sinceDay(days: number) {
  return new Date(Date.now() - days * 864e5).toISOString().slice(0, 10)
}

export default async function UsagePanel() {
  const supabase = await createClient()
  const since = sinceDay(14)
  const { data, error } = await supabase
    .from('usage_daily').select('day, feature, browsers, opens').gte('day', since)

  const totals = new Map<string, { browsers: number; opens: number }>()
  for (const r of data ?? []) {
    const t = totals.get(r.feature) ?? { browsers: 0, opens: 0 }
    t.browsers += r.browsers; t.opens += r.opens
    totals.set(r.feature, t)
  }

  return (
    <div className="bg-white rounded-xl shadow-sm border border-gray-100 p-6 mt-8">
      <h2 className="text-lg font-semibold text-gray-900">Website usage, last 14 days</h2>
      <p className="text-xs text-gray-400 mb-4">Anonymous counts only. Visible to admins, never on the public site.</p>
      {error ? (
        <p className="text-sm text-gray-400">Usage counts aren&apos;t set up yet.</p>
      ) : (
        <table className="w-full text-sm">
          <thead>
            <tr className="border-b border-gray-100">
              <th className="text-left py-2 px-3 text-gray-500 font-medium">What</th>
              <th className="text-right py-2 px-3 text-gray-500 font-medium">Browser-days</th>
              <th className="text-right py-2 px-3 text-gray-500 font-medium">Total opens</th>
            </tr>
          </thead>
          <tbody>
            {Object.entries(LABELS).map(([k, label]) => {
              const t = totals.get(k) ?? { browsers: 0, opens: 0 }
              return (
                <tr key={k} className="border-b border-gray-50">
                  <td className="py-2 px-3">{label}</td>
                  <td className="py-2 px-3 text-right font-medium">{t.browsers}</td>
                  <td className="py-2 px-3 text-right text-gray-500">{t.opens}</td>
                </tr>
              )
            })}
          </tbody>
        </table>
      )}
    </div>
  )
}
