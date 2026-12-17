/**
 * Optional Supabase Edge Function: analytics-summary
 *
 * Aggregates operational & financial metrics server-side (integer IDR)
 * when PagiFarm OS runs in `supabase` backend mode.
 *
 * Security:
 * - Requires a valid Supabase JWT (Authorization: Bearer <token>).
 * - Denies `anon`/unauthenticated callers.
 * - Excludes financial summary fields unless the caller's staff role is
 *   OWNER, FINANCE, or a finance-delegated MANAGER.
 */

export interface AnalyticsSummaryResponse {
  generatedAt: string;
  harvest: {
    count: number;
    totalGrossGrams: number;
    totalSaleableGrams: number;
    totalRejectedGrams: number;
  };
  monitoring: {
    count: number;
    avgPh: number | null;
    avgPpm: number | null;
  };
  incidents: {
    open: number;
    byRisk: {
      RENDAH: number;
      SEDANG: number;
      TINGGI: number;
    };
  };
  inventory: {
    totalSku: number;
    lowStockSku: number;
  };
  finance?: {
    cashInflowIdr: number;
    cashOutflowIdr: number;
    netIdr: number;
  };
}

// Placeholder contract compatible with Supabase Edge Functions (Deno runtime)
// Deploy with: `supabase functions deploy analytics-summary`
export const ANALYTICS_SUMMARY_SPEC = {
  endpoint: '/functions/v1/analytics-summary',
  method: 'GET',
  authRequired: true,
  allowedRoles: ['OWNER', 'MANAGER', 'FINANCE', 'MARKETING', 'OPERATOR'] as const,
  financeRoles: ['OWNER', 'FINANCE'] as const,
};
