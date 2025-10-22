import { useState } from "react";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { useToast } from "@/hooks/use-toast";

interface TradeExecutionModalProps {
  signal: any;
  isOpen: boolean;
  onClose: () => void;
}

export default function TradeExecutionModal({ signal, isOpen, onClose }: TradeExecutionModalProps) {
  const { toast } = useToast();
  const queryClient = useQueryClient();
  
  const [positionSize, setPositionSize] = useState(100);
  const [riskPercentage, setRiskPercentage] = useState(2);
  const [isCalculating, setIsCalculating] = useState(false);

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
      onClose();
    },
    onError: () => {
      toast({
        title: "Execution Failed",
        description: "Failed to execute trade",
        variant: "destructive"
      });
    }
  });

  const calculatePositionSize = () => {
    if (!signal) return { calculatedSize: 0, riskAmount: 0, stopLossDistance: 0 };
    
    const riskAmount = positionSize * (riskPercentage / 100);
    const stopLossDistance = Math.abs(signal.entry - signal.stopLoss);
    const calculatedSize = riskAmount / stopLossDistance;
    
    return { calculatedSize, riskAmount, stopLossDistance };
  };

  const { calculatedSize, riskAmount, stopLossDistance } = calculatePositionSize();

  const getSignalTypeColor = (signalType: string) => {
    switch (signalType) {
      case 'buy': return 'text-success';
      case 'sell': return 'text-error';
      case 'reversal_alert': return 'text-warning';
      default: return 'text-muted';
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

  const handleExecute = () => {
    if (signal) {
      executeTradeMutation.mutate({
        signalId: signal.id,
        positionSize,
        riskPercentage
      });
    }
  };

  if (!isOpen || !signal) return null;

  return (
    <div className="fixed inset-0 bg-black/50 flex items-center justify-center z-50 p-4">
      <Card className="bg-secondary border-border w-full max-w-2xl">
        <CardHeader>
          <CardTitle className="flex items-center justify-between">
            <span className="flex items-center space-x-2">
              <i className="fas fa-play text-accent-blue"></i>
              <span>Execute Trade</span>
            </span>
            <Button variant="ghost" onClick={onClose}>
              <i className="fas fa-times"></i>
            </Button>
          </CardTitle>
        </CardHeader>
        
        <CardContent className="space-y-6">
          {/* Signal Information */}
          <div className="bg-primary border border-border rounded-lg p-4">
            <div className="flex items-center justify-between mb-4">
              <div>
                <h3 className="font-semibold text-lg">{signal.symbol}</h3>
                <span className={`font-medium ${getSignalTypeColor(signal.signalType)}`}>
                  {getSignalTypeLabel(signal.signalType)}
                </span>
              </div>
              <div className="text-right">
                <div className="text-sm text-muted">Confidence</div>
                <div className="font-bold text-lg">
                  {Math.round(signal.confidence * 100)}%
                </div>
              </div>
            </div>
            
            <div className="grid grid-cols-2 md:grid-cols-4 gap-4 text-sm">
              <div>
                <div className="text-muted">Entry</div>
                <div className="font-medium text-accent-blue">{signal.entry.toFixed(4)}</div>
              </div>
              <div>
                <div className="text-muted">Stop Loss</div>
                <div className="font-medium text-error">{signal.stopLoss.toFixed(4)}</div>
              </div>
              <div>
                <div className="text-muted">Take Profit 1</div>
                <div className="font-medium text-success">{signal.takeProfit1.toFixed(4)}</div>
              </div>
              <div>
                <div className="text-muted">Take Profit 2</div>
                <div className="font-medium text-success">
                  {signal.takeProfit2?.toFixed(4) || 'N/A'}
                </div>
              </div>
            </div>
          </div>

          {/* Trade Configuration */}
          <div className="space-y-4">
            <h4 className="font-semibold">Trade Configuration</h4>
            
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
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
                  placeholder="Enter position size"
                />
                <p className="text-xs text-muted mt-1">
                  Total amount to invest in this trade
                </p>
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
                  placeholder="Enter risk percentage"
                />
                <p className="text-xs text-muted mt-1">
                  Percentage of position to risk
                </p>
              </div>
            </div>
          </div>

          {/* Risk Calculation */}
          <div className="bg-warning/10 border border-warning/30 rounded-lg p-4">
            <h4 className="font-semibold text-warning mb-3">
              <i className="fas fa-calculator mr-2"></i>
              Risk Calculation
            </h4>
            
            <div className="grid grid-cols-1 md:grid-cols-3 gap-4 text-sm">
              <div>
                <div className="text-muted">Risk Amount</div>
                <div className="font-medium text-warning">
                  ${riskAmount.toFixed(2)}
                </div>
              </div>
              <div>
                <div className="text-muted">Stop Loss Distance</div>
                <div className="font-medium">
                  {stopLossDistance.toFixed(4)} USDT
                </div>
              </div>
              <div>
                <div className="text-muted">Calculated Position Size</div>
                <div className="font-medium text-accent-blue">
                  {calculatedSize.toFixed(4)} units
                </div>
              </div>
            </div>
            
            <div className="mt-3 p-3 bg-primary border border-border rounded">
              <div className="text-xs text-muted mb-1">Risk/Reward Analysis</div>
              <div className="text-sm">
                <div className="flex justify-between">
                  <span>Potential Loss:</span>
                  <span className="text-error">${riskAmount.toFixed(2)}</span>
                </div>
                <div className="flex justify-between">
                  <span>Potential Profit (TP1):</span>
                  <span className="text-success">
                    ${(Math.abs(signal.takeProfit1 - signal.entry) * calculatedSize).toFixed(2)}
                  </span>
                </div>
                <div className="flex justify-between font-medium">
                  <span>Risk/Reward Ratio:</span>
                  <span>
                    1:{((Math.abs(signal.takeProfit1 - signal.entry) * calculatedSize) / riskAmount).toFixed(2)}
                  </span>
                </div>
              </div>
            </div>
          </div>

          {/* Warning for High Risk */}
          {riskPercentage > 5 && (
            <div className="bg-error/10 border border-error/30 rounded-lg p-3">
              <div className="flex items-center space-x-2 text-error">
                <i className="fas fa-exclamation-triangle"></i>
                <span className="font-medium">High Risk Warning</span>
              </div>
              <p className="text-sm text-muted mt-1">
                You are risking more than 5% of your position. Consider reducing your risk percentage.
              </p>
            </div>
          )}

          {/* Action Buttons */}
          <div className="flex space-x-3">
            <Button
              variant="outline"
              onClick={onClose}
              className="flex-1"
            >
              Cancel
            </Button>
            <Button
              onClick={handleExecute}
              disabled={executeTradeMutation.isPending || calculatedSize <= 0}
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
  );
}
