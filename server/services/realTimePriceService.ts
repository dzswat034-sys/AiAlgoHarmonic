import { MarketDataService } from './marketData';
import { TelegramBotService } from './telegramBot';
import { binanceWebSocket, BinanceWebSocketService } from './binanceWebSocket';

export class RealTimePriceService {
  private static isRunning = false;
  private static broadcastFunction: ((data: any) => void) | null = null;
  private static trackedSymbols = new Set<string>(['BTCUSDT', 'ETHUSDT', 'BNBUSDT', 'ADAUSDT']);
  private static priceCache = new Map<string, any>();
  private static lastPriceUpdate = new Map<string, number>();

  static setBroadcastFunction(broadcast: (data: any) => void) {
    this.broadcastFunction = broadcast;
  }

  static addSymbol(symbol: string) {
    this.trackedSymbols.add(symbol);
    if (this.isRunning && binanceWebSocket.getConnectionStatus()) {
      binanceWebSocket.subscribeToSymbol(symbol);
    }
  }

  static removeSymbol(symbol: string) {
    this.trackedSymbols.delete(symbol);
    if (binanceWebSocket.getConnectionStatus()) {
      binanceWebSocket.unsubscribeFromSymbol(symbol);
    }
  }

  static async startPriceUpdates() {
    if (this.isRunning) {
      console.log('⚠️ Real-time price service already running');
      return;
    }
    
    this.isRunning = true;
    console.log('🚀 Starting real-time price updates...');
    
    try {
      // Check if WebSocket is already connected
      if (!binanceWebSocket.getConnectionStatus()) {
        console.log('🔌 Connecting to Binance WebSocket...');
        await binanceWebSocket.connect();
      }
      
      // Subscribe to all tracked symbols
      const symbols = Array.from(this.trackedSymbols);
      console.log(`📡 Subscribing to ${symbols.length} symbols: ${symbols.join(', ')}`);
      binanceWebSocket.subscribeToMultipleSymbols(symbols, ['trade', 'kline_1m', 'ticker']);
      
      // Set up event listeners
      this.setupWebSocketListeners();
      
      console.log(`✅ WebSocket connected and subscribed to ${symbols.length} symbols`);
    } catch (error) {
      console.error('❌ Failed to start WebSocket price updates:', error);
      // Fallback to REST API polling
      console.log('🔄 Using REST API polling for price updates');
      this.startFallbackPolling();
    }
  }

  private static setupWebSocketListeners() {
    // Trade data - real-time price updates
    binanceWebSocket.on('trade', (tradeData) => {
      const processedTrade = BinanceWebSocketService.processTradeData(tradeData);
      this.handleTradeUpdate(processedTrade);
    });

    // Kline data - candlestick updates
    binanceWebSocket.on('kline', (klineData) => {
      const processedKline = BinanceWebSocketService.processKlineData(klineData);
      this.handleKlineUpdate(processedKline);
    });

    // Ticker data - 24h statistics
    binanceWebSocket.on('ticker', (tickerData) => {
      const processedTicker = BinanceWebSocketService.processTickerData(tickerData);
      this.handleTickerUpdate(processedTicker);
    });

    // Connection events
    binanceWebSocket.on('connected', () => {
      console.log('🔄 WebSocket reconnected, resubscribing to symbols...');
      const symbols = Array.from(this.trackedSymbols);
      binanceWebSocket.subscribeToMultipleSymbols(symbols);
    });

    binanceWebSocket.on('disconnected', () => {
      console.log('⚠️ WebSocket disconnected, starting fallback polling...');
      this.startFallbackPolling();
    });

    binanceWebSocket.on('error', (error) => {
      console.error('WebSocket error:', error);
      this.startFallbackPolling();
    });
  }

  private static handleTradeUpdate(tradeData: any) {
    const { symbol, price, timestamp } = tradeData;
    
    // Update price cache
    this.priceCache.set(symbol, {
      symbol,
      price,
      timestamp,
      source: 'websocket_trade'
    });

    // Broadcast update if significant price change
    const lastUpdate = this.lastPriceUpdate.get(symbol);
    const now = Date.now();
    
    if (!lastUpdate || now - lastUpdate > 1000) { // Throttle to max 1 update per second
      this.broadcastPriceUpdate(symbol, price, 'trade');
      this.lastPriceUpdate.set(symbol, now);
    }
  }

  private static handleKlineUpdate(klineData: any) {
    const { symbol, close, volume, isClosed } = klineData;
    
    if (isClosed) {
      // Update price cache with completed candle
      this.priceCache.set(symbol, {
        symbol,
        price: close,
        volume,
        timestamp: Date.now(),
        source: 'websocket_kline'
      });

      this.broadcastPriceUpdate(symbol, close, 'kline', { volume });
    }
  }

  private static handleTickerUpdate(tickerData: any) {
    const { symbol, lastPrice, priceChangePercent, volume } = tickerData;
    
    // Update price cache with 24h data
    this.priceCache.set(symbol, {
      symbol,
      price: lastPrice,
      change24h: priceChangePercent,
      volume,
      timestamp: Date.now(),
      source: 'websocket_ticker'
    });

    this.broadcastPriceUpdate(symbol, lastPrice, 'ticker', { 
      change24h: priceChangePercent, 
      volume 
    });
  }

  private static broadcastPriceUpdate(symbol: string, price: number, source: string, additionalData: any = {}) {
    if (this.broadcastFunction) {
      const update = {
        symbol,
        price,
        volume: additionalData.volume || 0, // Include volume data
        change24h: additionalData.change24h || 0,
        timestamp: Date.now(),
        source,
        ...additionalData
      };

      this.broadcastFunction({
        type: 'price_updates',
        data: {
          updates: [update],
          timestamp: Date.now()
        }
      });

      // Send Telegram alerts for significant changes
      if (additionalData.change24h && Math.abs(additionalData.change24h) >= 5) {
        TelegramBotService.sendPriceAlert(symbol, price, additionalData.change24h)
          .catch(error => console.error('Failed to send price alert:', error));
      }
    }
  }

  private static startFallbackPolling() {
    console.log('🔄 Starting fallback REST API polling...');
    
    const pollInterval = setInterval(async () => {
      try {
        const priceUpdates: any[] = [];
        
        for (const symbol of this.trackedSymbols) {
          try {
            const ticker = await MarketDataService.getMarketTicker(symbol);
            if (ticker) {
              priceUpdates.push({
                symbol,
                price: ticker.price,
                change24h: ticker.changePercent24h,
                volume: ticker.volume24h, // Use volume24h from MarketTicker interface
                timestamp: Date.now(),
                source: 'rest_api_fallback'
              });
            }
          } catch (error) {
            console.error(`Error fetching price for ${symbol}:`, error);
          }
        }

        if (priceUpdates.length > 0 && this.broadcastFunction) {
          this.broadcastFunction({
            type: 'price_updates',
            data: {
              updates: priceUpdates,
              timestamp: Date.now()
            }
          });
          
          // Send Telegram price alerts for significant changes
          for (const update of priceUpdates) {
            if (Math.abs(update.change24h) >= 5) {
              try {
                await TelegramBotService.sendPriceAlert(update.symbol, update.price, update.change24h);
              } catch (error) {
                console.error('Failed to send price alert:', error);
              }
            }
          }
        }
      } catch (error) {
        console.error('Error in fallback price update cycle:', error);
      }
    }, 5000); // Fallback to 5-second polling

    // Store interval for cleanup
    (this as any).fallbackInterval = pollInterval;
  }

  static stopPriceUpdates() {
    // Disconnect WebSocket
    if (binanceWebSocket.getConnectionStatus()) {
      binanceWebSocket.disconnect();
    }
    
    // Clear fallback interval if running
    if ((this as any).fallbackInterval) {
      clearInterval((this as any).fallbackInterval);
      (this as any).fallbackInterval = null;
    }
    
    this.isRunning = false;
    console.log('Stopped real-time price updates');
  }

  static async getCurrentPrices() {
    // Try to get from WebSocket cache first
    const cachedPrices: any[] = [];
    const missingSymbols: string[] = [];
    
    for (const symbol of this.trackedSymbols) {
      const cached = this.priceCache.get(symbol);
      if (cached && Date.now() - cached.timestamp < 30000) { // Use cache if less than 30 seconds old
        cachedPrices.push(cached);
      } else {
        missingSymbols.push(symbol);
      }
    }
    
    // Fetch missing symbols from REST API
    const restPrices: any[] = [];
    for (const symbol of missingSymbols) {
      try {
        const ticker = await MarketDataService.getMarketTicker(symbol);
        if (ticker) {
          const priceData = {
            symbol,
            price: ticker.price,
            change24h: ticker.changePercent24h,
            volume: ticker.volume24h,
            timestamp: Date.now(),
            source: 'rest_api'
          };
          restPrices.push(priceData);
          this.priceCache.set(symbol, priceData);
        }
      } catch (error) {
        console.error(`Error fetching current price for ${symbol}:`, error);
      }
    }
    
    return [...cachedPrices, ...restPrices];
  }

  static getCachedPrice(symbol: string) {
    return this.priceCache.get(symbol);
  }

  static isRunning(): boolean {
    return this.isRunning;
  }

  static getConnectionStatus() {
    return binanceWebSocket.getConnectionStatus();
  }

  static getSubscribedSymbols() {
    return binanceWebSocket.getSubscribedSymbols();
  }
}
