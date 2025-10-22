import React, { useState, useEffect } from 'react';
import { Card, CardHeader, CardTitle, CardContent } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Input } from '@/components/ui/input';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { useQuery } from '@tanstack/react-query';
import { useWebSocket } from '@/hooks/useWebSocket';

interface WatchlistSymbol {
  symbol: string;
  name: string;
  price: number;
  change24h: number;
  changePercent24h: number;
  volume24h: number;
  marketCap?: number;
  addedAt: Date;
  alerts: {
    priceAbove?: number;
    priceBelow?: number;
    changePercent?: number;
  };
}

interface WatchlistAlert {
  id: string;
  symbol: string;
  type: 'price_above' | 'price_below' | 'change_percent';
  value: number;
  triggered: boolean;
  triggeredAt?: Date;
}

export default function Watchlist() {
  const [watchlist, setWatchlist] = useState<WatchlistSymbol[]>([]);
  const [searchSymbol, setSearchSymbol] = useState('');
  const [selectedSymbol, setSelectedSymbol] = useState<string | null>(null);
  const [showAddForm, setShowAddForm] = useState(false);
  const [newSymbol, setNewSymbol] = useState('');
  const [alerts, setAlerts] = useState<WatchlistAlert[]>([]);

  const { lastMessage } = useWebSocket();

  // Fetch available symbols
  const { data: availableSymbols } = useQuery({
    queryKey: ['/api/market/symbols'],
    queryFn: async () => {
      const response = await fetch('/api/market/symbols');
      return response.json();
    }
  });

  // Fetch watchlist data
  const { data: watchlistData, refetch: refetchWatchlist } = useQuery({
    queryKey: ['/api/watchlist'],
    queryFn: async () => {
      const response = await fetch('/api/watchlist');
      return response.json();
    }
  });

  // Handle WebSocket price updates
  useEffect(() => {
    if (lastMessage) {
      const message = lastMessage; // lastMessage is already parsed from useWebSocket hook
      if (message.type === 'price_updates' && message.data?.updates) {
        const updates = message.data.updates;
        
        setWatchlist(prev => prev.map(symbol => {
          const update = updates.find((u: any) => u.symbol === symbol.symbol);
          if (update) {
            return {
              ...symbol,
              price: update.price,
              change24h: update.change24h,
              changePercent24h: update.changePercent24h,
              volume24h: update.volume
            };
          }
          return symbol;
        }));

        // Check for alerts
        checkAlerts(updates);
      }
    }
  }, [lastMessage]);

  const checkAlerts = (updates: any[]) => {
    updates.forEach(update => {
      const watchlistItem = watchlist.find(item => item.symbol === update.symbol);
      if (!watchlistItem) return;

      // Check price above alert
      if (watchlistItem.alerts.priceAbove && update.price >= watchlistItem.alerts.priceAbove) {
        triggerAlert(update.symbol, 'price_above', update.price);
      }

      // Check price below alert
      if (watchlistItem.alerts.priceBelow && update.price <= watchlistItem.alerts.priceBelow) {
        triggerAlert(update.symbol, 'price_below', update.price);
      }

      // Check change percent alert
      if (watchlistItem.alerts.changePercent && Math.abs(update.changePercent24h) >= watchlistItem.alerts.changePercent) {
        triggerAlert(update.symbol, 'change_percent', update.changePercent24h);
      }
    });
  };

  const triggerAlert = (symbol: string, type: string, value: number) => {
    const alert: WatchlistAlert = {
      id: `alert_${Date.now()}`,
      symbol,
      type: type as any,
      value,
      triggered: true,
      triggeredAt: new Date()
    };

    setAlerts(prev => [alert, ...prev]);
    
    // Show browser notification
    if ('Notification' in window && Notification.permission === 'granted') {
      new Notification(`Alert: ${symbol}`, {
        body: `${symbol} ${type} ${value}`,
        icon: '/favicon.ico'
      });
    }
  };

  const addToWatchlist = async (symbol: string) => {
    try {
      const response = await fetch('/api/watchlist', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ symbol })
      });

      if (response.ok) {
        setNewSymbol('');
        setShowAddForm(false);
        refetchWatchlist();
      }
    } catch (error) {
      console.error('Error adding to watchlist:', error);
    }
  };

  const removeFromWatchlist = async (symbol: string) => {
    try {
      const response = await fetch(`/api/watchlist/${symbol}`, {
        method: 'DELETE'
      });

      if (response.ok) {
        refetchWatchlist();
      }
    } catch (error) {
      console.error('Error removing from watchlist:', error);
    }
  };

  const setPriceAlert = (symbol: string, type: 'above' | 'below', value: number) => {
    setWatchlist(prev => prev.map(item => 
      item.symbol === symbol 
        ? {
            ...item,
            alerts: {
              ...item.alerts,
              [type === 'above' ? 'priceAbove' : 'priceBelow']: value
            }
          }
        : item
    ));
  };

  const formatCurrency = (amount: number) => {
    return new Intl.NumberFormat('en-US', {
      style: 'currency',
      currency: 'USD',
      minimumFractionDigits: 2,
      maximumFractionDigits: 2
    }).format(amount);
  };

  const formatVolume = (volume: number) => {
    if (volume >= 1e9) return `${(volume / 1e9).toFixed(1)}B`;
    if (volume >= 1e6) return `${(volume / 1e6).toFixed(1)}M`;
    if (volume >= 1e3) return `${(volume / 1e3).toFixed(1)}K`;
    return volume.toFixed(0);
  };

  const filteredWatchlist = watchlist.filter(symbol => {
    // Filter by selected symbol first
    if (selectedSymbol && selectedSymbol !== 'all') {
      return symbol.symbol === selectedSymbol;
    }
    // Then filter by search term
    return symbol.symbol.toLowerCase().includes(searchSymbol.toLowerCase()) ||
           symbol.name.toLowerCase().includes(searchSymbol.toLowerCase());
  });

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <h2 className="text-2xl font-bold">Symbol Watchlist</h2>
        <Button onClick={() => setShowAddForm(true)}>
          <i className="fas fa-plus mr-2"></i>
          Add Symbol
        </Button>
      </div>

      {/* Search and Filter */}
      <div className="flex space-x-4">
        <Input
          placeholder="Search symbols..."
          value={searchSymbol}
          onChange={(e) => setSearchSymbol(e.target.value)}
          className="flex-1"
        />
        <Select value={selectedSymbol || ''} onValueChange={setSelectedSymbol}>
          <SelectTrigger className="w-48">
            <SelectValue placeholder="Filter by symbol" />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="all">All Symbols</SelectItem>
            {watchlist.map(symbol => (
              <SelectItem key={symbol.symbol} value={symbol.symbol}>
                {symbol.symbol}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      </div>

      {/* Add Symbol Form */}
      {showAddForm && (
        <Card>
          <CardHeader>
            <CardTitle>Add Symbol to Watchlist</CardTitle>
          </CardHeader>
          <CardContent className="space-y-4">
            <div className="flex space-x-2">
              <Input
                placeholder="Enter symbol (e.g., BTCUSDT)"
                value={newSymbol}
                onChange={(e) => setNewSymbol(e.target.value.toUpperCase())}
                className="flex-1"
              />
              <Button onClick={() => addToWatchlist(newSymbol)}>
                Add
              </Button>
              <Button variant="outline" onClick={() => setShowAddForm(false)}>
                Cancel
              </Button>
            </div>
            {availableSymbols && (
              <div className="text-sm text-muted-foreground">
                Popular symbols: BTCUSDT, ETHUSDT, ADAUSDT, BNBUSDT, SOLUSDT
              </div>
            )}
          </CardContent>
        </Card>
      )}

      {/* Watchlist Grid */}
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
        {filteredWatchlist.map((symbol) => (
          <Card key={symbol.symbol} className="hover:shadow-md transition-shadow">
            <CardHeader className="pb-3">
              <div className="flex items-center justify-between">
                <div>
                  <CardTitle className="text-lg">{symbol.symbol}</CardTitle>
                  <p className="text-sm text-muted-foreground">{symbol.name}</p>
                </div>
                <Button
                  variant="ghost"
                  size="sm"
                  onClick={() => removeFromWatchlist(symbol.symbol)}
                  className="text-red-500 hover:text-red-700"
                >
                  <i className="fas fa-times"></i>
                </Button>
              </div>
            </CardHeader>
            <CardContent className="space-y-3">
              <div className="flex items-center justify-between">
                <span className="text-2xl font-bold">
                  {formatCurrency(symbol.price)}
                </span>
                <Badge 
                  variant={symbol.changePercent24h >= 0 ? 'default' : 'destructive'}
                  className="text-sm"
                >
                  {symbol.changePercent24h >= 0 ? '+' : ''}{symbol.changePercent24h.toFixed(2)}%
                </Badge>
              </div>

              <div className="space-y-2 text-sm">
                <div className="flex justify-between">
                  <span className="text-muted-foreground">24h Change</span>
                  <span className={symbol.change24h >= 0 ? 'text-green-600' : 'text-red-600'}>
                    {symbol.change24h >= 0 ? '+' : ''}{formatCurrency(symbol.change24h)}
                  </span>
                </div>
                <div className="flex justify-between">
                  <span className="text-muted-foreground">Volume</span>
                  <span>{formatVolume(symbol.volume24h)}</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-muted-foreground">Added</span>
                  <span>{new Date(symbol.addedAt).toLocaleDateString()}</span>
                </div>
              </div>

              {/* Price Alerts */}
              <div className="space-y-2 pt-2 border-t">
                <div className="text-sm font-medium">Price Alerts</div>
                <div className="flex space-x-2">
                  <Input
                    placeholder="Above"
                    type="number"
                    value={symbol.alerts.priceAbove || ''}
                    onChange={(e) => setPriceAlert(symbol.symbol, 'above', parseFloat(e.target.value))}
                    className="text-xs"
                  />
                  <Input
                    placeholder="Below"
                    type="number"
                    value={symbol.alerts.priceBelow || ''}
                    onChange={(e) => setPriceAlert(symbol.symbol, 'below', parseFloat(e.target.value))}
                    className="text-xs"
                  />
                </div>
              </div>
            </CardContent>
          </Card>
        ))}
      </div>

      {/* Empty State */}
      {filteredWatchlist.length === 0 && (
        <Card>
          <CardContent className="flex flex-col items-center justify-center py-8">
            <i className="fas fa-eye-slash text-4xl text-muted-foreground mb-4"></i>
            <p className="text-muted-foreground mb-4">
              {searchSymbol ? 'No symbols match your search' : 'No symbols in watchlist'}
            </p>
            {!searchSymbol && (
              <Button onClick={() => setShowAddForm(true)}>
                <i className="fas fa-plus mr-2"></i>
                Add Your First Symbol
              </Button>
            )}
          </CardContent>
        </Card>
      )}

      {/* Recent Alerts */}
      {alerts.length > 0 && (
        <Card>
          <CardHeader>
            <CardTitle>Recent Alerts</CardTitle>
          </CardHeader>
          <CardContent>
            <div className="space-y-2">
              {alerts.slice(0, 5).map((alert) => (
                <div key={alert.id} className="flex items-center justify-between p-2 bg-muted rounded">
                  <div className="flex items-center space-x-2">
                    <i className="fas fa-bell text-orange-500"></i>
                    <span className="font-medium">{alert.symbol}</span>
                    <span className="text-sm text-muted-foreground">
                      {alert.type === 'price_above' ? 'Price above' :
                       alert.type === 'price_below' ? 'Price below' :
                       'Change'} {alert.value}
                    </span>
                  </div>
                  <span className="text-xs text-muted-foreground">
                    {alert.triggeredAt?.toLocaleTimeString()}
                  </span>
                </div>
              ))}
            </div>
          </CardContent>
        </Card>
      )}
    </div>
  );
}
