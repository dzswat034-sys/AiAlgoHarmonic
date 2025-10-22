import { HarmonicPattern } from '@shared/schema';
import { MarketDataService, CandlestickData } from './marketData';
import { PatternDetection } from './patternDetection';
import { SignalGenerator } from './signalGenerator';

interface BacktestResult {
  totalTrades: number;
  winningTrades: number;
  losingTrades: number;
  winRate: number;
  totalReturn: number;
  maxDrawdown: number;
  sharpeRatio: number;
  sortinoRatio: number;
  averageWin: number;
  averageLoss: number;
  profitFactor: number;
  trades: BacktestTrade[];
  equityCurve: EquityPoint[];
  performanceByPattern: Record<string, PatternPerformance>;
  performanceByTimeframe: Record<string, TimeframePerformance>;
}

interface BacktestTrade {
  id: string;
  symbol: string;
  patternType: string;
  direction: 'long' | 'short';
  entryPrice: number;
  exitPrice: number;
  entryTime: Date;
  exitTime: Date;
  pnl: number;
  pnlPercent: number;
  duration: number; // in hours
  stopLoss: number;
  takeProfit: number;
  riskReward: number;
  confidence: number;
}

interface EquityPoint {
  timestamp: Date;
  equity: number;
  drawdown: number;
}

interface PatternPerformance {
  patternType: string;
  totalTrades: number;
  winRate: number;
  averageReturn: number;
  maxDrawdown: number;
  sharpeRatio: number;
}

interface TimeframePerformance {
  timeframe: string;
  totalTrades: number;
  winRate: number;
  averageReturn: number;
  maxDrawdown: number;
  sharpeRatio: number;
}

interface BacktestConfig {
  startDate: Date;
  endDate: Date;
  symbols: string[];
  timeframes: string[];
  initialCapital: number;
  riskPerTrade: number; // Percentage of capital to risk per trade
  maxDrawdown: number; // Maximum allowed drawdown
  minConfidence: number; // Minimum signal confidence to trade
  patternTypes?: string[]; // Specific pattern types to test
}

export class BacktestingEngine {
  private static readonly RISK_FREE_RATE = 0.02; // 2% annual risk-free rate

  static async runBacktest(config: BacktestConfig): Promise<BacktestResult> {
    console.log('🚀 Starting backtest...');
    console.log(`Period: ${config.startDate.toISOString()} to ${config.endDate.toISOString()}`);
    console.log(`Symbols: ${config.symbols.join(', ')}`);
    console.log(`Initial Capital: $${config.initialCapital.toLocaleString()}`);

    const trades: BacktestTrade[] = [];
    const equityCurve: EquityPoint[] = [];
    let currentCapital = config.initialCapital;
    let peakCapital = config.initialCapital;
    let maxDrawdown = 0;

    // Generate historical patterns for each symbol and timeframe
    for (const symbol of config.symbols) {
      for (const timeframe of config.timeframes) {
        console.log(`📊 Analyzing ${symbol} on ${timeframe}...`);
        
        try {
          const patterns = await this.generateHistoricalPatterns(symbol, timeframe, config);
          const symbolTrades = await this.simulateTrading(patterns, symbol, timeframe, config);
          
          // Process trades and update capital
          for (const trade of symbolTrades) {
            currentCapital += trade.pnl;
            
            // Update peak capital and drawdown
            if (currentCapital > peakCapital) {
              peakCapital = currentCapital;
            }
            
            const currentDrawdown = (peakCapital - currentCapital) / peakCapital;
            if (currentDrawdown > maxDrawdown) {
              maxDrawdown = currentDrawdown;
            }
            
            // Add to equity curve
            equityCurve.push({
              timestamp: trade.exitTime,
              equity: currentCapital,
              drawdown: currentDrawdown
            });
            
            trades.push(trade);
          }
        } catch (error) {
          console.error(`Error processing ${symbol} ${timeframe}:`, error);
        }
      }
    }

    // Calculate performance metrics
    const result = this.calculatePerformanceMetrics(trades, equityCurve, config.initialCapital);
    
    console.log('✅ Backtest completed');
    console.log(`Total Trades: ${result.totalTrades}`);
    console.log(`Win Rate: ${(result.winRate * 100).toFixed(1)}%`);
    console.log(`Total Return: ${(result.totalReturn * 100).toFixed(1)}%`);
    console.log(`Max Drawdown: ${(result.maxDrawdown * 100).toFixed(1)}%`);
    console.log(`Sharpe Ratio: ${result.sharpeRatio.toFixed(2)}`);

    return result;
  }

  private static async generateHistoricalPatterns(
    symbol: string, 
    timeframe: string, 
    config: BacktestConfig
  ): Promise<HarmonicPattern[]> {
    const patterns: HarmonicPattern[] = [];
    
    try {
      // Get historical data
      const endTime = config.endDate.getTime();
      const startTime = config.startDate.getTime();
      const intervalMs = this.getIntervalMs(timeframe);
      
      // Calculate how many candles we need
      const totalCandles = Math.ceil((endTime - startTime) / intervalMs);
      const limit = Math.min(totalCandles, 1000); // Binance API limit
      
      const candlestickData = await MarketDataService.getCandlestickData(symbol, timeframe, limit);
      
      if (candlestickData.length < 100) {
        console.warn(`Insufficient data for ${symbol} ${timeframe}`);
        return patterns;
      }

      // Detect patterns in historical data
      const swingPoints = this.findSwingPoints(candlestickData);
      
      for (let i = 0; i < swingPoints.length - 4; i++) {
        const pointX = swingPoints[i];
        const pointA = swingPoints[i + 1];
        const pointB = swingPoints[i + 2];
        const pointC = swingPoints[i + 3];
        const pointD = swingPoints[i + 4];

        // Check if pattern is within our date range
        if (pointX.timestamp < startTime || pointX.timestamp > endTime) {
          continue;
        }

        // Detect pattern type
        const patternDetection = PatternDetection.detectPatternType(pointX, pointA, pointB, pointC, pointD);
        
        if (patternDetection.patternType && patternDetection.score >= config.minConfidence) {
          const pattern: HarmonicPattern = {
            id: `backtest_${symbol}_${pointX.timestamp}`,
            symbol,
            patternType: patternDetection.patternType,
            direction: this.determinePatternDirection(pointX, pointA, pointB, pointC, pointD),
            status: 'complete',
            score: patternDetection.score,
            entryPrice: pointD.price,
            stopLoss: this.calculateStopLoss(pointX, pointA, pointB, pointC, pointD),
            takeProfit: this.calculateTakeProfit(pointX, pointA, pointB, pointC, pointD),
            riskReward: 0, // Will be calculated
            predictedPointD: {
              price: pointD.price,
              timestamp: pointD.timestamp
            },
            timeframe,
            createdAt: new Date(pointX.timestamp),
            completedAt: new Date(pointD.timestamp)
          };

          pattern.riskReward = (pattern.takeProfit - pattern.entryPrice) / (pattern.entryPrice - pattern.stopLoss);
          patterns.push(pattern);
        }
      }
    } catch (error) {
      console.error(`Error generating patterns for ${symbol} ${timeframe}:`, error);
    }

    return patterns;
  }

  private static async simulateTrading(
    patterns: HarmonicPattern[], 
    symbol: string, 
    timeframe: string, 
    config: BacktestConfig
  ): Promise<BacktestTrade[]> {
    const trades: BacktestTrade[] = [];
    
    for (const pattern of patterns) {
      try {
        // Get price data after pattern completion
        const exitData = await this.getExitPrice(symbol, timeframe, pattern.completedAt!, config);
        
        if (!exitData) continue;

        const trade = this.simulateTrade(pattern, exitData, config);
        if (trade) {
          trades.push(trade);
        }
      } catch (error) {
        console.error(`Error simulating trade for pattern ${pattern.id}:`, error);
      }
    }

    return trades;
  }

  private static simulateTrade(
    pattern: HarmonicPattern, 
    exitData: { price: number; timestamp: Date }, 
    config: BacktestConfig
  ): BacktestTrade | null {
    const direction = pattern.direction === 'bullish' ? 'long' : 'short';
    const entryPrice = pattern.entryPrice;
    const exitPrice = exitData.price;
    
    // Calculate P&L
    let pnl: number;
    let pnlPercent: number;
    
    if (direction === 'long') {
      pnl = (exitPrice - entryPrice) * this.calculatePositionSize(entryPrice, config);
      pnlPercent = (exitPrice - entryPrice) / entryPrice;
    } else {
      pnl = (entryPrice - exitPrice) * this.calculatePositionSize(entryPrice, config);
      pnlPercent = (entryPrice - exitPrice) / entryPrice;
    }

    // Check if stop loss or take profit was hit
    const stopLossHit = direction === 'long' 
      ? exitPrice <= pattern.stopLoss 
      : exitPrice >= pattern.stopLoss;
    
    const takeProfitHit = direction === 'long' 
      ? exitPrice >= pattern.takeProfit 
      : exitPrice <= pattern.takeProfit;

    return {
      id: `trade_${pattern.id}`,
      symbol: pattern.symbol,
      patternType: pattern.patternType,
      direction,
      entryPrice,
      exitPrice,
      entryTime: pattern.completedAt!,
      exitTime: exitData.timestamp,
      pnl,
      pnlPercent,
      duration: (exitData.timestamp.getTime() - pattern.completedAt!.getTime()) / (1000 * 60 * 60),
      stopLoss: pattern.stopLoss,
      takeProfit: pattern.takeProfit,
      riskReward: pattern.riskReward,
      confidence: pattern.score
    };
  }

  private static calculatePositionSize(entryPrice: number, config: BacktestConfig): number {
    // Calculate position size based on risk per trade
    const riskAmount = config.initialCapital * (config.riskPerTrade / 100);
    return riskAmount / entryPrice;
  }

  private static async getExitPrice(
    symbol: string, 
    timeframe: string, 
    startTime: Date, 
    config: BacktestConfig
  ): Promise<{ price: number; timestamp: Date } | null> {
    try {
      // Get price data after pattern completion
      const candlestickData = await MarketDataService.getCandlestickData(symbol, timeframe, 100);
      
      // Find the first candle after the pattern completion
      const startTimestamp = startTime.getTime();
      const exitCandle = candlestickData.find(candle => candle.timestamp > startTimestamp);
      
      if (!exitCandle) return null;
      
      return {
        price: exitCandle.close,
        timestamp: new Date(exitCandle.timestamp)
      };
    } catch (error) {
      console.error(`Error getting exit price for ${symbol}:`, error);
      return null;
    }
  }

  private static calculatePerformanceMetrics(
    trades: BacktestTrade[], 
    equityCurve: EquityPoint[], 
    initialCapital: number
  ): BacktestResult {
    const totalTrades = trades.length;
    const winningTrades = trades.filter(t => t.pnl > 0).length;
    const losingTrades = trades.filter(t => t.pnl < 0).length;
    const winRate = totalTrades > 0 ? winningTrades / totalTrades : 0;
    
    const totalReturn = trades.reduce((sum, trade) => sum + trade.pnl, 0);
    const totalReturnPercent = totalReturn / initialCapital;
    
    const maxDrawdown = Math.max(...equityCurve.map(point => point.drawdown));
    
    // Calculate Sharpe ratio
    const returns = trades.map(trade => trade.pnlPercent);
    const avgReturn = returns.reduce((sum, ret) => sum + ret, 0) / returns.length;
    const variance = returns.reduce((sum, ret) => sum + Math.pow(ret - avgReturn, 2), 0) / returns.length;
    const volatility = Math.sqrt(variance);
    const sharpeRatio = volatility > 0 ? (avgReturn - this.RISK_FREE_RATE / 252) / volatility : 0;
    
    // Calculate Sortino ratio (downside deviation)
    const negativeReturns = returns.filter(ret => ret < 0);
    const downsideVariance = negativeReturns.reduce((sum, ret) => sum + Math.pow(ret, 2), 0) / negativeReturns.length;
    const downsideDeviation = Math.sqrt(downsideVariance);
    const sortinoRatio = downsideDeviation > 0 ? (avgReturn - this.RISK_FREE_RATE / 252) / downsideDeviation : 0;
    
    const averageWin = winningTrades > 0 ? trades.filter(t => t.pnl > 0).reduce((sum, t) => sum + t.pnl, 0) / winningTrades : 0;
    const averageLoss = losingTrades > 0 ? trades.filter(t => t.pnl < 0).reduce((sum, t) => sum + t.pnl, 0) / losingTrades : 0;
    const profitFactor = Math.abs(averageLoss) > 0 ? (averageWin * winningTrades) / (Math.abs(averageLoss) * losingTrades) : 0;
    
    // Performance by pattern type
    const performanceByPattern: Record<string, PatternPerformance> = {};
    const patternGroups = trades.reduce((groups, trade) => {
      if (!groups[trade.patternType]) groups[trade.patternType] = [];
      groups[trade.patternType].push(trade);
      return groups;
    }, {} as Record<string, BacktestTrade[]>);
    
    for (const [patternType, patternTrades] of Object.entries(patternGroups)) {
      const patternWins = patternTrades.filter(t => t.pnl > 0).length;
      const patternWinRate = patternTrades.length > 0 ? patternWins / patternTrades.length : 0;
      const patternReturn = patternTrades.reduce((sum, t) => sum + t.pnl, 0);
      const patternAvgReturn = patternTrades.length > 0 ? patternReturn / patternTrades.length : 0;
      
      performanceByPattern[patternType] = {
        patternType,
        totalTrades: patternTrades.length,
        winRate: patternWinRate,
        averageReturn: patternAvgReturn,
        maxDrawdown: 0, // Would need to calculate per pattern
        sharpeRatio: 0 // Would need to calculate per pattern
      };
    }
    
    // Performance by timeframe (simplified)
    const performanceByTimeframe: Record<string, TimeframePerformance> = {};
    
    return {
      totalTrades,
      winningTrades,
      losingTrades,
      winRate,
      totalReturn: totalReturnPercent,
      maxDrawdown,
      sharpeRatio,
      sortinoRatio,
      averageWin,
      averageLoss,
      profitFactor,
      trades,
      equityCurve,
      performanceByPattern,
      performanceByTimeframe
    };
  }

  // Helper methods
  private static findSwingPoints(candles: CandlestickData[]): Array<{ price: number; timestamp: number }> {
    const swingPoints: Array<{ price: number; timestamp: number }> = [];
    const lookback = 5;
    
    for (let i = lookback; i < candles.length - lookback; i++) {
      const current = candles[i];
      const isSwingHigh = candles.slice(i - lookback, i).every(c => c.high < current.high) &&
                          candles.slice(i + 1, i + lookback + 1).every(c => c.high < current.high);
      const isSwingLow = candles.slice(i - lookback, i).every(c => c.low > current.low) &&
                         candles.slice(i + 1, i + lookback + 1).every(c => c.low > current.low);
      
      if (isSwingHigh) {
        swingPoints.push({ price: current.high, timestamp: current.timestamp });
      } else if (isSwingLow) {
        swingPoints.push({ price: current.low, timestamp: current.timestamp });
      }
    }
    
    return swingPoints;
  }

  private static determinePatternDirection(
    pointX: { price: number }, 
    pointA: { price: number }, 
    pointB: { price: number }, 
    pointC: { price: number }, 
    pointD: { price: number }
  ): 'bullish' | 'bearish' {
    // Simplified direction determination
    return pointD.price > pointX.price ? 'bullish' : 'bearish';
  }

  private static calculateStopLoss(
    pointX: { price: number }, 
    pointA: { price: number }, 
    pointB: { price: number }, 
    pointC: { price: number }, 
    pointD: { price: number }
  ): number {
    // Simplified stop loss calculation
    return Math.min(pointX.price, pointA.price, pointB.price, pointC.price) * 0.98;
  }

  private static calculateTakeProfit(
    pointX: { price: number }, 
    pointA: { price: number }, 
    pointB: { price: number }, 
    pointC: { price: number }, 
    pointD: { price: number }
  ): number {
    // Simplified take profit calculation
    return Math.max(pointX.price, pointA.price, pointB.price, pointC.price) * 1.02;
  }

  private static getIntervalMs(timeframe: string): number {
    const intervals: Record<string, number> = {
      '1m': 60 * 1000,
      '5m': 5 * 60 * 1000,
      '15m': 15 * 60 * 1000,
      '1h': 60 * 60 * 1000,
      '4h': 4 * 60 * 60 * 1000,
      '1d': 24 * 60 * 60 * 1000
    };
    return intervals[timeframe] || 60 * 60 * 1000;
  }
}
