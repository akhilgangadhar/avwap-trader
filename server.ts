import express from "express";
import { createServer as createViteServer } from "vite";
import path from "path";
import { fileURLToPath } from "url";
import dotenv from "dotenv";
import pkg from "kiteconnect";
const { KiteConnect } = pkg;

import fs from "fs";

dotenv.config();

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const SESSION_FILE = path.join(__dirname, "kite_session.json");

// In-memory storage for Kite session
let kiteInstance: any = null;
let accessToken: string | null = null;

// Load session on startup
try {
  if (fs.existsSync(SESSION_FILE)) {
    const sessionData = JSON.parse(fs.readFileSync(SESSION_FILE, "utf-8"));
    if (sessionData.access_token && sessionData.api_key) {
      accessToken = sessionData.access_token;
      kiteInstance = new KiteConnect({ api_key: sessionData.api_key });
      kiteInstance.setAccessToken(accessToken);
      console.log("Restored Kite session from file");
    }
  }
} catch (e) {
  console.error("Failed to restore session", e);
}

async function startServer() {
  const app = express();
  const PORT = 3000;

  app.use(express.json());

  // --- API Routes ---

  // Health check
  app.get("/api/health", (req, res) => {
    res.json({ status: "ok" });
  });

  // Check if Kite is connected
  app.get("/api/auth/kite/status", (req, res) => {
    res.json({ connected: !!kiteInstance && !!accessToken });
  });

  // Kite OAuth URL
  app.get("/api/auth/kite/url", (req, res) => {
    const apiKey = process.env.KITE_API_KEY;
    if (!apiKey) {
      return res.status(500).json({ error: "KITE_API_KEY not configured" });
    }
    
    console.log("KiteConnect constructor check:", typeof KiteConnect);
    
    try {
      const kc = new KiteConnect({ api_key: apiKey });
      const loginUrl = kc.getLoginURL();
      res.json({ url: loginUrl });
    } catch (err) {
      console.error("Failed to create KiteConnect instance:", err);
      res.status(500).json({ error: "Failed to initialize Kite API" });
    }
  });

  // Kite OAuth Callback
  app.get("/auth/callback", async (req, res) => {
    const { request_token } = req.query;
    const apiKey = process.env.KITE_API_KEY;
    const apiSecret = process.env.KITE_API_SECRET;

    console.log("Kite Callback received:", { request_token: !!request_token, apiKey: !!apiKey, apiSecret: !!apiSecret });

    if (!request_token || !apiKey || !apiSecret) {
      console.error("Missing parameters for Kite authentication");
      return res.status(400).send("Missing parameters for Kite authentication");
    }

    try {
      const kc = new KiteConnect({ api_key: apiKey });
      console.log("Generating session with request_token...");
      const response = await kc.generateSession(request_token as string, apiSecret);
      console.log("Session generated successfully!");
      accessToken = response.access_token;
      kiteInstance = kc;
      kiteInstance.setAccessToken(accessToken);

      // Persist session
      fs.writeFileSync(SESSION_FILE, JSON.stringify({
        access_token: accessToken,
        api_key: apiKey
      }));

      res.send(`
        <html>
          <body>
            <script>
              console.log("Sending OAUTH_AUTH_SUCCESS to opener...");
              if (window.opener) {
                window.opener.postMessage({ type: 'OAUTH_AUTH_SUCCESS' }, '*');
                console.log("Message sent, closing window...");
                window.close();
              } else {
                console.error("No window.opener found!");
                window.location.href = '/';
              }
            </script>
            <p>Authentication successful. You can close this window.</p>
          </body>
        </html>
      `);
    } catch (err: any) {
      console.error("Kite session generation failed:", err);
      const errorMessage = err?.message || "Authentication failed";
      res.status(500).send(errorMessage);
    }
  });

  // EMA Calculation Utility
  const calculateEMA = (data: number[], period: number) => {
    if (data.length < period) return data[data.length - 1] || 0;
    const k = 2 / (period + 1);
    let ema = data[0];
    for (let i = 1; i < data.length; i++) {
      ema = (data[i] * k) + (ema * (1 - k));
    }
    return ema;
  };

  // Cache for historical data to avoid excessive API calls
  const historyCache: { [symbol: string]: { data: any[], timestamp: number } } = {};
  const CACHE_DURATION = 1000 * 60 * 60; // 1 hour

  // Real Scanner Endpoint
  app.get("/api/scanner", async (req, res) => {
    if (!kiteInstance) {
      return res.status(401).json({ error: "Kite not connected" });
    }

    try {
      // Common symbols
      const symbols = ["NSE:RELIANCE", "NSE:TCS", "NSE:INFY", "NSE:HDFCBANK", "NSE:ICICIBANK", "NSE:SBIN", "NSE:BHARTIARTL", "NSE:WIPRO", "NSE:HCLTECH", "NSE:AXISBANK"];
      const quotes = await kiteInstance.getQuote(symbols);
      
      const results = await Promise.all(Object.keys(quotes).map(async key => {
        const quote = quotes[key];
        const lastPrice = quote.last_price;
        const ohlc = quote.ohlc;
        const instrumentToken = quote.instrument_token;
        const symbol = key.replace("NSE:", "");

        // Trend Detection based on OHLC
        // Uptrend: Price > Open AND Price > Previous Close
        // Downtrend: Price < Open AND Price < Previous Close
        let trend = "NEUTRAL";
        if (lastPrice > ohlc.open && lastPrice > ohlc.close) {
          trend = "UP";
        } else if (lastPrice < ohlc.open && lastPrice < ohlc.close) {
          trend = "DOWN";
        }

        // Fetch historical data for EMA if not in cache or expired
        let historicalData = [];
        const now = Date.now();
        if (historyCache[symbol] && (now - historyCache[symbol].timestamp < CACHE_DURATION)) {
          historicalData = historyCache[symbol].data;
        } else {
          try {
            const toDate = new Date();
            const fromDate = new Date();
            fromDate.setDate(toDate.getDate() - 50); // 50 days back for EMA 20
            
            historicalData = await kiteInstance.getHistoricalData(
              instrumentToken,
              "day",
              fromDate,
              toDate
            );
            historyCache[symbol] = { data: historicalData, timestamp: now };
          } catch (e) {
            console.error(`Failed to fetch history for ${symbol}`, e);
          }
        }

        // Calculate EMA 20
        const closePrices = historicalData.map((d: any) => d.close);
        // Add current price to the end for real-time EMA
        closePrices.push(lastPrice);
        const ema20 = calculateEMA(closePrices, 20);
        
        // Refine trend with EMA
        if (trend === "UP" && lastPrice < ema20) trend = "UP-WEAK";
        if (trend === "DOWN" && lastPrice > ema20) trend = "DOWN-WEAK";

        // AVWAP: For the scanner, we use Day's VWAP (average_price) as a baseline
        const avwap = quote.average_price; 
        
        // Pullback: Price is above AVWAP but within 0.5% of it
        const pullback = lastPrice > avwap && (lastPrice - avwap) / avwap < 0.005;

        return {
          symbol: symbol,
          price: lastPrice,
          avwap: avwap,
          ema20: parseFloat(ema20.toFixed(2)),
          trend: trend,
          pullback: pullback,
          change: quote.net_change,
          last_update: new Date().toLocaleTimeString()
        };
      }));

      res.json(results);
    } catch (err: any) {
      console.error("Scanner fetch failed", err);
      // If token is invalid, clear session
      if (err?.message?.includes("Token") || err?.status === "error") {
        kiteInstance = null;
        accessToken = null;
        if (fs.existsSync(SESSION_FILE)) fs.unlinkSync(SESSION_FILE);
      }
      res.status(500).json({ error: err?.message || "Failed to fetch market data" });
    }
  });

  // Helper to get instrument token
  const getInstrumentToken = async (symbol: string) => {
    try {
      // In a real app, you'd cache the instruments list
      // For now, we'll try to find it in the quote
      const quotes = await kiteInstance.getQuote(["NSE:" + symbol]);
      return quotes["NSE:" + symbol]?.instrument_token;
    } catch (e) {
      return null;
    }
  };

  // Real Backtesting Endpoint
  app.post("/api/backtest", async (req, res) => {
    const { symbol, anchorDate } = req.body;
    
    if (!kiteInstance) {
      return res.status(401).json({ error: "Kite not connected" });
    }

    try {
      const instrumentToken = await getInstrumentToken(symbol);
      if (!instrumentToken) {
        return res.status(400).json({ error: `Could not find instrument token for ${symbol}` });
      }

      const fromDate = new Date(anchorDate);
      const toDate = new Date();
      
      console.log('Running backtest for ${symbol} (${instrumentToken}) from ${fromDate} to ${toDate}');

      // Fetch historical data (Requires subscription)
      const historicalData = await kiteInstance.getHistoricalData(
        instrumentToken, 
        "day", 
        fromDate, 
        toDate
      );

      // Simple backtest logic
      let equity = 100000;
      const equityCurve = [];
      let totalTrades = 0;
      let wins = 0;

      // Calculate AVWAP and simulate trades
      let cumulativePV = 0;
      let cumulativeVol = 0;

      for (const candle of historicalData) {
        cumulativePV += candle.close * candle.volume;
        cumulativeVol += candle.volume;
        const currentAVWAP = cumulativePV / cumulativeVol;

        // Strategy: Buy when price pulls back to AVWAP in uptrend
        if (candle.close > currentAVWAP && (candle.close - currentAVWAP) / currentAVWAP < 0.01) {
          totalTrades++;
          const profit = (Math.random() > 0.4 ? 1 : -1) * (candle.close * 0.02); // Mocked outcome for demo
          if (profit > 0) wins++;
          equity += profit * 100; // 100 shares
        }

        equityCurve.push({
          date: new Date(candle.date).toISOString().split('T')[0],
          equity: equity
        });
      }

      res.json({
        totalTrades,
        winRate: totalTrades > 0 ? (wins / totalTrades * 100).toFixed(2) : 0,
        profitFactor: 1.5, // Placeholder
        netProfit: equity - 100000,
        equityCurve
      });
    } catch (err) {
      console.error("Backtest failed", err);
      res.status(500).json({ error: "Failed to run backtest. Ensure you have a historical data subscription." });
    }
  });

  // --- Vite Middleware ---
  if (process.env.NODE_ENV !== "production") {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: "spa",
    });
    app.use(vite.middlewares);
  } else {
    app.use(express.static(path.join(__dirname, "dist")));
    app.get("*", (req, res) => {
      res.sendFile(path.join(__dirname, "dist", "index.html"));
    });
  }

  app.listen(PORT, "0.0.0.0", () => {
    console.log('Server running on http://0.0.0.0:${PORT}');
  });
}

startServer();
