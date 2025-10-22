import { storage } from '../storage';

export class ExportService {
  static async exportTradesToCSV(limit: number = 1000, offset: number = 0) {
    const trades = await storage.getTradeHistory(limit, offset);
    
    const headers = [
      'ID',
      'Symbol',
      'Direction',
      'Entry Price',
      'Exit Price',
      'Size',
      'Stop Loss',
      'Take Profit 1',
      'Take Profit 2',
      'Status',
      'Opened At',
      'Closed At',
      'P&L',
      'P&L Percentage'
    ];

    const rows = trades.map(trade => {
      const direction = trade.direction === 'long' ? 1 : -1;
      const priceDiff = trade.currentPrice - trade.entryPrice;
      const pnl = direction * priceDiff * trade.size;
      const pnlPercentage = (priceDiff / trade.entryPrice) * 100 * direction;

      return [
        trade.id,
        trade.symbol,
        trade.direction,
        trade.entryPrice.toFixed(4),
        trade.currentPrice.toFixed(4),
        trade.size.toFixed(4),
        trade.stopLoss?.toFixed(4) || 'N/A',
        trade.takeProfit1?.toFixed(4) || 'N/A',
        trade.takeProfit2?.toFixed(4) || 'N/A',
        trade.status,
        new Date(trade.openedAt).toISOString(),
        trade.closedAt ? new Date(trade.closedAt).toISOString() : 'N/A',
        pnl.toFixed(2),
        pnlPercentage.toFixed(2)
      ];
    });

    return this.generateCSV(headers, rows);
  }

  static async exportSignalsToCSV(limit: number = 1000, offset: number = 0) {
    const signals = await storage.getTradingSignals();
    const limitedSignals = signals.slice(offset, offset + limit);
    
    const headers = [
      'ID',
      'Symbol',
      'Signal Type',
      'Entry Price',
      'Stop Loss',
      'Take Profit 1',
      'Take Profit 2',
      'Confidence',
      'Status',
      'Created At',
      'Risk/Reward Ratio'
    ];

    const rows = limitedSignals.map(signal => {
      const riskReward = signal.signalType !== 'reversal_alert' ? 
        Math.abs(signal.takeProfit1 - signal.entry) / Math.abs(signal.entry - signal.stopLoss) : 0;

      return [
        signal.id,
        signal.symbol,
        signal.signalType,
        signal.entry.toFixed(4),
        signal.stopLoss.toFixed(4),
        signal.takeProfit1.toFixed(4),
        signal.takeProfit2?.toFixed(4) || 'N/A',
        (signal.confidence * 100).toFixed(2),
        signal.status,
        new Date(signal.createdAt).toISOString(),
        riskReward.toFixed(2)
      ];
    });

    return this.generateCSV(headers, rows);
  }

  static async exportPatternsToCSV(limit: number = 1000, offset: number = 0) {
    const patterns = await storage.getHarmonicPatterns();
    const limitedPatterns = patterns.slice(offset, offset + limit);
    
    const headers = [
      'ID',
      'Symbol',
      'Pattern Type',
      'Direction',
      'Status',
      'Score',
      'Point X',
      'Point A',
      'Point B',
      'Point C',
      'Point D',
      'Entry Price',
      'Stop Loss',
      'Take Profit 1',
      'Take Profit 2',
      'Created At',
      'Completed At',
      'Completion Probability'
    ];

    const rows = limitedPatterns.map(pattern => {
      const formatPoint = (point: any) => {
        if (typeof point === 'object' && point?.price) {
          return point.price.toFixed(4);
        }
        return typeof point === 'number' ? point.toFixed(4) : 'N/A';
      };

      return [
        pattern.id,
        pattern.symbol,
        pattern.patternType,
        pattern.direction,
        pattern.status,
        pattern.score.toFixed(2),
        formatPoint(pattern.pointX),
        formatPoint(pattern.pointA),
        formatPoint(pattern.pointB),
        formatPoint(pattern.pointC),
        formatPoint(pattern.pointD),
        pattern.entry?.toFixed(4) || 'N/A',
        pattern.stopLoss?.toFixed(4) || 'N/A',
        pattern.takeProfit1?.toFixed(4) || 'N/A',
        pattern.takeProfit2?.toFixed(4) || 'N/A',
        new Date(pattern.createdAt).toISOString(),
        pattern.completedAt ? new Date(pattern.completedAt).toISOString() : 'N/A',
        pattern.completionProbability ? (pattern.completionProbability * 100).toFixed(2) : 'N/A'
      ];
    });

    return this.generateCSV(headers, rows);
  }

  static async generatePerformanceReport() {
    const trades = await storage.getTradeHistory(1000, 0);
    const signals = await storage.getTradingSignals();
    const patterns = await storage.getHarmonicPatterns();

    // Calculate performance metrics
    const totalTrades = trades.length;
    const profitableTrades = trades.filter(trade => {
      const direction = trade.direction === 'long' ? 1 : -1;
      const priceDiff = trade.currentPrice - trade.entryPrice;
      const pnl = direction * priceDiff * trade.size;
      return pnl > 0;
    }).length;

    const winRate = totalTrades > 0 ? (profitableTrades / totalTrades) * 100 : 0;
    
    const totalPnL = trades.reduce((sum, trade) => {
      const direction = trade.direction === 'long' ? 1 : -1;
      const priceDiff = trade.currentPrice - trade.entryPrice;
      const pnl = direction * priceDiff * trade.size;
      return sum + pnl;
    }, 0);

    const activeSignals = signals.filter(s => s.status === 'active').length;
    const completedPatterns = patterns.filter(p => p.status === 'complete').length;

    return {
      summary: {
        totalTrades,
        profitableTrades,
        winRate: winRate.toFixed(2),
        totalPnL: totalPnL.toFixed(2),
        activeSignals,
        completedPatterns,
        generatedAt: new Date().toISOString()
      },
      trades: trades.slice(0, 100), // Limit for report
      signals: signals.slice(0, 100),
      patterns: patterns.slice(0, 100)
    };
  }

  private static generateCSV(headers: string[], rows: any[][]): string {
    const csvContent = [
      headers.join(','),
      ...rows.map(row => row.map(cell => `"${cell}"`).join(','))
    ].join('\n');
    
    return csvContent;
  }

  static async exportToJSON(type: 'trades' | 'signals' | 'patterns' | 'all', limit: number = 1000) {
    const data: any = {};

    if (type === 'trades' || type === 'all') {
      data.trades = await storage.getTradeHistory(limit, 0);
    }

    if (type === 'signals' || type === 'all') {
      data.signals = await storage.getTradingSignals();
    }

    if (type === 'patterns' || type === 'all') {
      data.patterns = await storage.getHarmonicPatterns();
    }

    data.exportedAt = new Date().toISOString();
    data.totalRecords = Object.values(data).reduce((sum, arr) => 
      Array.isArray(arr) ? sum + arr.length : sum, 0
    );

    return JSON.stringify(data, null, 2);
  }
}
