export interface Stock {
  symbol: string;
  price: number;
  avwap: number;
  ema20: number;
  trend: string;
  pullback: boolean;
  change: number;
  last_update?: string;
}

export interface BacktestResult {
  totalTrades: number;
  winRate: number;
  profitFactor: number;
  netProfit: number;
  equityCurve: { date: string; equity: number }[];
}

export interface ChartData {
  date: string;
  open: number;
  high: number;
  low: number;
  close: number;
  volume: number;
  avwap?: number;
}
