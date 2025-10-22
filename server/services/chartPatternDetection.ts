import { CandlestickData } from './marketData';

export interface ChartPattern {
  id: string;
  symbol: string;
  patternType: 'head_shoulders' | 'double_top' | 'double_bottom' | 'triangle_ascending' | 'triangle_descending' | 'triangle_symmetrical' | 'flag_bullish' | 'flag_bearish' | 'wedge_rising' | 'wedge_falling';
  direction: 'bullish' | 'bearish';
  status: 'forming' | 'complete' | 'failed';
  confidence: number; // 0-100
  entryPrice: number;
  stopLoss: number;
  takeProfit: number;
  riskReward: number;
  points: {
    start: { price: number; timestamp: number };
    end: { price: number; timestamp: number };
    keyLevels: Array<{ price: number; timestamp: number; type: 'support' | 'resistance' }>;
  };
  timeframe: string;
  createdAt: Date;
  completedAt?: Date;
}

export class ChartPatternDetection {
  
  static detectHeadAndShoulders(candles: CandlestickData[]): ChartPattern[] {
    const patterns: ChartPattern[] = [];
    
    if (candles.length < 50) return patterns;
    
    // Find swing highs
    const swingHighs = this.findSwingHighs(candles, 5);
    
    for (let i = 0; i < swingHighs.length - 2; i++) {
      const leftShoulder = swingHighs[i];
      const head = swingHighs[i + 1];
      const rightShoulder = swingHighs[i + 2];
      
      // Head and Shoulders pattern criteria
      if (this.isHeadAndShoulders(leftShoulder, head, rightShoulder)) {
        const pattern: ChartPattern = {
          id: `hs_${leftShoulder.timestamp}`,
          symbol: 'UNKNOWN', // Will be set by caller
          patternType: 'head_shoulders',
          direction: 'bearish',
          status: 'complete',
          confidence: this.calculateHSPatternConfidence(leftShoulder, head, rightShoulder),
          entryPrice: rightShoulder.price,
          stopLoss: head.price * 1.02, // 2% above head
          takeProfit: rightShoulder.price - (head.price - rightShoulder.price),
          riskReward: (rightShoulder.price - (rightShoulder.price - (head.price - rightShoulder.price))) / (head.price * 1.02 - rightShoulder.price),
          points: {
            start: { price: leftShoulder.price, timestamp: leftShoulder.timestamp },
            end: { price: rightShoulder.price, timestamp: rightShoulder.timestamp },
            keyLevels: [
              { price: leftShoulder.price, timestamp: leftShoulder.timestamp, type: 'resistance' },
              { price: head.price, timestamp: head.timestamp, type: 'resistance' },
              { price: rightShoulder.price, timestamp: rightShoulder.timestamp, type: 'resistance' }
            ]
          },
          timeframe: '1h',
          createdAt: new Date()
        };
        
        patterns.push(pattern);
      }
    }
    
    return patterns;
  }
  
  static detectDoubleTopBottom(candles: CandlestickData[]): ChartPattern[] {
    const patterns: ChartPattern[] = [];
    
    if (candles.length < 30) return patterns;
    
    const swingHighs = this.findSwingHighs(candles, 3);
    const swingLows = this.findSwingLows(candles, 3);
    
    // Double Top
    for (let i = 0; i < swingHighs.length - 1; i++) {
      const firstTop = swingHighs[i];
      const secondTop = swingHighs[i + 1];
      
      if (this.isDoubleTop(firstTop, secondTop)) {
        const pattern: ChartPattern = {
          id: `dt_${firstTop.timestamp}`,
          symbol: 'UNKNOWN',
          patternType: 'double_top',
          direction: 'bearish',
          status: 'complete',
          confidence: this.calculateDoubleTopConfidence(firstTop, secondTop),
          entryPrice: secondTop.price,
          stopLoss: Math.max(firstTop.price, secondTop.price) * 1.01,
          takeProfit: secondTop.price - (Math.max(firstTop.price, secondTop.price) - secondTop.price),
          riskReward: 1.5, // Simplified
          points: {
            start: { price: firstTop.price, timestamp: firstTop.timestamp },
            end: { price: secondTop.price, timestamp: secondTop.timestamp },
            keyLevels: [
              { price: firstTop.price, timestamp: firstTop.timestamp, type: 'resistance' },
              { price: secondTop.price, timestamp: secondTop.timestamp, type: 'resistance' }
            ]
          },
          timeframe: '1h',
          createdAt: new Date()
        };
        
        patterns.push(pattern);
      }
    }
    
    // Double Bottom
    for (let i = 0; i < swingLows.length - 1; i++) {
      const firstBottom = swingLows[i];
      const secondBottom = swingLows[i + 1];
      
      if (this.isDoubleBottom(firstBottom, secondBottom)) {
        const pattern: ChartPattern = {
          id: `db_${firstBottom.timestamp}`,
          symbol: 'UNKNOWN',
          patternType: 'double_bottom',
          direction: 'bullish',
          status: 'complete',
          confidence: this.calculateDoubleBottomConfidence(firstBottom, secondBottom),
          entryPrice: secondBottom.price,
          stopLoss: Math.min(firstBottom.price, secondBottom.price) * 0.99,
          takeProfit: secondBottom.price + (secondBottom.price - Math.min(firstBottom.price, secondBottom.price)),
          riskReward: 1.5, // Simplified
          points: {
            start: { price: firstBottom.price, timestamp: firstBottom.timestamp },
            end: { price: secondBottom.price, timestamp: secondBottom.timestamp },
            keyLevels: [
              { price: firstBottom.price, timestamp: firstBottom.timestamp, type: 'support' },
              { price: secondBottom.price, timestamp: secondBottom.timestamp, type: 'support' }
            ]
          },
          timeframe: '1h',
          createdAt: new Date()
        };
        
        patterns.push(pattern);
      }
    }
    
    return patterns;
  }
  
  static detectTriangles(candles: CandlestickData[]): ChartPattern[] {
    const patterns: ChartPattern[] = [];
    
    if (candles.length < 20) return patterns;
    
    // Find trend lines
    const trendLines = this.findTrendLines(candles);
    
    for (const trendLine of trendLines) {
      if (trendLine.type === 'ascending_triangle') {
        const pattern: ChartPattern = {
          id: `at_${trendLine.start.timestamp}`,
          symbol: 'UNKNOWN',
          patternType: 'triangle_ascending',
          direction: 'bullish',
          status: 'forming',
          confidence: trendLine.strength,
          entryPrice: trendLine.resistance,
          stopLoss: trendLine.support * 0.98,
          takeProfit: trendLine.resistance + (trendLine.resistance - trendLine.support),
          riskReward: 2.0,
          points: {
            start: { price: trendLine.start.price, timestamp: trendLine.start.timestamp },
            end: { price: trendLine.end.price, timestamp: trendLine.end.timestamp },
            keyLevels: [
              { price: trendLine.support, timestamp: trendLine.start.timestamp, type: 'support' },
              { price: trendLine.resistance, timestamp: trendLine.end.timestamp, type: 'resistance' }
            ]
          },
          timeframe: '1h',
          createdAt: new Date()
        };
        
        patterns.push(pattern);
      }
    }
    
    return patterns;
  }
  
  private static findSwingHighs(candles: CandlestickData[], lookback: number): Array<{ price: number; timestamp: number }> {
    const highs: Array<{ price: number; timestamp: number }> = [];
    
    for (let i = lookback; i < candles.length - lookback; i++) {
      const current = candles[i];
      let isHigh = true;
      
      // Check if current high is higher than surrounding candles
      for (let j = i - lookback; j <= i + lookback; j++) {
        if (j !== i && candles[j].high >= current.high) {
          isHigh = false;
          break;
        }
      }
      
      if (isHigh) {
        highs.push({ price: current.high, timestamp: current.timestamp });
      }
    }
    
    return highs;
  }
  
  private static findSwingLows(candles: CandlestickData[], lookback: number): Array<{ price: number; timestamp: number }> {
    const lows: Array<{ price: number; timestamp: number }> = [];
    
    for (let i = lookback; i < candles.length - lookback; i++) {
      const current = candles[i];
      let isLow = true;
      
      // Check if current low is lower than surrounding candles
      for (let j = i - lookback; j <= i + lookback; j++) {
        if (j !== i && candles[j].low <= current.low) {
          isLow = false;
          break;
        }
      }
      
      if (isLow) {
        lows.push({ price: current.low, timestamp: current.timestamp });
      }
    }
    
    return lows;
  }
  
  private static isHeadAndShoulders(left: any, head: any, right: any): boolean {
    // Head should be higher than both shoulders
    const headHigher = head.price > left.price && head.price > right.price;
    
    // Shoulders should be roughly equal
    const shouldersEqual = Math.abs(left.price - right.price) / left.price < 0.05; // 5% tolerance
    
    // Time between shoulders should be reasonable
    const timeReasonable = (right.timestamp - left.timestamp) < 7 * 24 * 60 * 60 * 1000; // 7 days
    
    return headHigher && shouldersEqual && timeReasonable;
  }
  
  private static isDoubleTop(first: any, second: any): boolean {
    const priceSimilar = Math.abs(first.price - second.price) / first.price < 0.03; // 3% tolerance
    const timeReasonable = (second.timestamp - first.timestamp) < 5 * 24 * 60 * 60 * 1000; // 5 days
    
    return priceSimilar && timeReasonable;
  }
  
  private static isDoubleBottom(first: any, second: any): boolean {
    const priceSimilar = Math.abs(first.price - second.price) / first.price < 0.03; // 3% tolerance
    const timeReasonable = (second.timestamp - first.timestamp) < 5 * 24 * 60 * 60 * 1000; // 5 days
    
    return priceSimilar && timeReasonable;
  }
  
  private static calculateHSPatternConfidence(left: any, head: any, right: any): number {
    let confidence = 50; // Base confidence
    
    // Head prominence (how much higher the head is)
    const headProminence = (head.price - Math.max(left.price, right.price)) / Math.max(left.price, right.price);
    confidence += Math.min(30, headProminence * 100);
    
    // Shoulder symmetry
    const shoulderSymmetry = 1 - Math.abs(left.price - right.price) / Math.max(left.price, right.price);
    confidence += shoulderSymmetry * 20;
    
    return Math.min(100, confidence);
  }
  
  private static calculateDoubleTopConfidence(first: any, second: any): number {
    let confidence = 60; // Base confidence
    
    // Price similarity
    const priceSimilarity = 1 - Math.abs(first.price - second.price) / Math.max(first.price, second.price);
    confidence += priceSimilarity * 30;
    
    // Volume confirmation (if available)
    confidence += 10; // Simplified
    
    return Math.min(100, confidence);
  }
  
  private static calculateDoubleBottomConfidence(first: any, second: any): number {
    let confidence = 60; // Base confidence
    
    // Price similarity
    const priceSimilarity = 1 - Math.abs(first.price - second.price) / Math.max(first.price, second.price);
    confidence += priceSimilarity * 30;
    
    // Volume confirmation (if available)
    confidence += 10; // Simplified
    
    return Math.min(100, confidence);
  }
  
  private static findTrendLines(candles: CandlestickData[]): Array<{
    type: 'ascending_triangle' | 'descending_triangle' | 'symmetrical_triangle';
    start: { price: number; timestamp: number };
    end: { price: number; timestamp: number };
    support: number;
    resistance: number;
    strength: number;
  }> {
    const trendLines: Array<{
      type: 'ascending_triangle' | 'descending_triangle' | 'symmetrical_triangle';
      start: { price: number; timestamp: number };
      end: { price: number; timestamp: number };
      support: number;
      resistance: number;
      strength: number;
    }> = [];
    
    // Simplified trend line detection
    // In a real implementation, this would use more sophisticated algorithms
    
    return trendLines;
  }
}
