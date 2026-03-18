import React, { useState, useEffect } from 'react';
import { 
  TrendingUp, 
  Activity, 
  Settings, 
  Zap,
  Play,
  History,
  LayoutDashboard,
  ShieldCheck
} from 'lucide-react';
import { 
  XAxis, 
  YAxis, 
  CartesianGrid, 
  Tooltip, 
  ResponsiveContainer,
  AreaChart,
  Area
} from 'recharts';
import { Stock, BacktestResult } from './types';

const AVWAPTrader = () => {
  const [activeTab, setActiveTab] = useState<'scanner' | 'backtest' | 'settings'>('scanner');
  const [stocks, setStocks] = useState<Stock[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [backtestResult, setBacktestResult] = useState<BacktestResult | null>(null);
  const [kiteConnected, setKiteConnected] = useState(false);

  useEffect(() => {
    const checkStatus = async () => {
      try {
        const res = await fetch('/api/auth/kite/status');
        const data = await res.json();
        if (data.connected) {
          setKiteConnected(true);
          fetchScannerData();
        }
      } catch (e) {
        console.error("Status check failed", e);
      }
    };

    checkStatus();
    fetchScannerData();

    // Listen for OAuth success
    const handleMessage = (event: MessageEvent) => {
      console.log("Message received from popup:", event.data);
      if (event.data?.type === 'OAUTH_AUTH_SUCCESS') {
        console.log("Kite connection successful!");
        setKiteConnected(true);
        fetchScannerData();
      }
    };
    window.addEventListener('message', handleMessage);
    return () => window.removeEventListener('message', handleMessage);
  }, []);

  const fetchScannerData = async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await fetch('/api/scanner');
      const data = await res.json();
      
      if (Array.isArray(data)) {
        setStocks(data);
        setKiteConnected(true);
      } else if (data.error) {
        setError(data.error);
        setKiteConnected(false);
        setStocks([]);
      }
    } catch (err) {
      console.error("Failed to fetch scanner data", err);
      setError("Failed to connect to server");
    } finally {
      setLoading(false);
    }
  };

  const runBacktest = async () => {
    setLoading(true);
    try {
      const res = await fetch('/api/backtest', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ symbol: 'RELIANCE', anchorDate: '2024-01-01', lookback: 90 })
      });
      const data = await res.json();
      setBacktestResult(data);
    } catch (err) {
      console.error("Backtest failed", err);
    } finally {
      setLoading(false);
    }
  };

  const connectKite = async () => {
    try {
      const res = await fetch('/api/auth/kite/url');
      const data = await res.json();
      
      if (data.error) {
        alert(data.error);
        return;
      }
      
      // Open the Zerodha login page in a popup
      window.open(data.url, 'kite_auth', 'width=600,height=700');
      
      // Note: We DO NOT setKiteConnected(true) here. 
      // We wait for the 'OAUTH_AUTH_SUCCESS' message from the popup callback.
    } catch (err) {
      alert("Failed to initiate connection. Check if KITE_API_KEY is set in Secrets.");
    }
  };

  return (
    <div className="min-h-screen bg-[#E4E3E0] text-[#141414] font-sans selection:bg-[#141414] selection:text-[#E4E3E0]">
      {/* Sidebar */}
      <aside className="fixed left-0 top-0 h-full w-64 border-r border-[#141414] bg-[#E4E3E0] z-20 hidden md:block">
        <div className="p-6">
          <div className="flex items-center gap-2 mb-8">
            <Zap className="w-6 h-6 fill-[#141414]" />
            <span className="font-bold text-xl tracking-tighter uppercase">AVWAP.PRO</span>
          </div>
          
          <nav className="space-y-1">
            <button 
              onClick={() => setActiveTab('scanner')}
              className={`w-full flex items-center gap-3 px-4 py-3 text-sm font-medium transition-all ${activeTab === 'scanner' ? 'bg-[#141414] text-[#E4E3E0]' : 'hover:bg-[#141414]/5'}`}
            >
              <LayoutDashboard size={18} />
              SCANNER
            </button>
            <button 
              onClick={() => setActiveTab('backtest')}
              className={`w-full flex items-center gap-3 px-4 py-3 text-sm font-medium transition-all ${activeTab === 'backtest' ? 'bg-[#141414] text-[#E4E3E0]' : 'hover:bg-[#141414]/5'}`}
            >
              <History size={18} />
              BACKTEST
            </button>
            <button 
              onClick={() => setActiveTab('settings')}
              className={`w-full flex items-center gap-3 px-4 py-3 text-sm font-medium transition-all ${activeTab === 'settings' ? 'bg-[#141414] text-[#E4E3E0]' : 'hover:bg-[#141414]/5'}`}
            >
              <Settings size={18} />
              SETTINGS
            </button>
          </nav>
        </div>

        <div className="absolute bottom-0 w-full p-6 border-t border-[#141414]">
          <button 
            onClick={connectKite}
            className={`w-full flex items-center justify-center gap-2 py-3 border border-[#141414] text-xs font-bold uppercase tracking-widest transition-all ${kiteConnected ? 'bg-emerald-500 text-white border-emerald-500' : 'hover:bg-[#141414] hover:text-[#E4E3E0]'}`}
          >
            {kiteConnected ? <ShieldCheck size={14} /> : <Activity size={14} />}
            {kiteConnected ? 'KITE CONNECTED' : 'CONNECT KITE'}
          </button>
        </div>
      </aside>

      {/* Main Content */}
      <main className="md:ml-64 p-8">
        <header className="flex justify-between items-end mb-12">
          <div>
            <h1 className="text-5xl font-serif italic tracking-tight mb-2">
              {activeTab === 'scanner' && 'Market Scanner'}
              {activeTab === 'backtest' && 'Strategy Backtest'}
              {activeTab === 'settings' && 'Configuration'}
            </h1>
            <p className="text-sm opacity-50 uppercase tracking-widest font-mono">
              {activeTab === 'scanner' && 'Identifying AVWAP pullbacks in uptrends'}
              {activeTab === 'backtest' && 'Historical performance analysis'}
              {activeTab === 'settings' && 'API and system preferences'}
            </p>
          </div>
          
          <div className="flex gap-4 font-mono text-xs">
            <div className="px-4 py-2 border border-[#141414]/20">
              <span className="opacity-50">NIFTY 50</span>
              <span className="ml-2 font-bold">22,450.20</span>
              <span className="ml-1 text-emerald-600">+0.45%</span>
            </div>
          </div>
        </header>

        {activeTab === 'scanner' && (
          <div className="space-y-8">
            {/* Stats Grid */}
            <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
              <div className="p-6 border border-[#141414] bg-white">
                <p className="text-[10px] uppercase tracking-widest opacity-50 mb-1">Total Scanned</p>
                <p className="text-3xl font-mono font-bold">150</p>
              </div>
              <div className="p-6 border border-[#141414] bg-white">
                <p className="text-[10px] uppercase tracking-widest opacity-50 mb-1">Uptrending</p>
                <p className="text-3xl font-mono font-bold">42</p>
              </div>
              <div className="p-6 border border-[#141414] bg-[#141414] text-[#E4E3E0]">
                <p className="text-[10px] uppercase tracking-widest opacity-50 mb-1">Pullback Alerts</p>
                <p className="text-3xl font-mono font-bold">
                  {Array.isArray(stocks) ? stocks.filter(s => s.pullback).length : 0}
                </p>
              </div>
            </div>

            {error && (
              <div className="p-4 bg-red-50 border border-red-200 text-red-600 text-xs font-mono uppercase tracking-widest">
                Error: {error}
              </div>
            )}

            {!kiteConnected && !error && (
              <div className="p-8 border border-dashed border-[#141414]/30 text-center space-y-4 bg-white/50">
                <Activity className="w-8 h-8 mx-auto opacity-20" />
                <p className="text-xs uppercase tracking-widest opacity-50">Kite session not active. Connect to view live scanner.</p>
                <button 
                  onClick={connectKite}
                  className="px-6 py-2 bg-[#141414] text-[#E4E3E0] text-[10px] font-bold uppercase tracking-widest hover:opacity-90"
                >
                  Connect Now
                </button>
              </div>
            )}

            {/* Scanner Table */}
            <div className="border border-[#141414] bg-white overflow-hidden">
              <div className="grid grid-cols-8 p-4 border-b border-[#141414] bg-[#141414]/5 text-[10px] font-bold uppercase tracking-widest">
                <div className="col-span-1">Symbol</div>
                <div>Price</div>
                <div>AVWAP</div>
                <div>EMA 20</div>
                <div>Trend</div>
                <div>Pullback</div>
                <div>Updated</div>
                <div className="text-right">Action</div>
              </div>
              
              <div className="divide-y divide-[#141414]/10">
                {Array.isArray(stocks) && stocks.length > 0 ? stocks.map((stock) => (
                  <div key={stock.symbol} className="grid grid-cols-8 p-4 items-center hover:bg-[#141414]/5 transition-colors group">
                    <div className="col-span-1 font-bold tracking-tight">{stock.symbol}</div>
                    <div className="font-mono text-sm">₹{stock.price?.toLocaleString() ?? '0.00'}</div>
                    <div className="font-mono text-sm opacity-60">₹{stock.avwap?.toLocaleString() ?? '0.00'}</div>
                    <div className="font-mono text-sm opacity-60">₹{stock.ema20?.toLocaleString() ?? '0.00'}</div>
                    <div>
                      <span className={`px-2 py-0.5 text-[9px] font-bold rounded-full border ${
                        stock.trend.startsWith('UP') ? 'border-emerald-500 text-emerald-600' : 
                        stock.trend.startsWith('DOWN') ? 'border-red-500 text-red-600' : 
                        'border-gray-400 text-gray-500'
                      } ${stock.trend.includes('WEAK') ? 'opacity-50' : ''}`}>
                        {stock.trend}
                      </span>
                    </div>
                    <div>
                      {stock.pullback ? (
                        <div className="flex items-center gap-1 text-emerald-600 font-bold text-[10px]">
                          <TrendingUp size={12} />
                          READY
                        </div>
                      ) : (
                        <span className="opacity-30 text-[10px]">WAITING</span>
                      )}
                    </div>
                    <div className="text-[10px] opacity-40 font-mono">
                      {stock.last_update}
                    </div>
                    <div className="text-right">
                      <button className="px-3 py-1 border border-[#141414] text-[9px] font-bold uppercase hover:bg-[#141414] hover:text-[#E4E3E0] transition-all">
                        TRADE
                      </button>
                    </div>
                  </div>
                )) : (
                  <div className="p-12 text-center opacity-30 text-[10px] uppercase tracking-widest font-bold">
                    No stocks matching criteria
                  </div>
                )}
              </div>
            </div>
          </div>
        )}

        {activeTab === 'backtest' && (
          <div className="space-y-8">
            <div className="p-8 border border-[#141414] bg-white">
              <div className="flex flex-wrap gap-6 items-end mb-8">
                <div className="space-y-2">
                  <label className="text-[10px] font-bold uppercase tracking-widest opacity-50">Symbol</label>
                  <input type="text" defaultValue="RELIANCE" className="block w-48 p-3 border border-[#141414] font-mono text-sm focus:outline-none focus:ring-1 focus:ring-[#141414]" />
                </div>
                <div className="space-y-2">
                  <label className="text-[10px] font-bold uppercase tracking-widest opacity-50">Anchor Date</label>
                  <input type="date" defaultValue="2024-01-01" className="block w-48 p-3 border border-[#141414] font-mono text-sm focus:outline-none focus:ring-1 focus:ring-[#141414]" />
                </div>
                <button 
                  onClick={runBacktest}
                  disabled={loading}
                  className="px-8 py-3 bg-[#141414] text-[#E4E3E0] font-bold uppercase tracking-widest text-xs hover:opacity-90 transition-all flex items-center gap-2"
                >
                  {loading ? 'RUNNING...' : <><Play size={14} /> RUN BACKTEST</>}
                </button>
              </div>

              {backtestResult && (
                <div className="space-y-12 animate-in fade-in duration-500">
                  <div className="grid grid-cols-2 md:grid-cols-4 gap-6">
                    <div className="p-4 border border-[#141414]/10">
                      <p className="text-[9px] uppercase tracking-widest opacity-50 mb-1">Total Trades</p>
                      <p className="text-2xl font-mono font-bold">{backtestResult.totalTrades}</p>
                    </div>
                    <div className="p-4 border border-[#141414]/10">
                      <p className="text-[9px] uppercase tracking-widest opacity-50 mb-1">Win Rate</p>
                      <p className="text-2xl font-mono font-bold">{backtestResult.winRate}%</p>
                    </div>
                    <div className="p-4 border border-[#141414]/10">
                      <p className="text-[9px] uppercase tracking-widest opacity-50 mb-1">Profit Factor</p>
                      <p className="text-2xl font-mono font-bold">{backtestResult.profitFactor}</p>
                    </div>
                    <div className="p-4 border border-[#141414]/10 bg-emerald-50">
                      <p className="text-[9px] uppercase tracking-widest opacity-50 mb-1">Net Profit</p>
                      <p className="text-2xl font-mono font-bold text-emerald-600">₹{backtestResult.netProfit.toLocaleString()}</p>
                    </div>
                  </div>

                  <div className="h-[400px] w-full border border-[#141414]/10 p-4">
                    <p className="text-[10px] font-bold uppercase tracking-widest mb-6 opacity-50">Equity Curve</p>
                    <ResponsiveContainer width="100%" height="100%">
                      <AreaChart data={backtestResult.equityCurve}>
                        <defs>
                          <linearGradient id="colorEquity" x1="0" y1="0" x2="0" y2="1">
                            <stop offset="5%" stopColor="#141414" stopOpacity={0.1}/>
                            <stop offset="95%" stopColor="#141414" stopOpacity={0}/>
                          </linearGradient>
                        </defs>
                        <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#141414" strokeOpacity={0.1} />
                        <XAxis 
                          dataKey="date" 
                          axisLine={false} 
                          tickLine={false} 
                          tick={{fontSize: 10, fill: '#141414', opacity: 0.5}}
                          dy={10}
                        />
                        <YAxis 
                          axisLine={false} 
                          tickLine={false} 
                          tick={{fontSize: 10, fill: '#141414', opacity: 0.5}}
                          dx={-10}
                          domain={['auto', 'auto']}
                        />
                        <Tooltip 
                          contentStyle={{backgroundColor: '#141414', border: 'none', color: '#E4E3E0', fontSize: '10px', borderRadius: '0'}}
                          itemStyle={{color: '#E4E3E0'}}
                        />
                        <Area type="monotone" dataKey="equity" stroke="#141414" strokeWidth={2} fillOpacity={1} fill="url(#colorEquity)" />
                      </AreaChart>
                    </ResponsiveContainer>
                  </div>
                </div>
              )}
            </div>
          </div>
        )}

        {activeTab === 'settings' && (
          <div className="max-w-2xl space-y-8">
            <div className="p-8 border border-[#141414] bg-white space-y-6">
              <h3 className="text-xl font-serif italic mb-6">Kite API Configuration</h3>
              <div className="space-y-4">
                <div className="space-y-2">
                  <label className="text-[10px] font-bold uppercase tracking-widest opacity-50">API Key</label>
                  <input type="password" placeholder="••••••••••••••••" className="block w-full p-3 border border-[#141414] font-mono text-sm focus:outline-none focus:ring-1 focus:ring-[#141414]" />
                </div>
                <div className="space-y-2">
                  <label className="text-[10px] font-bold uppercase tracking-widest opacity-50">API Secret</label>
                  <input type="password" placeholder="••••••••••••••••" className="block w-full p-3 border border-[#141414] font-mono text-sm focus:outline-none focus:ring-1 focus:ring-[#141414]" />
                </div>
              </div>
              <button className="px-8 py-3 bg-[#141414] text-[#E4E3E0] font-bold uppercase tracking-widest text-xs hover:opacity-90 transition-all">
                SAVE CONFIGURATION
              </button>
            </div>

            <div className="p-8 border border-[#141414] bg-white space-y-6">
              <h3 className="text-xl font-serif italic mb-6">Strategy Parameters</h3>
              <div className="grid grid-cols-2 gap-6">
                <div className="space-y-2">
                  <label className="text-[10px] font-bold uppercase tracking-widest opacity-50">Trend Filter (SMA)</label>
                  <select className="block w-full p-3 border border-[#141414] font-mono text-sm focus:outline-none focus:ring-1 focus:ring-[#141414]">
                    <option>200 SMA</option>
                    <option>100 SMA</option>
                    <option>50 SMA</option>
                  </select>
                </div>
                <div className="space-y-2">
                  <label className="text-[10px] font-bold uppercase tracking-widest opacity-50">Pullback Zone (%)</label>
                  <input type="number" defaultValue="0.5" step="0.1" className="block w-full p-3 border border-[#141414] font-mono text-sm focus:outline-none focus:ring-1 focus:ring-[#141414]" />
                </div>
              </div>
            </div>
          </div>
        )}
      </main>
    </div>
  );
};

export default function App() {
  return <AVWAPTrader />;
}

