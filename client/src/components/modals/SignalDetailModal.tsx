import { useState } from "react";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { useToast } from "@/hooks/use-toast";

interface SignalDetailModalProps {
  signal: any;
  isOpen: boolean;
  onClose: () => void;
  onExecute?: (signal: any) => void;
}

export default function SignalDetailModal({ signal, isOpen, onClose, onExecute }: SignalDetailModalProps) {
  const { toast } = useToast();
  const queryClient = useQueryClient();
  const [copied, setCopied] = useState(false);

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
      toast({
        title: "Signal Updated",
        description: "Signal status has been updated",
      });
    },
    onError: () => {
      toast({
        title: "Update Failed",
        description: "Failed to update signal",
        variant: "destructive"
      });
    }
  });

  const getSignalTypeColor = (signalType: string) => {
    switch (signalType) {
      case 'buy': return 'bg-success/10 border-success/30 text-success';
      case 'sell': return 'bg-error/10 border-error/30 text-error';
      case 'reversal_alert': return 'bg-warning/10 border-warning/30 text-warning';
      default: return 'bg-muted/10 border-muted/30 text-muted';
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

  const getStatusColor = (status: string) => {
    switch (status) {
      case 'active': return 'bg-success/20 text-success';
      case 'executed': return 'bg-accent-blue/20 text-accent-blue';
      case 'expired': return 'bg-error/20 text-error';
      default: return 'bg-muted/20 text-muted';
    }
  };

  const formatSignalMessage = (signal: any) => {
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
    
    return message;
  };

  const copyToClipboard = async () => {
    try {
      const message = formatSignalMessage(signal);
      await navigator.clipboard.writeText(message);
      setCopied(true);
      
      toast({
        title: "Signal Copied",
        description: "Signal has been copied to clipboard",
      });
      
      setTimeout(() => setCopied(false), 2000);
    } catch (error) {
      toast({
        title: "Copy Failed",
        description: "Failed to copy signal to clipboard",
        variant: "destructive"
      });
    }
  };

  const dismissSignal = () => {
    updateSignalMutation.mutate({
      id: signal.id,
      updates: { status: 'expired' }
    });
    onClose();
  };

  const executeSignal = () => {
    if (onExecute) {
      onExecute(signal);
    }
    onClose();
  };

  if (!isOpen || !signal) return null;

  const riskReward = signal.signalType !== 'reversal_alert' ? 
    Math.abs(signal.takeProfit1 - signal.entry) / Math.abs(signal.entry - signal.stopLoss) : 0;

  return (
    <div className="fixed inset-0 bg-black/50 flex items-center justify-center z-50 p-4">
      <Card className="bg-secondary border-border w-full max-w-2xl">
        <CardHeader className="flex flex-row items-center justify-between">
          <CardTitle className="flex items-center space-x-2">
            <i className="fas fa-signal text-accent-blue"></i>
            <span>Signal Details</span>
            <Badge className={getStatusColor(signal.status)}>
              {signal.status.toUpperCase()}
            </Badge>
          </CardTitle>
          <Button variant="ghost" onClick={onClose}>
            <i className="fas fa-times"></i>
          </Button>
        </CardHeader>
        
        <CardContent className="space-y-6">
          {/* Signal Header */}
          <div className={`${getSignalTypeColor(signal.signalType)} border rounded-lg p-4`}>
            <div className="flex items-center justify-between mb-2">
              <div className="flex items-center space-x-4">
                <span className="font-bold text-lg">{signal.symbol}</span>
                <span className="font-medium">
                  {getSignalTypeLabel(signal.signalType)}
                </span>
              </div>
              <div className="text-right">
                <div className="text-sm text-muted">Confidence</div>
                <div className="font-bold text-xl">
                  {Math.round(signal.confidence * 100)}%
                </div>
              </div>
            </div>
            
            <div className="text-sm text-muted">
              Generated: {new Date(signal.createdAt).toLocaleString()}
            </div>
          </div>

          {/* Trading Levels */}
          {signal.signalType !== 'reversal_alert' && (
            <div className="bg-primary border border-border rounded-lg p-4">
              <h4 className="font-semibold mb-4">Trading Levels</h4>
              <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
                <div>
                  <div className="text-sm text-muted">Entry Price</div>
                  <div className="font-bold text-lg text-accent-blue">
                    {signal.entry.toFixed(4)}
                  </div>
                </div>
                <div>
                  <div className="text-sm text-muted">Stop Loss</div>
                  <div className="font-bold text-lg text-error">
                    {signal.stopLoss.toFixed(4)}
                  </div>
                </div>
                <div>
                  <div className="text-sm text-muted">Take Profit 1</div>
                  <div className="font-bold text-lg text-success">
                    {signal.takeProfit1.toFixed(4)}
                  </div>
                </div>
                <div>
                  <div className="text-sm text-muted">Take Profit 2</div>
                  <div className="font-bold text-lg text-success">
                    {signal.takeProfit2?.toFixed(4) || 'N/A'}
                  </div>
                </div>
              </div>
            </div>
          )}

          {/* Risk/Reward Analysis */}
          {signal.signalType !== 'reversal_alert' && (
            <div className="bg-primary border border-border rounded-lg p-4">
              <h4 className="font-semibold mb-4">Risk/Reward Analysis</h4>
              <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                <div>
                  <div className="text-sm text-muted">Risk Amount</div>
                  <div className="font-bold text-lg text-error">
                    {Math.abs(signal.entry - signal.stopLoss).toFixed(4)} USDT
                  </div>
                </div>
                <div>
                  <div className="text-sm text-muted">Reward (TP1)</div>
                  <div className="font-bold text-lg text-success">
                    {Math.abs(signal.takeProfit1 - signal.entry).toFixed(4)} USDT
                  </div>
                </div>
                <div>
                  <div className="text-sm text-muted">Risk/Reward Ratio</div>
                  <div className="font-bold text-lg">
                    1:{riskReward.toFixed(2)}
                  </div>
                </div>
              </div>
              
              {signal.takeProfit2 && (
                <div className="mt-4 pt-4 border-t border-border">
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                    <div>
                      <div className="text-sm text-muted">Reward (TP2)</div>
                      <div className="font-bold text-lg text-success">
                        {Math.abs(signal.takeProfit2 - signal.entry).toFixed(4)} USDT
                      </div>
                    </div>
                    <div>
                      <div className="text-sm text-muted">Extended R/R Ratio</div>
                      <div className="font-bold text-lg">
                        1:{((Math.abs(signal.takeProfit2 - signal.entry)) / Math.abs(signal.entry - signal.stopLoss)).toFixed(2)}
                      </div>
                    </div>
                  </div>
                </div>
              )}
            </div>
          )}

          {/* Reversal Alert Info */}
          {signal.signalType === 'reversal_alert' && (
            <div className="bg-warning/10 border border-warning/30 rounded-lg p-4">
              <h4 className="font-semibold text-warning mb-2">
                <i className="fas fa-exclamation-triangle mr-2"></i>
                Reversal Alert
              </h4>
              <p className="text-sm text-muted">
                This signal indicates a potential trend reversal. Consider closing opposite positions for {signal.symbol}.
              </p>
            </div>
          )}

          {/* Signal Performance (if available) */}
          <div className="bg-primary border border-border rounded-lg p-4">
            <h4 className="font-semibold mb-4">Signal Information</h4>
            <div className="grid grid-cols-2 md:grid-cols-4 gap-4 text-sm">
              <div>
                <div className="text-muted">Signal ID</div>
                <div className="font-medium font-mono text-xs">
                  {signal.id.slice(0, 8)}...
                </div>
              </div>
              <div>
                <div className="text-muted">Status</div>
                <div className="font-medium">
                  {signal.status.charAt(0).toUpperCase() + signal.status.slice(1)}
                </div>
              </div>
              <div>
                <div className="text-muted">Age</div>
                <div className="font-medium">
                  {Math.floor((Date.now() - new Date(signal.createdAt).getTime()) / (1000 * 60))} minutes
                </div>
              </div>
              <div>
                <div className="text-muted">Direction</div>
                <div className="font-medium">
                  {signal.signalType === 'buy' ? 'Long' : signal.signalType === 'sell' ? 'Short' : 'Alert'}
                </div>
              </div>
            </div>
          </div>

          {/* Action Buttons */}
          <div className="flex flex-wrap gap-3">
            {signal.status === 'active' && onExecute && (
              <Button
                onClick={executeSignal}
                className="bg-accent-blue hover:bg-accent-blue/80"
              >
                <i className="fas fa-play mr-2"></i>
                Execute Trade
              </Button>
            )}
            
            <Button
              variant="outline"
              onClick={copyToClipboard}
              disabled={copied}
            >
              {copied ? (
                <>
                  <i className="fas fa-check mr-2"></i>
                  Copied!
                </>
              ) : (
                <>
                  <i className="fas fa-copy mr-2"></i>
                  Copy to Telegram
                </>
              )}
            </Button>
            
            {signal.status === 'active' && (
              <Button
                variant="outline"
                onClick={dismissSignal}
                disabled={updateSignalMutation.isPending}
                className="text-error hover:text-error/80 border-error/30 hover:border-error/50"
              >
                {updateSignalMutation.isPending ? (
                  <>
                    <i className="fas fa-spinner fa-spin mr-2"></i>
                    Dismissing...
                  </>
                ) : (
                  <>
                    <i className="fas fa-times mr-2"></i>
                    Dismiss Signal
                  </>
                )}
              </Button>
            )}
            
            <Button
              variant="outline"
              onClick={onClose}
              className="ml-auto"
            >
              Close
            </Button>
          </div>
        </CardContent>
      </Card>
    </div>
  );
}
