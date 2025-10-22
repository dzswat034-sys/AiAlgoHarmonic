import { useState } from "react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Input } from "@/components/ui/input";
import { useToast } from "@/hooks/use-toast";

interface ScanProgress {
  totalSymbols: number;
  scannedSymbols: number;
  foundPatterns: number;
  currentSymbol: string;
}

export default function ScanControl() {
  const [isScanning, setIsScanning] = useState(false);
  const [scanProgress, setScanProgress] = useState<ScanProgress | null>(null);
  const [selectedSymbol, setSelectedSymbol] = useState('');
  const [scanResults, setScanResults] = useState<any[]>([]);
  const { toast } = useToast();

  const symbols = [
    'BTCUSDT', 'ETHUSDT', 'BNBUSDT', 'ADAUSDT', 'DOTUSDT', 'LINKUSDT', 'XRPUSDT',
    'LTCUSDT', 'BCHUSDT', 'EOSUSDT', 'TRXUSDT', 'MATICUSDT', 'AVAXUSDT', 'SOLUSDT',
    'ATOMUSDT', 'FTMUSDT', 'ALGOUSDT', 'VETUSDT', 'HBARUSDT', 'NEARUSDT'
  ];

  const startFullScan = async () => {
    setIsScanning(true);
    setScanResults([]);
    
    try {
      const response = await fetch('/api/patterns/scan', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
      });

      if (!response.ok) {
        throw new Error('Scan failed');
      }

      const result = await response.json();
      setScanResults(result.patterns || []);
      
      toast({
        title: "Scan Complete",
        description: `Found ${result.patternsFound} new patterns`,
      });
    } catch (error) {
      toast({
        title: "Scan Failed",
        description: "Failed to perform pattern scan",
        variant: "destructive",
      });
    } finally {
      setIsScanning(false);
    }
  };

  const startSymbolScan = async () => {
    if (!selectedSymbol) {
      toast({
        title: "No Symbol Selected",
        description: "Please select a symbol to scan",
        variant: "destructive",
      });
      return;
    }

    setIsScanning(true);
    setScanResults([]);
    
    try {
      const response = await fetch(`/api/patterns/scan/${selectedSymbol}`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
      });

      if (!response.ok) {
        throw new Error('Symbol scan failed');
      }

      const result = await response.json();
      setScanResults(result.patterns || []);
      
      toast({
        title: "Symbol Scan Complete",
        description: `Found ${result.patternsFound} patterns for ${selectedSymbol}`,
      });
    } catch (error) {
      toast({
        title: "Scan Failed",
        description: `Failed to scan ${selectedSymbol}`,
        variant: "destructive",
      });
    } finally {
      setIsScanning(false);
    }
  };

  const getPatternColor = (pattern: any) => {
    if (pattern.direction === 'bullish') {
      return pattern.status === 'complete' ? 'text-success' : 'text-warning';
    } else {
      return pattern.status === 'complete' ? 'text-error' : 'text-warning';
    }
  };

  const getPatternIcon = (patternType: string) => {
    const icons: { [key: string]: string } = {
      gartley: 'fas fa-chart-line',
      bat: 'fas fa-chart-area',
      butterfly: 'fas fa-chart-pie',
      crab: 'fas fa-chart-bar',
      shark: 'fas fa-chart-line',
      cypher: 'fas fa-chart-area'
    };
    return icons[patternType] || 'fas fa-chart-line';
  };

  return (
    <div className="space-y-6">
      {/* Scan Controls */}
      <Card>
        <CardHeader>
          <CardTitle className="flex items-center">
            <i className="fas fa-search text-accent-blue mr-2"></i>
            Pattern Scanner
          </CardTitle>
        </CardHeader>
        <CardContent className="space-y-4">
          {/* Full Scan */}
          <div className="space-y-2">
            <h4 className="text-sm font-medium">Full Market Scan</h4>
            <p className="text-xs text-muted">
              Scan all configured symbols for harmonic patterns
            </p>
            <Button
              onClick={startFullScan}
              disabled={isScanning}
              className="w-full"
            >
              {isScanning ? (
                <>
                  <i className="fas fa-spinner fa-spin mr-2"></i>
                  Scanning...
                </>
              ) : (
                <>
                  <i className="fas fa-search mr-2"></i>
                  Start Full Scan
                </>
              )}
            </Button>
          </div>

          {/* Symbol Scan */}
          <div className="space-y-2">
            <h4 className="text-sm font-medium">Single Symbol Scan</h4>
            <p className="text-xs text-muted">
              Scan a specific symbol for patterns
            </p>
            <div className="flex space-x-2">
              <Select value={selectedSymbol} onValueChange={setSelectedSymbol}>
                <SelectTrigger className="flex-1">
                  <SelectValue placeholder="Select symbol" />
                </SelectTrigger>
                <SelectContent>
                  {symbols.map((symbol) => (
                    <SelectItem key={symbol} value={symbol}>
                      {symbol}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
              <Button
                onClick={startSymbolScan}
                disabled={isScanning || !selectedSymbol}
                variant="outline"
              >
                <i className="fas fa-search"></i>
              </Button>
            </div>
          </div>

          {/* Scan Progress */}
          {scanProgress && (
            <div className="space-y-2">
              <div className="flex items-center justify-between text-sm">
                <span>Progress</span>
                <span>{scanProgress.scannedSymbols} / {scanProgress.totalSymbols}</span>
              </div>
              <div className="w-full bg-secondary rounded-full h-2">
                <div
                  className="bg-accent-blue h-2 rounded-full transition-all duration-300"
                  style={{
                    width: `${(scanProgress.scannedSymbols / scanProgress.totalSymbols) * 100}%`
                  }}
                />
              </div>
              {scanProgress.currentSymbol && (
                <p className="text-xs text-muted">
                  Currently scanning: {scanProgress.currentSymbol}
                </p>
              )}
            </div>
          )}
        </CardContent>
      </Card>

      {/* Scan Results */}
      {scanResults.length > 0 && (
        <Card>
          <CardHeader>
            <CardTitle className="flex items-center justify-between">
              <span className="flex items-center">
                <i className="fas fa-chart-line text-accent-blue mr-2"></i>
                Scan Results
              </span>
              <span className="text-sm text-muted">
                {scanResults.length} patterns found
              </span>
            </CardTitle>
          </CardHeader>
          <CardContent>
            <div className="space-y-3">
              {scanResults.map((pattern) => (
                <div
                  key={pattern.id}
                  className="flex items-center justify-between p-3 bg-primary border border-border rounded-lg"
                >
                  <div className="flex items-center space-x-3">
                    <i className={`${getPatternIcon(pattern.patternType)} text-lg`}></i>
                    <div>
                      <div className="font-medium">{pattern.symbol}</div>
                      <div className="text-sm text-muted capitalize">
                        {pattern.patternType} {pattern.direction}
                      </div>
                    </div>
                  </div>
                  
                  <div className="text-right">
                    <div className={`font-bold ${getPatternColor(pattern)}`}>
                      {pattern.score}%
                    </div>
                    <div className="text-sm text-muted capitalize">
                      {pattern.status}
                    </div>
                  </div>
                </div>
              ))}
            </div>
          </CardContent>
        </Card>
      )}

      {/* Scan Status */}
      <Card>
        <CardHeader>
          <CardTitle className="text-sm">Scan Status</CardTitle>
        </CardHeader>
        <CardContent>
          <div className="grid grid-cols-2 gap-4 text-sm">
            <div className="flex items-center justify-between">
              <span className="text-muted">Last Scan:</span>
              <span>Never</span>
            </div>
            <div className="flex items-center justify-between">
              <span className="text-muted">Next Auto Scan:</span>
              <span>3 minutes</span>
            </div>
            <div className="flex items-center justify-between">
              <span className="text-muted">Total Patterns:</span>
              <span>{scanResults.length}</span>
            </div>
            <div className="flex items-center justify-between">
              <span className="text-muted">Active Patterns:</span>
              <span>{scanResults.filter(p => p.status === 'active').length}</span>
            </div>
          </div>
        </CardContent>
      </Card>
    </div>
  );
}
