import { useState, useEffect } from "react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { useMutation } from "@tanstack/react-query";
import { useToast } from "@/hooks/use-toast";

interface PatternAnalytics {
  patternType: string;
  totalCount: number;
  completedCount: number;
  successCount: number;
  successRate: number;
  avgScore: number;
  avgCompletionTime: number;
}

interface SignalAnalytics {
  signalType: string;
  totalCount: number;
  triggeredCount: number;
  successCount: number;
  successRate: number;
  avgConfidence: number;
  avgRiskReward: number;
}

interface PerformanceMetrics {
  totalTrades: number;
  winningTrades: number;
  losingTrades: number;
  winRate: number;
  totalPnL: number;
  avgWin: number;
  avgLoss: number;
  profitFactor: number;
  sharpeRatio: number;
  maxDrawdown: number;
  avgTradeDuration: number;
}

interface SymbolAnalytics {
  symbol: string;
  patternCount: number;
  signalCount: number;
  tradeCount: number;
  winRate: number;
  totalPnL: number;
  avgScore: number;
}

export default function AnalyticsDashboard() {
  const [patternAnalytics, setPatternAnalytics] = useState<PatternAnalytics[]>([]);
  const [signalAnalytics, setSignalAnalytics] = useState<SignalAnalytics[]>([]);
  const [performanceMetrics, setPerformanceMetrics] = useState<PerformanceMetrics | null>(null);
  const [symbolAnalytics, setSymbolAnalytics] = useState<SymbolAnalytics[]>([]);
  const [loading, setLoading] = useState(true);
  const [selectedTab, setSelectedTab] = useState('overview');
  const { toast } = useToast();

  // Export mutation
  const exportMutation = useMutation({
    mutationFn: async (format: 'csv' | 'json') => {
      const response = await fetch('/api/export/analytics', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ format })
      });
      
      if (!response.ok) throw new Error('Failed to export analytics');
      return response.blob();
    },
    onSuccess: (blob, format) => {
      const url = window.URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `analytics-report-${new Date().toISOString().split('T')[0]}.${format}`;
      document.body.appendChild(a);
      a.click();
      window.URL.revokeObjectURL(url);
      document.body.removeChild(a);
      
      toast({
        title: "Export Successful",
        description: `Analytics report exported as ${format.toUpperCase()}`,
      });
    },
    onError: () => {
      toast({
        title: "Export Failed",
        description: "Failed to export analytics report",
        variant: "destructive"
      });
    }
  });

  const handleExport = (format: 'csv' | 'json') => {
    exportMutation.mutate(format);
  };

  useEffect(() => {
    fetchAnalytics();
  }, []);

  const fetchAnalytics = async () => {
    setLoading(true);
    try {
      const [patterns, signals, performance, symbols] = await Promise.all([
        fetch('/api/analytics/patterns').then(res => res.json()),
        fetch('/api/analytics/signals').then(res => res.json()),
        fetch('/api/analytics/performance').then(res => res.json()),
        fetch('/api/analytics/symbols').then(res => res.json())
      ]);

      setPatternAnalytics(patterns);
      setSignalAnalytics(signals);
      setPerformanceMetrics(performance);
      setSymbolAnalytics(symbols);
    } catch (error) {
      console.error('Error fetching analytics:', error);
    } finally {
      setLoading(false);
    }
  };

  const formatCurrency = (value: number) => {
    return new Intl.NumberFormat('en-US', {
      style: 'currency',
      currency: 'USD',
      minimumFractionDigits: 2
    }).format(value);
  };

  const formatDuration = (ms: number) => {
    const hours = Math.floor(ms / (1000 * 60 * 60));
    const days = Math.floor(hours / 24);
    if (days > 0) return `${days}d ${hours % 24}h`;
    return `${hours}h`;
  };

  if (loading) {
    return (
      <div className="flex items-center justify-center h-64">
        <div className="text-center">
          <i className="fas fa-spinner fa-spin text-2xl mb-2"></i>
          <p>Loading analytics...</p>
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex items-center justify-between">
        <h2 className="text-2xl font-bold">Analytics Dashboard</h2>
        <div className="flex space-x-2">
          <Button 
            onClick={() => handleExport('csv')} 
            variant="outline" 
            size="sm"
            disabled={exportMutation.isPending}
          >
            <i className="fas fa-file-csv mr-2"></i>
            Export CSV
          </Button>
          <Button 
            onClick={() => handleExport('json')} 
            variant="outline" 
            size="sm"
            disabled={exportMutation.isPending}
          >
            <i className="fas fa-file-code mr-2"></i>
            Export JSON
          </Button>
          <Button onClick={fetchAnalytics} variant="outline" size="sm">
            <i className="fas fa-sync-alt mr-2"></i>
            Refresh
          </Button>
        </div>
      </div>

      {/* Tab Navigation */}
      <div className="flex space-x-1 bg-secondary p-1 rounded-lg">
        {[
          { id: 'overview', label: 'Overview', icon: 'fas fa-chart-pie' },
          { id: 'patterns', label: 'Patterns', icon: 'fas fa-shapes' },
          { id: 'signals', label: 'Signals', icon: 'fas fa-bell' },
          { id: 'symbols', label: 'Symbols', icon: 'fas fa-coins' }
        ].map((tab) => (
          <button
            key={tab.id}
            onClick={() => setSelectedTab(tab.id)}
            className={`flex items-center space-x-2 px-4 py-2 rounded-md transition-colors ${
              selectedTab === tab.id
                ? 'bg-primary text-primary-foreground'
                : 'text-muted hover:text-foreground'
            }`}
          >
            <i className={tab.icon}></i>
            <span>{tab.label}</span>
          </button>
        ))}
      </div>

      {/* Overview Tab */}
      {selectedTab === 'overview' && performanceMetrics && (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
          <Card>
            <CardHeader className="pb-2">
              <CardTitle className="text-sm font-medium">Total Trades</CardTitle>
            </CardHeader>
            <CardContent>
              <div className="text-2xl font-bold">{performanceMetrics.totalTrades}</div>
              <p className="text-xs text-muted">
                {performanceMetrics.winningTrades} wins, {performanceMetrics.losingTrades} losses
              </p>
            </CardContent>
          </Card>

          <Card>
            <CardHeader className="pb-2">
              <CardTitle className="text-sm font-medium">Win Rate</CardTitle>
            </CardHeader>
            <CardContent>
              <div className="text-2xl font-bold text-success">
                {performanceMetrics.winRate.toFixed(1)}%
              </div>
              <p className="text-xs text-muted">
                {performanceMetrics.winningTrades} of {performanceMetrics.totalTrades} trades
              </p>
            </CardContent>
          </Card>

          <Card>
            <CardHeader className="pb-2">
              <CardTitle className="text-sm font-medium">Total P&L</CardTitle>
            </CardHeader>
            <CardContent>
              <div className={`text-2xl font-bold ${
                performanceMetrics.totalPnL >= 0 ? 'text-success' : 'text-error'
              }`}>
                {formatCurrency(performanceMetrics.totalPnL)}
              </div>
              <p className="text-xs text-muted">
                Avg: {formatCurrency(performanceMetrics.avgWin)} win / {formatCurrency(performanceMetrics.avgLoss)} loss
              </p>
            </CardContent>
          </Card>

          <Card>
            <CardHeader className="pb-2">
              <CardTitle className="text-sm font-medium">Profit Factor</CardTitle>
            </CardHeader>
            <CardContent>
              <div className="text-2xl font-bold">
                {performanceMetrics.profitFactor.toFixed(2)}
              </div>
              <p className="text-xs text-muted">
                Sharpe: {performanceMetrics.sharpeRatio.toFixed(2)}
              </p>
            </CardContent>
          </Card>
        </div>
      )}

      {/* Patterns Tab */}
      {selectedTab === 'patterns' && (
        <div className="space-y-4">
          <Card>
            <CardHeader>
              <CardTitle>Pattern Performance</CardTitle>
            </CardHeader>
            <CardContent>
              <div className="space-y-4">
                {patternAnalytics.map((pattern) => (
                  <div key={pattern.patternType} className="flex items-center justify-between p-4 bg-primary border border-border rounded-lg">
                    <div className="flex items-center space-x-4">
                      <div className="text-lg font-bold capitalize">{pattern.patternType}</div>
                      <div className="text-sm text-muted">
                        {pattern.totalCount} total, {pattern.completedCount} completed
                      </div>
                    </div>
                    <div className="text-right">
                      <div className="text-lg font-bold text-success">
                        {pattern.successRate.toFixed(1)}%
                      </div>
                      <div className="text-sm text-muted">
                        Avg Score: {pattern.avgScore.toFixed(1)}
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            </CardContent>
          </Card>
        </div>
      )}

      {/* Signals Tab */}
      {selectedTab === 'signals' && (
        <div className="space-y-4">
          <Card>
            <CardHeader>
              <CardTitle>Signal Performance</CardTitle>
            </CardHeader>
            <CardContent>
              <div className="space-y-4">
                {signalAnalytics.map((signal) => (
                  <div key={signal.signalType} className="flex items-center justify-between p-4 bg-primary border border-border rounded-lg">
                    <div className="flex items-center space-x-4">
                      <div className="text-lg font-bold capitalize">{signal.signalType}</div>
                      <div className="text-sm text-muted">
                        {signal.totalCount} total, {signal.triggeredCount} triggered
                      </div>
                    </div>
                    <div className="text-right">
                      <div className="text-lg font-bold text-success">
                        {signal.successRate.toFixed(1)}%
                      </div>
                      <div className="text-sm text-muted">
                        Avg Confidence: {(signal.avgConfidence * 100).toFixed(1)}%
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            </CardContent>
          </Card>
        </div>
      )}

      {/* Symbols Tab */}
      {selectedTab === 'symbols' && (
        <div className="space-y-4">
          <Card>
            <CardHeader>
              <CardTitle>Symbol Performance</CardTitle>
            </CardHeader>
            <CardContent>
              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
                {symbolAnalytics.slice(0, 12).map((symbol) => (
                  <div key={symbol.symbol} className="p-4 bg-primary border border-border rounded-lg">
                    <div className="flex items-center justify-between mb-2">
                      <div className="font-bold">{symbol.symbol}</div>
                      <div className={`text-sm font-bold ${
                        symbol.totalPnL >= 0 ? 'text-success' : 'text-error'
                      }`}>
                        {formatCurrency(symbol.totalPnL)}
                      </div>
                    </div>
                    <div className="grid grid-cols-2 gap-2 text-xs text-muted">
                      <div>Patterns: {symbol.patternCount}</div>
                      <div>Signals: {symbol.signalCount}</div>
                      <div>Trades: {symbol.tradeCount}</div>
                      <div>Win Rate: {symbol.winRate.toFixed(1)}%</div>
                    </div>
                  </div>
                ))}
              </div>
            </CardContent>
          </Card>
        </div>
      )}
    </div>
  );
}
