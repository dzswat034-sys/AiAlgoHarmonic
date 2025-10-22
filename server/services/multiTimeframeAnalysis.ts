import { MarketDataService } from './marketData';

interface TimeframeData {
  symbol: string;
  timeframe: string;
  candles: any[];
  ema50: number;
  ema200: number;
  trend: 'bullish' | 'bearish' | 'neutral';
  strength: number; // 0-100
  support: number[];
  resistance: number[];
}

interface MultiTimeframeResult {
  symbol: string;
  primary: TimeframeData;
  higher: TimeframeData;
  highest: TimeframeData;
  overallTrend: 'bullish' | 'bearish' | 'neutral';
  trendAlignment: number; // 0-100
  confluence: {
    support: number[];
    resistance: number[];
    strength: number;
  };
  signal: 'buy' | 'sell' | 'neutral';
  confidence: number; // 0-100
}

export class MultiTimeframeAnalysis {
  private static timeframeMap = {
    '1h': { higher: '4h', highest: '1d' },
    '4h': { higher: '1d', highest: '1w' },
    '1d': { higher: '1w', highest: '1M' }
  };

  static async analyzeSymbol(symbol: string, primaryTimeframe: string = '1h'): Promise<MultiTimeframeResult> {
    try {
      const timeframes = this.getTimeframes(primaryTimeframe);
      
      // Fetch data for all timeframes
      const [primary, higher, highest] = await Promise.all([
        this.analyzeTimeframe(symbol, timeframes.primary),
        this.analyzeTimeframe(symbol, timeframes.higher),
        this.analyzeTimeframe(symbol, timeframes.highest)
      ]);

      // Calculate overall trend and alignment
      const overallTrend = this.calculateOverallTrend(primary, higher, highest);
      const trendAlignment = this.calculateTrendAlignment(primary, higher, highest);
      const confluence = this.calculateConfluence(primary, higher, highest);
      
      // Determine signal based on multi-timeframe analysis
      const signal = this.determineSignal(primary, higher, highest, overallTrend, trendAlignment);
      const confidence = this.calculateConfidence(primary, higher, highest, trendAlignment, confluence);

      return {
        symbol,
        primary,
        higher,
        highest,
        overallTrend,
        trendAlignment,
        confluence,
        signal,
        confidence
      };
    } catch (error) {
      console.error(`Error in multi-timeframe analysis for ${symbol}:`, error);
      throw error;
    }
  }

  private static getTimeframes(primary: string) {
    const mapping = this.timeframeMap[primary as keyof typeof this.timeframeMap];
    if (!mapping) {
      throw new Error(`Unsupported primary timeframe: ${primary}`);
    }
    return {
      primary,
      higher: mapping.higher,
      highest: mapping.highest
    };
  }

  private static async analyzeTimeframe(symbol: string, timeframe: string): Promise<TimeframeData> {
    try {
      // Fetch candlestick data
      const candles = await MarketDataService.getCandlestickData(symbol, timeframe, 200);
      
      if (!candles || candles.length < 50) {
        throw new Error(`Insufficient data for ${symbol} ${timeframe}`);
      }

      // Calculate EMAs
      const ema50 = this.calculateEMA(candles, 50);
      const ema200 = this.calculateEMA(candles, 200);
      
      // Determine trend
      const currentPrice = candles[candles.length - 1].close;
      const trend = this.determineTrend(currentPrice, ema50, ema200);
      const strength = this.calculateTrendStrength(candles, ema50, ema200);
      
      // Calculate support and resistance
      const { support, resistance } = this.calculateSupportResistance(candles);

      return {
        symbol,
        timeframe,
        candles,
        ema50,
        ema200,
        trend,
        strength,
        support,
        resistance
      };
    } catch (error) {
      console.error(`Error analyzing timeframe ${timeframe} for ${symbol}:`, error);
      throw error;
    }
  }

  private static calculateEMA(candles: any[], period: number): number {
    if (candles.length < period) {
      return candles[candles.length - 1].close;
    }

    const multiplier = 2 / (period + 1);
    let ema = candles[0].close;

    for (let i = 1; i < candles.length; i++) {
      ema = (candles[i].close * multiplier) + (ema * (1 - multiplier));
    }

    return ema;
  }

  private static determineTrend(price: number, ema50: number, ema200: number): 'bullish' | 'bearish' | 'neutral' {
    if (price > ema50 && ema50 > ema200) {
      return 'bullish';
    } else if (price < ema50 && ema50 < ema200) {
      return 'bearish';
    } else {
      return 'neutral';
    }
  }

  private static calculateTrendStrength(candles: any[], ema50: number, ema200: number): number {
    const recentCandles = candles.slice(-20);
    let bullishCount = 0;
    let bearishCount = 0;

    for (const candle of recentCandles) {
      if (candle.close > candle.open) {
        bullishCount++;
      } else {
        bearishCount++;
      }
    }

    const totalCandles = recentCandles.length;
    const bullishRatio = bullishCount / totalCandles;
    const bearishRatio = bearishCount / totalCandles;

    // Calculate strength based on price position relative to EMAs
    const currentPrice = candles[candles.length - 1].close;
    const priceAboveEma50 = currentPrice > ema50;
    const ema50AboveEma200 = ema50 > ema200;

    let strength = 0;
    if (priceAboveEma50 && ema50AboveEma200) {
      strength = Math.min(100, (bullishRatio * 100) + 20);
    } else if (!priceAboveEma50 && !ema50AboveEma200) {
      strength = Math.min(100, (bearishRatio * 100) + 20);
    } else {
      strength = 50; // Neutral
    }

    return Math.round(strength);
  }

  private static calculateSupportResistance(candles: any[]): { support: number[], resistance: number[] } {
    const highs: number[] = [];
    const lows: number[] = [];

    // Find significant highs and lows
    for (let i = 2; i < candles.length - 2; i++) {
      const current = candles[i];
      const prev = candles[i - 1];
      const next = candles[i + 1];
      const prev2 = candles[i - 2];
      const next2 = candles[i + 2];

      // Local high
      if (current.high > prev.high && current.high > next.high && 
          current.high > prev2.high && current.high > next2.high) {
        highs.push(current.high);
      }

      // Local low
      if (current.low < prev.low && current.low < next.low && 
          current.low < prev2.low && current.low < next2.low) {
        lows.push(current.low);
      }
    }

    // Cluster similar levels
    const resistance = this.clusterLevels(highs, 0.005); // 0.5% tolerance
    const support = this.clusterLevels(lows, 0.005);

    return { support, resistance };
  }

  private static clusterLevels(levels: number[], tolerance: number): number[] {
    if (levels.length === 0) return [];

    const sorted = levels.sort((a, b) => a - b);
    const clusters: number[][] = [];
    let currentCluster = [sorted[0]];

    for (let i = 1; i < sorted.length; i++) {
      const current = sorted[i];
      const last = currentCluster[currentCluster.length - 1];
      
      if ((current - last) / last <= tolerance) {
        currentCluster.push(current);
      } else {
        clusters.push([...currentCluster]);
        currentCluster = [current];
      }
    }
    clusters.push(currentCluster);

    // Return average of each cluster
    return clusters.map(cluster => 
      cluster.reduce((sum, val) => sum + val, 0) / cluster.length
    );
  }

  private static calculateOverallTrend(primary: TimeframeData, higher: TimeframeData, highest: TimeframeData): 'bullish' | 'bearish' | 'neutral' {
    const trends = [primary.trend, higher.trend, highest.trend];
    const bullishCount = trends.filter(t => t === 'bullish').length;
    const bearishCount = trends.filter(t => t === 'bearish').length;

    if (bullishCount >= 2) return 'bullish';
    if (bearishCount >= 2) return 'bearish';
    return 'neutral';
  }

  private static calculateTrendAlignment(primary: TimeframeData, higher: TimeframeData, highest: TimeframeData): number {
    let alignment = 0;
    
    // Primary and higher timeframe alignment (40 points)
    if (primary.trend === higher.trend) {
      alignment += 40;
    } else if (primary.trend === 'neutral' || higher.trend === 'neutral') {
      alignment += 20;
    }

    // Higher and highest timeframe alignment (40 points)
    if (higher.trend === highest.trend) {
      alignment += 40;
    } else if (higher.trend === 'neutral' || highest.trend === 'neutral') {
      alignment += 20;
    }

    // All timeframes alignment (20 points)
    if (primary.trend === higher.trend && higher.trend === highest.trend) {
      alignment += 20;
    }

    return Math.min(100, alignment);
  }

  private static calculateConfluence(primary: TimeframeData, higher: TimeframeData, highest: TimeframeData): {
    support: number[];
    resistance: number[];
    strength: number;
  } {
    const allSupport = [...primary.support, ...higher.support, ...highest.support];
    const allResistance = [...primary.resistance, ...higher.resistance, ...highest.resistance];

    // Find confluence levels (levels that appear in multiple timeframes)
    const supportConfluence = this.findConfluenceLevels(allSupport);
    const resistanceConfluence = this.findConfluenceLevels(allResistance);

    // Calculate confluence strength
    const supportStrength = this.calculateConfluenceStrength(supportConfluence, allSupport);
    const resistanceStrength = this.calculateConfluenceStrength(resistanceConfluence, allResistance);
    const totalStrength = (supportStrength + resistanceStrength) / 2;

    return {
      support: supportConfluence,
      resistance: resistanceConfluence,
      strength: totalStrength
    };
  }

  private static findConfluenceLevels(levels: number[]): number[] {
    const tolerance = 0.01; // 1% tolerance
    const clusters: number[][] = [];
    
    for (const level of levels) {
      let addedToCluster = false;
      
      for (const cluster of clusters) {
        const clusterAvg = cluster.reduce((sum, val) => sum + val, 0) / cluster.length;
        if (Math.abs(level - clusterAvg) / clusterAvg <= tolerance) {
          cluster.push(level);
          addedToCluster = true;
          break;
        }
      }
      
      if (!addedToCluster) {
        clusters.push([level]);
      }
    }

    // Return levels that appear in multiple clusters or have high frequency
    return clusters
      .filter(cluster => cluster.length >= 2)
      .map(cluster => cluster.reduce((sum, val) => sum + val, 0) / cluster.length);
  }

  private static calculateConfluenceStrength(confluence: number[], allLevels: number[]): number {
    if (confluence.length === 0) return 0;
    
    const totalLevels = allLevels.length;
    const confluenceCount = confluence.length * 2; // Each confluence level represents multiple occurrences
    
    return Math.min(100, (confluenceCount / totalLevels) * 100);
  }

  private static determineSignal(
    primary: TimeframeData, 
    higher: TimeframeData, 
    highest: TimeframeData,
    overallTrend: string,
    trendAlignment: number
  ): 'buy' | 'sell' | 'neutral' {
    
    // Require minimum trend alignment for signals
    if (trendAlignment < 60) {
      return 'neutral';
    }

    // Check for counter-trend setups (reject)
    if (primary.trend === 'bullish' && (higher.trend === 'bearish' || highest.trend === 'bearish')) {
      return 'neutral';
    }
    
    if (primary.trend === 'bearish' && (higher.trend === 'bullish' || highest.trend === 'bullish')) {
      return 'neutral';
    }

    // Generate signals based on trend alignment
    if (overallTrend === 'bullish' && trendAlignment >= 70) {
      return 'buy';
    } else if (overallTrend === 'bearish' && trendAlignment >= 70) {
      return 'sell';
    }

    return 'neutral';
  }

  private static calculateConfidence(
    primary: TimeframeData,
    higher: TimeframeData,
    highest: TimeframeData,
    trendAlignment: number,
    confluence: { support: number[], resistance: number[], strength: number }
  ): number {
    let confidence = 0;

    // Trend alignment (40 points)
    confidence += (trendAlignment * 0.4);

    // Individual timeframe strength (30 points)
    const avgStrength = (primary.strength + higher.strength + highest.strength) / 3;
    confidence += (avgStrength * 0.3);

    // Confluence strength (20 points)
    confidence += (confluence.strength * 0.2);

    // EMA alignment bonus (10 points)
    const currentPrice = primary.candles[primary.candles.length - 1].close;
    let emaAlignment = 0;
    
    if (currentPrice > primary.ema50 && primary.ema50 > primary.ema200) {
      emaAlignment += 5;
    }
    if (currentPrice > higher.ema50 && higher.ema50 > higher.ema200) {
      emaAlignment += 3;
    }
    if (currentPrice > highest.ema50 && highest.ema50 > highest.ema200) {
      emaAlignment += 2;
    }
    
    confidence += emaAlignment;

    return Math.min(100, Math.round(confidence));
  }

  // Helper method to validate signal against multi-timeframe analysis
  static async validateSignal(symbol: string, signalType: 'buy' | 'sell', primaryTimeframe: string = '1h'): Promise<{
    isValid: boolean;
    confidence: number;
    reasons: string[];
  }> {
    try {
      const analysis = await this.analyzeSymbol(symbol, primaryTimeframe);
      const reasons: string[] = [];
      
      // Check if signal aligns with overall trend
      const trendMatch = (signalType === 'buy' && analysis.overallTrend === 'bullish') ||
                        (signalType === 'sell' && analysis.overallTrend === 'bearish');
      
      if (!trendMatch) {
        reasons.push(`Signal conflicts with overall trend (${analysis.overallTrend})`);
      }

      // Check trend alignment
      if (analysis.trendAlignment < 60) {
        reasons.push(`Low trend alignment (${analysis.trendAlignment}%)`);
      }

      // Check for counter-trend setups
      if (signalType === 'buy' && (analysis.higher.trend === 'bearish' || analysis.highest.trend === 'bearish')) {
        reasons.push('Higher timeframes show bearish trend');
      }
      
      if (signalType === 'sell' && (analysis.higher.trend === 'bullish' || analysis.highest.trend === 'bullish')) {
        reasons.push('Higher timeframes show bullish trend');
      }

      // Check confluence levels
      const currentPrice = analysis.primary.candles[analysis.primary.candles.length - 1].close;
      const nearResistance = analysis.confluence.resistance.some(level => 
        Math.abs(currentPrice - level) / level < 0.02
      );
      const nearSupport = analysis.confluence.support.some(level => 
        Math.abs(currentPrice - level) / level < 0.02
      );

      if (signalType === 'buy' && nearResistance) {
        reasons.push('Price near resistance level');
      }
      
      if (signalType === 'sell' && nearSupport) {
        reasons.push('Price near support level');
      }

      const isValid = reasons.length === 0 && analysis.confidence >= 60;
      
      return {
        isValid,
        confidence: analysis.confidence,
        reasons
      };
    } catch (error) {
      console.error(`Error validating signal for ${symbol}:`, error);
      return {
        isValid: false,
        confidence: 0,
        reasons: ['Analysis failed']
      };
    }
  }
}
