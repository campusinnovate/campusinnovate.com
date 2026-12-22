export type LeadTemperature = 'cold' | 'warm' | 'hot';
export type MetricLead = {
  date_added: string; proposal_date: string | null; won_at: string | null;
  stage: string; proposal_value: number | null; won_value: number | null;
  extra_data?: Record<string, unknown>;
};
export function leadsInPeriod<T extends { date_added: string; extra_data?: Record<string, unknown> }>(leads: T[], period: 'month' | 'year' | 'all', month: string, year: string): T[] {
  if (period === 'all') return leads;
  if (period === 'year') return leads.filter(lead => lead.date_added.slice(0, 4) === year);
  return leads.filter(lead => lead.extra_data?.historical_date_precision !== 'year' && lead.date_added.startsWith(month));
}
export const isWon = (lead: MetricLead) => ['Won', 'Closed Won', 'Deal', 'Paid/Booked'].includes(lead.stage);
export function leadTemperature(lead: MetricLead): LeadTemperature {
  const stage = lead.stage.trim().toLocaleLowerCase('id-ID');
  // Temperature follows pipeline progress. The stored legacy/manual value is intentionally ignored.
  if (/proposal|offer|nego|decision|\bwon\b|\bdeal\b|booked|contract/.test(stage)) return 'hot';
  if (/cold lead|target|research|unreachable|no response|closed lost|\blost\b|cancelled|canceled/.test(stage)) return 'cold';
  return 'warm';
}
export function temperatureMetrics(leads: MetricLead[]) {
  const summary = { cold:{leads:0,proposal:0,won:0,projects:0}, warm:{leads:0,proposal:0,won:0,projects:0}, hot:{leads:0,proposal:0,won:0,projects:0} };
  for (const lead of leads) {
    const tier = summary[leadTemperature(lead)];
    tier.leads++;
    tier.proposal += confirmedValue(lead,'proposal_value') ?? 0;
    if (isWon(lead)) { tier.projects++; tier.won += confirmedValue(lead,'won_value') ?? 0; }
  }
  return summary;
}
// Legacy deal_value represented GM. Only explicitly entered amounts are revenue.
export function confirmedValue(lead: MetricLead, kind: 'proposal_value' | 'won_value'): number | null {
  const input = lead.extra_data?.[kind];
  if (input === undefined || input === null || input === '') return null;
  const amount = Number(input);
  return Number.isFinite(amount) && amount >= 0 ? amount : null;
}
export function dealDate(lead: MetricLead): string | null {
  const explicit = lead.extra_data?.won_date;
  if (typeof explicit === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(explicit)) return explicit;
  // Won records created by the workflow have a system timestamp even when
  // nobody entered a separate commercial close date.
  if (lead.won_at) {
    const parsed = new Date(lead.won_at);
    if (Number.isFinite(parsed.getTime())) {
      return parsed.toLocaleDateString('en-CA', { timeZone: 'Asia/Jakarta' });
    }
  }
  return null;
}
export function monthlyMetrics(leads: MetricLead[], startMonth: string, endMonth: string) {
  const rows: {month:string; leads:number; proposal:number; won:number; projects:number; proposal_cold:number; proposal_warm:number; proposal_hot:number; won_cold:number; won_warm:number; won_hot:number}[] = [];
  const start = new Date(`${startMonth}-01T00:00:00Z`);
  const end = new Date(`${endMonth}-01T00:00:00Z`);
  if (!Number.isFinite(+start) || !Number.isFinite(+end) || start > end) return rows;
  while (start <= end && rows.length < 120) {
    rows.push({month:start.toISOString().slice(0,7),leads:0,proposal:0,won:0,projects:0,proposal_cold:0,proposal_warm:0,proposal_hot:0,won_cold:0,won_warm:0,won_hot:0});
    start.setUTCMonth(start.getUTCMonth()+1);
  }
  const byMonth = new Map(rows.map(row=>[row.month,row]));
  for (const lead of leads) {
    const historicalYearOnly=lead.extra_data?.historical_date_precision==='year';
    // All funnel values belong to the cohort month when the lead entered Pipeline.
    // Year-only imports are counted in annual totals below, never assigned to January.
    const entered = historicalYearOnly ? undefined : byMonth.get(lead.date_added.slice(0,7));
    if (entered) {
      entered.leads++;
      entered.proposal += confirmedValue(lead,'proposal_value')??0;
      const temperature = leadTemperature(lead);
      entered[`proposal_${temperature}`] += confirmedValue(lead,'proposal_value')??0;
      if (isWon(lead)) {
        entered.projects++;
        entered.won += confirmedValue(lead,'won_value')??0;
        entered[`won_${temperature}`] += confirmedValue(lead,'won_value')??0;
      }
    }
  }
  return rows;
}
// A year-only archival record contributes to annual/all-time totals, never an invented month.
export function yearOnlyMetrics(leads: MetricLead[], startYear: string, endYear: string) {
  const total={leads:0,proposal:0,won:0,projects:0,proposal_cold:0,proposal_warm:0,proposal_hot:0,won_cold:0,won_warm:0,won_hot:0};
  for(const lead of leads){
    if(lead.extra_data?.historical_date_precision!=='year') continue;
    const entryYear=lead.date_added.slice(0,4);
    if(entryYear<startYear || entryYear>endYear) continue;
    total.leads++;
    total.proposal+=confirmedValue(lead,'proposal_value')??0;
    const temperature=leadTemperature(lead);
    total[`proposal_${temperature}`]+=confirmedValue(lead,'proposal_value')??0;
    if(isWon(lead)){
      total.projects++;
      total.won+=confirmedValue(lead,'won_value')??0;
      total[`won_${temperature}`]+=confirmedValue(lead,'won_value')??0;
    }
  }
  return total;
}
