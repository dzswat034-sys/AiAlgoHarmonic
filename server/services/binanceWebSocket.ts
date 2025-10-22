import WebSocket from 'ws';
import { EventEmitter } from 'events';

interface BinanceStreamData {
  stream: string;
  data: any;
}

interface BinanceTradeData {
  e: string; // event type
  E: number; // event time
  s: string; // symbol
  t: number; // trade id
  p: string; // price
  q: string; // quantity
  b: number; // buyer order id
  a: number; // seller order id
  T: number; // trade time
  m: boolean; // is buyer maker
  M: boolean; // ignore
}

interface BinanceKlineData {
  e: string; // event type
  E: number; // event time
  s: string; // symbol
  k: {
    t: number; // kline start time
    T: number; // kline close time
    s: string; // symbol
    i: string; // interval
    f: number; // first trade id
    L: number; // last trade id
    o: string; // open price
    c: string; // close price
    h: string; // high price
    l: string; // low price
    v: string; // volume
    n: number; // number of trades
    x: boolean; // is kline closed
    q: string; // quote asset volume
    V: string; // volume of active buy
    Q: string; // quote asset volume of active buy
    B: string; // ignore
  };
}

interface BinanceTickerData {
  e: string; // event type
  E: number; // event time
  s: string; // symbol
  p: string; // price change
  P: string; // price change percent
  w: string; // weighted average price
  x: string; // first trade price
  c: string; // last price
  Q: string; // last quantity
  b: string; // best bid price
  B: string; // best bid quantity
  a: string; // best ask price
  A: string; // best ask quantity
  o: string; // open price
  h: string; // high price
  l: string; // low price
  v: string; // volume
  q: string; // quote volume
  O: number; // open time
  C: number; // close time
  F: number; // first id
  L: number; // last id
  n: number; // count
}

interface BinanceDepthData {
  e: string; // event type
  E: number; // event time
  s: string; // symbol
  U: number; // first update id
  u: number; // final update id
  b: [string, string][]; // bids
  a: [string, string][]; // asks
}

export class BinanceWebSocketService extends EventEmitter {
  private ws: WebSocket | null = null;
  private reconnectAttempts = 0;
  private maxReconnectAttempts = 10;
  private reconnectDelay = 1000;
  private isConnected = false;
  private subscribedSymbols = new Set<string>();
  private heartbeatInterval: NodeJS.Timeout | null = null;
  private lastHeartbeat = Date.now();

  constructor() {
    super();
    this.setupHeartbeat();
  }

  private setupHeartbeat() {
    this.heartbeatInterval = setInterval(() => {
      if (this.isConnected && Date.now() - this.lastHeartbeat > 30000) {
        console.log('WebSocket heartbeat timeout, reconnecting...');
        this.reconnect();
      }
    }, 10000);
  }

  public async connect(): Promise<void> {
    return new Promise((resolve, reject) => {
      try {
        // Use combined streams endpoint for better performance
        const wsUrl = 'wss://stream.binance.com:9443/stream';
        console.log(`🔌 Connecting to Binance WebSocket: ${wsUrl}`);
        this.ws = new WebSocket(wsUrl);

        this.ws.on('open', () => {
          console.log('✅ Binance WebSocket connected successfully');
          this.isConnected = true;
          this.reconnectAttempts = 0;
          this.lastHeartbeat = Date.now();
          this.emit('connected');
          resolve();
        });

        this.ws.on('message', (data: Buffer) => {
          this.lastHeartbeat = Date.now();
          try {
            const message = JSON.parse(data.toString());
            this.handleMessage(message);
          } catch (error) {
            console.error('Error parsing WebSocket message:', error);
          }
        });

        this.ws.on('close', (code: number, reason: string) => {
          console.log(`❌ WebSocket closed: ${code} - ${reason}`);
          this.isConnected = false;
          this.emit('disconnected');
          this.reconnect();
        });

        this.ws.on('error', (error: Error) => {
          console.error('❌ WebSocket error:', error);
          this.isConnected = false;
          this.emit('error', error);
          reject(error);
        });

      } catch (error) {
        reject(error);
      }
    });
  }

  private handleMessage(message: any) {
    if (message.stream && message.data) {
      const streamData: BinanceStreamData = message;
      this.processStreamData(streamData);
    } else if (message.e) {
      // Direct event message
      this.processEventData(message);
    }
  }

  private processStreamData(streamData: BinanceStreamData) {
    const { stream, data } = streamData;
    
    if (stream.includes('@trade')) {
      this.emit('trade', data as BinanceTradeData);
    } else if (stream.includes('@kline')) {
      this.emit('kline', data as BinanceKlineData);
    } else if (stream.includes('@ticker')) {
      this.emit('ticker', data as BinanceTickerData);
    } else if (stream.includes('@depth')) {
      this.emit('depth', data as BinanceDepthData);
    }
  }

  private processEventData(eventData: any) {
    if (eventData.e === 'trade') {
      this.emit('trade', eventData as BinanceTradeData);
    } else if (eventData.e === 'kline') {
      this.emit('kline', eventData as BinanceKlineData);
    } else if (eventData.e === '24hrTicker') {
      this.emit('ticker', eventData as BinanceTickerData);
    } else if (eventData.e === 'depthUpdate') {
      this.emit('depth', eventData as BinanceDepthData);
    }
  }

  public subscribeToSymbol(symbol: string, streams: string[] = ['trade', 'kline_1m', 'ticker']): void {
    if (!this.isConnected || !this.ws) {
      console.error('WebSocket not connected');
      return;
    }

    const streamNames = streams.map(stream => `${symbol.toLowerCase()}@${stream}`);
    const subscribeMessage = {
      method: 'SUBSCRIBE',
      params: streamNames,
      id: Date.now()
    };

    this.ws.send(JSON.stringify(subscribeMessage));
    this.subscribedSymbols.add(symbol);
    console.log(`📡 Subscribed to ${symbol}: ${streamNames.join(', ')}`);
  }

  public unsubscribeFromSymbol(symbol: string): void {
    if (!this.isConnected || !this.ws) {
      return;
    }

    const streamNames = [
      `${symbol.toLowerCase()}@trade`,
      `${symbol.toLowerCase()}@kline_1m`,
      `${symbol.toLowerCase()}@ticker`
    ];

    const unsubscribeMessage = {
      method: 'UNSUBSCRIBE',
      params: streamNames,
      id: Date.now()
    };

    this.ws.send(JSON.stringify(unsubscribeMessage));
    this.subscribedSymbols.delete(symbol);
    console.log(`📡 Unsubscribed from ${symbol}`);
  }

  public subscribeToMultipleSymbols(symbols: string[], streams: string[] = ['trade', 'kline_1m', 'ticker']): void {
    symbols.forEach(symbol => {
      this.subscribeToSymbol(symbol, streams);
    });
  }

  private reconnect(): void {
    if (this.reconnectAttempts >= this.maxReconnectAttempts) {
      console.error('Max reconnection attempts reached');
      return;
    }

    this.reconnectAttempts++;
    const delay = this.reconnectDelay * Math.pow(2, this.reconnectAttempts - 1);
    
    console.log(`🔄 Reconnecting in ${delay}ms (attempt ${this.reconnectAttempts}/${this.maxReconnectAttempts})`);
    
    setTimeout(() => {
      this.connect().then(() => {
        // Resubscribe to all symbols
        this.subscribedSymbols.forEach(symbol => {
          this.subscribeToSymbol(symbol);
        });
      }).catch(error => {
        console.error('Reconnection failed:', error);
      });
    }, delay);
  }

  public disconnect(): void {
    if (this.ws) {
      this.ws.close();
      this.ws = null;
    }
    this.isConnected = false;
    
    if (this.heartbeatInterval) {
      clearInterval(this.heartbeatInterval);
      this.heartbeatInterval = null;
    }
  }

  public getConnectionStatus(): boolean {
    return this.isConnected;
  }

  public getSubscribedSymbols(): string[] {
    return Array.from(this.subscribedSymbols);
  }

  // Helper methods for data processing
  public static processTradeData(tradeData: BinanceTradeData) {
    return {
      symbol: tradeData.s,
      price: parseFloat(tradeData.p),
      quantity: parseFloat(tradeData.q),
      timestamp: tradeData.T,
      isBuyerMaker: tradeData.m,
      tradeId: tradeData.t
    };
  }

  public static processKlineData(klineData: BinanceKlineData) {
    const k = klineData.k;
    return {
      symbol: k.s,
      openTime: k.t,
      closeTime: k.T,
      open: parseFloat(k.o),
      high: parseFloat(k.h),
      low: parseFloat(k.l),
      close: parseFloat(k.c),
      volume: parseFloat(k.v),
      quoteVolume: parseFloat(k.q),
      trades: k.n,
      isClosed: k.x,
      interval: k.i
    };
  }

  public static processTickerData(tickerData: BinanceTickerData) {
    return {
      symbol: tickerData.s,
      priceChange: parseFloat(tickerData.p),
      priceChangePercent: parseFloat(tickerData.P),
      weightedAvgPrice: parseFloat(tickerData.w),
      lastPrice: parseFloat(tickerData.c),
      lastQuantity: parseFloat(tickerData.Q),
      bestBidPrice: parseFloat(tickerData.b),
      bestBidQuantity: parseFloat(tickerData.B),
      bestAskPrice: parseFloat(tickerData.a),
      bestAskQuantity: parseFloat(tickerData.A),
      openPrice: parseFloat(tickerData.o),
      highPrice: parseFloat(tickerData.h),
      lowPrice: parseFloat(tickerData.l),
      volume: parseFloat(tickerData.v),
      quoteVolume: parseFloat(tickerData.q),
      openTime: tickerData.O,
      closeTime: tickerData.C,
      firstId: tickerData.F,
      lastId: tickerData.L,
      count: tickerData.n
    };
  }

  public static processDepthData(depthData: BinanceDepthData) {
    return {
      symbol: depthData.s,
      firstUpdateId: depthData.U,
      finalUpdateId: depthData.u,
      bids: depthData.b.map(([price, quantity]) => ({
        price: parseFloat(price),
        quantity: parseFloat(quantity)
      })),
      asks: depthData.a.map(([price, quantity]) => ({
        price: parseFloat(price),
        quantity: parseFloat(quantity)
      }))
    };
  }
}

// Singleton instance
export const binanceWebSocket = new BinanceWebSocketService();
