import { MarketDataService } from './marketData';

interface VolumeData {
  symbol: string;
  timeframe: string;
  volume: number;
  averageVolume: number;
  volumeRatio: number;
  volumeSpike: boolean;
  buyingPressure: number; // 0-100
  sellingPressure: number; // 0-100
  volumeProfile: {
    high: number;
    low: number;
    average: number;
    distribution: { price: number; volume: number }[];
  };
  volumeConfirmation: {
    isConfirmed: boolean;
    strength: number; // 0-100
    reasons: string[];
  };
}

interface VolumeAnalysisResult {
  symbol: string;
  timeframe: string;
  current: VolumeData;
  historical: {
    avgVolume20: number;
    avgVolume50: number;
    maxVolume: number;
    minVolume: number;
    volumeTrend: 'increasing' | 'decreasing' | 'stable';
  };
  pattern: {
    volumeAtCompletion: number;
    volumeSpike: boolean;
    buyingPressure: number;
    sellingPressure: number;
    confirmation: boolean;
  };
  signal: {
    volumeConfirmation: boolean;
    confidence: number;
    reasons: string[];
  };
}

export class VolumeAnalysis {
  private static volumeCache = new Map<string, VolumeData>();
  private static readonly VOLUME_SPIKE_THRESHOLD = 1.5; // 1.5x average volume
  private static readonly VOLUME_CONFIRMATION_THRESHOLD = 1.2; // 1.2x average volume

  static async analyzeSymbol(symbol: string, timeframe: string = '1h'): Promise<VolumeAnalysisResult> {
    try {
      // Fetch candlestick data
      const candles = await MarketDataService.getCandlestickData(symbol, timeframe, 100);
      
      if (!candles || candles.length < 20) {
        throw new Error(`Insufficient data for volume analysis: ${symbol} ${timeframe}`);
      }

      // Calculate current volume metrics
      const current = this.calculateCurrentVolumeData(symbol, timeframe, candles);
      
      // Calculate historical volume metrics
      const historical = this.calculateHistoricalVolumeData(candles);
      
      // Analyze pattern completion volume
      const pattern = this.analyzePatternVolume(candles);
      
      // Determine volume confirmation for signals
      const signal = this.determineVolumeConfirmation(current, historical, pattern);

      return {
        symbol,
        timeframe,
        current,
        historical,
        pattern,
        signal
      };
    } catch (error) {
      console.error(`Error in volume analysis for ${symbol}:`, error);
      throw error;
    }
  }

  private static calculateCurrentVolumeData(symbol: string, timeframe: string, candles: any[]): VolumeData {
    const currentCandle = candles[candles.length - 1];
    const currentVolume = currentCandle.volume;
    
    // Calculate volume moving averages
    const avgVolume20 = this.calculateVolumeMA(candles, 20);
    const avgVolume50 = this.calculateVolumeMA(candles, 50);
    
    // Calculate volume ratio
    const volumeRatio = currentVolume / avgVolume20;
    
    // Detect volume spike
    const volumeSpike = volumeRatio >= this.VOLUME_SPIKE_THRESHOLD;
    
    // Calculate buying vs selling pressure
    const { buyingPressure, sellingPressure } = this.calculateBuyingSellingPressure(candles);
    
    // Calculate volume profile
    const volumeProfile = this.calculateVolumeProfile(candles);
    
    // Determine volume confirmation
    const volumeConfirmation = this.calculateVolumeConfirmation(
      currentVolume, 
      avgVolume20, 
      volumeSpike, 
      buyingPressure, 
      sellingPressure
    );

    return {
      symbol,
      timeframe,
      volume: currentVolume,
      averageVolume: avgVolume20,
      volumeRatio,
      volumeSpike,
      buyingPressure,
      sellingPressure,
      volumeProfile,
      volumeConfirmation
    };
  }

  private static calculateVolumeMA(candles: any[], period: number): number {
    if (candles.length < period) {
      return candles.reduce((sum, candle) => sum + candle.volume, 0) / candles.length;
    }

    const recentCandles = candles.slice(-period);
    return recentCandles.reduce((sum, candle) => sum + candle.volume, 0) / period;
  }

  private static calculateBuyingSellingPressure(candles: any[]): { buyingPressure: number, sellingPressure: number } {
    const recentCandles = candles.slice(-20); // Last 20 candles
    let totalBuyingVolume = 0;
    let totalSellingVolume = 0;
    let totalVolume = 0;

    for (const candle of recentCandles) {
      const volume = candle.volume;
      totalVolume += volume;

      // Estimate buying vs selling pressure based on price action
      if (candle.close > candle.open) {
        // Bullish candle - more buying pressure
        const buyingRatio = (candle.close - candle.open) / (candle.high - candle.low);
        totalBuyingVolume += volume * buyingRatio;
        totalSellingVolume += volume * (1 - buyingRatio);
      } else if (candle.close < candle.open) {
        // Bearish candle - more selling pressure
        const sellingRatio = (candle.open - candle.close) / (candle.high - candle.low);
        totalSellingVolume += volume * sellingRatio;
        totalBuyingVolume += volume * (1 - sellingRatio);
      } else {
        // Doji - equal pressure
        totalBuyingVolume += volume * 0.5;
        totalSellingVolume += volume * 0.5;
      }
    }

    const buyingPressure = totalVolume > 0 ? (totalBuyingVolume / totalVolume) * 100 : 50;
    const sellingPressure = totalVolume > 0 ? (totalSellingVolume / totalVolume) * 100 : 50;

    return {
      buyingPressure: Math.round(buyingPressure),
      sellingPressure: Math.round(sellingPressure)
    };
  }

  private static calculateVolumeProfile(candles: any[]): {
    high: number;
    low: number;
    average: number;
    distribution: { price: number; volume: number }[];
  } {
    const volumes = candles.map(candle => candle.volume);
    const high = Math.max(...volumes);
    const low = Math.min(...volumes);
    const average = volumes.reduce((sum, vol) => sum + vol, 0) / volumes.length;

    // Create volume distribution by price levels
    const priceLevels = new Map<number, number>();
    
    for (const candle of candles) {
      const priceLevel = Math.round(candle.close * 100) / 100; // Round to 2 decimal places
      const existingVolume = priceLevels.get(priceLevel) || 0;
      priceLevels.set(priceLevel, existingVolume + candle.volume);
    }

    const distribution = Array.from(priceLevels.entries())
      .map(([price, volume]) => ({ price, volume }))
      .sort((a, b) => b.volume - a.volume); // Sort by volume descending

    return {
      high,
      low,
      average,
      distribution: distribution.slice(0, 10) // Top 10 volume levels
    };
  }

  private static calculateVolumeConfirmation(
    currentVolume: number,
    averageVolume: number,
    volumeSpike: boolean,
    buyingPressure: number,
    sellingPressure: number
  ): { isConfirmed: boolean, strength: number, reasons: string[] } {
    const reasons: string[] = [];
    let strength = 0;

    // Volume spike confirmation (40 points)
    if (volumeSpike) {
      strength += 40;
      reasons.push(`Volume spike detected (${(currentVolume / averageVolume).toFixed(2)}x average)`);
    } else {
      reasons.push(`No volume spike (${(currentVolume / averageVolume).toFixed(2)}x average)`);
    }

    // Volume above average (20 points)
    if (currentVolume > averageVolume * this.VOLUME_CONFIRMATION_THRESHOLD) {
      strength += 20;
      reasons.push('Volume above confirmation threshold');
    }

    // Buying pressure (20 points)
    if (buyingPressure > 60) {
      strength += 20;
      reasons.push(`Strong buying pressure (${buyingPressure}%)`);
    } else if (buyingPressure < 40) {
      reasons.push(`Weak buying pressure (${buyingPressure}%)`);
    }

    // Selling pressure analysis (20 points)
    if (sellingPressure > 60) {
      reasons.push(`High selling pressure (${sellingPressure}%)`);
    } else if (sellingPressure < 40) {
      strength += 20;
      reasons.push(`Low selling pressure (${sellingPressure}%)`);
    }

    const isConfirmed = strength >= 60;

    return {
      isConfirmed,
      strength: Math.min(100, strength),
      reasons
    };
  }

  private static calculateHistoricalVolumeData(candles: any[]): {
    avgVolume20: number;
    avgVolume50: number;
    maxVolume: number;
    minVolume: number;
    volumeTrend: 'increasing' | 'decreasing' | 'stable';
  } {
    const volumes = candles.map(candle => candle.volume);
    
    const avgVolume20 = this.calculateVolumeMA(candles, 20);
    const avgVolume50 = this.calculateVolumeMA(candles, 50);
    const maxVolume = Math.max(...volumes);
    const minVolume = Math.min(...volumes);

    // Calculate volume trend
    const recent20 = volumes.slice(-20);
    const previous20 = volumes.slice(-40, -20);
    
    const recentAvg = recent20.reduce((sum, vol) => sum + vol, 0) / recent20.length;
    const previousAvg = previous20.reduce((sum, vol) => sum + vol, 0) / previous20.length;
    
    const trendRatio = recentAvg / previousAvg;
    let volumeTrend: 'increasing' | 'decreasing' | 'stable';
    
    if (trendRatio > 1.1) {
      volumeTrend = 'increasing';
    } else if (trendRatio < 0.9) {
      volumeTrend = 'decreasing';
    } else {
      volumeTrend = 'stable';
    }

    return {
      avgVolume20,
      avgVolume50,
      maxVolume,
      minVolume,
      volumeTrend
    };
  }

  private static analyzePatternVolume(candles: any[]): {
    volumeAtCompletion: number;
    volumeSpike: boolean;
    buyingPressure: number;
    sellingPressure: number;
    confirmation: boolean;
  } {
    const lastCandle = candles[candles.length - 1];
    const avgVolume20 = this.calculateVolumeMA(candles, 20);
    
    const volumeAtCompletion = lastCandle.volume;
    const volumeSpike = volumeAtCompletion >= avgVolume20 * this.VOLUME_SPIKE_THRESHOLD;
    
    const { buyingPressure, sellingPressure } = this.calculateBuyingSellingPressure(candles.slice(-5)); // Last 5 candles
    
    const confirmation = volumeSpike && buyingPressure > sellingPressure;

    return {
      volumeAtCompletion,
      volumeSpike,
      buyingPressure,
      sellingPressure,
      confirmation
    };
  }

  private static determineVolumeConfirmation(
    current: VolumeData,
    historical: any,
    pattern: any
  ): { volumeConfirmation: boolean, confidence: number, reasons: string[] } {
    const reasons: string[] = [];
    let confidence = 0;

    // Current volume confirmation (30 points)
    if (current.volumeConfirmation.isConfirmed) {
      confidence += 30;
      reasons.push('Current volume confirms signal');
    } else {
      reasons.push('Current volume does not confirm signal');
    }

    // Pattern completion volume (25 points)
    if (pattern.confirmation) {
      confidence += 25;
      reasons.push('Pattern completion with volume confirmation');
    } else {
      reasons.push('Pattern completion without volume confirmation');
    }

    // Volume trend (20 points)
    if (historical.volumeTrend === 'increasing') {
      confidence += 20;
      reasons.push('Volume trend is increasing');
    } else if (historical.volumeTrend === 'decreasing') {
      reasons.push('Volume trend is decreasing');
    } else {
      confidence += 10;
      reasons.push('Volume trend is stable');
    }

    // Buying pressure (15 points)
    if (current.buyingPressure > 60) {
      confidence += 15;
      reasons.push(`Strong buying pressure (${current.buyingPressure}%)`);
    } else if (current.buyingPressure < 40) {
      reasons.push(`Weak buying pressure (${current.buyingPressure}%)`);
    } else {
      confidence += 7;
      reasons.push(`Moderate buying pressure (${current.buyingPressure}%)`);
    }

    // Volume spike bonus (10 points)
    if (current.volumeSpike) {
      confidence += 10;
      reasons.push('Volume spike detected');
    }

    const volumeConfirmation = confidence >= 60;

    return {
      volumeConfirmation,
      confidence: Math.min(100, confidence),
      reasons
    };
  }

  // Helper method to validate signal volume
  static async validateSignalVolume(
    symbol: string, 
    signalType: 'buy' | 'sell', 
    timeframe: string = '1h'
  ): Promise<{ isValid: boolean, confidence: number, reasons: string[] }> {
    try {
      const analysis = await this.analyzeSymbol(symbol, timeframe);
      const reasons: string[] = [];
      
      // Check volume confirmation
      if (!analysis.signal.volumeConfirmation) {
        reasons.push('Volume does not confirm signal');
      }

      // Check buying/selling pressure alignment
      if (signalType === 'buy' && analysis.current.buyingPressure < 50) {
        reasons.push(`Low buying pressure for buy signal (${analysis.current.buyingPressure}%)`);
      }
      
      if (signalType === 'sell' && analysis.current.sellingPressure < 50) {
        reasons.push(`Low selling pressure for sell signal (${analysis.current.sellingPressure}%)`);
      }

      // Check volume spike
      if (!analysis.current.volumeSpike) {
        reasons.push('No volume spike detected');
      }

      // Check volume trend
      if (analysis.historical.volumeTrend === 'decreasing') {
        reasons.push('Volume trend is decreasing');
      }

      const isValid = reasons.length === 0 && analysis.signal.confidence >= 60;
      
      return {
        isValid,
        confidence: analysis.signal.confidence,
        reasons
      };
    } catch (error) {
      console.error(`Error validating volume for ${symbol}:`, error);
      return {
        isValid: false,
        confidence: 0,
        reasons: ['Volume analysis failed']
      };
    }
  }

  // Get cached volume data
  static getCachedVolumeData(symbol: string): VolumeData | null {
    return this.volumeCache.get(symbol) || null;
  }

  // Update cached volume data
  static updateCachedVolumeData(symbol: string, data: VolumeData): void {
    this.volumeCache.set(symbol, data);
  }

  // Clear volume cache
  static clearVolumeCache(): void {
    this.volumeCache.clear();
  }
}
