import { useState, useEffect } from 'react';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Progress } from '@/components/ui/progress';

interface PatternStatus {
  id: string;
  symbol: string;
  status: 'forming' | 'approaching' | 'completing' | 'complete' | 'failed';
  completionDistance: number;
  completionProbability: number;
  lastUpdate: string;
  fibonacciLevels: {
    pointD: number;
    retracement: number;
    extension: number;
  };
  alerts: {
    approaching: boolean;
    completing: boolean;
    completed: boolean;
    failed: boolean;
  };
}

interface MonitorStatus {
  isRunning: boolean;
  patternCount: number;
  patterns: PatternStatus[];
}

export default function PatternMonitor() {
  const [monitorStatus, setMonitorStatus] = useState<MonitorStatus | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
  const fetchMonitorStatus = async () => {
    try {
      const response = await fetch('/api/patterns/monitor/status');
      const text = await response.text();
      
      // Check if response is HTML (Vite dev server)
      if (text.startsWith('<!DOCTYPE html>')) {
        console.warn('API endpoint not available, using fallback status');
        setMonitorStatus({
          isRunning: false,
          patternCount: 0,
          patterns: []
        });
        return;
      }
      
      const data = JSON.parse(text);
      setMonitorStatus(data);
    } catch (error) {
      console.error('Error fetching pattern monitor status:', error);
      setMonitorStatus({
        isRunning: false,
        patternCount: 0,
        patterns: []
      });
    } finally {
      setLoading(false);
    }
  };

    fetchMonitorStatus();
    const interval = setInterval(fetchMonitorStatus, 10000); // Update every 10 seconds

    return () => clearInterval(interval);
  }, []);

  const getStatusColor = (status: string) => {
    switch (status) {
      case 'forming': return 'bg-muted/10 text-muted';
      case 'approaching': return 'bg-yellow-500/10 text-yellow-600';
      case 'completing': return 'bg-orange-500/10 text-orange-600';
      case 'complete': return 'bg-green-500/10 text-green-600';
      case 'failed': return 'bg-red-500/10 text-red-600';
      default: return 'bg-muted/10 text-muted';
    }
  };

  const getStatusIcon = (status: string) => {
    switch (status) {
      case 'forming': return 'fas fa-circle';
      case 'approaching': return 'fas fa-exclamation-triangle';
      case 'completing': return 'fas fa-clock';
      case 'complete': return 'fas fa-check-circle';
      case 'failed': return 'fas fa-times-circle';
      default: return 'fas fa-circle';
    }
  };

  const getStatusLabel = (status: string) => {
    switch (status) {
      case 'forming': return 'Forming';
      case 'approaching': return 'Approaching';
      case 'completing': return 'Completing';
      case 'complete': return 'Complete';
      case 'failed': return 'Failed';
      default: return status;
    }
  };

  if (loading) {
    return (
      <Card className="w-full">
        <CardHeader className="pb-2">
          <CardTitle className="text-sm">Pattern Monitor</CardTitle>
        </CardHeader>
        <CardContent>
          <div className="flex items-center space-x-2">
            <div className="animate-spin rounded-full h-4 w-4 border-b-2 border-accent-blue"></div>
            <span className="text-sm text-muted">Loading...</span>
          </div>
        </CardContent>
      </Card>
    );
  }

  if (!monitorStatus) {
    return (
      <Card className="w-full">
        <CardHeader className="pb-2">
          <CardTitle className="text-sm">Pattern Monitor</CardTitle>
        </CardHeader>
        <CardContent>
          <div className="text-center text-muted">
            <i className="fas fa-exclamation-triangle text-2xl mb-2"></i>
            <p className="text-sm">Failed to load monitor status</p>
          </div>
        </CardContent>
      </Card>
    );
  }

  const activePatterns = monitorStatus.patterns.filter(p => 
    p.status === 'approaching' || p.status === 'completing'
  );

  return (
    <Card className="w-full">
      <CardHeader className="pb-2">
        <CardTitle className="text-sm flex items-center justify-between">
          Pattern Monitor
          <Badge variant={monitorStatus.isRunning ? "default" : "secondary"}>
            {monitorStatus.isRunning ? (
              <>
                <i className="fas fa-play mr-1"></i>
                Active
              </>
            ) : (
              <>
                <i className="fas fa-pause mr-1"></i>
                Inactive
              </>
            )}
          </Badge>
        </CardTitle>
      </CardHeader>
      <CardContent className="space-y-4">
        {/* Monitor Status */}
        <div className="flex items-center justify-between text-sm">
          <span className="text-muted">Monitoring</span>
          <span className="font-medium">{monitorStatus.patternCount} patterns</span>
        </div>

        {/* Active Patterns */}
        {activePatterns.length > 0 ? (
          <div className="space-y-3">
            <div className="text-sm font-medium text-accent-blue">
              Active Patterns ({activePatterns.length})
            </div>
            {activePatterns.slice(0, 3).map((pattern) => (
              <div key={pattern.id} className="space-y-2">
                <div className="flex items-center justify-between">
                  <div className="flex items-center space-x-2">
                    <i className={`${getStatusIcon(pattern.status)} text-xs`}></i>
                    <span className="text-sm font-medium">{pattern.symbol}</span>
                  </div>
                  <Badge className={getStatusColor(pattern.status)}>
                    {getStatusLabel(pattern.status)}
                  </Badge>
                </div>
                
                <div className="space-y-1">
                  <div className="flex justify-between text-xs text-muted">
                    <span>Completion Distance</span>
                    <span>{pattern.completionDistance.toFixed(1)}%</span>
                  </div>
                  <Progress 
                    value={100 - pattern.completionDistance} 
                    className="h-1"
                  />
                  
                  <div className="flex justify-between text-xs text-muted">
                    <span>Probability</span>
                    <span>{pattern.completionProbability.toFixed(0)}%</span>
                  </div>
                  <Progress 
                    value={pattern.completionProbability} 
                    className="h-1"
                  />
                </div>
              </div>
            ))}
            
            {activePatterns.length > 3 && (
              <div className="text-xs text-muted text-center">
                +{activePatterns.length - 3} more patterns
              </div>
            )}
          </div>
        ) : (
          <div className="text-center text-muted py-4">
            <i className="fas fa-search text-2xl mb-2 opacity-50"></i>
            <p className="text-sm">No active patterns</p>
            <p className="text-xs">Monitoring for new formations...</p>
          </div>
        )}

        {/* Status Summary */}
        {monitorStatus.patterns.length > 0 && (
          <div className="pt-2 border-t border-border">
            <div className="grid grid-cols-2 gap-2 text-xs">
              <div className="flex justify-between">
                <span className="text-muted">Forming:</span>
                <span className="text-muted">
                  {monitorStatus.patterns.filter(p => p.status === 'forming').length}
                </span>
              </div>
              <div className="flex justify-between">
                <span className="text-muted">Complete:</span>
                <span className="text-green-600">
                  {monitorStatus.patterns.filter(p => p.status === 'complete').length}
                </span>
              </div>
              <div className="flex justify-between">
                <span className="text-muted">Failed:</span>
                <span className="text-red-600">
                  {monitorStatus.patterns.filter(p => p.status === 'failed').length}
                </span>
              </div>
              <div className="flex justify-between">
                <span className="text-muted">Total:</span>
                <span className="text-accent-blue">
                  {monitorStatus.patterns.length}
                </span>
              </div>
            </div>
          </div>
        )}
      </CardContent>
    </Card>
  );
}
