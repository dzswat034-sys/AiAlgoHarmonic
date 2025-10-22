import { MarketDataService, CandlestickData } from './marketData.js';
import { PatternDetection, PatternPoint } from './patternDetection.js';
import { HarmonicPattern } from '../../shared/schema.js';
import { ChartPatternDetection, ChartPattern } from './chartPatternDetection.js';
import { nanoid } from 'nanoid';

export interface ScanProgress {
  totalSymbols: number;
  scannedSymbols: number;
  foundPatterns: number;
  currentSymbol: string;
}

export class PatternScanner {
  private static scanningSymbols = new Set<string>();
  private static lastScanTime = 0;
  private static readonly SCAN_INTERVAL = 300000; // 5 minutes between full scans
  private static readonly BATCH_SIZE = 15; // Process symbols in batches
  private static readonly BATCH_DELAY = 1000; // 1 second between batches
  private static readonly CACHE_DURATION = 300000; // 5 minutes cache
  private static readonly MAX_RETRIES = 3;
  private static readonly RETRY_DELAY = 2000; // 2 seconds between retries
  
  // Cache for candlestick data
  private static candlestickCache = new Map<string, { data: CandlestickData[], timestamp: number }>();
  
  private static scanProgress: ScanProgress = {
    totalSymbols: 0,
    scannedSymbols: 0,
    foundPatterns: 0,
    currentSymbol: ''
  };

  static async scanAllSymbolsForPatterns(): Promise<{ patterns: HarmonicPattern[], progress: ScanProgress }> {
    const currentTime = Date.now();
    
    // Prevent too frequent scans
    if (currentTime - this.lastScanTime < this.SCAN_INTERVAL) {
      console.log('⏭️ Skipping full scan - too soon since last scan');
      return { patterns: [], progress: this.scanProgress };
    }

    this.lastScanTime = currentTime;
    console.log('🔍 Starting comprehensive pattern scan across all Binance symbols...');

    try {
      // Get all trading symbols from Binance
      console.log('📡 Fetching trading symbols from Binance...');
      const symbols = await MarketDataService.getAllTradingSymbols();
      console.log(`📊 Found ${symbols.length} active trading symbols on Binance`);
      
      if (symbols.length === 0) {
        console.log('⚠️ No symbols found, using fallback list');
        const fallbackSymbols = [
          'BTCUSDT', 'ETHUSDT', 'BNBUSDT', 'ADAUSDT', 'DOTUSDT', 'LINKUSDT', 'XRPUSDT',
          'LTCUSDT', 'BCHUSDT', 'EOSUSDT', 'TRXUSDT', 'MATICUSDT', 'AVAXUSDT', 'SOLUSDT'
        ];
        return { patterns: [], progress: { totalSymbols: fallbackSymbols.length, scannedSymbols: 0, foundPatterns: 0, currentSymbol: '' } };
      }

      // Initialize scan progress
      this.scanProgress = {
        totalSymbols: symbols.length,
        scannedSymbols: 0,
        foundPatterns: 0,
        currentSymbol: ''
      };

      const allPatterns: HarmonicPattern[] = [];
      
      // Process symbols in batches to manage API rate limits
      for (let i = 0; i < symbols.length; i += this.BATCH_SIZE) {
        const batch = symbols.slice(i, i + this.BATCH_SIZE);
        console.log(`🔄 Processing batch ${Math.floor(i / this.BATCH_SIZE) + 1}/${Math.ceil(symbols.length / this.BATCH_SIZE)} (${batch.length} symbols)`);
        
        const batchPromises = batch.map(symbol => this.scanSymbolForPatterns(symbol));
        
        try {
          const batchResults = await Promise.allSettled(batchPromises);
          
          batchResults.forEach((result, index) => {
            this.scanProgress.scannedSymbols++;
            this.scanProgress.currentSymbol = batch[index];
            
            if (result.status === 'fulfilled') {
              const patterns = result.value;
              allPatterns.push(...patterns);
              this.scanProgress.foundPatterns += patterns.length;
              
              if (patterns.length > 0) {
                console.log(`✅ Found ${patterns.length} patterns in ${batch[index]}`);
              }
            } else {
              console.warn(`❌ Failed to scan ${batch[index]}:`, (result.reason as Error)?.message || result.reason);
            }
          });
          
          // Delay between batches to respect rate limits
          if (i + this.BATCH_SIZE < symbols.length) {
            await new Promise(resolve => setTimeout(resolve, this.BATCH_DELAY));
          }
        } catch (error) {
          console.error(`Error processing batch starting at index ${i}:`, error);
        }
      }

      console.log(`🎯 Pattern scan complete: Found ${allPatterns.length} high-confidence patterns across ${symbols.length} symbols`);
      return { patterns: allPatterns, progress: this.scanProgress };
    } catch (error) {
      console.error('❌ Error in comprehensive pattern scanning:', error);
      return { patterns: [], progress: this.scanProgress };
    }
  }

  static async scanSymbolForPatterns(symbol: string): Promise<HarmonicPattern[]> {
    if (this.scanningSymbols.has(symbol)) {
      return []; // Skip if already scanning
    }

    this.scanningSymbols.add(symbol);
    
    try {
      // Get candlestick data for multiple timeframes
      const timeframes = ['1h', '4h', '1d'];
      const allPatterns: HarmonicPattern[] = [];

      for (const timeframe of timeframes) {
        try {
          const candlestickData = await this.getCandlestickDataWithCache(symbol, timeframe, 500);
          
          if (candlestickData.length < 100) {
            continue; // Need sufficient data for pattern detection
          }

          const harmonicPatterns = this.detectHarmonicPatterns(candlestickData, symbol, timeframe);
          allPatterns.push(...harmonicPatterns);
          
          // Also detect chart patterns
          const chartPatterns = this.detectChartPatterns(candlestickData, symbol, timeframe);
          allPatterns.push(...chartPatterns);
        } catch (error) {
          // Silently skip failed requests to avoid spam
          if (error.message.includes('400')) {
            // Invalid symbol, skip
            break;
          }
        }
      }

      return allPatterns;
    } finally {
      this.scanningSymbols.delete(symbol);
    }
  }

  // Enhanced method with caching and rate limiting
  private static async getCandlestickDataWithCache(
    symbol: string, 
    timeframe: string, 
    limit: number
  ): Promise<CandlestickData[]> {
    const cacheKey = `${symbol}_${timeframe}_${limit}`;
    const now = Date.now();
    
    // Check cache first
    const cached = this.candlestickCache.get(cacheKey);
    if (cached && (now - cached.timestamp) < this.CACHE_DURATION) {
      return cached.data;
    }
    
    // Fetch with retry logic
    let lastError: Error | null = null;
    for (let attempt = 1; attempt <= this.MAX_RETRIES; attempt++) {
      try {
        const data = await MarketDataService.getCandlestickData(symbol, timeframe, limit);
        
        // Cache the result
        this.candlestickCache.set(cacheKey, {
          data,
          timestamp: now
        });
        
        return data;
      } catch (error) {
        lastError = error as Error;
        console.warn(`Attempt ${attempt} failed for ${symbol} ${timeframe}:`, error);
        
        if (attempt < this.MAX_RETRIES) {
          await this.delay(this.RETRY_DELAY * attempt);
        }
      }
    }
    
    throw lastError || new Error(`Failed to fetch data for ${symbol} after ${this.MAX_RETRIES} attempts`);
  }

  private static delay(ms: number): Promise<void> {
    return new Promise(resolve => setTimeout(resolve, ms));
  }

  private static detectHarmonicPatterns(
    candlestickData: CandlestickData[], 
    symbol: string, 
    timeframe: string = '1h'
  ): HarmonicPattern[] {
    if (candlestickData.length < 200) return [];

    const patterns: HarmonicPattern[] = [];
    const prices = candlestickData.map(candle => candle.close);
    const highs = candlestickData.map(candle => candle.high);
    const lows = candlestickData.map(candle => candle.low);
    const timestamps = candlestickData.map(candle => candle.timestamp);
    
    // Find swing points with better sensitivity
    const swingPoints = this.findSwingPoints(prices, highs, lows, timestamps, 15);
    
    if (swingPoints.length < 5) return [];
    
    // Look for patterns in recent price action (last 100 candles)
    const recentData = candlestickData.slice(-100);
    const recentSwings = swingPoints.filter(point => 
      point.timestamp > recentData[0].timestamp
    );

    // Check for harmonic patterns
    for (let i = 0; i < recentSwings.length - 4; i++) {
      const xPoint = recentSwings[i];
      const aPoint = recentSwings[i + 1];
      const bPoint = recentSwings[i + 2];
      const cPoint = recentSwings[i + 3];
      const dPoint = recentSwings[i + 4];

      // Determine if pattern is bullish or bearish
      const direction = this.determinePatternDirection(xPoint, aPoint, bPoint, cPoint, dPoint);
      
      if (!direction) continue;

      // Detect pattern type
      const detection = PatternDetection.detectPatternType(xPoint, aPoint, bPoint, cPoint, dPoint);
      
      if (detection.patternType && detection.score > 75) {
        const pattern = this.createHarmonicPattern(
          symbol,
          timeframe,
          detection.patternType,
          direction,
          xPoint,
          aPoint,
          bPoint,
          cPoint,
          dPoint,
          detection.score
        );
        
        patterns.push(pattern);
      }
    }
    
    // Also check for incomplete patterns (ABC, looking for D)
    for (let i = 0; i < recentSwings.length - 3; i++) {
      const xPoint = recentSwings[i];
      const aPoint = recentSwings[i + 1];
      const bPoint = recentSwings[i + 2];
      const cPoint = recentSwings[i + 3];

      // Check if this could be the start of a harmonic pattern
      const partialDetection = PatternDetection.detectPatternType(xPoint, aPoint, bPoint, cPoint);
      
      if (partialDetection.score > 60) {
        const direction = this.determinePatternDirection(xPoint, aPoint, bPoint, cPoint);
        
        if (direction) {
          const pattern = this.createPartialHarmonicPattern(
            symbol,
            timeframe,
            partialDetection.patternType || 'potential',
            direction,
            xPoint,
            aPoint,
            bPoint,
            cPoint,
            partialDetection.score
          );
          
          patterns.push(pattern);
        }
      }
    }
    
    return patterns;
  }

  private static findSwingPoints(
    prices: number[], 
    highs: number[], 
    lows: number[], 
    timestamps: number[], 
    lookback: number = 15
  ): PatternPoint[] {
    const swingPoints: PatternPoint[] = [];
    
    for (let i = lookback; i < prices.length - lookback; i++) {
      let isHighSwing = true;
      let isLowSwing = true;
      
      // Check if this is a swing high
      for (let j = i - lookback; j <= i + lookback; j++) {
        if (j !== i && highs[j] >= highs[i]) {
          isHighSwing = false;
          break;
        }
      }
      
      // Check if this is a swing low
      for (let j = i - lookback; j <= i + lookback; j++) {
        if (j !== i && lows[j] <= lows[i]) {
          isLowSwing = false;
          break;
        }
      }
      
      if (isHighSwing) {
        swingPoints.push({
          price: highs[i],
          timestamp: timestamps[i]
        });
      } else if (isLowSwing) {
        swingPoints.push({
          price: lows[i],
          timestamp: timestamps[i]
        });
      }
    }
    
    // Sort by timestamp
    return swingPoints.sort((a, b) => a.timestamp - b.timestamp);
  }

  private static determinePatternDirection(
    x: PatternPoint, 
    a: PatternPoint, 
    b: PatternPoint, 
    c: PatternPoint, 
    d?: PatternPoint
  ): 'bullish' | 'bearish' | null {
    // Check the general trend direction
    const xToA = a.price - x.price;
    const aToB = b.price - a.price;
    const bToC = c.price - b.price;
    
    // For a bullish pattern, we typically see: up, down, up structure
    // For a bearish pattern, we typically see: down, up, down structure
    
    if (xToA > 0 && aToB < 0 && bToC > 0) {
      return 'bullish';
    } else if (xToA < 0 && aToB > 0 && bToC < 0) {
      return 'bearish';
    }
    
    return null;
  }

  private static createHarmonicPattern(
    symbol: string,
    timeframe: string,
    patternType: string,
    direction: 'bullish' | 'bearish',
    x: PatternPoint,
    a: PatternPoint,
    b: PatternPoint,
    c: PatternPoint,
    d: PatternPoint,
    score: number
  ): HarmonicPattern {
    // Calculate trading levels
    const tradingLevels = PatternDetection.calculateTradingLevels(
      patternType, direction, x, a, b, c, d
    );

    return {
      id: nanoid(),
      symbol,
      direction,
      status: 'active',
      patternType: patternType.toLowerCase(),
      pointX: { price: x.price, timestamp: x.timestamp },
      pointA: { price: a.price, timestamp: a.timestamp },
      pointB: { price: b.price, timestamp: b.timestamp },
      pointC: { price: c.price, timestamp: c.timestamp },
      pointD: { price: d.price, timestamp: d.timestamp },
      predictedPointD: { price: d.price, timestamp: d.timestamp },
      completionProbability: score / 100,
      score: Math.round(score),
      timeframe,
      createdAt: new Date(),
      completedAt: null,
      entryPrice: tradingLevels?.entry || d.price,
      stopLoss: tradingLevels?.stopLoss || null,
      takeProfit1: tradingLevels?.takeProfit1 || null,
      takeProfit2: tradingLevels?.takeProfit2 || null
    };
  }

  private static createPartialHarmonicPattern(
    symbol: string,
    timeframe: string,
    patternType: string,
    direction: 'bullish' | 'bearish',
    x: PatternPoint,
    a: PatternPoint,
    b: PatternPoint,
    c: PatternPoint,
    score: number
  ): HarmonicPattern {
    // Predict potential D point using Fibonacci ratios
    const predictedD = this.predictPointD(patternType, x, a, b, c, direction);

    return {
      id: nanoid(),
      symbol,
      direction,
      status: 'forming',
      patternType: patternType.toLowerCase(),
      pointX: { price: x.price, timestamp: x.timestamp },
      pointA: { price: a.price, timestamp: a.timestamp },
      pointB: { price: b.price, timestamp: b.timestamp },
      pointC: { price: c.price, timestamp: c.timestamp },
      pointD: null,
      predictedPointD: predictedD,
      completionProbability: (score * 0.7) / 100, // Lower probability for incomplete patterns
      score: Math.round(score * 0.8),
      timeframe,
      createdAt: new Date(),
      completedAt: null,
      entryPrice: predictedD?.price || c.price,
      stopLoss: null,
      takeProfit1: null,
      takeProfit2: null
    };
  }

  private static predictPointD(
    patternType: string,
    x: PatternPoint,
    a: PatternPoint,
    b: PatternPoint,
    c: PatternPoint,
    direction: 'bullish' | 'bearish'
  ): PatternPoint {
    // Use typical Fibonacci extensions to predict D point
    const xaDistance = Math.abs(a.price - x.price);
    
    let dPrice: number;
    
    // Typical D point Fibonacci ratios for different patterns
    switch (patternType.toLowerCase()) {
      case 'gartley':
        dPrice = direction === 'bullish' 
          ? a.price - (xaDistance * 0.786)
          : a.price + (xaDistance * 0.786);
        break;
      case 'bat':
        dPrice = direction === 'bullish'
          ? a.price - (xaDistance * 0.886)
          : a.price + (xaDistance * 0.886);
        break;
      case 'butterfly':
        dPrice = direction === 'bullish'
          ? a.price - (xaDistance * 1.27)
          : a.price + (xaDistance * 1.27);
        break;
      case 'crab':
        dPrice = direction === 'bullish'
          ? a.price - (xaDistance * 1.618)
          : a.price + (xaDistance * 1.618);
        break;
      default:
        dPrice = direction === 'bullish'
          ? a.price - (xaDistance * 0.786)
          : a.price + (xaDistance * 0.786);
    }

    return {
      price: dPrice,
      timestamp: c.timestamp + (60000 * 60) // Estimate 1 hour forward
    };
  }

  static getScanProgress(): ScanProgress {
    return { ...this.scanProgress };
  }

  // Chart pattern detection method
  private static detectChartPatterns(
    candlestickData: CandlestickData[], 
    symbol: string, 
    timeframe: string
  ): HarmonicPattern[] {
    const patterns: HarmonicPattern[] = [];
    
    try {
      // Detect Head and Shoulders
      const hsPatterns = ChartPatternDetection.detectHeadAndShoulders(candlestickData);
      for (const pattern of hsPatterns) {
        patterns.push(this.convertChartPatternToHarmonic(pattern, symbol, timeframe));
      }
      
      // Detect Double Top/Bottom
      const dtPatterns = ChartPatternDetection.detectDoubleTopBottom(candlestickData);
      for (const pattern of dtPatterns) {
        patterns.push(this.convertChartPatternToHarmonic(pattern, symbol, timeframe));
      }
      
      // Detect Triangles
      const trianglePatterns = ChartPatternDetection.detectTriangles(candlestickData);
      for (const pattern of trianglePatterns) {
        patterns.push(this.convertChartPatternToHarmonic(pattern, symbol, timeframe));
      }
      
    } catch (error) {
      console.error(`Error detecting chart patterns for ${symbol}:`, error);
    }
    
    return patterns;
  }
  
  // Convert ChartPattern to HarmonicPattern format
  private static convertChartPatternToHarmonic(
    chartPattern: ChartPattern, 
    symbol: string, 
    timeframe: string
  ): HarmonicPattern {
    return {
      id: chartPattern.id,
      symbol,
      patternType: chartPattern.patternType,
      direction: chartPattern.direction,
      status: chartPattern.status,
      score: chartPattern.confidence,
      entryPrice: chartPattern.entryPrice,
      stopLoss: chartPattern.stopLoss,
      takeProfit: chartPattern.takeProfit,
      riskReward: chartPattern.riskReward,
      predictedPointD: {
        price: chartPattern.points.end.price,
        timestamp: chartPattern.points.end.timestamp
      },
      timeframe,
      createdAt: chartPattern.createdAt,
      completedAt: chartPattern.completedAt
    };
  }
}