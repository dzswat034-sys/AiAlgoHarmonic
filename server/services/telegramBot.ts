export class TelegramBotService {
  private static botToken: string | null = null;
  private static chatId: string | null = null;
  private static isEnabled = false;

  static initialize(token: string, chatId: string) {
    this.botToken = token;
    this.chatId = chatId;
    this.isEnabled = !!token && !!chatId;
    
    if (this.isEnabled) {
      console.log('Telegram bot initialized successfully');
    }
  }

  static async sendSignalAlert(signal: any) {
    if (!this.isEnabled || !this.botToken || !this.chatId) {
      console.log('Telegram bot not configured');
      return;
    }

    try {
      const message = this.formatSignalMessage(signal);
      await this.sendMessage(message);
    } catch (error) {
      console.error('Error sending signal alert:', error);
    }
  }

  static async sendTradeAlert(trade: any, type: 'opened' | 'closed' | 'updated') {
    if (!this.isEnabled || !this.botToken || !this.chatId) {
      console.log('Telegram bot not configured');
      return;
    }

    try {
      const message = this.formatTradeMessage(trade, type);
      await this.sendMessage(message);
    } catch (error) {
      console.error('Error sending trade alert:', error);
    }
  }

  static async sendPatternAlert(pattern: any, type: 'detected' | 'completed' | 'expired') {
    if (!this.isEnabled || !this.botToken || !this.chatId) {
      console.log('Telegram bot not configured');
      return;
    }

    try {
      const message = this.formatPatternMessage(pattern, type);
      await this.sendMessage(message);
    } catch (error) {
      console.error('Error sending pattern alert:', error);
    }
  }

  static async sendPriceAlert(symbol: string, price: number, change24h: number) {
    if (!this.isEnabled || !this.botToken || !this.chatId) {
      console.log('Telegram bot not configured');
      return;
    }

    try {
      const message = this.formatPriceMessage(symbol, price, change24h);
      await this.sendMessage(message);
    } catch (error) {
      console.error('Error sending price alert:', error);
    }
  }

  static async sendCustomMessage(message: string) {
    if (!this.isEnabled || !this.botToken || !this.chatId) {
      console.log('Telegram bot not configured');
      return;
    }

    try {
      await this.sendMessage(message);
    } catch (error) {
      console.error('Error sending custom message:', error);
    }
  }

  private static async sendMessage(message: string) {
    if (!this.botToken || !this.chatId) return;

    const url = `https://api.telegram.org/bot${this.botToken}/sendMessage`;
    
    const response = await fetch(url, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        chat_id: this.chatId,
        text: message,
        parse_mode: 'HTML',
        disable_web_page_preview: true
      })
    });

    if (!response.ok) {
      throw new Error(`Telegram API error: ${response.statusText}`);
    }
  }

  private static formatSignalMessage(signal: any): string {
    const emoji = signal.signalType === 'buy' ? '🟢' : signal.signalType === 'sell' ? '🔴' : '⚠️';
    const type = signal.signalType === 'buy' ? 'BUY' : signal.signalType === 'sell' ? 'SELL' : 'ALERT';
    
    let message = `${emoji} <b>${type} SIGNAL</b> ${emoji}\n\n`;
    message += `📊 <b>Symbol:</b> ${signal.symbol}\n`;
    message += `💰 <b>Entry:</b> ${signal.entry.toFixed(4)}\n`;
    
    if (signal.signalType !== 'reversal_alert') {
      message += `🛑 <b>Stop Loss:</b> ${signal.stopLoss.toFixed(4)}\n`;
      message += `🎯 <b>Take Profit 1:</b> ${signal.takeProfit1.toFixed(4)}\n`;
      
      if (signal.takeProfit2) {
        message += `🎯 <b>Take Profit 2:</b> ${signal.takeProfit2.toFixed(4)}\n`;
      }
      
      const riskReward = Math.abs(signal.takeProfit1 - signal.entry) / Math.abs(signal.entry - signal.stopLoss);
      message += `⚖️ <b>Risk/Reward:</b> 1:${riskReward.toFixed(2)}\n`;
    }
    
    message += `🎯 <b>Confidence:</b> ${Math.round(signal.confidence * 100)}%\n`;
    message += `⏰ <b>Generated:</b> ${new Date(signal.createdAt).toLocaleString()}\n\n`;
    message += `🤖 <i>HarmoniX AI Trading System</i>`;
    
    return message;
  }

  private static formatTradeMessage(trade: any, type: string): string {
    const emoji = type === 'opened' ? '🚀' : type === 'closed' ? '🏁' : '📊';
    const action = type === 'opened' ? 'OPENED' : type === 'closed' ? 'CLOSED' : 'UPDATED';
    
    let message = `${emoji} <b>TRADE ${action}</b> ${emoji}\n\n`;
    message += `📊 <b>Symbol:</b> ${trade.symbol}\n`;
    message += `📈 <b>Direction:</b> ${trade.direction.toUpperCase()}\n`;
    message += `💰 <b>Entry Price:</b> ${trade.entryPrice.toFixed(4)}\n`;
    message += `💵 <b>Current Price:</b> ${trade.currentPrice.toFixed(4)}\n`;
    message += `📏 <b>Size:</b> ${trade.size.toFixed(4)}\n`;
    
    if (type === 'closed') {
      const direction = trade.direction === 'long' ? 1 : -1;
      const priceDiff = trade.currentPrice - trade.entryPrice;
      const pnl = direction * priceDiff * trade.size;
      const pnlPercentage = (priceDiff / trade.entryPrice) * 100 * direction;
      
      message += `💸 <b>P&L:</b> ${pnl >= 0 ? '+' : ''}$${pnl.toFixed(2)}\n`;
      message += `📊 <b>P&L %:</b> ${pnlPercentage >= 0 ? '+' : ''}${pnlPercentage.toFixed(2)}%\n`;
    }
    
    message += `⏰ <b>Time:</b> ${new Date().toLocaleString()}\n\n`;
    message += `🤖 <i>HarmoniX AI Trading System</i>`;
    
    return message;
  }

  private static formatPatternMessage(pattern: any, type: string): string {
    const emoji = type === 'detected' ? '🔍' : type === 'completed' ? '✅' : '❌';
    const action = type === 'detected' ? 'DETECTED' : type === 'completed' ? 'COMPLETED' : 'EXPIRED';
    
    let message = `${emoji} <b>PATTERN ${action}</b> ${emoji}\n\n`;
    message += `📊 <b>Symbol:</b> ${pattern.symbol}\n`;
    message += `🔺 <b>Pattern:</b> ${pattern.patternType.toUpperCase()}\n`;
    message += `📈 <b>Direction:</b> ${pattern.direction.toUpperCase()}\n`;
    message += `🎯 <b>Score:</b> ${Math.round(pattern.score)}%\n`;
    
    if (type === 'completed' && pattern.entry) {
      message += `💰 <b>Entry:</b> ${pattern.entry.toFixed(4)}\n`;
      if (pattern.takeProfit1) {
        message += `🎯 <b>TP1:</b> ${pattern.takeProfit1.toFixed(4)}\n`;
      }
      if (pattern.stopLoss) {
        message += `🛑 <b>SL:</b> ${pattern.stopLoss.toFixed(4)}\n`;
      }
    }
    
    if (type === 'detected' && pattern.completionProbability) {
      message += `🎲 <b>Completion Prob:</b> ${Math.round(pattern.completionProbability * 100)}%\n`;
    }
    
    message += `⏰ <b>Time:</b> ${new Date().toLocaleString()}\n\n`;
    message += `🤖 <i>HarmoniX AI Trading System</i>`;
    
    return message;
  }

  private static formatPriceMessage(symbol: string, price: number, change24h: number): string {
    const emoji = change24h >= 0 ? '📈' : '📉';
    const changeEmoji = change24h >= 0 ? '🟢' : '🔴';
    
    let message = `${emoji} <b>PRICE ALERT</b> ${emoji}\n\n`;
    message += `📊 <b>Symbol:</b> ${symbol}\n`;
    message += `💰 <b>Price:</b> $${price.toFixed(2)}\n`;
    message += `${changeEmoji} <b>24h Change:</b> ${change24h >= 0 ? '+' : ''}${change24h.toFixed(2)}%\n`;
    message += `⏰ <b>Time:</b> ${new Date().toLocaleString()}\n\n`;
    message += `🤖 <i>HarmoniX AI Trading System</i>`;
    
    return message;
  }

  static getStatus() {
    return {
      enabled: this.isEnabled,
      configured: !!(this.botToken && this.chatId)
    };
  }
}
