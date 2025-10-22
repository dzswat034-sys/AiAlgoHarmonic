import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";

interface PatternDetailModalProps {
  patternId: string;
  isOpen: boolean;
  onClose: () => void;
}

export default function PatternDetailModal({ patternId, isOpen, onClose }: PatternDetailModalProps) {
  const [selectedTimeframe, setSelectedTimeframe] = useState("1h");

  // Fetch pattern details
  const { data: pattern, isLoading } = useQuery({
    queryKey: ['/api/patterns', patternId],
    enabled: isOpen && !!patternId,
    queryFn: async () => {
      const response = await fetch(`/api/patterns/${patternId}`);
      if (!response.ok) throw new Error('Failed to fetch pattern details');
      return response.json();
    }
  });

  if (!isOpen) return null;

  const getDirectionColor = (direction: string) => {
    return direction === 'bullish' ? 'text-success' : 'text-error';
  };

  const getStatusColor = (status: string) => {
    switch (status) {
      case 'complete': return 'bg-success/20 text-success';
      case 'forming': return 'bg-warning/20 text-warning';
      case 'expired': return 'bg-error/20 text-error';
      default: return 'bg-muted/20 text-muted';
    }
  };

  const formatPrice = (price: any) => {
    if (typeof price === 'object' && price?.price) {
      return price.price.toFixed(4);
    }
    return typeof price === 'number' ? price.toFixed(4) : 'N/A';
  };

  const calculateFibonacciLevels = (pattern: any) => {
    if (!pattern.pointX || !pattern.pointA || !pattern.pointB || !pattern.pointC) return null;
    
    const pointX = typeof pattern.pointX === 'object' ? pattern.pointX.price : pattern.pointX;
    const pointA = typeof pattern.pointA === 'object' ? pattern.pointA.price : pattern.pointA;
    const pointB = typeof pattern.pointB === 'object' ? pattern.pointB.price : pattern.pointB;
    const pointC = typeof pattern.pointC === 'object' ? pattern.pointC.price : pattern.pointC;
    
    const AB = Math.abs(pointA - pointB);
    const BC = Math.abs(pointB - pointC);
    
    return {
      '23.6%': pointC + (AB * 0.236),
      '38.2%': pointC + (AB * 0.382),
      '50%': pointC + (AB * 0.5),
      '61.8%': pointC + (AB * 0.618),
      '78.6%': pointC + (AB * 0.786),
      '100%': pointC + AB
    };
  };

  const fibonacciLevels = pattern ? calculateFibonacciLevels(pattern) : null;

  return (
    <div className="fixed inset-0 bg-black/50 flex items-center justify-center z-50 p-4">
      <Card className="bg-secondary border-border w-full max-w-4xl max-h-[90vh] overflow-y-auto">
        <CardHeader className="flex flex-row items-center justify-between">
          <CardTitle className="flex items-center space-x-2">
            <i className="fas fa-chart-area text-accent-blue"></i>
            <span>Pattern Details</span>
            {pattern && (
              <Badge className={getStatusColor(pattern.status)}>
                {pattern.status.toUpperCase()}
              </Badge>
            )}
          </CardTitle>
          <Button variant="ghost" onClick={onClose}>
            <i className="fas fa-times"></i>
          </Button>
        </CardHeader>
        
        <CardContent className="space-y-6">
          {isLoading ? (
            <div className="text-center py-8">
              <i className="fas fa-spinner fa-spin text-2xl text-accent-blue mb-2"></i>
              <p>Loading pattern details...</p>
            </div>
          ) : pattern ? (
            <>
              {/* Pattern Overview */}
              <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                <div className="bg-primary border border-border rounded-lg p-4">
                  <div className="text-sm text-muted mb-1">Symbol</div>
                  <div className="font-bold text-lg">{pattern.symbol}</div>
                </div>
                <div className="bg-primary border border-border rounded-lg p-4">
                  <div className="text-sm text-muted mb-1">Pattern Type</div>
                  <div className="font-bold text-lg">{pattern.patternType}</div>
                </div>
                <div className="bg-primary border border-border rounded-lg p-4">
                  <div className="text-sm text-muted mb-1">Direction</div>
                  <div className={`font-bold text-lg ${getDirectionColor(pattern.direction)}`}>
                    {pattern.direction.toUpperCase()}
                  </div>
                </div>
              </div>

              {/* Pattern Points */}
              <div className="bg-primary border border-border rounded-lg p-4">
                <h4 className="font-semibold mb-4">Pattern Points</h4>
                <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
                  <div>
                    <div className="text-sm text-muted">Point X</div>
                    <div className="font-medium">{formatPrice(pattern.pointX)}</div>
                    <div className="text-xs text-muted">
                      {pattern.pointX?.timestamp ? new Date(pattern.pointX.timestamp).toLocaleString() : 'N/A'}
                    </div>
                  </div>
                  <div>
                    <div className="text-sm text-muted">Point A</div>
                    <div className="font-medium">{formatPrice(pattern.pointA)}</div>
                    <div className="text-xs text-muted">
                      {pattern.pointA?.timestamp ? new Date(pattern.pointA.timestamp).toLocaleString() : 'N/A'}
                    </div>
                  </div>
                  <div>
                    <div className="text-sm text-muted">Point B</div>
                    <div className="font-medium">{formatPrice(pattern.pointB)}</div>
                    <div className="text-xs text-muted">
                      {pattern.pointB?.timestamp ? new Date(pattern.pointB.timestamp).toLocaleString() : 'N/A'}
                    </div>
                  </div>
                  <div>
                    <div className="text-sm text-muted">Point C</div>
                    <div className="font-medium">{formatPrice(pattern.pointC)}</div>
                    <div className="text-xs text-muted">
                      {pattern.pointC?.timestamp ? new Date(pattern.pointC.timestamp).toLocaleString() : 'N/A'}
                    </div>
                  </div>
                </div>
                
                {pattern.pointD && (
                  <div className="mt-4">
                    <div className="text-sm text-muted">Point D (Completion)</div>
                    <div className="font-medium">{formatPrice(pattern.pointD)}</div>
                    <div className="text-xs text-muted">
                      {pattern.pointD?.timestamp ? new Date(pattern.pointD.timestamp).toLocaleString() : 'N/A'}
                    </div>
                  </div>
                )}
              </div>

              {/* Trading Levels */}
              {(pattern.entry || pattern.stopLoss || pattern.takeProfit1) && (
                <div className="bg-primary border border-border rounded-lg p-4">
                  <h4 className="font-semibold mb-4">Trading Levels</h4>
                  <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
                    {pattern.entry && (
                      <div>
                        <div className="text-sm text-muted">Entry</div>
                        <div className="font-medium text-accent-blue">{pattern.entry.toFixed(4)}</div>
                      </div>
                    )}
                    {pattern.stopLoss && (
                      <div>
                        <div className="text-sm text-muted">Stop Loss</div>
                        <div className="font-medium text-error">{pattern.stopLoss.toFixed(4)}</div>
                      </div>
                    )}
                    {pattern.takeProfit1 && (
                      <div>
                        <div className="text-sm text-muted">Take Profit 1</div>
                        <div className="font-medium text-success">{pattern.takeProfit1.toFixed(4)}</div>
                      </div>
                    )}
                    {pattern.takeProfit2 && (
                      <div>
                        <div className="text-sm text-muted">Take Profit 2</div>
                        <div className="font-medium text-success">{pattern.takeProfit2.toFixed(4)}</div>
                      </div>
                    )}
                  </div>
                </div>
              )}

              {/* Fibonacci Levels */}
              {fibonacciLevels && (
                <div className="bg-primary border border-border rounded-lg p-4">
                  <h4 className="font-semibold mb-4">Fibonacci Retracement Levels</h4>
                  <div className="grid grid-cols-2 md:grid-cols-3 gap-4">
                    {Object.entries(fibonacciLevels).map(([level, price]) => (
                      <div key={level} className="flex justify-between">
                        <span className="text-sm text-muted">{level}</span>
                        <span className="font-medium">{price.toFixed(4)}</span>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {/* Pattern Statistics */}
              <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                <div className="bg-primary border border-border rounded-lg p-4">
                  <div className="text-sm text-muted mb-1">Pattern Score</div>
                  <div className="font-bold text-2xl">{Math.round(pattern.score)}%</div>
                </div>
                <div className="bg-primary border border-border rounded-lg p-4">
                  <div className="text-sm text-muted mb-1">Created</div>
                  <div className="font-medium">
                    {new Date(pattern.createdAt).toLocaleDateString()}
                  </div>
                </div>
                {pattern.completionProbability && (
                  <div className="bg-primary border border-border rounded-lg p-4">
                    <div className="text-sm text-muted mb-1">Completion Probability</div>
                    <div className="font-bold text-2xl">
                      {Math.round(pattern.completionProbability * 100)}%
                    </div>
                  </div>
                )}
              </div>

              {/* AI Prediction for Forming Patterns */}
              {pattern.status === 'forming' && pattern.predictedPointD && (
                <div className="bg-accent-blue/10 border border-accent-blue/30 rounded-lg p-4">
                  <h4 className="font-semibold text-accent-blue mb-2">
                    <i className="fas fa-robot mr-2"></i>
                    AI Prediction
                  </h4>
                  <div className="text-sm">
                    <div className="mb-2">
                      <span className="text-muted">Predicted Point D:</span>
                      <span className="font-medium ml-2">
                        {formatPrice(pattern.predictedPointD)}
                      </span>
                    </div>
                    {pattern.completionProbability && (
                      <div>
                        <span className="text-muted">Confidence:</span>
                        <span className="font-medium ml-2">
                          {Math.round(pattern.completionProbability * 100)}%
                        </span>
                      </div>
                    )}
                  </div>
                </div>
              )}
            </>
          ) : (
            <div className="text-center text-muted py-8">
              <i className="fas fa-exclamation-triangle text-3xl mb-2 opacity-50"></i>
              <p>Pattern not found</p>
            </div>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
