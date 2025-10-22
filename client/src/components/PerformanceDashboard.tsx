import React, { useState, useEffect } from 'react';
import { Card, CardHeader, CardTitle, CardContent } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { useQuery } from '@tanstack/react-query';

interface BacktestResult {
  totalTrades: number;
  winningTrades: number;
  losingTrades: number;
  winRate: number;
  totalReturn: number;
  maxDrawdown: number;
  sharpeRatio: number;
  sortinoRatio: number;
  averageWin: number;
  averageLoss: number;
  profitFactor: number;
  trades: BacktestTrade[];
  equityCurve: EquityPoint[];
  performanceByPattern: Record<string, PatternPerformance>;
  performanceByTimeframe: Record<string, TimeframePerformance>;
}

interface BacktestTrade {
  id: string;
  symbol: string;
  patternType: string;
  direction: 'long' | 'short';
  entryPrice: number;
  exitPrice: number;
  entryTime: Date;
  exitTime: Date;
  pnl: number;
  pnlPercent: number;
  duration: number;
  stopLoss: number;
  takeProfit: number;
  riskReward: number;
  confidence: number;
}

interface EquityPoint {
  timestamp: Date;
  equity: number;
  drawdown: number;
}

interface PatternPerformance {
  patternType: string;
  totalTrades: number;
  winRate: number;
  averageReturn: number;
  maxDrawdown: number;
  sharpeRatio: number;
}

interface TimeframePerformance {
  timeframe: string;
  totalTrades: number;
  winRate: number;
  averageReturn: number;
  maxDrawdown: number;
  sharpeRatio: number;
}

interface BacktestConfig {
  startDate: string;
  endDate: string;
  symbols: string[];
  timeframes: string[];
  initialCapital: number;
  riskPerTrade: number;
  maxDrawdown: number;
  minConfidence: number;
  patternTypes?: string[];
}

export default function PerformanceDashboard() {
  const [selectedTab, setSelectedTab] = useState('overview');
  const [backtestConfig, setBacktestConfig] = useState<BacktestConfig>({
    startDate: new Date(Date.now() - 30 * 24 * 60 * 60 * 1000).toISOString().split('T')[0], // 30 days ago
    endDate: new Date().toISOString().split('T')[0], // Today
    symbols: ['BTCUSDT', 'ETHUSDT'],
    timeframes: ['1h', '4h'],
    initialCapital: 10000,
    riskPerTrade: 2,
    maxDrawdown: 20,
    minConfidence: 70,
    patternTypes: []
  });
  const [isRunningBacktest, setIsRunningBacktest] = useState(false);

  // Fetch backtest status
  const { data: backtestStatus } = useQuery({
    queryKey: ['backtest-status'],
    queryFn: async () => {
      const response = await fetch('/api/backtest/status');
      return response.json();
    },
    refetchInterval: 5000
  });

  // Run backtest
  const runBacktest = async () => {
    setIsRunningBacktest(true);
    try {
      const response = await fetch('/api/backtest/run', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(backtestConfig)
      });
      
      if (!response.ok) {
        throw new Error('Failed to run backtest');
      }
      
      const result = await response.json();
      console.log('Backtest result:', result);
    } catch (error) {
      console.error('Error running backtest:', error);
    } finally {
      setIsRunningBacktest(false);
    }
  };

  const formatCurrency = (amount: number) => {
    return new Intl.NumberFormat('en-US', {
      style: 'currency',
      currency: 'USD',
      minimumFractionDigits: 2,
      maximumFractionDigits: 2
    }).format(amount);
  };

  const formatPercent = (value: number) => {
    return `${(value * 100).toFixed(1)}%`;
  };

  const formatNumber = (value: number, decimals: number = 2) => {
    return value.toFixed(decimals);
  };

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <h2 className="text-2xl font-bold">Performance Analytics</h2>
        <Badge variant="outline" className="text-sm">
          {backtestStatus?.status === 'idle' ? 'Ready' : 'Running'}
        </Badge>
      </div>

      <Tabs value={selectedTab} onValueChange={setSelectedTab} className="w-full">
        <TabsList className="grid w-full grid-cols-4">
          <TabsTrigger value="overview">Overview</TabsTrigger>
          <TabsTrigger value="backtest">Backtest</TabsTrigger>
          <TabsTrigger value="patterns">Pattern Analysis</TabsTrigger>
          <TabsTrigger value="trades">Trade History</TabsTrigger>
        </TabsList>

        <TabsContent value="overview" className="space-y-6">
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
            <Card>
              <CardHeader className="pb-2">
                <CardTitle className="text-sm font-medium">Total Return</CardTitle>
              </CardHeader>
              <CardContent>
                <div className="text-2xl font-bold text-green-600">+12.5%</div>
                <p className="text-xs text-muted-foreground">+$1,250</p>
              </CardContent>
            </Card>

            <Card>
              <CardHeader className="pb-2">
                <CardTitle className="text-sm font-medium">Win Rate</CardTitle>
              </CardHeader>
              <CardContent>
                <div className="text-2xl font-bold">68.5%</div>
                <p className="text-xs text-muted-foreground">27/39 trades</p>
              </CardContent>
            </Card>

            <Card>
              <CardHeader className="pb-2">
                <CardTitle className="text-sm font-medium">Sharpe Ratio</CardTitle>
              </CardHeader>
              <CardContent>
                <div className="text-2xl font-bold">1.42</div>
                <p className="text-xs text-muted-foreground">Risk-adjusted return</p>
              </CardContent>
            </Card>

            <Card>
              <CardHeader className="pb-2">
                <CardTitle className="text-sm font-medium">Max Drawdown</CardTitle>
              </CardHeader>
              <CardContent>
                <div className="text-2xl font-bold text-red-600">-8.2%</div>
                <p className="text-xs text-muted-foreground">Peak to trough</p>
              </CardContent>
            </Card>
          </div>

          <Card>
            <CardHeader>
              <CardTitle>Equity Curve</CardTitle>
            </CardHeader>
            <CardContent>
              <div className="h-64 flex items-center justify-center bg-muted rounded-lg">
                <p className="text-muted-foreground">Equity curve chart would go here</p>
              </div>
            </CardContent>
          </Card>
        </TabsContent>

        <TabsContent value="backtest" className="space-y-6">
          <Card>
            <CardHeader>
              <CardTitle>Backtest Configuration</CardTitle>
            </CardHeader>
            <CardContent className="space-y-4">
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div className="space-y-2">
                  <Label htmlFor="startDate">Start Date</Label>
                  <Input
                    id="startDate"
                    type="date"
                    value={backtestConfig.startDate}
                    onChange={(e) => setBacktestConfig(prev => ({ ...prev, startDate: e.target.value }))}
                  />
                </div>
                <div className="space-y-2">
                  <Label htmlFor="endDate">End Date</Label>
                  <Input
                    id="endDate"
                    type="date"
                    value={backtestConfig.endDate}
                    onChange={(e) => setBacktestConfig(prev => ({ ...prev, endDate: e.target.value }))}
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div className="space-y-2">
                  <Label htmlFor="symbols">Symbols</Label>
                  <Select
                    value={backtestConfig.symbols.join(',')}
                    onValueChange={(value) => setBacktestConfig(prev => ({ 
                      ...prev, 
                      symbols: value.split(',') 
                    }))}
                  >
                    <SelectTrigger>
                      <SelectValue placeholder="Select symbols" />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="BTCUSDT,ETHUSDT">BTC, ETH</SelectItem>
                      <SelectItem value="BTCUSDT,ETHUSDT,ADAUSDT,BNBUSDT">BTC, ETH, ADA, BNB</SelectItem>
                      <SelectItem value="BTCUSDT">BTC Only</SelectItem>
                    </SelectContent>
                  </Select>
                </div>
                <div className="space-y-2">
                  <Label htmlFor="timeframes">Timeframes</Label>
                  <Select
                    value={backtestConfig.timeframes.join(',')}
                    onValueChange={(value) => setBacktestConfig(prev => ({ 
                      ...prev, 
                      timeframes: value.split(',') 
                    }))}
                  >
                    <SelectTrigger>
                      <SelectValue placeholder="Select timeframes" />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="1h,4h">1h, 4h</SelectItem>
                      <SelectItem value="1h,4h,1d">1h, 4h, 1d</SelectItem>
                      <SelectItem value="4h,1d">4h, 1d</SelectItem>
                    </SelectContent>
                  </Select>
                </div>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                <div className="space-y-2">
                  <Label htmlFor="initialCapital">Initial Capital ($)</Label>
                  <Input
                    id="initialCapital"
                    type="number"
                    value={backtestConfig.initialCapital}
                    onChange={(e) => setBacktestConfig(prev => ({ 
                      ...prev, 
                      initialCapital: parseInt(e.target.value) 
                    }))}
                  />
                </div>
                <div className="space-y-2">
                  <Label htmlFor="riskPerTrade">Risk Per Trade (%)</Label>
                  <Input
                    id="riskPerTrade"
                    type="number"
                    value={backtestConfig.riskPerTrade}
                    onChange={(e) => setBacktestConfig(prev => ({ 
                      ...prev, 
                      riskPerTrade: parseInt(e.target.value) 
                    }))}
                  />
                </div>
                <div className="space-y-2">
                  <Label htmlFor="minConfidence">Min Confidence (%)</Label>
                  <Input
                    id="minConfidence"
                    type="number"
                    value={backtestConfig.minConfidence}
                    onChange={(e) => setBacktestConfig(prev => ({ 
                      ...prev, 
                      minConfidence: parseInt(e.target.value) 
                    }))}
                  />
                </div>
              </div>

              <Button 
                onClick={runBacktest} 
                disabled={isRunningBacktest}
                className="w-full"
              >
                {isRunningBacktest ? 'Running Backtest...' : 'Run Backtest'}
              </Button>
            </CardContent>
          </Card>
        </TabsContent>

        <TabsContent value="patterns" className="space-y-6">
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
            <Card>
              <CardHeader>
                <CardTitle className="text-sm">Gartley Pattern</CardTitle>
              </CardHeader>
              <CardContent>
                <div className="space-y-2">
                  <div className="flex justify-between">
                    <span className="text-sm text-muted-foreground">Win Rate</span>
                    <span className="font-medium">72.5%</span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-sm text-muted-foreground">Avg Return</span>
                    <span className="font-medium text-green-600">+3.2%</span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-sm text-muted-foreground">Trades</span>
                    <span className="font-medium">18</span>
                  </div>
                </div>
              </CardContent>
            </Card>

            <Card>
              <CardHeader>
                <CardTitle className="text-sm">Butterfly Pattern</CardTitle>
              </CardHeader>
              <CardContent>
                <div className="space-y-2">
                  <div className="flex justify-between">
                    <span className="text-sm text-muted-foreground">Win Rate</span>
                    <span className="font-medium">65.0%</span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-sm text-muted-foreground">Avg Return</span>
                    <span className="font-medium text-green-600">+2.8%</span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-sm text-muted-foreground">Trades</span>
                    <span className="font-medium">12</span>
                  </div>
                </div>
              </CardContent>
            </Card>

            <Card>
              <CardHeader>
                <CardTitle className="text-sm">Head & Shoulders</CardTitle>
              </CardHeader>
              <CardContent>
                <div className="space-y-2">
                  <div className="flex justify-between">
                    <span className="text-sm text-muted-foreground">Win Rate</span>
                    <span className="font-medium">58.3%</span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-sm text-muted-foreground">Avg Return</span>
                    <span className="font-medium text-green-600">+2.1%</span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-sm text-muted-foreground">Trades</span>
                    <span className="font-medium">9</span>
                  </div>
                </div>
              </CardContent>
            </Card>
          </div>
        </TabsContent>

        <TabsContent value="trades" className="space-y-6">
          <Card>
            <CardHeader>
              <CardTitle>Recent Trades</CardTitle>
            </CardHeader>
            <CardContent>
              <div className="space-y-4">
                {[
                  { symbol: 'BTCUSDT', pattern: 'Gartley', direction: 'Long', pnl: '+$245', date: '2024-01-15' },
                  { symbol: 'ETHUSDT', pattern: 'Butterfly', direction: 'Short', pnl: '-$89', date: '2024-01-14' },
                  { symbol: 'ADAUSDT', pattern: 'H&S', direction: 'Long', pnl: '+$156', date: '2024-01-13' },
                  { symbol: 'BTCUSDT', pattern: 'Gartley', direction: 'Short', pnl: '+$312', date: '2024-01-12' },
                  { symbol: 'ETHUSDT', pattern: 'Butterfly', direction: 'Long', pnl: '+$178', date: '2024-01-11' }
                ].map((trade, index) => (
                  <div key={index} className="flex items-center justify-between p-3 border rounded-lg">
                    <div className="flex items-center space-x-4">
                      <div className="w-2 h-2 rounded-full bg-blue-500"></div>
                      <div>
                        <div className="font-medium">{trade.symbol}</div>
                        <div className="text-sm text-muted-foreground">{trade.pattern} • {trade.direction}</div>
                      </div>
                    </div>
                    <div className="text-right">
                      <div className={`font-medium ${trade.pnl.startsWith('+') ? 'text-green-600' : 'text-red-600'}`}>
                        {trade.pnl}
                      </div>
                      <div className="text-sm text-muted-foreground">{trade.date}</div>
                    </div>
                  </div>
                ))}
              </div>
            </CardContent>
          </Card>
        </TabsContent>
      </Tabs>
    </div>
  );
}
