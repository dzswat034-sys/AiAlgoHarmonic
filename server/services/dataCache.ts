interface CacheEntry<T> {
  data: T;
  timestamp: number;
  ttl: number; // Time to live in milliseconds
}

export class DataCache {
  private static cache = new Map<string, CacheEntry<any>>();
  private static readonly DEFAULT_TTL = {
    CANDLESTICK: 60 * 60 * 1000, // 1 hour
    PATTERN_SCAN: 5 * 60 * 1000, // 5 minutes
    TICKER: 10 * 1000, // 10 seconds
    MARKET_CONDITION: 30 * 1000, // 30 seconds
    HALAL_SCREENING: 24 * 60 * 60 * 1000, // 24 hours
  };

  static set<T>(key: string, data: T, ttl?: number): void {
    const entry: CacheEntry<T> = {
      data,
      timestamp: Date.now(),
      ttl: ttl || this.DEFAULT_TTL.TICKER
    };
    
    this.cache.set(key, entry);
  }

  static get<T>(key: string): T | null {
    const entry = this.cache.get(key);
    
    if (!entry) {
      return null;
    }
    
    // Check if entry has expired
    if (Date.now() - entry.timestamp > entry.ttl) {
      this.cache.delete(key);
      return null;
    }
    
    return entry.data as T;
  }

  static has(key: string): boolean {
    const entry = this.cache.get(key);
    
    if (!entry) {
      return false;
    }
    
    // Check if entry has expired
    if (Date.now() - entry.timestamp > entry.ttl) {
      this.cache.delete(key);
      return false;
    }
    
    return true;
  }

  static delete(key: string): boolean {
    return this.cache.delete(key);
  }

  static clear(): void {
    this.cache.clear();
  }

  static size(): number {
    return this.cache.size;
  }

  // Cache key generators
  static getCandlestickKey(symbol: string, interval: string, limit: number): string {
    return `candlestick_${symbol}_${interval}_${limit}`;
  }

  static getTickerKey(symbol: string): string {
    return `ticker_${symbol}`;
  }

  static getPatternScanKey(symbol: string, timeframe: string): string {
    return `pattern_scan_${symbol}_${timeframe}`;
  }

  static getMarketConditionKey(symbol: string): string {
    return `market_condition_${symbol}`;
  }

  static getHalalScreeningKey(): string {
    return 'halal_screening_all';
  }

  // Cache statistics
  static getStats(): {
    size: number;
    entries: Array<{
      key: string;
      age: number;
      ttl: number;
      expired: boolean;
    }>;
  } {
    const now = Date.now();
    const entries = Array.from(this.cache.entries()).map(([key, entry]) => ({
      key,
      age: now - entry.timestamp,
      ttl: entry.ttl,
      expired: now - entry.timestamp > entry.ttl
    }));

    return {
      size: this.cache.size,
      entries
    };
  }

  // Cleanup expired entries
  static cleanup(): number {
    const now = Date.now();
    let cleaned = 0;
    
    for (const [key, entry] of this.cache.entries()) {
      if (now - entry.timestamp > entry.ttl) {
        this.cache.delete(key);
        cleaned++;
      }
    }
    
    return cleaned;
  }

  // Auto-cleanup every 5 minutes
  static startAutoCleanup(): void {
    setInterval(() => {
      const cleaned = this.cleanup();
      if (cleaned > 0) {
        console.log(`🧹 Cache cleanup: removed ${cleaned} expired entries`);
      }
    }, 5 * 60 * 1000); // 5 minutes
  }
}
