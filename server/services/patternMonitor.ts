import { HarmonicPattern } from '@shared/schema';
import { binanceWebSocket } from './binanceWebSocket';
import { PatternDetection } from './patternDetection';
import { SignalGenerator } from './signalGenerator';
import { MultiTimeframeAnalysis } from './multiTimeframeAnalysis';
import { VolumeAnalysis } from './volumeAnalysis';

interface PatternStatus {
  id: string;
  symbol: string;
  status: 'forming' | 'approaching' | 'completing' | 'complete' | 'failed';
  completionDistance: number; // Percentage distance to completion
  completionProbability: number; // 0-100
  lastUpdate: Date;
  fibonacciLevels: {
    pointD: number;
    retracement: number;
    extension: number;
  };
  alerts: {
    approaching: boolean;
    completing: boolean;
    completed: boolean;
    failed: boolean;
  };
  failureReasons: string[];
  maxAge: number; // Maximum age in milliseconds
  invalidationThreshold: number; // Price deviation threshold for invalidation
  stopLossBreached: boolean;
  structureInvalidated: boolean;
}

interface PatternAlert {
  patternId: string;
  symbol: string;
  type: 'approaching' | 'completing' | 'completed' | 'failed';
  message: string;
  timestamp: Date;
  data: any;
}

export class PatternMonitor {
  private static monitoredPatterns = new Map<string, PatternStatus>();
  private static isRunning = false;
  private static updateInterval: NodeJS.Timeout | null = null;
  private static alertCallback: ((alert: PatternAlert) => void) | null = null;
  private static priceCache = new Map<string, number>();

  static startMonitoring(patterns: HarmonicPattern[], alertCallback: (alert: PatternAlert) => void) {
    if (this.isRunning) return;
    
    this.isRunning = true;
    this.alertCallback = alertCallback;
    
    console.log('🔍 Starting real-time pattern monitoring...');
    
    // Initialize monitored patterns
    patterns.forEach(pattern => {
      this.addPatternToMonitoring(pattern);
    });
    
    // Set up WebSocket price listeners
    this.setupPriceListeners();
    
    // Start monitoring loop
    this.startMonitoringLoop();
    
    console.log(`✅ Monitoring ${this.monitoredPatterns.size} patterns`);
  }

  static stopMonitoring() {
    if (!this.isRunning) return;
    
    this.isRunning = false;
    
    if (this.updateInterval) {
      clearInterval(this.updateInterval);
      this.updateInterval = null;
    }
    
    this.monitoredPatterns.clear();
    this.priceCache.clear();
    
    console.log('🛑 Pattern monitoring stopped');
  }

  static addPattern(pattern: HarmonicPattern) {
    this.addPatternToMonitoring(pattern);
  }

  static removePattern(patternId: string) {
    this.monitoredPatterns.delete(patternId);
  }

  static getPatternStatus(patternId: string): PatternStatus | null {
    return this.monitoredPatterns.get(patternId) || null;
  }

  static getAllPatternStatuses(): PatternStatus[] {
    return Array.from(this.monitoredPatterns.values());
  }

  private static addPatternToMonitoring(pattern: HarmonicPattern) {
    if (!pattern.pointX || !pattern.pointA || !pattern.pointB || !pattern.pointC) {
      return; // Pattern not ready for monitoring
    }

    const status: PatternStatus = {
      id: pattern.id,
      symbol: pattern.symbol,
      status: 'forming',
      completionDistance: 0,
      completionProbability: 0,
      lastUpdate: new Date(),
      fibonacciLevels: {
        pointD: 0,
        retracement: 0,
        extension: 0
      },
      alerts: {
        approaching: false,
        completing: false,
        completed: false,
        failed: false
      }
    };

    this.monitoredPatterns.set(pattern.id, status);
    console.log(`📊 Added pattern ${pattern.id} (${pattern.symbol}) to monitoring`);
  }

  private static setupPriceListeners() {
    // Listen for price updates from WebSocket
    binanceWebSocket.on('trade', (tradeData) => {
      const processedTrade = binanceWebSocket.constructor.processTradeData(tradeData);
      this.handlePriceUpdate(processedTrade.symbol, processedTrade.price);
    });

    binanceWebSocket.on('kline', (klineData) => {
      const processedKline = binanceWebSocket.constructor.processKlineData(klineData);
      if (processedKline.isClosed) {
        this.handlePriceUpdate(processedKline.symbol, processedKline.close);
      }
    });
  }

  private static handlePriceUpdate(symbol: string, price: number) {
    this.priceCache.set(symbol, price);
    
    // Update patterns for this symbol
    const patternsForSymbol = Array.from(this.monitoredPatterns.values())
      .filter(status => status.symbol === symbol);
    
    patternsForSymbol.forEach(status => {
      this.updatePatternStatus(status, price);
    });
  }

  private static startMonitoringLoop() {
    this.updateInterval = setInterval(async () => {
      if (!this.isRunning) return;
      
      try {
        await this.updateAllPatterns();
      } catch (error) {
        console.error('Error in pattern monitoring loop:', error);
      }
    }, 10000); // Update every 10 seconds
  }

  private static async updateAllPatterns() {
    const patterns = Array.from(this.monitoredPatterns.values());
    
    for (const status of patterns) {
      try {
        const currentPrice = this.priceCache.get(status.symbol);
        if (currentPrice) {
          await this.updatePatternStatus(status, currentPrice);
        }
      } catch (error) {
        console.error(`Error updating pattern ${status.id}:`, error);
      }
    }
  }

  private static async updatePatternStatus(status: PatternStatus, currentPrice: number) {
    try {
      // Get pattern data
      const pattern = await this.getPatternData(status.id);
      if (!pattern) {
        this.monitoredPatterns.delete(status.id);
        return;
      }

      // Calculate completion distance
      const completionDistance = this.calculateCompletionDistance(pattern, currentPrice);
      const completionProbability = this.calculateCompletionProbability(pattern, currentPrice);
      
      // Update Fibonacci levels
      const fibonacciLevels = this.calculateFibonacciLevels(pattern, currentPrice);
      
      // Determine new status
      const newStatus = this.determinePatternStatus(
        status.status,
        completionDistance,
        completionProbability,
        pattern
      );
      
      // Update status
      const oldStatus = status.status;
      status.status = newStatus;
      status.completionDistance = completionDistance;
      status.completionProbability = completionProbability;
      status.fibonacciLevels = fibonacciLevels;
      status.lastUpdate = new Date();
      
      // Check for alerts
      await this.checkForAlerts(status, oldStatus, currentPrice);
      
    } catch (error) {
      console.error(`Error updating pattern status for ${status.id}:`, error);
    }
  }

  private static async getPatternData(patternId: string): Promise<HarmonicPattern | null> {
    try {
      // This would typically fetch from storage
      // For now, return null to indicate pattern not found
      return null;
    } catch (error) {
      console.error(`Error fetching pattern data for ${patternId}:`, error);
      return null;
    }
  }

  private static calculateCompletionDistance(pattern: HarmonicPattern, currentPrice: number): number {
    if (!pattern.pointC || !pattern.pointD) return 0;
    
    const pointC = pattern.pointC as any;
    const pointD = pattern.pointD as any;
    
    // Calculate distance to Point D completion
    const distance = Math.abs(currentPrice - pointD.price) / pointD.price;
    return Math.min(100, distance * 100);
  }

  private static calculateCompletionProbability(pattern: HarmonicPattern, currentPrice: number): number {
    if (!pattern.pointC || !pattern.pointD) return 0;
    
    const pointC = pattern.pointC as any;
    const pointD = pattern.pointD as any;
    
    // Calculate probability based on price proximity and pattern structure
    const distance = Math.abs(currentPrice - pointD.price) / pointD.price;
    const probability = Math.max(0, 100 - (distance * 200));
    
    // Adjust based on pattern quality
    const qualityMultiplier = pattern.score / 100;
    return Math.min(100, probability * qualityMultiplier);
  }

  private static calculateFibonacciLevels(pattern: HarmonicPattern, currentPrice: number): {
    pointD: number;
    retracement: number;
    extension: number;
  } {
    if (!pattern.pointX || !pattern.pointA || !pattern.pointB || !pattern.pointC) {
      return { pointD: 0, retracement: 0, extension: 0 };
    }
    
    const pointX = pattern.pointX as any;
    const pointA = pattern.pointA as any;
    const pointB = pattern.pointB as any;
    const pointC = pattern.pointC as any;
    
    // Calculate Fibonacci retracement from X to A
    const xaRange = Math.abs(pointA.price - pointX.price);
    const retracement = pointX.price + (xaRange * 0.618); // 61.8% retracement
    
    // Calculate Fibonacci extension from A to D
    const adRange = Math.abs(pointD.price - pointA.price);
    const extension = pointA.price + (adRange * 1.618); // 161.8% extension
    
    return {
      pointD: pointD.price,
      retracement,
      extension
    };
  }

  private static determinePatternStatus(
    currentStatus: string,
    completionDistance: number,
    completionProbability: number,
    pattern: HarmonicPattern
  ): 'forming' | 'approaching' | 'completing' | 'complete' | 'failed' {
    
    // Check for pattern failure
    if (this.isPatternFailed(pattern)) {
      return 'failed';
    }
    
    // Check for completion
    if (completionDistance < 0.5 && completionProbability > 80) {
      return 'complete';
    }
    
    // Check for completing status
    if (completionDistance < 2 && completionProbability > 60) {
      return 'completing';
    }
    
    // Check for approaching status
    if (completionDistance < 5 && completionProbability > 40) {
      return 'approaching';
    }
    
    return 'forming';
  }

  private static isPatternFailed(pattern: HarmonicPattern): boolean {
    // Check if pattern structure is broken
    if (!pattern.pointX || !pattern.pointA || !pattern.pointB || !pattern.pointC) {
      return true;
    }
    
    // Add more sophisticated failure detection logic here
    // For now, return false
    return false;
  }

  private static async checkForAlerts(
    status: PatternStatus,
    oldStatus: string,
    currentPrice: number
  ) {
    if (!this.alertCallback) return;
    
    const alerts: PatternAlert[] = [];
    
    // Status change alerts
    if (oldStatus !== status.status) {
      const alert: PatternAlert = {
        patternId: status.id,
        symbol: status.symbol,
        type: status.status as any,
        message: this.generateAlertMessage(status, currentPrice),
        timestamp: new Date(),
        data: {
          oldStatus,
          newStatus: status.status,
          completionDistance: status.completionDistance,
          completionProbability: status.completionProbability
        }
      };
      alerts.push(alert);
    }
    
    // Specific condition alerts
    if (status.status === 'approaching' && !status.alerts.approaching) {
      status.alerts.approaching = true;
      alerts.push(this.createAlert(status, 'approaching', currentPrice));
    }
    
    if (status.status === 'completing' && !status.alerts.completing) {
      status.alerts.completing = true;
      alerts.push(this.createAlert(status, 'completing', currentPrice));
    }
    
    if (status.status === 'complete' && !status.alerts.completed) {
      status.alerts.completed = true;
      alerts.push(this.createAlert(status, 'completed', currentPrice));
    }
    
    if (status.status === 'failed' && !status.alerts.failed) {
      status.alerts.failed = true;
      alerts.push(this.createAlert(status, 'failed', currentPrice));
    }
    
    // Send alerts
    for (const alert of alerts) {
      this.alertCallback(alert);
    }
  }

  private static createAlert(status: PatternStatus, type: string, currentPrice: number): PatternAlert {
    return {
      patternId: status.id,
      symbol: status.symbol,
      type: type as any,
      message: this.generateAlertMessage(status, currentPrice),
      timestamp: new Date(),
      data: {
        completionDistance: status.completionDistance,
        completionProbability: status.completionProbability,
        currentPrice
      }
    };
  }

  private static generateAlertMessage(status: PatternStatus, currentPrice: number): string {
    switch (status.status) {
      case 'approaching':
        return `🟡 Pattern ${status.symbol} approaching completion (${status.completionDistance.toFixed(1)}% away)`;
      case 'completing':
        return `🟠 Pattern ${status.symbol} completing (${status.completionDistance.toFixed(1)}% away)`;
      case 'complete':
        return `🟢 Pattern ${status.symbol} completed at ${currentPrice.toFixed(4)}`;
      case 'failed':
        return `🔴 Pattern ${status.symbol} failed - structure broken`;
      default:
        return `Pattern ${status.symbol} status: ${status.status}`;
    }
  }

  // Public methods for external access
  static getMonitoringStatus(): {
    isRunning: boolean;
    patternCount: number;
    patterns: PatternStatus[];
  } {
    return {
      isRunning: this.isRunning,
      patternCount: this.monitoredPatterns.size,
      patterns: Array.from(this.monitoredPatterns.values())
    };
  }

  static getPatternsBySymbol(symbol: string): PatternStatus[] {
    return Array.from(this.monitoredPatterns.values())
      .filter(status => status.symbol === symbol);
  }

  static getPatternsByStatus(status: string): PatternStatus[] {
    return Array.from(this.monitoredPatterns.values())
      .filter(patternStatus => patternStatus.status === status);
  }

  // Integration with signal generation
  static async generateSignalOnCompletion(patternId: string): Promise<any> {
    try {
      const status = this.monitoredPatterns.get(patternId);
      if (!status || status.status !== 'complete') {
        return null;
      }
      
      const currentPrice = this.priceCache.get(status.symbol);
      if (!currentPrice) {
        return null;
      }
      
      // Get pattern data and generate signal
      const pattern = await this.getPatternData(patternId);
      if (!pattern) {
        return null;
      }
      
      return await SignalGenerator.generateTradingSignal(pattern, currentPrice);
    } catch (error) {
      console.error(`Error generating signal for completed pattern ${patternId}:`, error);
      return null;
    }
  }

  // Pattern failure detection methods
  private static checkPatternFailure(status: PatternStatus, currentPrice: number): {
    hasFailed: boolean;
    reasons: string[];
  } {
    const reasons: string[] = [];
    let hasFailed = false;

    // Check age-based failure
    const patternAge = Date.now() - status.lastUpdate.getTime();
    if (patternAge > status.maxAge) {
      reasons.push(`Pattern expired after ${Math.round(patternAge / (60 * 60 * 1000))} hours`);
      hasFailed = true;
    }

    // Check stop loss breach
    if (status.stopLossBreached) {
      reasons.push('Stop loss level breached');
      hasFailed = true;
    }

    // Check structure invalidation
    if (status.structureInvalidated) {
      reasons.push('Pattern structure invalidated');
      hasFailed = true;
    }

    // Check price deviation beyond threshold
    const priceDeviation = this.calculatePriceDeviation(status, currentPrice);
    if (priceDeviation > status.invalidationThreshold) {
      reasons.push(`Price deviated ${(priceDeviation * 100).toFixed(1)}% beyond threshold`);
      hasFailed = true;
    }

    return { hasFailed, reasons };
  }

  private static calculatePriceDeviation(status: PatternStatus, currentPrice: number): number {
    // This would need the original pattern data to calculate deviation
    // For now, return 0 as placeholder
    return 0;
  }

  private static emitFailureAlert(status: PatternStatus, reasons: string[]) {
    if (this.alertCallback) {
      const alert: PatternAlert = {
        patternId: status.id,
        symbol: status.symbol,
        type: 'failed',
        message: `Pattern failed: ${reasons.join(', ')}`,
        timestamp: new Date(),
        data: {
          reasons,
          failureTime: Date.now(),
          lastPrice: this.priceCache.get(status.symbol)
        }
      };

      this.alertCallback(alert);
      console.log(`❌ Pattern ${status.id} failed: ${reasons.join(', ')}`);
    }
  }

  // Initialize pattern with failure detection properties
  static initializePatternWithFailureDetection(pattern: HarmonicPattern): PatternStatus {
    return {
      id: pattern.id,
      symbol: pattern.symbol,
      status: 'forming',
      completionDistance: 100,
      completionProbability: 0,
      lastUpdate: new Date(),
      fibonacciLevels: {
        pointD: pattern.predictedPointD?.price || 0,
        retracement: 0,
        extension: 0
      },
      alerts: {
        approaching: false,
        completing: false,
        completed: false,
        failed: false
      },
      failureReasons: [],
      maxAge: 24 * 60 * 60 * 1000, // 24 hours
      invalidationThreshold: 0.1, // 10% deviation
      stopLossBreached: false,
      structureInvalidated: false
    };
  }
}
