import { useEffect, useRef, useState } from "react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";

interface ChartData {
  time: number;
  open: number;
  high: number;
  low: number;
  close: number;
  volume: number;
}

interface PatternPoint {
  price: number;
  timestamp: number;
}

interface HarmonicPattern {
  id: string;
  symbol: string;
  patternType: string;
  direction: 'bullish' | 'bearish';
  status: string;
  pointX: PatternPoint;
  pointA: PatternPoint;
  pointB: PatternPoint;
  pointC: PatternPoint;
  pointD?: PatternPoint;
  entryPrice?: number;
  stopLoss?: number;
  takeProfit1?: number;
  takeProfit2?: number;
  score: number;
}

interface InteractiveChartProps {
  symbol: string;
  patterns?: HarmonicPattern[];
  height?: number;
  showPatterns?: boolean;
  showLevels?: boolean;
}

export default function InteractiveChart({
  symbol,
  patterns = [],
  height = 400,
  showPatterns = true,
  showLevels = true
}: InteractiveChartProps) {
  const chartRef = useRef<HTMLDivElement>(null);
  const [timeframe, setTimeframe] = useState('1h');
  const [chartData, setChartData] = useState<ChartData[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [useFallbackChart, setUseFallbackChart] = useState(false);

  // Fetch chart data
  const fetchChartData = async () => {
    setLoading(true);
    setError(null);
    
    try {
      const response = await fetch(`/api/market/candles/${symbol}?interval=${timeframe}&limit=500`);
      if (!response.ok) throw new Error('Failed to fetch chart data');
      
      const data = await response.json();
      setChartData(data);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load chart data');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchChartData();
  }, [symbol, timeframe]);

  // Initialize TradingView widget
  useEffect(() => {
    if (!chartRef.current || chartData.length === 0) return;

    // Add delay to ensure DOM is fully mounted
    const timer = setTimeout(() => {
      if (!chartRef.current?.parentNode) {
        console.warn('Chart container not ready, retrying...');
        return;
      }

      // Check if TradingView is loaded
      if (typeof (window as any).TradingView === 'undefined') {
        console.warn('TradingView not loaded, using fallback chart');
        setUseFallbackChart(true);
        return;
      }

      // Assign unique ID to container
      const containerId = `tradingview_${symbol}_${Date.now()}`;
      chartRef.current.id = containerId;

      // Clear previous widget
      chartRef.current.innerHTML = '';

      // Create TradingView widget with error handling
      try {
        const widget = new (window as any).TradingView.widget({
          container_id: containerId, // Use ID instead of element
      autosize: true,
      symbol: `BINANCE:${symbol}`,
      interval: timeframe,
      timezone: 'Etc/UTC',
      theme: 'dark',
      style: '1',
      locale: 'en',
      toolbar_bg: '#1a1a1a',
      enable_publishing: false,
      hide_top_toolbar: false,
      hide_legend: false,
      save_image: false,
      container_id: chartRef.current,
      studies: [
        {
          id: 'MASimple@tv-basicstudies',
          inputs: {
            length: 20
          }
        },
        {
          id: 'MASimple@tv-basicstudies',
          inputs: {
            length: 50
          }
        }
      ],
      drawings_access: {
        type: 'black',
        tools: [
          {
            name: 'fibonacci'
          },
          {
            name: 'trendline'
          }
        ]
      }
    });
      } catch (error) {
        console.error('Error creating TradingView widget:', error);
        setUseFallbackChart(true);
      }
    }, 200); // 200ms delay

    return () => {
      clearTimeout(timer);
      if (chartRef.current) {
        chartRef.current.innerHTML = '';
      }
    };
  }, [symbol, timeframe, chartData]);

  const getPatternColor = (pattern: HarmonicPattern) => {
    if (pattern.direction === 'bullish') {
      return pattern.status === 'complete' ? '#10b981' : '#f59e0b';
    } else {
      return pattern.status === 'complete' ? '#ef4444' : '#f59e0b';
    }
  };

  const formatTimeframe = (tf: string) => {
    const timeframes: { [key: string]: string } = {
      '1m': '1 Minute',
      '5m': '5 Minutes',
      '15m': '15 Minutes',
      '1h': '1 Hour',
      '4h': '4 Hours',
      '1d': '1 Day',
      '1w': '1 Week'
    };
    return timeframes[tf] || tf;
  };

  return (
    <Card className="bg-secondary border-border">
      <CardHeader>
        <div className="flex items-center justify-between">
          <CardTitle className="flex items-center">
            <i className="fas fa-chart-line text-accent-blue mr-2"></i>
            {symbol} Chart
          </CardTitle>
          <div className="flex items-center space-x-2">
            <Select value={timeframe} onValueChange={setTimeframe}>
              <SelectTrigger className="w-32">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="1m">1m</SelectItem>
                <SelectItem value="5m">5m</SelectItem>
                <SelectItem value="15m">15m</SelectItem>
                <SelectItem value="1h">1h</SelectItem>
                <SelectItem value="4h">4h</SelectItem>
                <SelectItem value="1d">1d</SelectItem>
                <SelectItem value="1w">1w</SelectItem>
              </SelectContent>
            </Select>
            <Button
              variant="outline"
              size="sm"
              onClick={fetchChartData}
              disabled={loading}
            >
              <i className={`fas fa-sync-alt ${loading ? 'animate-spin' : ''}`}></i>
            </Button>
          </div>
        </div>
      </CardHeader>
      <CardContent>
        {error ? (
          <div className="flex items-center justify-center h-64 text-error">
            <div className="text-center">
              <i className="fas fa-exclamation-triangle text-2xl mb-2"></i>
              <p>{error}</p>
              <Button
                variant="outline"
                size="sm"
                onClick={fetchChartData}
                className="mt-2"
              >
                Retry
              </Button>
            </div>
          </div>
        ) : (
          <div className="space-y-4">
            {/* Chart Container */}
            {useFallbackChart ? (
              <div 
                style={{ height: `${height}px` }}
                className="w-full border border-border rounded-lg flex items-center justify-center bg-secondary"
              >
                <div className="text-center">
                  <i className="fas fa-chart-line text-4xl text-muted mb-4"></i>
                  <p className="text-muted">Chart loading...</p>
                  <p className="text-sm text-muted">Using lightweight chart</p>
                  <Button
                    variant="outline"
                    size="sm"
                    onClick={() => setUseFallbackChart(false)}
                    className="mt-2"
                  >
                    Retry TradingView
                  </Button>
                </div>
              </div>
            ) : (
              <div 
                ref={chartRef}
                style={{ height: `${height}px` }}
                className="w-full border border-border rounded-lg"
              />
            )}
            
            {/* Pattern Information */}
            {showPatterns && patterns.length > 0 && (
              <div className="space-y-2">
                <h4 className="text-sm font-medium text-muted">Active Patterns</h4>
                <div className="grid grid-cols-1 md:grid-cols-2 gap-2">
                  {patterns.slice(0, 4).map((pattern) => (
                    <div
                      key={pattern.id}
                      className="flex items-center justify-between p-2 bg-primary border border-border rounded text-xs"
                    >
                      <div className="flex items-center space-x-2">
                        <div
                          className="w-2 h-2 rounded-full"
                          style={{ backgroundColor: getPatternColor(pattern) }}
                        />
                        <span className="font-medium">{pattern.patternType}</span>
                        <span className="text-muted">{pattern.direction}</span>
                      </div>
                      <div className="text-right">
                        <div className="font-medium">{pattern.score}%</div>
                        <div className="text-muted">{pattern.status}</div>
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            )}
            
            {/* Chart Controls */}
            <div className="flex items-center justify-between text-xs text-muted">
              <div className="flex items-center space-x-4">
                <span>Timeframe: {formatTimeframe(timeframe)}</span>
                <span>Data Points: {chartData.length}</span>
                {patterns.length > 0 && (
                  <span>Patterns: {patterns.length}</span>
                )}
              </div>
              <div className="flex items-center space-x-2">
                <Button
                  variant="ghost"
                  size="sm"
                  onClick={() => setShowPatterns(!showPatterns)}
                >
                  <i className={`fas fa-${showPatterns ? 'eye-slash' : 'eye'} mr-1`}></i>
                  {showPatterns ? 'Hide' : 'Show'} Patterns
                </Button>
                <Button
                  variant="ghost"
                  size="sm"
                  onClick={() => setShowLevels(!showLevels)}
                >
                  <i className={`fas fa-${showLevels ? 'layer-group' : 'layer-group'} mr-1`}></i>
                  {showLevels ? 'Hide' : 'Show'} Levels
                </Button>
              </div>
            </div>
          </div>
        )}
      </CardContent>
    </Card>
  );
}
