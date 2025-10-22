import { 
  type User, 
  type InsertUser, 
  type HarmonicPattern, 
  type InsertHarmonicPattern,
  type TradingSignal,
  type InsertTradingSignal,
  type MarketCondition,
  type InsertMarketCondition,
  type HalalScreening,
  type InsertHalalScreening,
  type ActiveTrade,
  type InsertActiveTrade
} from "@shared/schema";
import { randomUUID } from "crypto";

export interface IStorage {
  getUser(id: string): Promise<User | undefined>;
  getUserByUsername(username: string): Promise<User | undefined>;
  createUser(user: InsertUser): Promise<User>;
  
  // Harmonic Patterns
  getHarmonicPatterns(symbol?: string, status?: string): Promise<HarmonicPattern[]>;
  getHarmonicPatternById(id: string): Promise<HarmonicPattern | undefined>;
  createHarmonicPattern(pattern: InsertHarmonicPattern): Promise<HarmonicPattern>;
  updateHarmonicPattern(id: string, updates: Partial<HarmonicPattern>): Promise<HarmonicPattern | undefined>;
  
  // Trading Signals
  getTradingSignals(status?: string): Promise<TradingSignal[]>;
  createTradingSignal(signal: InsertTradingSignal): Promise<TradingSignal>;
  updateTradingSignal(id: string, updates: Partial<TradingSignal>): Promise<TradingSignal | undefined>;
  deleteTradingSignal(id: string): Promise<boolean>;
  
  // Market Conditions
  getMarketCondition(symbol: string): Promise<MarketCondition | undefined>;
  createOrUpdateMarketCondition(condition: InsertMarketCondition): Promise<MarketCondition>;
  
  // Halal Screening
  getHalalScreening(): Promise<HalalScreening[]>;
  createOrUpdateHalalScreening(screening: InsertHalalScreening): Promise<HalalScreening>;
  
  // Active Trades
  getActiveTrades(): Promise<ActiveTrade[]>;
  getTradeHistory(limit: number, offset: number): Promise<ActiveTrade[]>;
  createActiveTrade(trade: InsertActiveTrade): Promise<ActiveTrade>;
  updateActiveTrade(id: string, updates: Partial<ActiveTrade>): Promise<ActiveTrade | undefined>;
  
  // Settings
  getSettings(): Promise<any>;
  updateSettings(settings: any): Promise<any>;
  
  // Notifications
  getNotifications(): Promise<any[]>;
  createNotification(notification: any): Promise<any>;
  updateNotification(id: string, updates: any): Promise<any | undefined>;
  deleteNotification(id: string): Promise<boolean>;
}

export class MemStorage implements IStorage {
  private users: Map<string, User>;
  private harmonicPatterns: Map<string, HarmonicPattern>;
  private tradingSignals: Map<string, TradingSignal>;
  private marketConditions: Map<string, MarketCondition>;
  private halalScreenings: Map<string, HalalScreening>;
  private activeTrades: Map<string, ActiveTrade>;
  private settings: Map<string, any>;
  private notifications: Map<string, any>;

  constructor() {
    this.users = new Map();
    this.harmonicPatterns = new Map();
    this.tradingSignals = new Map();
    this.marketConditions = new Map();
    this.halalScreenings = new Map();
    this.activeTrades = new Map();
    this.settings = new Map();
    this.notifications = new Map();
  }

  async getUser(id: string): Promise<User | undefined> {
    return this.users.get(id);
  }

  async getUserByUsername(username: string): Promise<User | undefined> {
    return Array.from(this.users.values()).find(
      (user) => user.username === username,
    );
  }

  async createUser(insertUser: InsertUser): Promise<User> {
    const id = randomUUID();
    const user: User = { ...insertUser, id };
    this.users.set(id, user);
    return user;
  }

  async getHarmonicPatterns(symbol?: string, status?: string): Promise<HarmonicPattern[]> {
    let patterns = Array.from(this.harmonicPatterns.values());
    
    if (symbol) {
      patterns = patterns.filter(p => p.symbol === symbol);
    }
    
    if (status) {
      patterns = patterns.filter(p => p.status === status);
    }
    
    return patterns.sort((a, b) => 
      new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime()
    );
  }

  async createHarmonicPattern(insertPattern: InsertHarmonicPattern): Promise<HarmonicPattern> {
    const id = randomUUID();
    const pattern: HarmonicPattern = {
      ...insertPattern,
      id,
      createdAt: new Date(),
      completedAt: null,
    };
    this.harmonicPatterns.set(id, pattern);
    console.log(`💾 Stored harmonic pattern: ${pattern.symbol} ${pattern.patternType} (score: ${pattern.score})`);
    return pattern;
  }

  async updateHarmonicPattern(id: string, updates: Partial<HarmonicPattern>): Promise<HarmonicPattern | undefined> {
    const existing = this.harmonicPatterns.get(id);
    if (!existing) return undefined;
    
    const updated = { ...existing, ...updates };
    this.harmonicPatterns.set(id, updated);
    return updated;
  }

  async getTradingSignals(status?: string): Promise<TradingSignal[]> {
    let signals = Array.from(this.tradingSignals.values());
    
    if (status) {
      signals = signals.filter(s => s.status === status);
    }
    
    return signals.sort((a, b) => 
      new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime()
    );
  }

  async createTradingSignal(insertSignal: InsertTradingSignal): Promise<TradingSignal> {
    const id = randomUUID();
    const signal: TradingSignal = {
      ...insertSignal,
      id,
      createdAt: new Date(),
    };
    this.tradingSignals.set(id, signal);
    console.log(`📊 Stored trading signal: ${signal.symbol} ${signal.signalType} (confidence: ${Math.round(signal.confidence * 100)}%)`);
    return signal;
  }

  async updateTradingSignal(id: string, updates: Partial<TradingSignal>): Promise<TradingSignal | undefined> {
    const existing = this.tradingSignals.get(id);
    if (!existing) return undefined;
    
    const updated = { ...existing, ...updates };
    this.tradingSignals.set(id, updated);
    return updated;
  }

  async getMarketCondition(symbol: string): Promise<MarketCondition | undefined> {
    return this.marketConditions.get(symbol);
  }

  async createOrUpdateMarketCondition(insertCondition: InsertMarketCondition): Promise<MarketCondition> {
    const existing = this.marketConditions.get(insertCondition.symbol);
    const id = existing?.id || randomUUID();
    
    const condition: MarketCondition = {
      ...insertCondition,
      id,
      lastAnalysis: new Date(),
    };
    
    this.marketConditions.set(insertCondition.symbol, condition);
    return condition;
  }

  async getHalalScreening(): Promise<HalalScreening[]> {
    return Array.from(this.halalScreenings.values())
      .sort((a, b) => a.symbol.localeCompare(b.symbol));
  }

  async createOrUpdateHalalScreening(insertScreening: InsertHalalScreening): Promise<HalalScreening> {
    const existing = this.halalScreenings.get(insertScreening.symbol);
    const id = existing?.id || randomUUID();
    
    const screening: HalalScreening = {
      ...insertScreening,
      id,
      lastUpdated: new Date(),
    };
    
    this.halalScreenings.set(insertScreening.symbol, screening);
    return screening;
  }

  async getActiveTrades(): Promise<ActiveTrade[]> {
    return Array.from(this.activeTrades.values())
      .filter(t => t.status === 'open')
      .sort((a, b) => new Date(b.openedAt).getTime() - new Date(a.openedAt).getTime());
  }

  async createActiveTrade(insertTrade: InsertActiveTrade): Promise<ActiveTrade> {
    const id = randomUUID();
    const trade: ActiveTrade = {
      ...insertTrade,
      id,
      openedAt: new Date(),
      closedAt: null,
    };
    this.activeTrades.set(id, trade);
    return trade;
  }

  async updateActiveTrade(id: string, updates: Partial<ActiveTrade>): Promise<ActiveTrade | undefined> {
    const existing = this.activeTrades.get(id);
    if (!existing) return undefined;
    
    const updated = { ...existing, ...updates };
    if (updates.status === 'closed' && !updated.closedAt) {
      updated.closedAt = new Date();
    }
    
    this.activeTrades.set(id, updated);
    return updated;
  }

  async getHarmonicPatternById(id: string): Promise<HarmonicPattern | undefined> {
    return this.harmonicPatterns.get(id);
  }

  async deleteTradingSignal(id: string): Promise<boolean> {
    return this.tradingSignals.delete(id);
  }

  async getTradeHistory(limit: number, offset: number): Promise<ActiveTrade[]> {
    const allTrades = Array.from(this.activeTrades.values())
      .filter(t => t.status === 'closed')
      .sort((a, b) => new Date(b.closedAt!).getTime() - new Date(a.closedAt!).getTime());
    
    return allTrades.slice(offset, offset + limit);
  }

  async getSettings(): Promise<any> {
    const defaultSettings = {
      apiKeys: {
        binance: '',
        telegram: '',
        webhook: ''
      },
      trading: {
        defaultRiskPercentage: 2,
        maxPositionSize: 1000,
        autoExecute: false,
        notificationEnabled: true
      },
      notifications: {
        email: '',
        telegram: '',
        webhook: ''
      },
      theme: 'dark',
      language: 'en'
    };

    // Return default settings if none exist
    if (this.settings.size === 0) {
      return defaultSettings;
    }

    return Object.fromEntries(this.settings);
  }

  async updateSettings(settings: any): Promise<any> {
    Object.entries(settings).forEach(([key, value]) => {
      this.settings.set(key, value);
    });
    return settings;
  }

  // Notification methods
  async getNotifications(): Promise<any[]> {
    return Array.from(this.notifications.values());
  }

  async createNotification(notification: any): Promise<any> {
    const id = randomUUID();
    const newNotification = {
      ...notification,
      id,
      createdAt: new Date(),
      read: false
    };
    this.notifications.set(id, newNotification);
    return newNotification;
  }

  async updateNotification(id: string, updates: any): Promise<any | undefined> {
    const notification = this.notifications.get(id);
    if (!notification) return undefined;
    
    const updatedNotification = { ...notification, ...updates };
    this.notifications.set(id, updatedNotification);
    return updatedNotification;
  }

  async deleteNotification(id: string): Promise<boolean> {
    return this.notifications.delete(id);
  }
}

export const storage = new MemStorage();
