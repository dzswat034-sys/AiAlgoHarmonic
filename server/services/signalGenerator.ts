import { HarmonicPattern, TradingSignal } from '@shared/schema';
import { PatternDetection } from './patternDetection';
import { AIPredictionService } from './aiPrediction';
import { MultiTimeframeAnalysis } from './multiTimeframeAnalysis';
import { VolumeAnalysis } from './volumeAnalysis';

export interface SignalGenerationConfig {
  minPatternScore: number;
  minConfidence: number;
  riskRewardRatio: number;
  maxSignalsPerSymbol: number;
}

export class SignalGenerator {
  private static readonly DEFAULT_CONFIG: SignalGenerationConfig = {
    minPatternScore: 70,
    minConfidence: 60,
    riskRewardRatio: 2.0,
    maxSignalsPerSymbol: 3
  };

  static async generateTradingSignal(
    pattern: HarmonicPattern,
    currentPrice: number,
    config: Partial<SignalGenerationConfig> = {}
  ): Promise<TradingSignal | null> {
    const finalConfig = { ...this.DEFAULT_CONFIG, ...config };
    
    // Check if pattern meets minimum requirements
    if (pattern.score < finalConfig.minPatternScore) {
      return null;
    }

    if (!pattern.pointD || pattern.status !== 'complete') {
      return null;
    }

    const pointX = pattern.pointX as any;
    const pointA = pattern.pointA as any;
    const pointB = pattern.pointB as any;
    const pointC = pattern.pointC as any;
    const pointD = pattern.pointD as any;

    // Calculate trading levels using pattern detection
    const tradingLevels = PatternDetection.calculateTradingLevels(
      pattern.patternType,
      pattern.direction as 'bullish' | 'bearish',
      pointX,
      pointA,
      pointB,
      pointC,
      pointD
    );

    // Validate risk-reward ratio
    const riskReward = this.calculateRiskReward(
      tradingLevels.entry,
      tradingLevels.stopLoss,
      tradingLevels.takeProfit1
    );

    if (riskReward < finalConfig.riskRewardRatio) {
      return null;
    }

    // Determine signal type
    const signalType = pattern.direction === 'bullish' ? 'buy' : 'sell';

    // Enhanced confidence calculation with multi-timeframe and volume analysis
    const confidence = await this.calculateEnhancedSignalConfidence(
      pattern,
      currentPrice,
      tradingLevels,
      signalType
    );

    if (confidence.score < finalConfig.minConfidence) {
      console.log(`Signal rejected for ${pattern.symbol}: ${confidence.reasons.join(', ')}`);
      return null;
    }

    return {
      id: '', // Will be set by storage
      patternId: pattern.id,
      symbol: pattern.symbol,
      signalType,
      entry: tradingLevels.entry,
      stopLoss: tradingLevels.stopLoss,
      takeProfit1: tradingLevels.takeProfit1,
      takeProfit2: tradingLevels.takeProfit2,
      confidence: confidence.score / 100,
      status: 'active',
      createdAt: new Date(),
      // Enhanced signal metadata
      metadata: {
        patternQuality: confidence.breakdown.patternQuality,
        volumeConfirmation: confidence.breakdown.volumeConfirmation,
        trendAlignment: confidence.breakdown.trendAlignment,
        supportResistance: confidence.breakdown.supportResistance,
        marketContext: confidence.breakdown.marketContext,
        reasons: confidence.reasons
      }
    };
  }

  private static calculateRiskReward(entry: number, stopLoss: number, takeProfit: number): number {
    const risk = Math.abs(entry - stopLoss);
    const reward = Math.abs(takeProfit - entry);
    return reward / risk;
  }

  private static async calculateEnhancedSignalConfidence(
    pattern: HarmonicPattern,
    currentPrice: number,
    tradingLevels: any,
    signalType: 'buy' | 'sell'
  ): Promise<{
    score: number;
    breakdown: {
      patternQuality: number;
      volumeConfirmation: number;
      trendAlignment: number;
      supportResistance: number;
      marketContext: number;
    };
    reasons: string[];
  }> {
    const reasons: string[] = [];
    let totalScore = 0;

    // 1. Pattern Quality (30 points)
    const patternQuality = this.calculatePatternQuality(pattern, currentPrice, tradingLevels);
    totalScore += patternQuality;
    reasons.push(`Pattern Quality: ${patternQuality}/30`);

    // 2. Volume Confirmation (20 points)
    const volumeConfirmation = await this.calculateVolumeConfirmation(pattern.symbol, signalType);
    totalScore += volumeConfirmation.score;
    reasons.push(`Volume Confirmation: ${volumeConfirmation.score}/20`);
    if (volumeConfirmation.reasons.length > 0) {
      reasons.push(...volumeConfirmation.reasons);
    }

    // 3. Trend Alignment (20 points)
    const trendAlignment = await this.calculateTrendAlignment(pattern.symbol, signalType);
    totalScore += trendAlignment.score;
    reasons.push(`Trend Alignment: ${trendAlignment.score}/20`);
    if (trendAlignment.reasons.length > 0) {
      reasons.push(...trendAlignment.reasons);
    }

    // 4. Support/Resistance (15 points)
    const supportResistance = await this.calculateSupportResistance(pattern.symbol, currentPrice, signalType);
    totalScore += supportResistance.score;
    reasons.push(`Support/Resistance: ${supportResistance.score}/15`);
    if (supportResistance.reasons.length > 0) {
      reasons.push(...supportResistance.reasons);
    }

    // 5. Market Context (15 points)
    const marketContext = await this.calculateMarketContext(pattern.symbol, signalType);
    totalScore += marketContext.score;
    reasons.push(`Market Context: ${marketContext.score}/15`);
    if (marketContext.reasons.length > 0) {
      reasons.push(...marketContext.reasons);
    }

    return {
      score: Math.min(100, totalScore),
      breakdown: {
        patternQuality,
        volumeConfirmation: volumeConfirmation.score,
        trendAlignment: trendAlignment.score,
        supportResistance: supportResistance.score,
        marketContext: marketContext.score
      },
      reasons
    };
  }

  private static calculatePatternQuality(
    pattern: HarmonicPattern,
    currentPrice: number,
    tradingLevels: any
  ): number {
    let score = pattern.score; // Start with pattern score (0-100)
    
    // Adjust based on current price position
    const entryDistance = Math.abs(currentPrice - tradingLevels.entry) / currentPrice;
    
    // Reduce score if price has moved significantly away from entry
    if (entryDistance > 0.02) { // More than 2% away
      score *= (1 - entryDistance);
    }
    
    // Boost score if price is very close to entry point
    if (entryDistance < 0.005) { // Less than 0.5% away
      score = Math.min(100, score * 1.1);
    }
    
    // Pattern-specific adjustments
    const patternBoosts: Record<string, number> = {
      gartley: 1.0,
      bat: 0.95,
      butterfly: 0.90,
      crab: 0.92,
      shark: 0.88,
      cypher: 0.90
    };
    
    score *= (patternBoosts[pattern.patternType] || 0.85);
    
    // Convert to 30-point scale
    return Math.max(0, Math.min(30, (score / 100) * 30));
  }

  private static async calculateVolumeConfirmation(
    symbol: string,
    signalType: 'buy' | 'sell'
  ): Promise<{ score: number; reasons: string[] }> {
    try {
      const volumeValidation = await VolumeAnalysis.validateSignalVolume(symbol, signalType, '1h');
      const score = volumeValidation.isValid ? 20 : Math.max(0, volumeValidation.confidence * 0.2);
      return {
        score: Math.round(score),
        reasons: volumeValidation.reasons
      };
    } catch (error) {
      console.error(`Volume analysis failed for ${symbol}:`, error);
      return { score: 0, reasons: ['Volume analysis failed'] };
    }
  }

  private static async calculateTrendAlignment(
    symbol: string,
    signalType: 'buy' | 'sell'
  ): Promise<{ score: number; reasons: string[] }> {
    try {
      const mtfValidation = await MultiTimeframeAnalysis.validateSignal(symbol, signalType, '1h');
      const score = mtfValidation.isValid ? 20 : Math.max(0, mtfValidation.confidence * 0.2);
      return {
        score: Math.round(score),
        reasons: mtfValidation.reasons
      };
    } catch (error) {
      console.error(`Multi-timeframe analysis failed for ${symbol}:`, error);
      return { score: 0, reasons: ['Multi-timeframe analysis failed'] };
    }
  }

  private static async calculateSupportResistance(
    symbol: string,
    currentPrice: number,
    signalType: 'buy' | 'sell'
  ): Promise<{ score: number; reasons: string[] }> {
    try {
      const mtfAnalysis = await MultiTimeframeAnalysis.analyzeSymbol(symbol, '1h');
      const reasons: string[] = [];
      let score = 0;

      // Check confluence levels
      const nearSupport = mtfAnalysis.confluence.support.some(level => 
        Math.abs(currentPrice - level) / level < 0.02
      );
      const nearResistance = mtfAnalysis.confluence.resistance.some(level => 
        Math.abs(currentPrice - level) / level < 0.02
      );

      if (signalType === 'buy' && nearSupport) {
        score += 10;
        reasons.push('Price near support level');
      } else if (signalType === 'sell' && nearResistance) {
        score += 10;
        reasons.push('Price near resistance level');
      } else {
        reasons.push('No confluence with key levels');
      }

      // Check confluence strength
      if (mtfAnalysis.confluence.strength > 70) {
        score += 5;
        reasons.push('Strong confluence levels');
      } else if (mtfAnalysis.confluence.strength < 30) {
        reasons.push('Weak confluence levels');
      }

      return {
        score: Math.min(15, score),
        reasons
      };
    } catch (error) {
      console.error(`Support/resistance analysis failed for ${symbol}:`, error);
      return { score: 0, reasons: ['Support/resistance analysis failed'] };
    }
  }

  private static async calculateMarketContext(
    symbol: string,
    signalType: 'buy' | 'sell'
  ): Promise<{ score: number; reasons: string[] }> {
    try {
      const reasons: string[] = [];
      let score = 0;

      // Get market volatility (simplified)
      const mtfAnalysis = await MultiTimeframeAnalysis.analyzeSymbol(symbol, '1h');
      
      // Check overall market trend
      if (mtfAnalysis.overallTrend === 'bullish' && signalType === 'buy') {
        score += 8;
        reasons.push('Bullish market trend supports buy signal');
      } else if (mtfAnalysis.overallTrend === 'bearish' && signalType === 'sell') {
        score += 8;
        reasons.push('Bearish market trend supports sell signal');
      } else if (mtfAnalysis.overallTrend === 'neutral') {
        score += 5;
        reasons.push('Neutral market trend');
      } else {
        reasons.push('Market trend conflicts with signal');
      }

      // Check trend strength
      const avgStrength = (mtfAnalysis.primary.strength + mtfAnalysis.higher.strength + mtfAnalysis.highest.strength) / 3;
      if (avgStrength > 70) {
        score += 4;
        reasons.push('Strong trend across timeframes');
      } else if (avgStrength < 40) {
        reasons.push('Weak trend across timeframes');
      } else {
        score += 2;
        reasons.push('Moderate trend strength');
      }

      // Check correlation with BTC (simplified - assume BTC correlation)
      score += 3; // Base score for market context
      reasons.push('Market context considered');

      return {
        score: Math.min(15, score),
        reasons
      };
    } catch (error) {
      console.error(`Market context analysis failed for ${symbol}:`, error);
      return { score: 0, reasons: ['Market context analysis failed'] };
    }
  }

  static generateReversalAlert(
    symbol: string,
    currentPrice: number,
    direction: 'bullish' | 'bearish',
    indicators: any,
    activeTrades: any[]
  ): TradingSignal | null {
    // Check if there are active trades that might be affected
    const affectedTrades = activeTrades.filter(trade => 
      trade.symbol === symbol && trade.status === 'open'
    );

    if (affectedTrades.length === 0) {
      return null;
    }

    // Analyze reversal signals
    const reversalStrength = this.analyzeReversalSignals(indicators, direction);
    
    if (reversalStrength < 60) { // Minimum 60% confidence for reversal alerts
      return null;
    }

    return {
      id: '',
      patternId: null,
      symbol,
      signalType: 'reversal_alert',
      entry: currentPrice,
      stopLoss: currentPrice, // Not applicable for alerts
      takeProfit1: currentPrice, // Not applicable for alerts
      takeProfit2: null,
      confidence: reversalStrength / 100,
      status: 'active',
      createdAt: new Date()
    };
  }

  private static analyzeReversalSignals(indicators: any, direction: 'bullish' | 'bearish'): number {
    let reversalSignals = 0;
    let totalSignals = 0;

    // RSI reversal signals
    if (indicators.rsi) {
      if (direction === 'bearish' && indicators.rsi > 70) {
        reversalSignals++;
      } else if (direction === 'bullish' && indicators.rsi < 30) {
        reversalSignals++;
      }
      totalSignals++;
    }

    // MACD reversal signals
    if (indicators.macd && indicators.macdSignal && indicators.macdHistogram) {
      const macdCrossover = indicators.macd > indicators.macdSignal;
      const histogramDecreasing = indicators.macdHistogram < 0;
      
      if (direction === 'bearish' && !macdCrossover && histogramDecreasing) {
        reversalSignals++;
      } else if (direction === 'bullish' && macdCrossover && !histogramDecreasing) {
        reversalSignals++;
      }
      totalSignals++;
    }

    // Moving average reversal signals
    if (indicators.sma20 && indicators.sma50) {
      const shortTermTrend = indicators.sma20 > indicators.sma50;
      
      if (direction === 'bearish' && !shortTermTrend) {
        reversalSignals++;
      } else if (direction === 'bullish' && shortTermTrend) {
        reversalSignals++;
      }
      totalSignals++;
    }

    return totalSignals > 0 ? (reversalSignals / totalSignals) * 100 : 0;
  }

  static formatSignalMessage(signal: TradingSignal, pattern?: HarmonicPattern): string {
    let message = `🚨 ${signal.signalType.toUpperCase()} SIGNAL 🚨\n\n`;
    message += `Symbol: ${signal.symbol}\n`;
    
    if (pattern) {
      message += `Pattern: ${pattern.patternType.toUpperCase()}\n`;
      message += `Direction: ${pattern.direction.toUpperCase()}\n`;
      message += `Score: ${pattern.score.toFixed(1)}%\n`;
    }
    
    message += `\n📊 Trading Levels:\n`;
    message += `Entry: ${signal.entry.toFixed(4)}\n`;
    message += `Stop Loss: ${signal.stopLoss.toFixed(4)}\n`;
    message += `Take Profit 1: ${signal.takeProfit1.toFixed(4)}\n`;
    
    if (signal.takeProfit2) {
      message += `Take Profit 2: ${signal.takeProfit2.toFixed(4)}\n`;
    }
    
    const riskReward = this.calculateRiskReward(
      signal.entry,
      signal.stopLoss,
      signal.takeProfit1
    );
    
    message += `\n💰 Risk/Reward: 1:${riskReward.toFixed(2)}`;
    message += `\n🎯 Confidence: ${(signal.confidence * 100).toFixed(1)}%`;
    
    if (signal.signalType === 'reversal_alert') {
      message += `\n\n⚠️ REVERSAL ALERT: Consider closing opposite positions!`;
    }
    
    return message;
  }
}
