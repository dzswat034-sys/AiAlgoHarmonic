import { useState } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { useToast } from "@/hooks/use-toast";
import { useLocation } from "wouter";

export default function Signals() {
  const [, setLocation] = useLocation();
  const { toast } = useToast();
  const queryClient = useQueryClient();
  
  const [selectedStatus, setSelectedStatus] = useState('all');
  const [selectedSymbol, setSelectedSymbol] = useState('all');
  const [executeModalOpen, setExecuteModalOpen] = useState(false);
  const [selectedSignal, setSelectedSignal] = useState<any>(null);
  const [positionSize, setPositionSize] = useState(100);
  const [riskPercentage, setRiskPercentage] = useState(2);

  // Fetch all signals
  const { data: signals, isLoading } = useQuery({
    queryKey: ['/api/signals'],
    queryFn: async () => {
      const response = await fetch('/api/signals');
      if (!response.ok) throw new Error('Failed to fetch signals');
      return response.json();
    }
  });

  // Execute trade mutation
  const executeTradeMutation = useMutation({
    mutationFn: async ({ signalId, positionSize, riskPercentage }: any) => {
      const response = await fetch('/api/trades/execute', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ signalId, positionSize, riskPercentage })
      });
      
      if (!response.ok) throw new Error('Failed to execute trade');
      return response.json();
    },
    onSuccess: () => {
      toast({
        title: "Trade Executed",
        description: "Trade has been successfully opened",
      });
      queryClient.invalidateQueries({ queryKey: ['/api/signals'] });
      queryClient.invalidateQueries({ queryKey: ['/api/trades'] });
      setExecuteModalOpen(false);
    },
    onError: () => {
      toast({
        title: "Execution Failed",
        description: "Failed to execute trade",
        variant: "destructive"
      });
    }
  });

  // Update signal mutation
  const updateSignalMutation = useMutation({
    mutationFn: async ({ id, updates }: { id: string; updates: any }) => {
      const response = await fetch(`/api/signals/${id}`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(updates)
      });
      
      if (!response.ok) throw new Error('Failed to update signal');
      return response.json();
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['/api/signals'] });
    }
  });

  const filteredSignals = signals?.filter((signal: any) => {
    if (selectedStatus !== 'all' && signal.status !== selectedStatus) return false;
    if (selectedSymbol !== 'all' && signal.symbol !== selectedSymbol) return false;
    return true;
  }) || [];

  const getSignalTypeColor = (signalType: string) => {
    switch (signalType) {
      case 'buy': return 'bg-success/10 border-success/30';
      case 'sell': return 'bg-error/10 border-error/30';
      case 'reversal_alert': return 'bg-warning/10 border-warning/30';
      default: return 'bg-muted/10 border-muted/30';
    }
  };

  const getSignalTypeLabel = (signalType: string) => {
    switch (signalType) {
      case 'buy': return 'BUY SIGNAL';
      case 'sell': return 'SELL SIGNAL';
      case 'reversal_alert': return 'REVERSAL ALERT';
      default: return signalType.toUpperCase();
    }
  };

  const getSignalTypeLabelColor = (signalType: string) => {
    switch (signalType) {
      case 'buy': return 'text-success';
      case 'sell': return 'text-error';
      case 'reversal_alert': return 'text-warning';
      default: return 'text-muted';
    }
  };

  const getStatusColor = (status: string) => {
    switch (status) {
      case 'active': return 'bg-success/20 text-success';
      case 'executed': return 'bg-accent-blue/20 text-accent-blue';
      case 'expired': return 'bg-error/20 text-error';
      default: return 'bg-muted/20 text-muted';
    }
  };

  const handleExecuteTrade = (signal: any) => {
    setSelectedSignal(signal);
    setExecuteModalOpen(true);
  };

  const confirmExecute = () => {
    if (selectedSignal) {
      executeTradeMutation.mutate({
        signalId: selectedSignal.id,
        positionSize,
        riskPercentage
      });
    }
  };

  const dismissSignal = (signal: any) => {
    updateSignalMutation.mutate({
      id: signal.id,
      updates: { status: 'expired' }
    });
  };

  const copyToClipboard = async (signal: any) => {
    try {
      let message = `🚨 ${getSignalTypeLabel(signal.signalType)} 🚨\n\n`;
      message += `Symbol: ${signal.symbol}\n`;
      message += `Entry: ${signal.entry.toFixed(4)}\n`;
      
      if (signal.signalType !== 'reversal_alert') {
        message += `Stop Loss: ${signal.stopLoss.toFixed(4)}\n`;
        message += `Take Profit 1: ${signal.takeProfit1.toFixed(4)}\n`;
        
        if (signal.takeProfit2) {
          message += `Take Profit 2: ${signal.takeProfit2.toFixed(4)}\n`;
        }
        
        const riskReward = Math.abs(signal.takeProfit1 - signal.entry) / Math.abs(signal.entry - signal.stopLoss);
        message += `Risk/Reward: 1:${riskReward.toFixed(2)}\n`;
      }
      
      message += `Confidence: ${Math.round(signal.confidence * 100)}%\n`;
      message += `\nGenerated: ${new Date(signal.createdAt).toLocaleString()}`;
      
      await navigator.clipboard.writeText(message);
      toast({
        title: "Signal Copied",
        description: "Signal has been copied to clipboard",
      });
    } catch (error) {
      toast({
        title: "Copy Failed",
        description: "Failed to copy signal to clipboard",
        variant: "destructive"
      });
    }
  };

  const symbols = [...new Set(signals?.map((s: any) => s.symbol) || [])];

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
              <i className="fas fa-signal text-white text-xl"></i>
            </div>
            <h1 className="text-2xl font-bold bg-gradient-to-r from-accent-blue to-accent-pink bg-clip-text text-transparent">
              Trading Signals
            </h1>
          </div>
          
          <div className="flex items-center space-x-4">
            <Button
              variant="outline"
              onClick={() => {
                if (filteredSignals.length > 0) {
                  const csvContent = [
                    'Symbol,Type,Entry,Stop Loss,Take Profit 1,Take Profit 2,Confidence,Status,Created',
                    ...filteredSignals.map((signal: any) => 
                      `${signal.symbol},${signal.signalType},${signal.entry},${signal.stopLoss},${signal.takeProfit1},${signal.takeProfit2 || ''},${Math.round(signal.confidence * 100)}%,${signal.status},${new Date(signal.createdAt).toLocaleString()}`
                    )
                  ].join('\n');
                  
                  const blob = new Blob([csvContent], { type: 'text/csv' });
                  const url = window.URL.createObjectURL(blob);
                  const a = document.createElement('a');
                  a.href = url;
                  a.download = 'signals.csv';
                  a.click();
                  window.URL.revokeObjectURL(url);
                }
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
        
        {/* Filters */}
        <Card className="bg-secondary border-border mb-6">
          <CardContent className="p-4">
            <div className="flex items-center space-x-4">
              <div>
                <Label htmlFor="status-filter">Status</Label>
                <Select value={selectedStatus} onValueChange={setSelectedStatus}>
                  <SelectTrigger className="w-32">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="all">All</SelectItem>
                    <SelectItem value="active">Active</SelectItem>
                    <SelectItem value="executed">Executed</SelectItem>
                    <SelectItem value="expired">Expired</SelectItem>
                  </SelectContent>
                </Select>
              </div>
              
              <div>
                <Label htmlFor="symbol-filter">Symbol</Label>
                <Select value={selectedSymbol} onValueChange={setSelectedSymbol}>
                  <SelectTrigger className="w-32">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="all">All</SelectItem>
                    {symbols.map(symbol => (
                      <SelectItem key={symbol} value={symbol}>{symbol}</SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
              
              <div className="flex-1"></div>
              
              <div className="text-sm text-muted">
                {filteredSignals.length} signals
              </div>
            </div>
          </CardContent>
        </Card>

        {/* Signals List */}
        <Card className="bg-secondary border-border">
          <CardHeader>
            <CardTitle>All Signals</CardTitle>
          </CardHeader>
          <CardContent>
            {isLoading ? (
              <div className="text-center py-8">
                <i className="fas fa-spinner fa-spin text-2xl text-accent-blue mb-2"></i>
                <p>Loading signals...</p>
              </div>
            ) : filteredSignals.length > 0 ? (
              <div className="space-y-4">
                {filteredSignals.map((signal: any) => (
                  <div 
                    key={signal.id}
                    className={`${getSignalTypeColor(signal.signalType)} border rounded-lg p-4`}
                  >
                    <div className="flex items-center justify-between mb-2">
                      <div className="flex items-center space-x-4">
                        <span className={`font-medium ${getSignalTypeLabelColor(signal.signalType)}`}>
                          {getSignalTypeLabel(signal.signalType)}
                        </span>
                        <span className="font-medium">{signal.symbol}</span>
                        <span className={`text-xs px-2 py-1 rounded ${getStatusColor(signal.status)}`}>
                          {signal.status.toUpperCase()}
                        </span>
                        <span className="text-xs text-muted">
                          {new Date(signal.createdAt).toLocaleString()}
                        </span>
                      </div>
                      
                      <div className="flex items-center space-x-2">
                        {signal.status === 'active' && (
                          <Button
                            size="sm"
                            onClick={() => handleExecuteTrade(signal)}
                            className="bg-accent-blue hover:bg-accent-blue/80"
                          >
                            <i className="fas fa-play mr-1"></i>
                            Execute
                          </Button>
                        )}
                        
                        <Button
                          variant="ghost"
                          size="sm"
                          onClick={() => copyToClipboard(signal)}
                        >
                          <i className="fas fa-copy"></i>
                        </Button>
                        
                        {signal.status === 'active' && (
                          <Button
                            variant="ghost"
                            size="sm"
                            onClick={() => dismissSignal(signal)}
                            className="text-error hover:text-error/80"
                          >
                            <i className="fas fa-times"></i>
                          </Button>
                        )}
                      </div>
                    </div>
                    
                    <div className="grid grid-cols-4 gap-4 text-sm text-muted">
                      <div>
                        <span className="text-accent-blue">Entry:</span> {signal.entry.toFixed(4)}
                      </div>
                      <div>
                        <span className="text-success">TP1:</span> {signal.takeProfit1.toFixed(4)}
                        {signal.takeProfit2 && (
                          <>
                            {' | '}
                            <span className="text-success">TP2:</span> {signal.takeProfit2.toFixed(4)}
                          </>
                        )}
                      </div>
                      <div>
                        <span className="text-error">SL:</span> {signal.stopLoss.toFixed(4)}
                      </div>
                      <div>
                        <span className="text-muted">Confidence:</span> {Math.round(signal.confidence * 100)}%
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            ) : (
              <div className="text-center text-muted py-8">
                <i className="fas fa-signal text-3xl mb-2 opacity-50"></i>
                <p>No signals found</p>
                <p className="text-xs">Signals will appear here when generated</p>
              </div>
            )}
          </CardContent>
        </Card>
      </div>

      {/* Execute Trade Modal */}
      {executeModalOpen && selectedSignal && (
        <div className="fixed inset-0 bg-black/50 flex items-center justify-center z-50">
          <Card className="bg-secondary border-border w-96">
            <CardHeader>
              <CardTitle>Execute Trade</CardTitle>
            </CardHeader>
            <CardContent className="space-y-4">
              <div className="text-sm">
                <div className="font-medium mb-2">{selectedSignal.symbol} - {getSignalTypeLabel(selectedSignal.signalType)}</div>
                <div className="grid grid-cols-2 gap-2 text-xs text-muted">
                  <div>Entry: {selectedSignal.entry.toFixed(4)}</div>
                  <div>SL: {selectedSignal.stopLoss.toFixed(4)}</div>
                  <div>TP1: {selectedSignal.takeProfit1.toFixed(4)}</div>
                  <div>TP2: {selectedSignal.takeProfit2?.toFixed(4) || 'N/A'}</div>
                </div>
              </div>
              
              <div>
                <Label htmlFor="position-size">Position Size (USDT)</Label>
                <Input
                  id="position-size"
                  type="number"
                  value={positionSize}
                  onChange={(e) => setPositionSize(parseFloat(e.target.value))}
                  min="10"
                  max="10000"
                  step="10"
                />
              </div>
              
              <div>
                <Label htmlFor="risk-percentage">Risk Percentage</Label>
                <Input
                  id="risk-percentage"
                  type="number"
                  value={riskPercentage}
                  onChange={(e) => setRiskPercentage(parseFloat(e.target.value))}
                  min="0.1"
                  max="10"
                  step="0.1"
                />
              </div>
              
              <div className="flex space-x-2">
                <Button
                  variant="outline"
                  onClick={() => setExecuteModalOpen(false)}
                  className="flex-1"
                >
                  Cancel
                </Button>
                <Button
                  onClick={confirmExecute}
                  disabled={executeTradeMutation.isPending}
                  className="flex-1 bg-accent-blue hover:bg-accent-blue/80"
                >
                  {executeTradeMutation.isPending ? (
                    <>
                      <i className="fas fa-spinner fa-spin mr-2"></i>
                      Executing...
                    </>
                  ) : (
                    <>
                      <i className="fas fa-play mr-2"></i>
                      Execute Trade
                    </>
                  )}
                </Button>
              </div>
            </CardContent>
          </Card>
        </div>
      )}
    </div>
  );
}
