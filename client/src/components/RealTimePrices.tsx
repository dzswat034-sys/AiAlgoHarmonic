import { useState, useEffect } from "react";
import { useWebSocket } from "@/hooks/useWebSocket";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";

interface PriceUpdate {
  symbol: string;
  price: number;
  change24h: number;
  volume: number;
  timestamp: number;
}

export default function RealTimePrices() {
  const { lastMessage } = useWebSocket();
  const [prices, setPrices] = useState<PriceUpdate[]>([]);
  const [lastUpdate, setLastUpdate] = useState<number>(0);

  useEffect(() => {
    if (lastMessage && lastMessage.type === 'price_updates') {
      setPrices(lastMessage.data.updates);
      setLastUpdate(lastMessage.data.timestamp);
    }
  }, [lastMessage]);

  const getChangeColor = (change: number) => {
    return change >= 0 ? 'text-success' : 'text-error';
  };

  const getChangeIcon = (change: number) => {
    return change >= 0 ? 'fas fa-arrow-up' : 'fas fa-arrow-down';
  };

  const formatPrice = (price: number) => {
    return price.toFixed(2);
  };

  const formatVolume = (volume: number | undefined) => {
    if (!volume || isNaN(volume)) return 'N/A';
    if (volume >= 1e9) return `${(volume / 1e9).toFixed(1)}B`;
    if (volume >= 1e6) return `${(volume / 1e6).toFixed(1)}M`;
    if (volume >= 1e3) return `${(volume / 1e3).toFixed(1)}K`;
    return volume.toFixed(0);
  };

  if (prices.length === 0) {
    return (
      <Card className="bg-secondary border-border">
        <CardHeader>
          <CardTitle className="flex items-center">
            <i className="fas fa-chart-line text-accent-blue mr-2"></i>
            Real-Time Prices
          </CardTitle>
        </CardHeader>
        <CardContent>
          <div className="text-center text-muted py-4">
            <i className="fas fa-spinner fa-spin text-2xl mb-2"></i>
            <p>Loading price data...</p>
          </div>
        </CardContent>
      </Card>
    );
  }

  return (
    <Card className="bg-secondary border-border">
      <CardHeader>
        <CardTitle className="flex items-center justify-between">
          <span className="flex items-center">
            <i className="fas fa-chart-line text-accent-blue mr-2"></i>
            Real-Time Prices
          </span>
          <div className="flex items-center space-x-2">
            <div className="w-2 h-2 bg-success rounded-full animate-pulse"></div>
            <span className="text-xs text-muted">
              {lastUpdate ? new Date(lastUpdate).toLocaleTimeString() : 'Live'}
            </span>
          </div>
        </CardTitle>
      </CardHeader>
      <CardContent>
        <div className="space-y-3">
          {prices.map((price) => (
            <div key={price.symbol} className="flex items-center justify-between p-3 bg-primary border border-border rounded-lg">
              <div className="flex items-center space-x-3">
                <div className="font-medium">{price.symbol}</div>
                <div className="text-sm text-muted">
                  Vol: {formatVolume(price.volume)}
                </div>
              </div>
              
              <div className="text-right">
                <div className="font-bold text-lg">
                  ${formatPrice(price.price)}
                </div>
                <div className={`text-sm flex items-center justify-end space-x-1 ${getChangeColor(price.change24h)}`}>
                  <i className={`${getChangeIcon(price.change24h)} text-xs`}></i>
                  <span>
                    {price.change24h >= 0 ? '+' : ''}{price.change24h.toFixed(2)}%
                  </span>
                </div>
              </div>
            </div>
          ))}
        </div>
        
        <div className="mt-4 pt-3 border-t border-border">
          <div className="text-xs text-muted text-center">
            <i className="fas fa-sync-alt mr-1"></i>
            Updates every 5 seconds
          </div>
        </div>
      </CardContent>
    </Card>
  );
}
