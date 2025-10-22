import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { useLocation } from "wouter";
import AnalyticsDashboard from "@/components/AnalyticsDashboard";
import PerformanceDashboard from "@/components/PerformanceDashboard";

export default function History() {
  const [, setLocation] = useLocation();
  const [selectedTab, setSelectedTab] = useState<'trades' | 'signals' | 'patterns' | 'analytics' | 'performance'>('trades');
  const [timeFilter, setTimeFilter] = useState('7d');

  // Fetch trade history
  const { data: tradeHistory, isLoading: tradesLoading } = useQuery({
    queryKey: ['/api/trades/history'],
    queryFn: async () => {
      const response = await fetch('/api/trades/history');
      if (!response.ok) throw new Error('Failed to fetch trade history');
      return response.json();
    }
  });

  // Fetch signal history
  const { data: signalHistory, isLoading: signalsLoading } = useQuery({
    queryKey: ['/api/signals', 'history'],
    queryFn: async () => {
      const response = await fetch('/api/signals?status=expired');
      if (!response.ok) throw new Error('Failed to fetch signal history');
      return response.json();
    }
  });

  // Fetch pattern history
  const { data: patternHistory, isLoading: patternsLoading } = useQuery({
    queryKey: ['/api/patterns', 'history'],
    queryFn: async () => {
      const response = await fetch('/api/patterns?status=complete');
      if (!response.ok) throw new Error('Failed to fetch pattern history');
      return response.json();
    }
  });

  const getPnLColor = (pnl: number) => {
    return pnl >= 0 ? 'text-success' : 'text-error';
  };

  const formatPnL = (pnl: number, pnlPercentage: number) => {
    const sign = pnl >= 0 ? '+' : '';
    return `${sign}$${pnl.toFixed(2)} (${sign}${pnlPercentage.toFixed(2)}%)`;
  };

  const calculatePnL = (trade: any) => {
    const direction = trade.direction === 'long' ? 1 : -1;
    const priceDiff = trade.currentPrice - trade.entryPrice;
    const pnl = direction * priceDiff * trade.size;
    const pnlPercentage = (priceDiff / trade.entryPrice) * 100 * direction;
    
    return { pnl, pnlPercentage };
  };

  const getSignalTypeColor = (signalType: string) => {
    switch (signalType) {
      case 'buy': return 'bg-success/10 border-success/30 text-success';
      case 'sell': return 'bg-error/10 border-error/30 text-error';
      case 'reversal_alert': return 'bg-warning/10 border-warning/30 text-warning';
      default: return 'bg-muted/10 border-muted/30 text-muted';
    }
  };

  const getPatternStatusColor = (status: string) => {
    switch (status) {
      case 'complete': return 'bg-success/20 text-success';
      case 'expired': return 'bg-error/20 text-error';
      default: return 'bg-muted/20 text-muted';
    }
  };

  const exportToCSV = (data: any[], filename: string) => {
    if (data.length === 0) return;
    
    const headers = Object.keys(data[0]);
    const csvContent = [
      headers.join(','),
      ...data.map(row => headers.map(header => row[header] || '').join(','))
    ].join('\n');
    
    const blob = new Blob([csvContent], { type: 'text/csv' });
    const url = window.URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${filename}.csv`;
    a.click();
    window.URL.revokeObjectURL(url);
  };

  return (
    <div className="min-h-screen bg-primary text-text-primary font-inter">
      {/* Header */}
      <header className="bg-secondary border-b border-border p-4">
        <div className="max-w-7xl mx-auto flex items-center justify-between">
          <div className="flex items-center space-x-4">
            <Button
              variant="ghost"
              onClick={() => setLocation('/')}
              className="text-text-primary hover:text-accent-blue"
            >
              <i className="fas fa-arrow-left mr-2"></i>
              Back to Dashboard
            </Button>
            <div className="bg-gradient-to-r from-accent-blue to-accent-pink p-2 rounded-lg">
              <i className="fas fa-history text-white text-xl"></i>
            </div>
            <h1 className="text-2xl font-bold bg-gradient-to-r from-accent-blue to-accent-pink bg-clip-text text-transparent">
              Trading History
            </h1>
          </div>
          
          <div className="flex items-center space-x-4">
            <Select value={timeFilter} onValueChange={setTimeFilter}>
              <SelectTrigger className="w-32">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="1d">Last 24h</SelectItem>
                <SelectItem value="7d">Last 7 days</SelectItem>
                <SelectItem value="30d">Last 30 days</SelectItem>
                <SelectItem value="90d">Last 90 days</SelectItem>
                <SelectItem value="all">All time</SelectItem>
              </SelectContent>
            </Select>
            
            <Button
              variant="outline"
              onClick={() => {
                const data = selectedTab === 'trades' ? tradeHistory : 
                           selectedTab === 'signals' ? signalHistory : patternHistory;
                exportToCSV(data || [], `${selectedTab}-history`);
              }}
            >
              <i className="fas fa-download mr-2"></i>
              Export CSV
            </Button>
          </div>
        </div>
      </header>

      {/* Main Content */}
      <div className="max-w-7xl mx-auto p-6">
        
        {/* Tab Navigation */}
        <div className="flex space-x-1 mb-6 bg-secondary p-1 rounded-lg">
          {[
            { id: 'trades', label: 'Closed Trades', icon: 'fas fa-chart-line' },
            { id: 'signals', label: 'Expired Signals', icon: 'fas fa-signal' },
            { id: 'patterns', label: 'Completed Patterns', icon: 'fas fa-chart-area' },
            { id: 'analytics', label: 'Analytics', icon: 'fas fa-chart-pie' },
            { id: 'performance', label: 'Performance', icon: 'fas fa-trophy' }
          ].map((tab) => (
            <button
              key={tab.id}
              onClick={() => setSelectedTab(tab.id as any)}
              className={`flex-1 flex items-center justify-center space-x-2 py-3 px-4 rounded-md transition-colors ${
                selectedTab === tab.id
                  ? 'bg-accent-blue text-white'
                  : 'text-muted hover:text-text-primary'
              }`}
            >
              <i className={tab.icon}></i>
              <span>{tab.label}</span>
            </button>
          ))}
        </div>

        {/* Trades History */}
        {selectedTab === 'trades' && (
          <Card className="bg-secondary border-border">
            <CardHeader>
              <CardTitle className="flex items-center justify-between">
                <span>Closed Trades</span>
                <span className="text-sm text-muted">
                  {tradeHistory?.length || 0} trades
                </span>
              </CardTitle>
            </CardHeader>
            <CardContent>
              {tradesLoading ? (
                <div className="text-center py-8">
                  <i className="fas fa-spinner fa-spin text-2xl text-accent-blue mb-2"></i>
                  <p>Loading trade history...</p>
                </div>
              ) : tradeHistory && tradeHistory.length > 0 ? (
                <div className="space-y-4">
                  {tradeHistory.map((trade: any) => {
                    const { pnl, pnlPercentage } = calculatePnL(trade);
                    return (
                      <div key={trade.id} className="bg-primary border border-border rounded-lg p-4">
                        <div className="flex items-center justify-between mb-2">
                          <div className="flex items-center space-x-4">
                            <span className="font-medium">{trade.symbol}</span>
                            <span className={`text-xs px-2 py-1 rounded ${
                              trade.direction === 'long' ? 'bg-success/20 text-success' : 'bg-error/20 text-error'
                            }`}>
                              {trade.direction.toUpperCase()}
                            </span>
                            <span className="text-xs text-muted">
                              {new Date(trade.closedAt).toLocaleDateString()}
                            </span>
                          </div>
                          <span className={`font-bold ${getPnLColor(pnl)}`}>
                            {formatPnL(pnl, pnlPercentage)}
                          </span>
                        </div>
                        
                        <div className="grid grid-cols-4 gap-4 text-sm text-muted">
                          <div>
                            <span className="text-xs">Entry:</span> {trade.entryPrice.toFixed(4)}
                          </div>
                          <div>
                            <span className="text-xs">Exit:</span> {trade.currentPrice.toFixed(4)}
                          </div>
                          <div>
                            <span className="text-xs">Size:</span> {trade.size.toFixed(4)}
                          </div>
                          <div>
                            <span className="text-xs">Duration:</span> {
                              Math.floor((new Date(trade.closedAt).getTime() - new Date(trade.openedAt).getTime()) / (1000 * 60 * 60))
                            }h
                          </div>
                        </div>
                      </div>
                    );
                  })}
                </div>
              ) : (
                <div className="text-center text-muted py-8">
                  <i className="fas fa-chart-line text-3xl mb-2 opacity-50"></i>
                  <p>No closed trades found</p>
                  <p className="text-xs">Completed trades will appear here</p>
                </div>
              )}
            </CardContent>
          </Card>
        )}

        {/* Signals History */}
        {selectedTab === 'signals' && (
          <Card className="bg-secondary border-border">
            <CardHeader>
              <CardTitle className="flex items-center justify-between">
                <span>Expired Signals</span>
                <span className="text-sm text-muted">
                  {signalHistory?.length || 0} signals
                </span>
              </CardTitle>
            </CardHeader>
            <CardContent>
              {signalsLoading ? (
                <div className="text-center py-8">
                  <i className="fas fa-spinner fa-spin text-2xl text-accent-blue mb-2"></i>
                  <p>Loading signal history...</p>
                </div>
              ) : signalHistory && signalHistory.length > 0 ? (
                <div className="space-y-4">
                  {signalHistory.map((signal: any) => (
                    <div key={signal.id} className={`border rounded-lg p-4 ${getSignalTypeColor(signal.signalType)}`}>
                      <div className="flex items-center justify-between mb-2">
                        <div className="flex items-center space-x-4">
                          <span className="font-medium">{signal.symbol}</span>
                          <span className="text-xs">
                            {signal.signalType.toUpperCase()}
                          </span>
                          <span className="text-xs text-muted">
                            {new Date(signal.createdAt).toLocaleDateString()}
                          </span>
                        </div>
                        <span className="text-xs text-muted">
                          Confidence: {Math.round(signal.confidence * 100)}%
                        </span>
                      </div>
                      
                      <div className="grid grid-cols-4 gap-4 text-sm">
                        <div>
                          <span className="text-xs">Entry:</span> {signal.entry.toFixed(4)}
                        </div>
                        <div>
                          <span className="text-xs">SL:</span> {signal.stopLoss.toFixed(4)}
                        </div>
                        <div>
                          <span className="text-xs">TP1:</span> {signal.takeProfit1.toFixed(4)}
                        </div>
                        <div>
                          <span className="text-xs">TP2:</span> {signal.takeProfit2?.toFixed(4) || 'N/A'}
                        </div>
                      </div>
                    </div>
                  ))}
                </div>
              ) : (
                <div className="text-center text-muted py-8">
                  <i className="fas fa-signal text-3xl mb-2 opacity-50"></i>
                  <p>No expired signals found</p>
                  <p className="text-xs">Expired signals will appear here</p>
                </div>
              )}
            </CardContent>
          </Card>
        )}

        {/* Patterns History */}
        {selectedTab === 'patterns' && (
          <Card className="bg-secondary border-border">
            <CardHeader>
              <CardTitle className="flex items-center justify-between">
                <span>Completed Patterns</span>
                <span className="text-sm text-muted">
                  {patternHistory?.length || 0} patterns
                </span>
              </CardTitle>
            </CardHeader>
            <CardContent>
              {patternsLoading ? (
                <div className="text-center py-8">
                  <i className="fas fa-spinner fa-spin text-2xl text-accent-blue mb-2"></i>
                  <p>Loading pattern history...</p>
                </div>
              ) : patternHistory && patternHistory.length > 0 ? (
                <div className="space-y-4">
                  {patternHistory.map((pattern: any) => (
                    <div key={pattern.id} className="bg-primary border border-border rounded-lg p-4">
                      <div className="flex items-center justify-between mb-2">
                        <div className="flex items-center space-x-4">
                          <span className="font-medium">{pattern.symbol}</span>
                          <span className="text-xs">
                            {pattern.patternType.toUpperCase()}
                          </span>
                          <span className={`text-xs px-2 py-1 rounded ${getPatternStatusColor(pattern.status)}`}>
                            {pattern.direction.toUpperCase()}
                          </span>
                          <span className="text-xs text-muted">
                            {new Date(pattern.completedAt).toLocaleDateString()}
                          </span>
                        </div>
                        <span className="text-xs text-muted">
                          Score: {Math.round(pattern.score)}%
                        </span>
                      </div>
                      
                      <div className="grid grid-cols-4 gap-4 text-sm text-muted">
                        <div>
                          <span className="text-xs">Entry:</span> {pattern.entry?.toFixed(4) || 'N/A'}
                        </div>
                        <div>
                          <span className="text-xs">SL:</span> {pattern.stopLoss?.toFixed(4) || 'N/A'}
                        </div>
                        <div>
                          <span className="text-xs">TP1:</span> {pattern.takeProfit1?.toFixed(4) || 'N/A'}
                        </div>
                        <div>
                          <span className="text-xs">TP2:</span> {pattern.takeProfit2?.toFixed(4) || 'N/A'}
                        </div>
                      </div>
                    </div>
                  ))}
                </div>
              ) : (
                <div className="text-center text-muted py-8">
                  <i className="fas fa-chart-area text-3xl mb-2 opacity-50"></i>
                  <p>No completed patterns found</p>
                  <p className="text-xs">Completed patterns will appear here</p>
                </div>
              )}
            </CardContent>
          </Card>
        )}

        {/* Analytics Tab */}
        {selectedTab === 'analytics' && (
          <AnalyticsDashboard />
        )}

        {selectedTab === 'performance' && (
          <PerformanceDashboard />
        )}
      </div>
    </div>
  );
}
