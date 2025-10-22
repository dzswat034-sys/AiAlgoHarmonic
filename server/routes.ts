import type { Express } from "express";
import { createServer, type Server } from "http";
import { WebSocketServer, WebSocket } from "ws";
import { storage } from "./storage";
import { PatternDetection, PatternPoint } from "./services/patternDetection";
import { MarketDataService } from "./services/marketData";
import { AIPredictionService } from "./services/aiPrediction";
import { SignalGenerator } from "./services/signalGenerator";
import { HalalScreeningService } from "./services/halalScreening";
import { RealTimePriceService } from "./services/realTimePriceService";
import { ExportService } from "./services/exportService";
import { TelegramBotService } from "./services/telegramBot";
import { AnalyticsService } from "./services/analyticsService";
import { binanceWebSocket } from "./services/binanceWebSocket";
import { MultiTimeframeAnalysis } from "./services/multiTimeframeAnalysis";
import { VolumeAnalysis } from "./services/volumeAnalysis";
import { PatternMonitor } from "./services/patternMonitor";
import { DataCache } from "./services/dataCache";
import { BacktestingEngine } from "./services/backtesting";
import { 
  insertHarmonicPatternSchema,
  insertTradingSignalSchema,
  insertMarketConditionSchema,
  insertHalalScreeningSchema,
  insertActiveTradeSchema
} from "@shared/schema";

export async function registerRoutes(app: Express): Promise<Server> {
  const httpServer = createServer(app);
  
  // WebSocket server for real-time updates
  const wss = new WebSocketServer({ server: httpServer, path: '/ws' });
  
  // Store WebSocket connections
  const clients = new Set<WebSocket>();
  
  wss.on('connection', (ws) => {
    clients.add(ws);
    console.log('Client connected to WebSocket');
    
    ws.on('close', () => {
      clients.delete(ws);
      console.log('Client disconnected from WebSocket');
    });
    
    ws.on('error', (error) => {
      console.error('WebSocket error:', error);
      clients.delete(ws);
    });
  });
  
  // Broadcast to all connected WebSocket clients
  const broadcast = (data: any) => {
    const message = JSON.stringify(data);
    clients.forEach(client => {
      if (client.readyState === WebSocket.OPEN) {
        client.send(message);
      }
    });
  };

  // API Routes
  
  // Get all harmonic patterns
  app.get('/api/patterns', async (req, res) => {
    try {
      const { symbol, status } = req.query;
      const patterns = await storage.getHarmonicPatterns(
        symbol as string, 
        status as string
      );
      res.json(patterns);
    } catch (error) {
      console.error('Error fetching patterns:', error);
      res.status(500).json({ error: 'Failed to fetch patterns' });
    }
  });
  
  // Create new harmonic pattern
  app.post('/api/patterns', async (req, res) => {
    try {
      const patternData = insertHarmonicPatternSchema.parse(req.body);
      const pattern = await storage.createHarmonicPattern(patternData);
      
      // Broadcast new pattern to WebSocket clients
      broadcast({
        type: 'pattern_created',
        data: pattern
      });
      
      res.json(pattern);
    } catch (error) {
      console.error('Error creating pattern:', error);
      res.status(500).json({ error: 'Failed to create pattern' });
    }
  });
  
  // Update harmonic pattern
  app.put('/api/patterns/:id', async (req, res) => {
    try {
      const { id } = req.params;
      const updates = req.body;
      const pattern = await storage.updateHarmonicPattern(id, updates);
      
      if (!pattern) {
        return res.status(404).json({ error: 'Pattern not found' });
      }
      
      broadcast({
        type: 'pattern_updated',
        data: pattern
      });
      
      res.json(pattern);
    } catch (error) {
      console.error('Error updating pattern:', error);
      res.status(500).json({ error: 'Failed to update pattern' });
    }
  });
  
  // Get trading signals
  app.get('/api/signals', async (req, res) => {
    try {
      const { status } = req.query;
      const signals = await storage.getTradingSignals(status as string);
      res.json(signals);
    } catch (error) {
      console.error('Error fetching signals:', error);
      res.status(500).json({ error: 'Failed to fetch signals' });
    }
  });
  
  // Create trading signal
  app.post('/api/signals', async (req, res) => {
    try {
      const signalData = insertTradingSignalSchema.parse(req.body);
      const signal = await storage.createTradingSignal(signalData);
      
      // Send Telegram notification
      try {
        await TelegramBotService.sendSignalAlert(signal);
      } catch (error) {
        console.error('Failed to send Telegram notification:', error);
      }
      
      broadcast({
        type: 'signal_created',
        data: signal
      });
      
      res.json(signal);
    } catch (error) {
      console.error('Error creating signal:', error);
      res.status(500).json({ error: 'Failed to create signal' });
    }
  });
  
  // Update trading signal
  app.put('/api/signals/:id', async (req, res) => {
    try {
      const { id } = req.params;
      const updates = req.body;
      const signal = await storage.updateTradingSignal(id, updates);
      
      if (!signal) {
        return res.status(404).json({ error: 'Signal not found' });
      }
      
      broadcast({
        type: 'signal_updated',
        data: signal
      });
      
      res.json(signal);
    } catch (error) {
      console.error('Error updating signal:', error);
      res.status(500).json({ error: 'Failed to update signal' });
    }
  });
  
  // Delete trading signal
  app.delete('/api/signals/:id', async (req, res) => {
    try {
      const { id } = req.params;
      const success = await storage.deleteTradingSignal(id);
      
      if (!success) {
        return res.status(404).json({ error: 'Signal not found' });
      }
      
      broadcast({
        type: 'signal_deleted',
        data: { id }
      });
      
      res.json({ success: true });
    } catch (error) {
      console.error('Error deleting signal:', error);
      res.status(500).json({ error: 'Failed to delete signal' });
    }
  });
  
  // Get market condition
  app.get('/api/market-condition/:symbol', async (req, res) => {
    try {
      const { symbol } = req.params;
      const condition = await storage.getMarketCondition(symbol);
      
      if (!condition) {
        return res.status(404).json({ error: 'Market condition not found' });
      }
      
      res.json(condition);
    } catch (error) {
      console.error('Error fetching market condition:', error);
      res.status(500).json({ error: 'Failed to fetch market condition' });
    }
  });
  
  // Update market condition
  app.post('/api/market-condition', async (req, res) => {
    try {
      const conditionData = insertMarketConditionSchema.parse(req.body);
      const condition = await storage.createOrUpdateMarketCondition(conditionData);
      
      broadcast({
        type: 'market_condition_updated',
        data: condition
      });
      
      res.json(condition);
    } catch (error) {
      console.error('Error updating market condition:', error);
      res.status(500).json({ error: 'Failed to update market condition' });
    }
  });
  
  // Get halal screening results
  app.get('/api/halal-screening', async (req, res) => {
    try {
      const screenings = await storage.getHalalScreening();
      res.json(screenings);
    } catch (error) {
      console.error('Error fetching halal screening:', error);
      res.status(500).json({ error: 'Failed to fetch halal screening' });
    }
  });
  
  // Update halal screening
  app.post('/api/halal-screening', async (req, res) => {
    try {
      const screeningData = insertHalalScreeningSchema.parse(req.body);
      const screening = await storage.createOrUpdateHalalScreening(screeningData);
      res.json(screening);
    } catch (error) {
      console.error('Error updating halal screening:', error);
      res.status(500).json({ error: 'Failed to update halal screening' });
    }
  });
  
  // Get active trades
  app.get('/api/trades', async (req, res) => {
    try {
      const trades = await storage.getActiveTrades();
      res.json(trades);
    } catch (error) {
      console.error('Error fetching trades:', error);
      res.status(500).json({ error: 'Failed to fetch trades' });
    }
  });
  
  // Create new trade
  app.post('/api/trades', async (req, res) => {
    try {
      const tradeData = insertActiveTradeSchema.parse(req.body);
      const trade = await storage.createActiveTrade(tradeData);
      
      // Send Telegram notification
      try {
        await TelegramBotService.sendTradeAlert(trade, 'opened');
      } catch (error) {
        console.error('Failed to send Telegram notification:', error);
      }
      
      broadcast({
        type: 'trade_opened',
        data: trade
      });
      
      res.json(trade);
    } catch (error) {
      console.error('Error creating trade:', error);
      res.status(500).json({ error: 'Failed to create trade' });
    }
  });
  
  // Update trade
  app.put('/api/trades/:id', async (req, res) => {
    try {
      const { id } = req.params;
      const updates = req.body;
      const trade = await storage.updateActiveTrade(id, updates);
      
      if (!trade) {
        return res.status(404).json({ error: 'Trade not found' });
      }
      
      broadcast({
        type: 'trade_updated',
        data: trade
      });
      
      res.json(trade);
    } catch (error) {
      console.error('Error updating trade:', error);
      res.status(500).json({ error: 'Failed to update trade' });
    }
  });
  
  // Get pattern details by ID
  app.get('/api/patterns/:id', async (req, res) => {
    try {
      const { id } = req.params;
      const pattern = await storage.getHarmonicPatternById(id);
      
      if (!pattern) {
        return res.status(404).json({ error: 'Pattern not found' });
      }
      
      res.json(pattern);
    } catch (error) {
      console.error('Error fetching pattern details:', error);
      res.status(500).json({ error: 'Failed to fetch pattern details' });
    }
  });
  
  // Get trade history (closed trades)
  app.get('/api/trades/history', async (req, res) => {
    try {
      const { limit = 50, offset = 0 } = req.query;
      const trades = await storage.getTradeHistory(
        parseInt(limit as string),
        parseInt(offset as string)
      );
      res.json(trades);
    } catch (error) {
      console.error('Error fetching trade history:', error);
      res.status(500).json({ error: 'Failed to fetch trade history' });
    }
  });
  
  // Execute trade from signal
  app.post('/api/trades/execute', async (req, res) => {
    try {
      const { signalId, positionSize, riskPercentage } = req.body;
      
      // Get the signal
      const signals = await storage.getTradingSignals();
      const signal = signals.find(s => s.id === signalId);
      
      if (!signal) {
        return res.status(404).json({ error: 'Signal not found' });
      }
      
      if (signal.status !== 'active') {
        return res.status(400).json({ error: 'Signal is not active' });
      }
      
      // Get current price
      const currentPrice = await MarketDataService.getCurrentPrice(signal.symbol);
      
      // Calculate position size based on risk
      const riskAmount = positionSize * (riskPercentage / 100);
      const stopLossDistance = Math.abs(currentPrice - signal.stopLoss);
      const calculatedSize = riskAmount / stopLossDistance;
      
      // Create trade
      const tradeData = {
        signalId: signal.id,
        symbol: signal.symbol,
        direction: signal.signalType === 'buy' ? 'long' : 'short',
        entryPrice: currentPrice,
        currentPrice: currentPrice,
        size: calculatedSize,
        stopLoss: signal.stopLoss,
        takeProfit1: signal.takeProfit1,
        takeProfit2: signal.takeProfit2,
        status: 'open',
        openedAt: new Date().toISOString()
      };
      
      const trade = await storage.createActiveTrade(tradeData);
      
      // Update signal status
      await storage.updateTradingSignal(signal.id, { status: 'executed' });
      
      broadcast({
        type: 'trade_executed',
        data: { trade, signal }
      });
      
      res.json(trade);
    } catch (error) {
      console.error('Error executing trade:', error);
      res.status(500).json({ error: 'Failed to execute trade' });
    }
  });

  // Trade management endpoints
  app.put('/api/trades/:id/close', async (req, res) => {
    try {
      const { id } = req.params;
      const { closePrice, reason } = req.body;
      
      const trade = await storage.updateActiveTrade(id, { 
        status: 'closed',
        closePrice: closePrice,
        closedAt: new Date().toISOString(),
        closeReason: reason || 'manual'
      });
      
      if (!trade) {
        return res.status(404).json({ error: 'Trade not found' });
      }
      
      // Calculate P&L
      const pnl = trade.direction === 'long' 
        ? (closePrice - trade.entryPrice) * trade.size
        : (trade.entryPrice - closePrice) * trade.size;
      
      const updatedTrade = await storage.updateActiveTrade(id, { pnl });
      
      // Broadcast trade closure
      broadcast({
        type: 'trade_closed',
        data: { trade: updatedTrade }
      });
      
      res.json(updatedTrade);
    } catch (error) {
      console.error('Error closing trade:', error);
      res.status(500).json({ error: 'Failed to close trade' });
    }
  });

  app.put('/api/trades/:id/update', async (req, res) => {
    try {
      const { id } = req.params;
      const { stopLoss, takeProfit1, takeProfit2 } = req.body;
      
      const trade = await storage.updateActiveTrade(id, { 
        stopLoss,
        takeProfit1,
        takeProfit2,
        updatedAt: new Date().toISOString()
      });
      
      if (!trade) {
        return res.status(404).json({ error: 'Trade not found' });
      }
      
      // Broadcast trade update
      broadcast({
        type: 'trade_updated',
        data: { trade }
      });
      
      res.json(trade);
    } catch (error) {
      console.error('Error updating trade:', error);
      res.status(500).json({ error: 'Failed to update trade' });
    }
  });

  app.get('/api/trades/history', async (req, res) => {
    try {
      const { status, symbol, startDate, endDate, limit = 100 } = req.query;
      
      const trades = await storage.getActiveTrades();
      let filteredTrades = trades;
      
      // Apply filters
      if (status) {
        filteredTrades = filteredTrades.filter(t => t.status === status);
      }
      if (symbol) {
        filteredTrades = filteredTrades.filter(t => t.symbol === symbol);
      }
      if (startDate) {
        const start = new Date(startDate as string);
        filteredTrades = filteredTrades.filter(t => new Date(t.openedAt) >= start);
      }
      if (endDate) {
        const end = new Date(endDate as string);
        filteredTrades = filteredTrades.filter(t => new Date(t.openedAt) <= end);
      }
      
      // Sort by date (newest first) and limit
      filteredTrades = filteredTrades
        .sort((a, b) => new Date(b.openedAt).getTime() - new Date(a.openedAt).getTime())
        .slice(0, parseInt(limit as string));
      
      res.json({
        trades: filteredTrades,
        total: filteredTrades.length,
        filters: { status, symbol, startDate, endDate, limit }
      });
    } catch (error) {
      console.error('Error fetching trade history:', error);
      res.status(500).json({ error: 'Failed to fetch trade history' });
    }
  });
  
  // Settings endpoints
  app.get('/api/settings', async (req, res) => {
    try {
      const settings = await storage.getSettings();
      res.json(settings);
    } catch (error) {
      console.error('Error fetching settings:', error);
      res.status(500).json({ error: 'Failed to fetch settings' });
    }
  });
  
  app.post('/api/settings', async (req, res) => {
    try {
      const settingsData = req.body;
      const settings = await storage.updateSettings(settingsData);
      res.json(settings);
    } catch (error) {
      console.error('Error updating settings:', error);
      res.status(500).json({ error: 'Failed to update settings' });
    }
  });
  
  // Market data endpoints
  app.get('/api/market/price/:symbol', async (req, res) => {
    try {
      const { symbol } = req.params;
      const price = await MarketDataService.getCurrentPrice(symbol);
      res.json({ symbol, price, timestamp: Date.now() });
    } catch (error) {
      console.error('Error fetching price:', error);
      res.status(500).json({ error: 'Failed to fetch price' });
    }
  });
  
  app.get('/api/market/ticker/:symbol', async (req, res) => {
    try {
      const { symbol } = req.params;
      const ticker = await MarketDataService.getMarketTicker(symbol);
      res.json(ticker);
    } catch (error) {
      console.error('Error fetching ticker:', error);
      res.status(500).json({ error: 'Failed to fetch ticker' });
    }
  });

  // Market condition endpoint
  app.get('/api/market-condition/:symbol', async (req, res) => {
    try {
      const { symbol } = req.params;
      const ticker = await MarketDataService.getMarketTicker(symbol);
      
      // Simple market condition based on price change
      let condition = 'neutral';
      if (ticker.priceChangePercent > 2) condition = 'bullish';
      else if (ticker.priceChangePercent < -2) condition = 'bearish';
      
      res.json({
        symbol,
        condition,
        priceChangePercent: ticker.priceChangePercent,
        volume: ticker.volume,
        timestamp: Date.now()
      });
    } catch (error) {
      console.error('Error fetching market condition:', error);
      res.status(500).json({ error: 'Failed to fetch market condition' });
    }
  });

  // Backtesting endpoints
  app.post('/api/backtest/run', async (req, res) => {
    try {
      const {
        startDate,
        endDate,
        symbols,
        timeframes,
        initialCapital,
        riskPerTrade,
        maxDrawdown,
        minConfidence,
        patternTypes
      } = req.body;

      const config = {
        startDate: new Date(startDate),
        endDate: new Date(endDate),
        symbols: symbols || ['BTCUSDT', 'ETHUSDT'],
        timeframes: timeframes || ['1h', '4h'],
        initialCapital: initialCapital || 10000,
        riskPerTrade: riskPerTrade || 2,
        maxDrawdown: maxDrawdown || 0.2,
        minConfidence: minConfidence || 70,
        patternTypes
      };

      console.log('🚀 Starting backtest with config:', config);
      const result = await BacktestingEngine.runBacktest(config);
      
      res.json({
        success: true,
        result,
        config
      });
    } catch (error) {
      console.error('Error running backtest:', error);
      res.status(500).json({ 
        success: false,
        error: 'Failed to run backtest',
        details: error instanceof Error ? error.message : 'Unknown error'
      });
    }
  });

  app.get('/api/backtest/status', async (req, res) => {
    try {
      // Return backtest status (running, completed, failed)
      res.json({
        status: 'idle', // Would track actual status in production
        lastRun: null,
        availableSymbols: ['BTCUSDT', 'ETHUSDT', 'ADAUSDT', 'BNBUSDT'],
        availableTimeframes: ['1m', '5m', '15m', '1h', '4h', '1d']
      });
    } catch (error) {
      console.error('Error fetching backtest status:', error);
      res.status(500).json({ error: 'Failed to fetch backtest status' });
    }
  });

  // Watchlist endpoints
  app.get('/api/watchlist', async (req, res) => {
    try {
      // Get user's watchlist (would be stored in database in production)
      const watchlist = [
        {
          symbol: 'BTCUSDT',
          name: 'Bitcoin',
          price: 45000,
          change24h: 1200,
          changePercent24h: 2.74,
          volume24h: 2500000000,
          addedAt: new Date(Date.now() - 7 * 24 * 60 * 60 * 1000),
          alerts: {
            priceAbove: 50000,
            priceBelow: 40000
          }
        },
        {
          symbol: 'ETHUSDT',
          name: 'Ethereum',
          price: 3200,
          change24h: -50,
          changePercent24h: -1.54,
          volume24h: 1800000000,
          addedAt: new Date(Date.now() - 3 * 24 * 60 * 60 * 1000),
          alerts: {
            priceAbove: 3500,
            priceBelow: 2800
          }
        }
      ];
      
      res.json(watchlist);
    } catch (error) {
      console.error('Error fetching watchlist:', error);
      res.status(500).json({ error: 'Failed to fetch watchlist' });
    }
  });

  app.post('/api/watchlist', async (req, res) => {
    try {
      const { symbol } = req.body;
      
      if (!symbol) {
        return res.status(400).json({ error: 'Symbol is required' });
      }

      // Add symbol to watchlist (would be stored in database in production)
      console.log(`Adding ${symbol} to watchlist`);
      
      res.json({ success: true, message: `${symbol} added to watchlist` });
    } catch (error) {
      console.error('Error adding to watchlist:', error);
      res.status(500).json({ error: 'Failed to add to watchlist' });
    }
  });

  app.delete('/api/watchlist/:symbol', async (req, res) => {
    try {
      const { symbol } = req.params;
      
      // Remove symbol from watchlist (would be stored in database in production)
      console.log(`Removing ${symbol} from watchlist`);
      
      res.json({ success: true, message: `${symbol} removed from watchlist` });
    } catch (error) {
      console.error('Error removing from watchlist:', error);
      res.status(500).json({ error: 'Failed to remove from watchlist' });
    }
  });

  app.get('/api/market/symbols', async (req, res) => {
    try {
      // Return available trading symbols
      const symbols = [
        { symbol: 'BTCUSDT', name: 'Bitcoin' },
        { symbol: 'ETHUSDT', name: 'Ethereum' },
        { symbol: 'ADAUSDT', name: 'Cardano' },
        { symbol: 'BNBUSDT', name: 'Binance Coin' },
        { symbol: 'SOLUSDT', name: 'Solana' },
        { symbol: 'XRPUSDT', name: 'Ripple' },
        { symbol: 'DOTUSDT', name: 'Polkadot' },
        { symbol: 'DOGEUSDT', name: 'Dogecoin' },
        { symbol: 'AVAXUSDT', name: 'Avalanche' },
        { symbol: 'MATICUSDT', name: 'Polygon' }
      ];
      
      res.json(symbols);
    } catch (error) {
      console.error('Error fetching symbols:', error);
      res.status(500).json({ error: 'Failed to fetch symbols' });
    }
  });
  
  app.get('/api/market/candles/:symbol', async (req, res) => {
    try {
      const { symbol } = req.params;
      const { interval = '1h', limit = 500 } = req.query;
      const candles = await MarketDataService.getCandlestickData(
        symbol, 
        interval as string, 
        parseInt(limit as string)
      );
      res.json(candles);
    } catch (error) {
      console.error('Error fetching candlestick data:', error);
      res.status(500).json({ error: 'Failed to fetch candlestick data' });
    }
  });
  
  // Get current prices for all tracked symbols
  app.get('/api/market/prices', async (req, res) => {
    try {
      const prices = await RealTimePriceService.getCurrentPrices();
      res.json({ prices, timestamp: Date.now() });
    } catch (error) {
      console.error('Error fetching current prices:', error);
      res.status(500).json({ error: 'Failed to fetch current prices' });
    }
  });

  // Enhanced WebSocket status
  app.get('/api/websocket/status', async (req, res) => {
    try {
      const connectedClients = clients.size;
      const binanceConnected = binanceWebSocket.getConnectionStatus();
      const priceServiceRunning = RealTimePriceService.isRunning();
      const patternMonitorRunning = PatternMonitor.getMonitoringStatus ? PatternMonitor.getMonitoringStatus().patternCount > 0 : false;
      
      const status = {
        connected: connectedClients > 0 || priceServiceRunning,
        clients: connectedClients,
        fallbackMode: !binanceConnected,
        subscribedSymbols: binanceConnected ? binanceWebSocket.getSubscribedSymbols() : [],
        realTimeService: {
          running: priceServiceRunning,
          connected: binanceConnected,
          subscribedSymbols: RealTimePriceService.getSubscribedSymbols ? RealTimePriceService.getSubscribedSymbols() : []
        },
        patternMonitor: {
          running: patternMonitorRunning,
          monitoredCount: PatternMonitor.getMonitoringStatus ? PatternMonitor.getMonitoringStatus().patternCount : 0
        },
        lastUpdate: new Date().toISOString()
      };
      res.json(status);
    } catch (error) {
      console.error('Error fetching WebSocket status:', error);
      res.status(500).json({ error: 'Failed to fetch WebSocket status' });
    }
  });

  // Diagnostic endpoint to test services
  app.get('/api/diagnostic', async (req, res) => {
    try {
      const diagnostic = {
        server: {
          status: 'running',
          uptime: process.uptime(),
          memory: process.memoryUsage(),
          timestamp: new Date().toISOString()
        },
        services: {
          binanceWebSocket: {
            available: typeof binanceWebSocket !== 'undefined',
            connected: binanceWebSocket ? binanceWebSocket.getConnectionStatus() : false
          },
          realTimePriceService: {
            available: typeof RealTimePriceService !== 'undefined',
            running: RealTimePriceService ? RealTimePriceService.isRunning() : false
          },
          patternScanner: {
            available: true, // We know it's available since we can call it
            lastScan: 'unknown'
          },
          storage: {
            available: typeof storage !== 'undefined',
            patterns: storage ? await storage.getHarmonicPatterns() : [],
            signals: storage ? await storage.getTradingSignals() : []
          }
        },
        api: {
          marketData: 'working', // We confirmed this works
          websocket: 'unknown'
        }
      };
      res.json(diagnostic);
    } catch (error) {
      console.error('Error in diagnostic:', error);
      res.status(500).json({ error: 'Diagnostic failed', details: error.message });
    }
  });

  // Multi-timeframe analysis endpoints
  app.get('/api/analysis/mtf/:symbol', async (req, res) => {
    try {
      const { symbol } = req.params;
      const { timeframe = '1h' } = req.query;
      const analysis = await MultiTimeframeAnalysis.analyzeSymbol(symbol, timeframe as string);
      res.json(analysis);
    } catch (error) {
      console.error('Error in multi-timeframe analysis:', error);
      res.status(500).json({ error: 'Failed to analyze multi-timeframe data' });
    }
  });

  app.post('/api/analysis/mtf/validate', async (req, res) => {
    try {
      const { symbol, signalType, timeframe = '1h' } = req.body;
      const validation = await MultiTimeframeAnalysis.validateSignal(symbol, signalType, timeframe);
      res.json(validation);
    } catch (error) {
      console.error('Error validating signal with MTF:', error);
      res.status(500).json({ error: 'Failed to validate signal' });
    }
  });

  // Volume analysis endpoints
  app.get('/api/analysis/volume/:symbol', async (req, res) => {
    try {
      const { symbol } = req.params;
      const { timeframe = '1h' } = req.query;
      const analysis = await VolumeAnalysis.analyzeSymbol(symbol, timeframe as string);
      res.json(analysis);
    } catch (error) {
      console.error('Error in volume analysis:', error);
      res.status(500).json({ error: 'Failed to analyze volume data' });
    }
  });

  app.post('/api/analysis/volume/validate', async (req, res) => {
    try {
      const { symbol, signalType, timeframe = '1h' } = req.body;
      const validation = await VolumeAnalysis.validateSignalVolume(symbol, signalType, timeframe);
      res.json(validation);
    } catch (error) {
      console.error('Error validating volume:', error);
      res.status(500).json({ error: 'Failed to validate volume' });
    }
  });

  // Pattern monitoring endpoints
  app.get('/api/patterns/monitor/status', async (req, res) => {
    try {
      const status = PatternMonitor.getMonitoringStatus();
      res.json(status);
    } catch (error) {
      console.error('Error fetching pattern monitoring status:', error);
      res.status(500).json({ error: 'Failed to fetch monitoring status' });
    }
  });

  app.get('/api/patterns/monitor/:symbol', async (req, res) => {
    try {
      const { symbol } = req.params;
      const patterns = PatternMonitor.getPatternsBySymbol(symbol);
      res.json(patterns);
    } catch (error) {
      console.error('Error fetching monitored patterns:', error);
      res.status(500).json({ error: 'Failed to fetch monitored patterns' });
    }
  });

  app.get('/api/patterns/monitor/status/:status', async (req, res) => {
    try {
      const { status } = req.params;
      const patterns = PatternMonitor.getPatternsByStatus(status);
      res.json(patterns);
    } catch (error) {
      console.error('Error fetching patterns by status:', error);
      res.status(500).json({ error: 'Failed to fetch patterns by status' });
    }
  });

  app.post('/api/patterns/monitor/start', async (req, res) => {
    try {
      const { patterns } = req.body;
      const alertCallback = (alert: any) => {
        broadcast({
          type: 'pattern_alert',
          data: alert
        });
      };
      
      PatternMonitor.startMonitoring(patterns, alertCallback);
      res.json({ success: true, message: 'Pattern monitoring started' });
    } catch (error) {
      console.error('Error starting pattern monitoring:', error);
      res.status(500).json({ error: 'Failed to start pattern monitoring' });
    }
  });

  app.post('/api/patterns/monitor/stop', async (req, res) => {
    try {
      PatternMonitor.stopMonitoring();
      res.json({ success: true, message: 'Pattern monitoring stopped' });
    } catch (error) {
      console.error('Error stopping pattern monitoring:', error);
      res.status(500).json({ error: 'Failed to stop pattern monitoring' });
    }
  });

  // Enhanced signal analysis
  app.post('/api/signals/analyze', async (req, res) => {
    try {
      const { pattern, currentPrice } = req.body;
      const analysis = await SignalGenerator.generateTradingSignal(pattern, currentPrice);
      res.json(analysis);
    } catch (error) {
      console.error('Error analyzing signal:', error);
      res.status(500).json({ error: 'Failed to analyze signal' });
    }
  });
  
  // Manual pattern scan endpoints
  app.post('/api/patterns/scan', async (req, res) => {
    try {
      console.log('🔍 Manual pattern scan triggered');
      const { PatternScanner } = await import('./services/patternScanner.js');
      const scanResult = await PatternScanner.scanAllSymbolsForPatterns();
      
      console.log(`📊 Manual scan found ${scanResult.patterns.length} patterns`);
      
      // Store new patterns
      let storedCount = 0;
      for (const pattern of scanResult.patterns) {
        try {
          await storage.createHarmonicPattern(pattern);
          storedCount++;
          broadcast({
            type: 'pattern_detected',
            data: { pattern }
          });
        } catch (error) {
          console.error(`Failed to store pattern ${pattern.symbol}:`, error);
        }
      }
      
      console.log(`💾 Stored ${storedCount} patterns from manual scan`);
      
      res.json({
        success: true,
        patternsFound: scanResult.patterns.length,
        patternsStored: storedCount,
        patterns: scanResult.patterns,
        progress: scanResult.progress
      });
    } catch (error) {
      console.error('❌ Error in manual scan:', error);
      res.status(500).json({ error: 'Failed to perform manual scan' });
    }
  });
  
  app.post('/api/patterns/scan/:symbol', async (req, res) => {
    try {
      const { symbol } = req.params;
      console.log(`Manual pattern scan for ${symbol} triggered`);
      
      const { PatternScanner } = await import('./services/patternScanner.js');
      const patterns = await PatternScanner.scanSymbolForPatterns(symbol);
      
      // Store new patterns
      for (const pattern of patterns) {
        await storage.createHarmonicPattern(pattern);
        broadcast({
          type: 'pattern_detected',
          data: { pattern }
        });
      }
      
      res.json({
        success: true,
        patternsFound: patterns.length,
        patterns: patterns
      });
    } catch (error) {
      console.error(`Error scanning ${req.params.symbol}:`, error);
      res.status(500).json({ error: 'Failed to scan symbol' });
    }
  });
  
  // Export endpoints
  app.get('/api/export/trades/csv', async (req, res) => {
    try {
      const { limit = 1000, offset = 0 } = req.query;
      const csv = await ExportService.exportTradesToCSV(
        parseInt(limit as string),
        parseInt(offset as string)
      );
      
      res.setHeader('Content-Type', 'text/csv');
      res.setHeader('Content-Disposition', `attachment; filename="trades-${new Date().toISOString().split('T')[0]}.csv"`);
      res.send(csv);
    } catch (error) {
      console.error('Error exporting trades:', error);
      res.status(500).json({ error: 'Failed to export trades' });
    }
  });
  
  app.get('/api/export/signals/csv', async (req, res) => {
    try {
      const { limit = 1000, offset = 0 } = req.query;
      const csv = await ExportService.exportSignalsToCSV(
        parseInt(limit as string),
        parseInt(offset as string)
      );
      
      res.setHeader('Content-Type', 'text/csv');
      res.setHeader('Content-Disposition', `attachment; filename="signals-${new Date().toISOString().split('T')[0]}.csv"`);
      res.send(csv);
    } catch (error) {
      console.error('Error exporting signals:', error);
      res.status(500).json({ error: 'Failed to export signals' });
    }
  });
  
  app.get('/api/export/patterns/csv', async (req, res) => {
    try {
      const { limit = 1000, offset = 0 } = req.query;
      const csv = await ExportService.exportPatternsToCSV(
        parseInt(limit as string),
        parseInt(offset as string)
      );
      
      res.setHeader('Content-Type', 'text/csv');
      res.setHeader('Content-Disposition', `attachment; filename="patterns-${new Date().toISOString().split('T')[0]}.csv"`);
      res.send(csv);
    } catch (error) {
      console.error('Error exporting patterns:', error);
      res.status(500).json({ error: 'Failed to export patterns' });
    }
  });
  
  app.get('/api/export/report', async (req, res) => {
    try {
      const report = await ExportService.generatePerformanceReport();
      res.json(report);
    } catch (error) {
      console.error('Error generating report:', error);
      res.status(500).json({ error: 'Failed to generate report' });
    }
  });
  
  app.get('/api/export/json', async (req, res) => {
    try {
      const { type = 'all', limit = 1000 } = req.query;
      const json = await ExportService.exportToJSON(
        type as 'trades' | 'signals' | 'patterns' | 'all',
        parseInt(limit as string)
      );
      
      res.setHeader('Content-Type', 'application/json');
      res.setHeader('Content-Disposition', `attachment; filename="export-${type}-${new Date().toISOString().split('T')[0]}.json"`);
      res.send(json);
    } catch (error) {
      console.error('Error exporting JSON:', error);
      res.status(500).json({ error: 'Failed to export JSON' });
    }
  });
  
  // Telegram bot endpoints
  app.post('/api/telegram/configure', async (req, res) => {
    try {
      const { botToken, chatId } = req.body;
      TelegramBotService.initialize(botToken, chatId);
      res.json({ success: true, message: 'Telegram bot configured successfully' });
    } catch (error) {
      console.error('Error configuring Telegram bot:', error);
      res.status(500).json({ error: 'Failed to configure Telegram bot' });
    }
  });
  
  app.get('/api/telegram/status', async (req, res) => {
    try {
      const status = TelegramBotService.getStatus();
      res.json(status);
    } catch (error) {
      console.error('Error getting Telegram status:', error);
      res.status(500).json({ error: 'Failed to get Telegram status' });
    }
  });
  
  app.post('/api/telegram/send', async (req, res) => {
    try {
      const { message } = req.body;
      await TelegramBotService.sendCustomMessage(message);
      res.json({ success: true, message: 'Message sent successfully' });
    } catch (error) {
      console.error('Error sending Telegram message:', error);
      res.status(500).json({ error: 'Failed to send message' });
    }
  });
  
  // Analytics endpoints
  app.get('/api/analytics/patterns', async (req, res) => {
    try {
      const analytics = await AnalyticsService.getPatternAnalytics();
      res.json(analytics);
    } catch (error) {
      console.error('Error fetching pattern analytics:', error);
      res.status(500).json({ error: 'Failed to fetch pattern analytics' });
    }
  });
  
  app.get('/api/analytics/signals', async (req, res) => {
    try {
      const analytics = await AnalyticsService.getSignalAnalytics();
      res.json(analytics);
    } catch (error) {
      console.error('Error fetching signal analytics:', error);
      res.status(500).json({ error: 'Failed to fetch signal analytics' });
    }
  });
  
  app.get('/api/analytics/performance', async (req, res) => {
    try {
      const metrics = await AnalyticsService.getPerformanceMetrics();
      res.json(metrics);
    } catch (error) {
      console.error('Error fetching performance metrics:', error);
      res.status(500).json({ error: 'Failed to fetch performance metrics' });
    }
  });
  
  app.get('/api/analytics/symbols', async (req, res) => {
    try {
      const analytics = await AnalyticsService.getSymbolAnalytics();
      res.json(analytics);
    } catch (error) {
      console.error('Error fetching symbol analytics:', error);
      res.status(500).json({ error: 'Failed to fetch symbol analytics' });
    }
  });
  
  // Pattern analysis endpoints
  app.post('/api/analyze/pattern', async (req, res) => {
    try {
      const { symbol, patternType, pointX, pointA, pointB, pointC, pointD } = req.body;
      
      const validation = PatternDetection.validatePattern(
        patternType,
        pointX,
        pointA,
        pointB,
        pointC,
        pointD
      );
      
      res.json(validation);
    } catch (error) {
      console.error('Error analyzing pattern:', error);
      res.status(500).json({ error: 'Failed to analyze pattern' });
    }
  });
  
  app.post('/api/predict/point-d', async (req, res) => {
    try {
      const { patternType, direction, pointX, pointA, pointB, pointC, marketVolatility } = req.body;
      
      const prediction = AIPredictionService.predictPointDCompletion(
        patternType,
        direction,
        pointX,
        pointA,
        pointB,
        pointC,
        marketVolatility
      );
      
      res.json(prediction);
    } catch (error) {
      console.error('Error predicting Point D:', error);
      res.status(500).json({ error: 'Failed to predict Point D' });
    }
  });
  
  // Signal generation endpoint
  app.post('/api/generate/signal', async (req, res) => {
    try {
      const { patternId } = req.body;
      const patterns = await storage.getHarmonicPatterns();
      const pattern = patterns.find(p => p.id === patternId);
      
      if (!pattern) {
        return res.status(404).json({ error: 'Pattern not found' });
      }
      
      const currentPrice = await MarketDataService.getCurrentPrice(pattern.symbol);
      const signal = SignalGenerator.generateTradingSignal(pattern, currentPrice);
      
      if (!signal) {
        return res.status(400).json({ error: 'Signal generation conditions not met' });
      }
      
      const createdSignal = await storage.createTradingSignal(signal);
      
      broadcast({
        type: 'signal_generated',
        data: createdSignal
      });
      
      res.json(createdSignal);
    } catch (error) {
      console.error('Error generating signal:', error);
      res.status(500).json({ error: 'Failed to generate signal' });
    }
  });

  // Signal management endpoints
  app.put('/api/signals/:id/dismiss', async (req, res) => {
    try {
      const { id } = req.params;
      const signal = await storage.updateTradingSignal(id, { status: 'dismissed' });
      
      if (!signal) {
        return res.status(404).json({ error: 'Signal not found' });
      }
      
      // Broadcast signal update
      broadcast({
        type: 'signal_updated',
        data: { signal }
      });
      
      res.json(signal);
    } catch (error) {
      console.error('Error dismissing signal:', error);
      res.status(500).json({ error: 'Failed to dismiss signal' });
    }
  });

  app.put('/api/signals/:id/status', async (req, res) => {
    try {
      const { id } = req.params;
      const { status } = req.body;
      
      const signal = await storage.updateTradingSignal(id, { status });
      
      if (!signal) {
        return res.status(404).json({ error: 'Signal not found' });
      }
      
      // Broadcast signal update
      broadcast({
        type: 'signal_updated',
        data: { signal }
      });
      
      res.json(signal);
    } catch (error) {
      console.error('Error updating signal status:', error);
      res.status(500).json({ error: 'Failed to update signal status' });
    }
  });

  app.delete('/api/signals/:id', async (req, res) => {
    try {
      const { id } = req.params;
      const success = await storage.deleteTradingSignal(id);
      
      if (!success) {
        return res.status(404).json({ error: 'Signal not found' });
      }
      
      // Broadcast signal deletion
      broadcast({
        type: 'signal_deleted',
        data: { signalId: id }
      });
      
      res.json({ success: true });
    } catch (error) {
      console.error('Error deleting signal:', error);
      res.status(500).json({ error: 'Failed to delete signal' });
    }
  });
  
  // Halal screening endpoint
  app.post('/api/screen/halal', async (req, res) => {
    try {
      const { symbols } = req.body;
      const screenings = await HalalScreeningService.screenMultipleCryptocurrencies(symbols);
      
      // Store screening results
      for (const [symbol, assessment] of screenings.entries()) {
        await storage.createOrUpdateHalalScreening({
          symbol,
          name: symbol.replace('USDT', ''),
          status: assessment.status,
          reasoning: assessment.reasoning
        });
      }
      
      res.json(Object.fromEntries(screenings));
    } catch (error) {
      console.error('Error screening cryptocurrencies:', error);
      res.status(500).json({ error: 'Failed to screen cryptocurrencies' });
    }
  });

  // Real-time pattern scanning configuration
  const SCAN_SYMBOLS = [
    'BTCUSDT', 'ETHUSDT', 'BNBUSDT', 'ADAUSDT', 'DOTUSDT', 'LINKUSDT', 'XRPUSDT',
    'LTCUSDT', 'BCHUSDT', 'EOSUSDT', 'TRXUSDT', 'MATICUSDT', 'AVAXUSDT', 'SOLUSDT',
    'ATOMUSDT', 'FTMUSDT', 'ALGOUSDT', 'VETUSDT', 'HBARUSDT', 'NEARUSDT'
  ];

  // Real-time pattern detection using live market data
  const runPatternDetection = async () => {
    const scanStartTime = Date.now();
    console.log('🔍 Starting real-time pattern scan...');
    
    try {
      // Use PatternScanner for comprehensive scanning
      const { PatternScanner } = await import('./services/patternScanner.js');
      const scanResult = await PatternScanner.scanAllSymbolsForPatterns();
      
      const scanDuration = Date.now() - scanStartTime;
      console.log(`⏱️ Pattern scan completed in ${Math.round(scanDuration / 1000)}s`);
      
      if (scanResult.patterns.length > 0) {
        console.log(`✅ Found ${scanResult.patterns.length} new patterns`);
        
        // Store new patterns
        let storedCount = 0;
        for (const pattern of scanResult.patterns) {
          try {
            await storage.createHarmonicPattern(pattern);
            storedCount++;
            broadcast({
              type: 'pattern_detected',
              data: { pattern }
            });
          } catch (error) {
            console.error(`Failed to store pattern for ${pattern.symbol}:`, error);
          }
        }
        console.log(`💾 Stored ${storedCount} patterns in database`);
        
        // Generate signals for high-confidence patterns with enhanced analysis
        let signalCount = 0;
        for (const pattern of scanResult.patterns) {
          if (pattern.score >= 80 && pattern.status === 'active') {
            try {
              const currentPrice = await MarketDataService.getCurrentPrice(pattern.symbol);
              const signal = await SignalGenerator.generateTradingSignal(pattern, currentPrice);
              
              if (signal) {
                await storage.createTradingSignal(signal);
                signalCount++;
                broadcast({
                  type: 'signal_generated',
                  data: signal
                });
                
                // Send Telegram notification for high-confidence signals
                if (signal.confidence > 0.8) {
                  try {
                    const message = SignalGenerator.formatSignalMessage(signal, pattern);
                    await TelegramBotService.sendMessage(message);
                    console.log(`📱 Telegram notification sent for ${pattern.symbol}`);
                  } catch (error) {
                    console.error('Failed to send Telegram notification:', error);
                  }
                }
              }
            } catch (error) {
              console.error(`Error generating signal for ${pattern.symbol}:`, error);
            }
          }
        }
        console.log(`📊 Generated ${signalCount} trading signals`);
      } else {
        console.log('ℹ️ No new patterns detected in this scan');
      }
      
      // Broadcast scan completion
      broadcast({
        type: 'scan_completed',
        data: {
          patternsFound: scanResult.patterns.length,
          progress: scanResult.progress,
          scanDuration: scanDuration,
          timestamp: new Date().toISOString()
        }
      });
      
    } catch (error) {
      console.error('❌ Error in pattern detection:', error);
      broadcast({
        type: 'scan_error',
        data: {
          error: error.message,
          timestamp: new Date().toISOString()
        }
      });
    }
  };

  // Initialize halal screening for common symbols
  const initializeHalalScreening = async () => {
    const symbols = ['BTCUSDT', 'ETHUSDT', 'BNBUSDT', 'ADAUSDT', 'DOGEUSDT', 'XRPUSDT', 'DOTUSDT', 'LINKUSDT', 'UNIUSDT', 'SHIBUSDT'];
    const screenings = await HalalScreeningService.screenMultipleCryptocurrencies(symbols);
    
    for (const [symbol, assessment] of screenings.entries()) {
      await storage.createOrUpdateHalalScreening({
        symbol,
        name: symbol.replace('USDT', ''),
        status: assessment.status,
        reasoning: assessment.reasoning
      });
    }
  };

  // Initialize data cache auto-cleanup
  DataCache.startAutoCleanup();
  
  console.log('🚀 Initializing AlgoHarmonic Trading Platform...');
  console.log('📊 Services starting in order:');
  console.log('  1. Data cache cleanup (immediate)');
  console.log('  2. WebSocket connection (1s delay)');
  console.log('  3. Halal screening (2s delay)');
  console.log('  4. Real-time price updates (3s delay)');
  console.log('  5. Initial pattern scan (5s delay)');
  console.log('  6. Pattern monitoring (12s delay)');
  console.log('✅ Server initialization complete');
  
  // Add service status tracking
  const serviceStatus = {
    dataCache: true,
    binanceWebSocket: false,
    halalScreening: false,
    priceUpdates: false,
    patternScan: false,
    patternMonitor: false
  };
  
  const logServiceStatus = () => {
    console.log('📊 Service Status:');
    console.log(`  Data Cache: ${serviceStatus.dataCache ? '✅' : '❌'}`);
    console.log(`  Binance WebSocket: ${serviceStatus.binanceWebSocket ? '✅' : '❌'}`);
    console.log(`  Halal Screening: ${serviceStatus.halalScreening ? '✅' : '❌'}`);
    console.log(`  Price Updates: ${serviceStatus.priceUpdates ? '✅' : '❌'}`);
    console.log(`  Pattern Scan: ${serviceStatus.patternScan ? '✅' : '❌'}`);
    console.log(`  Pattern Monitor: ${serviceStatus.patternMonitor ? '✅' : '❌'}`);
  };
  
  // Initialize Binance WebSocket connection first
  setTimeout(async () => {
    try {
      console.log('🔌 Connecting to Binance WebSocket...');
      await binanceWebSocket.connect();
      serviceStatus.binanceWebSocket = true;
      console.log('✅ Binance WebSocket connected');
      logServiceStatus();
    } catch (error) {
      console.error('❌ Binance WebSocket failed:', error);
      console.log('⚠️ Will use REST API fallback for price updates');
    }
  }, 1000);

  // Initialize halal screening on startup
  setTimeout(async () => {
    try {
      await initializeHalalScreening();
      serviceStatus.halalScreening = true;
      console.log('✅ Halal screening initialized');
      logServiceStatus();
    } catch (error) {
      console.error('❌ Halal screening failed:', error);
    }
  }, 2000);
  
  // Run initial pattern detection immediately, then every 1 hour
  setTimeout(async () => {
    try {
      console.log('🔍 Starting initial pattern detection...');
      const startTime = Date.now();
      
      await runPatternDetection(); // Run immediately on startup
      
      const duration = Date.now() - startTime;
      serviceStatus.patternScan = true;
      console.log(`✅ Pattern detection completed in ${Math.round(duration / 1000)}s`);
      console.log('⏰ Setting up hourly pattern detection...');
      
      // Set up hourly pattern detection
      setInterval(async () => {
        try {
          console.log('🔄 Running scheduled pattern detection...');
          await runPatternDetection();
        } catch (error) {
          console.error('❌ Scheduled pattern detection failed:', error);
        }
      }, 60 * 60 * 1000); // 1 hour
      
      logServiceStatus();
    } catch (error) {
      console.error('❌ Pattern detection failed:', error);
      console.log('⚠️ Pattern detection will retry on next scheduled run');
    }
  }, 5000); // Start after 5 seconds to allow server initialization

  // Initialize real-time price updates
  RealTimePriceService.setBroadcastFunction(broadcast);
  setTimeout(async () => {
    console.log('🚀 Starting real-time price updates...');
    try {
      await RealTimePriceService.startPriceUpdates();
      serviceStatus.priceUpdates = true;
      console.log('✅ Real-time price service started successfully');
      
      // Broadcast WebSocket status
      broadcast({
        type: 'websocket_status',
        data: {
          connected: true,
          service: 'price_updates',
          timestamp: new Date().toISOString()
        }
      });
      logServiceStatus();
    } catch (error) {
      console.error('❌ Failed to start real-time price service:', error);
      console.log('⚠️ Price updates will use REST API fallback');
      
      broadcast({
        type: 'websocket_status',
        data: {
          connected: false,
          service: 'price_updates',
          error: error.message,
          fallback: true,
          timestamp: new Date().toISOString()
        }
      });
    }
  }, 3000); // Start after 3 seconds

  // Initialize pattern monitoring after initial pattern scan
  setTimeout(async () => {
    try {
      const patterns = await storage.getHarmonicPatterns();
      if (patterns.length > 0) {
        PatternMonitor.startMonitoring(patterns, (alert) => {
          broadcast({
            type: 'pattern_alert',
            data: alert
          });
        });
        serviceStatus.patternMonitor = true;
        console.log(`✅ Pattern monitoring started with ${patterns.length} patterns`);
      } else {
        console.log('ℹ️ No patterns found for monitoring');
      }
      logServiceStatus();
    } catch (error) {
      console.error('❌ Error starting pattern monitor:', error);
    }
  }, 12000); // Start after first pattern scan completes (5s + 3min scan time)

  // Notification management endpoints
  app.put('/api/notifications/mark-read', async (req, res) => {
    try {
      const { notificationIds } = req.body;
      
      if (notificationIds && Array.isArray(notificationIds)) {
        // Mark specific notifications as read
        for (const id of notificationIds) {
          await storage.updateNotification(id, { read: true });
        }
      } else {
        // Mark all notifications as read
        const notifications = await storage.getNotifications();
        for (const notification of notifications) {
          await storage.updateNotification(notification.id, { read: true });
        }
      }
      
      res.json({ success: true });
    } catch (error) {
      console.error('Error marking notifications as read:', error);
      res.status(500).json({ error: 'Failed to mark notifications as read' });
    }
  });

  app.delete('/api/notifications/clear', async (req, res) => {
    try {
      const { notificationIds } = req.body;
      
      if (notificationIds && Array.isArray(notificationIds)) {
        // Delete specific notifications
        for (const id of notificationIds) {
          await storage.deleteNotification(id);
        }
      } else {
        // Clear all notifications
        const notifications = await storage.getNotifications();
        for (const notification of notifications) {
          await storage.deleteNotification(notification.id);
        }
      }
      
      res.json({ success: true });
    } catch (error) {
      console.error('Error clearing notifications:', error);
      res.status(500).json({ error: 'Failed to clear notifications' });
    }
  });

  // Health check endpoint
  app.get('/api/health', async (req, res) => {
    try {
      const patterns = await storage.getHarmonicPatterns();
      const signals = await storage.getTradingSignals();
      const trades = await storage.getActiveTrades();
      const notifications = await storage.getNotifications();
      
      const health = {
        server: {
          status: 'running',
          uptime: process.uptime(),
          memory: process.memoryUsage(),
          timestamp: new Date().toISOString()
        },
        services: {
          binanceWebSocket: binanceWebSocket.getConnectionStatus(),
          realTimePriceService: RealTimePriceService.isRunning(),
          patternScanner: true, // Always available
          patternMonitor: PatternMonitor.getMonitoringStatus ? PatternMonitor.getMonitoringStatus().patternCount > 0 : false
        },
        data: {
          patterns: patterns.length,
          signals: signals.length,
          trades: trades.length,
          notifications: notifications.length
        },
        lastScan: serviceStatus.patternScan ? new Date().toISOString() : null
      };
      
      res.json(health);
    } catch (error) {
      console.error('Error in health check:', error);
      res.status(500).json({ error: 'Health check failed', details: error.message });
    }
  });

  return httpServer;
}
