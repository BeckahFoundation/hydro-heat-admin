// Feature names counted by the usage ping. Must match usage_ping() in 004_usage_daily.sql.
export const USAGE_FEATURES = [
  'visit',                 // any public page opened (one browser per day = an active visitor)
  'home',                  // catalog home
  'category_filter',       // a category chip used
  'product',               // a product page opened
  'request_pricing_open',  // "Request Pricing" form opened
  'request_pricing_sent',  // pricing request sent
] as const
export type UsageFeature = (typeof USAGE_FEATURES)[number]
