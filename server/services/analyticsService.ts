import { storage } from '../storage';
import { HarmonicPattern, TradingSignal, ActiveTrade } from '../../shared/schema';

export interface PatternAnalytics {
  patternType: string;
  totalCount: number;
  completedCount: number;
  successCount: number;
  successRate: number;
  avgScore: number;
  avgCompletionTime: number;
}

export interface SignalAnalytics {
  signalType: string;
  totalCount: number;
  triggeredCount: number;
  successCount: number;
  successRate: number;
  avgConfidence: number;
  avgRiskReward: number;
}

export interface PerformanceMetrics {
  totalTrades: number;
  winningTrades: number;
  losingTrades: number;
  winRate: number;
  totalPnL: number;
  avgWin: number;
  avgLoss: number;
  profitFactor: number;
  sharpeRatio: number;
  maxDrawdown: number;
  avgTradeDuration: number;
}

export interface SymbolAnalytics {
  symbol: string;
  patternCount: number;
  signalCount: number;
  tradeCount: number;
  winRate: number;
  totalPnL: number;
  avgScore: number;
}

export class AnalyticsService {
  static async getPatternAnalytics(): Promise<PatternAnalytics[]> {
    const patterns = await storage.getHarmonicPatterns();
    const analytics: { [key: string]: PatternAnalytics } = {};

    for (const pattern of patterns) {
      const type = pattern.patternType;
      if (!analytics[type]) {
        analytics[type] = {
          patternType: type,
          totalCount: 0,
          completedCount: 0,
          successCount: 0,
          successRate: 0,
          avgScore: 0,
          avgCompletionTime: 0
        };
      }

      analytics[type].totalCount++;
      analytics[type].avgScore += pattern.score;

      if (pattern.status === 'complete') {
        analytics[type].completedCount++;
        
        // Calculate success based on price movement
        const isSuccess = this.calculatePatternSuccess(pattern);
        if (isSuccess) {
          analytics[type].successCount++;
        }
      }
    }

    // Calculate final metrics
    return Object.values(analytics).map(analytics => ({
      ...analytics,
      successRate: analytics.completedCount > 0 ? (analytics.successCount / analytics.completedCount) * 100 : 0,
      avgScore: analytics.totalCount > 0 ? analytics.avgScore / analytics.totalCount : 0,
      avgCompletionTime: this.calculateAvgCompletionTime(analytics.patternType, patterns)
    }));
  }

  static async getSignalAnalytics(): Promise<SignalAnalytics[]> {
    const signals = await storage.getTradingSignals();
    const analytics: { [key: string]: SignalAnalytics } = {};

    for (const signal of signals) {
      const type = signal.signalType;
      if (!analytics[type]) {
        analytics[type] = {
          signalType: type,
          totalCount: 0,
          triggeredCount: 0,
          successCount: 0,
          successRate: 0,
          avgConfidence: 0,
          avgRiskReward: 0
        };
      }

      analytics[type].totalCount++;
      analytics[type].avgConfidence += signal.confidence;

      if (signal.status === 'triggered') {
        analytics[type].triggeredCount++;
        
        // Calculate success based on price movement
        const isSuccess = this.calculateSignalSuccess(signal);
        if (isSuccess) {
          analytics[type].successCount++;
        }
      }

      // Calculate risk/reward ratio
      if (signal.signalType !== 'reversal_alert') {
        const riskReward = Math.abs(signal.takeProfit1 - signal.entry) / Math.abs(signal.entry - signal.stopLoss);
        analytics[type].avgRiskReward += riskReward;
      }
    }

    // Calculate final metrics
    return Object.values(analytics).map(analytics => ({
      ...analytics,
      successRate: analytics.triggeredCount > 0 ? (analytics.successCount / analytics.triggeredCount) * 100 : 0,
      avgConfidence: analytics.totalCount > 0 ? analytics.avgConfidence / analytics.totalCount : 0,
      avgRiskReward: analytics.totalCount > 0 ? analytics.avgRiskReward / analytics.totalCount : 0
    }));
  }

  static async getPerformanceMetrics(): Promise<PerformanceMetrics> {
    const trades = await storage.getTradeHistory(1000, 0);
    
    if (trades.length === 0) {
      return {
        totalTrades: 0,
        winningTrades: 0,
        losingTrades: 0,
        winRate: 0,
        totalPnL: 0,
        avgWin: 0,
        avgLoss: 0,
        profitFactor: 0,
        sharpeRatio: 0,
        maxDrawdown: 0,
        avgTradeDuration: 0
      };
    }

    let winningTrades = 0;
    let losingTrades = 0;
    let totalPnL = 0;
    let totalWins = 0;
    let totalLosses = 0;
    let maxDrawdown = 0;
    let currentDrawdown = 0;
    let peakPnL = 0;
    let totalDuration = 0;

    for (const trade of trades) {
      const direction = trade.direction === 'long' ? 1 : -1;
      const priceDiff = trade.currentPrice - trade.entryPrice;
      const pnl = direction * priceDiff * trade.size;
      
      totalPnL += pnl;
      
      if (pnl > 0) {
        winningTrades++;
        totalWins += pnl;
      } else {
        losingTrades++;
        totalLosses += Math.abs(pnl);
      }

      // Calculate drawdown
      if (totalPnL > peakPnL) {
        peakPnL = totalPnL;
        currentDrawdown = 0;
      } else {
        currentDrawdown = peakPnL - totalPnL;
        maxDrawdown = Math.max(maxDrawdown, currentDrawdown);
      }

      // Calculate trade duration
      if (trade.closedAt) {
        const duration = new Date(trade.closedAt).getTime() - new Date(trade.openedAt).getTime();
        totalDuration += duration;
      }
    }

    const winRate = trades.length > 0 ? (winningTrades / trades.length) * 100 : 0;
    const avgWin = winningTrades > 0 ? totalWins / winningTrades : 0;
    const avgLoss = losingTrades > 0 ? totalLosses / losingTrades : 0;
    const profitFactor = totalLosses > 0 ? totalWins / totalLosses : 0;
    const avgTradeDuration = trades.length > 0 ? totalDuration / trades.length : 0;

    // Calculate Sharpe ratio (simplified)
    const returns = trades.map(trade => {
      const direction = trade.direction === 'long' ? 1 : -1;
      const priceDiff = trade.currentPrice - trade.entryPrice;
      return direction * priceDiff * trade.size;
    });
    
    const avgReturn = returns.reduce((sum, ret) => sum + ret, 0) / returns.length;
    const variance = returns.reduce((sum, ret) => sum + Math.pow(ret - avgReturn, 2), 0) / returns.length;
    const sharpeRatio = variance > 0 ? avgReturn / Math.sqrt(variance) : 0;

    return {
      totalTrades: trades.length,
      winningTrades,
      losingTrades,
      winRate,
      totalPnL,
      avgWin,
      avgLoss,
      profitFactor,
      sharpeRatio,
      maxDrawdown,
      avgTradeDuration
    };
  }

  static async getSymbolAnalytics(): Promise<SymbolAnalytics[]> {
    const patterns = await storage.getHarmonicPatterns();
    const signals = await storage.getTradingSignals();
    const trades = await storage.getTradeHistory(1000, 0);
    
    const symbolData: { [key: string]: SymbolAnalytics } = {};

    // Process patterns
    for (const pattern of patterns) {
      const symbol = pattern.symbol;
      if (!symbolData[symbol]) {
        symbolData[symbol] = {
          symbol,
          patternCount: 0,
          signalCount: 0,
          tradeCount: 0,
          winRate: 0,
          totalPnL: 0,
          avgScore: 0
        };
      }
      symbolData[symbol].patternCount++;
      symbolData[symbol].avgScore += pattern.score;
    }

    // Process signals
    for (const signal of signals) {
      const symbol = signal.symbol;
      if (!symbolData[symbol]) {
        symbolData[symbol] = {
          symbol,
          patternCount: 0,
          signalCount: 0,
          tradeCount: 0,
          winRate: 0,
          totalPnL: 0,
          avgScore: 0
        };
      }
      symbolData[symbol].signalCount++;
    }

    // Process trades
    for (const trade of trades) {
      const symbol = trade.symbol;
      if (!symbolData[symbol]) {
        symbolData[symbol] = {
          symbol,
          patternCount: 0,
          signalCount: 0,
          tradeCount: 0,
          winRate: 0,
          totalPnL: 0,
          avgScore: 0
        };
      }
      symbolData[symbol].tradeCount++;
      
      const direction = trade.direction === 'long' ? 1 : -1;
      const priceDiff = trade.currentPrice - trade.entryPrice;
      const pnl = direction * priceDiff * trade.size;
      symbolData[symbol].totalPnL += pnl;
    }

    // Calculate final metrics
    return Object.values(symbolData).map(data => ({
      ...data,
      avgScore: data.patternCount > 0 ? data.avgScore / data.patternCount : 0,
      winRate: this.calculateSymbolWinRate(data.symbol, trades)
    }));
  }

  private static calculatePatternSuccess(pattern: HarmonicPattern): boolean {
    // Simplified success calculation based on pattern completion
    // In a real implementation, this would check actual price movements
    return pattern.score >= 80 && pattern.status === 'complete';
  }

  private static calculateSignalSuccess(signal: TradingSignal): boolean {
    // Simplified success calculation
    // In a real implementation, this would check actual price movements
    return signal.confidence >= 0.8 && signal.status === 'triggered';
  }

  private static calculateAvgCompletionTime(patternType: string, patterns: HarmonicPattern[]): number {
    const completedPatterns = patterns.filter(p => 
      p.patternType === patternType && 
      p.status === 'complete' && 
      p.completedAt
    );
    
    if (completedPatterns.length === 0) return 0;
    
    const totalTime = completedPatterns.reduce((sum, pattern) => {
      const duration = new Date(pattern.completedAt!).getTime() - new Date(pattern.createdAt).getTime();
      return sum + duration;
    }, 0);
    
    return totalTime / completedPatterns.length;
  }

  private static calculateSymbolWinRate(symbol: string, trades: ActiveTrade[]): number {
    const symbolTrades = trades.filter(t => t.symbol === symbol);
    if (symbolTrades.length === 0) return 0;
    
    const winningTrades = symbolTrades.filter(trade => {
      const direction = trade.direction === 'long' ? 1 : -1;
      const priceDiff = trade.currentPrice - trade.entryPrice;
      const pnl = direction * priceDiff * trade.size;
      return pnl > 0;
    }).length;
    
    return (winningTrades / symbolTrades.length) * 100;
  }
}
