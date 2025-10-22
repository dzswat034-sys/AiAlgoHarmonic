import { useState, useEffect } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Switch } from "@/components/ui/switch";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { useToast } from "@/hooks/use-toast";
import { useLocation } from "wouter";

interface Settings {
  apiKeys: {
    binance: string;
    telegram: string;
    webhook: string;
  };
  trading: {
    defaultRiskPercentage: number;
    maxPositionSize: number;
    autoExecute: boolean;
    notificationEnabled: boolean;
  };
  notifications: {
    email: string;
    telegram: string;
    webhook: string;
  };
  theme: string;
  language: string;
}

export default function Settings() {
  const [, setLocation] = useLocation();
  const { toast } = useToast();
  const queryClient = useQueryClient();
  
  const [settings, setSettings] = useState<Settings>({
    apiKeys: { binance: '', telegram: '', webhook: '' },
    trading: { defaultRiskPercentage: 2, maxPositionSize: 1000, autoExecute: false, notificationEnabled: true },
    notifications: { email: '', telegram: '', webhook: '' },
    theme: 'dark',
    language: 'en'
  });

  // Fetch settings
  const { data: fetchedSettings, isLoading } = useQuery({
    queryKey: ['/api/settings'],
    queryFn: async () => {
      const response = await fetch('/api/settings');
      if (!response.ok) throw new Error('Failed to fetch settings');
      return response.json();
    }
  });

  // Update settings mutation
  const updateSettingsMutation = useMutation({
    mutationFn: async (newSettings: Settings) => {
      const response = await fetch('/api/settings', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(newSettings)
      });
      
      if (!response.ok) throw new Error('Failed to update settings');
      return response.json();
    },
    onSuccess: () => {
      toast({
        title: "Settings Saved",
        description: "Your settings have been updated successfully",
      });
      queryClient.invalidateQueries({ queryKey: ['/api/settings'] });
    },
    onError: () => {
      toast({
        title: "Save Failed",
        description: "Failed to update settings",
        variant: "destructive"
      });
    }
  });

  useEffect(() => {
    if (fetchedSettings) {
      setSettings(fetchedSettings);
    }
  }, [fetchedSettings]);

  const handleSave = () => {
    updateSettingsMutation.mutate(settings);
  };

  const handleReset = () => {
    if (fetchedSettings) {
      setSettings(fetchedSettings);
    }
  };

  const updateSettings = (path: string, value: any) => {
    setSettings(prev => {
      const newSettings = { ...prev };
      const keys = path.split('.');
      let current = newSettings;
      
      for (let i = 0; i < keys.length - 1; i++) {
        current = current[keys[i]];
      }
      
      current[keys[keys.length - 1]] = value;
      return newSettings;
    });
  };

  if (isLoading) {
    return (
      <div className="min-h-screen bg-primary text-text-primary font-inter flex items-center justify-center">
        <div className="text-center">
          <i className="fas fa-spinner fa-spin text-4xl text-accent-blue mb-4"></i>
          <p>Loading settings...</p>
        </div>
      </div>
    );
  }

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
              <i className="fas fa-cog text-white text-xl"></i>
            </div>
            <h1 className="text-2xl font-bold bg-gradient-to-r from-accent-blue to-accent-pink bg-clip-text text-transparent">
              Settings
            </h1>
          </div>
          
          <div className="flex items-center space-x-4">
            <Button
              variant="outline"
              onClick={handleReset}
              disabled={updateSettingsMutation.isPending}
            >
              Reset
            </Button>
            <Button
              onClick={handleSave}
              disabled={updateSettingsMutation.isPending}
              className="bg-accent-blue hover:bg-accent-blue/80"
            >
              {updateSettingsMutation.isPending ? (
                <>
                  <i className="fas fa-spinner fa-spin mr-2"></i>
                  Saving...
                </>
              ) : (
                <>
                  <i className="fas fa-save mr-2"></i>
                  Save Settings
                </>
              )}
            </Button>
          </div>
        </div>
      </header>

      {/* Settings Content */}
      <div className="max-w-4xl mx-auto p-6 space-y-6">
        
        {/* API Configuration */}
        <Card className="bg-secondary border-border">
          <CardHeader>
            <CardTitle className="flex items-center">
              <i className="fas fa-key text-accent-blue mr-2"></i>
              API Configuration
            </CardTitle>
          </CardHeader>
          <CardContent className="space-y-4">
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div>
                <Label htmlFor="binance-key">Binance API Key</Label>
                <Input
                  id="binance-key"
                  type="password"
                  value={settings.apiKeys.binance}
                  onChange={(e) => updateSettings('apiKeys.binance', e.target.value)}
                  placeholder="Enter your Binance API key"
                />
              </div>
              <div>
                <Label htmlFor="telegram-key">Telegram Bot Token</Label>
                <Input
                  id="telegram-key"
                  type="password"
                  value={settings.apiKeys.telegram}
                  onChange={(e) => updateSettings('apiKeys.telegram', e.target.value)}
                  placeholder="Enter your Telegram bot token"
                />
              </div>
            </div>
            <div>
              <Label htmlFor="webhook-url">Webhook URL</Label>
              <Input
                id="webhook-url"
                type="url"
                value={settings.apiKeys.webhook}
                onChange={(e) => updateSettings('apiKeys.webhook', e.target.value)}
                placeholder="https://your-webhook-url.com"
              />
            </div>
          </CardContent>
        </Card>

        {/* Trading Preferences */}
        <Card className="bg-secondary border-border">
          <CardHeader>
            <CardTitle className="flex items-center">
              <i className="fas fa-chart-line text-accent-blue mr-2"></i>
              Trading Preferences
            </CardTitle>
          </CardHeader>
          <CardContent className="space-y-4">
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div>
                <Label htmlFor="risk-percentage">Default Risk Percentage</Label>
                <Input
                  id="risk-percentage"
                  type="number"
                  min="0.1"
                  max="10"
                  step="0.1"
                  value={settings.trading.defaultRiskPercentage}
                  onChange={(e) => updateSettings('trading.defaultRiskPercentage', parseFloat(e.target.value))}
                />
                <p className="text-xs text-muted mt-1">Percentage of account to risk per trade</p>
              </div>
              <div>
                <Label htmlFor="max-position">Max Position Size (USDT)</Label>
                <Input
                  id="max-position"
                  type="number"
                  min="10"
                  max="100000"
                  step="10"
                  value={settings.trading.maxPositionSize}
                  onChange={(e) => updateSettings('trading.maxPositionSize', parseFloat(e.target.value))}
                />
                <p className="text-xs text-muted mt-1">Maximum position size in USDT</p>
              </div>
            </div>
            
            <div className="flex items-center justify-between">
              <div>
                <Label htmlFor="auto-execute">Auto Execute Trades</Label>
                <p className="text-xs text-muted">Automatically execute trades when signals are generated</p>
              </div>
              <Switch
                id="auto-execute"
                checked={settings.trading.autoExecute}
                onCheckedChange={(checked) => updateSettings('trading.autoExecute', checked)}
              />
            </div>
            
            <div className="flex items-center justify-between">
              <div>
                <Label htmlFor="notifications">Enable Notifications</Label>
                <p className="text-xs text-muted">Receive alerts for new signals and pattern completions</p>
              </div>
              <Switch
                id="notifications"
                checked={settings.trading.notificationEnabled}
                onCheckedChange={(checked) => updateSettings('trading.notificationEnabled', checked)}
              />
            </div>
          </CardContent>
        </Card>

        {/* Notification Settings */}
        <Card className="bg-secondary border-border">
          <CardHeader>
            <CardTitle className="flex items-center">
              <i className="fas fa-bell text-accent-blue mr-2"></i>
              Notification Settings
            </CardTitle>
          </CardHeader>
          <CardContent className="space-y-4">
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div>
                <Label htmlFor="email">Email Address</Label>
                <Input
                  id="email"
                  type="email"
                  value={settings.notifications.email}
                  onChange={(e) => updateSettings('notifications.email', e.target.value)}
                  placeholder="your@email.com"
                />
              </div>
              <div>
                <Label htmlFor="telegram-chat">Telegram Chat ID</Label>
                <Input
                  id="telegram-chat"
                  value={settings.notifications.telegram}
                  onChange={(e) => updateSettings('notifications.telegram', e.target.value)}
                  placeholder="@username or chat ID"
                />
              </div>
            </div>
            <div>
              <Label htmlFor="notification-webhook">Notification Webhook</Label>
              <Input
                id="notification-webhook"
                type="url"
                value={settings.notifications.webhook}
                onChange={(e) => updateSettings('notifications.webhook', e.target.value)}
                placeholder="https://your-notification-webhook.com"
              />
            </div>
          </CardContent>
        </Card>

        {/* Appearance Settings */}
        <Card className="bg-secondary border-border">
          <CardHeader>
            <CardTitle className="flex items-center">
              <i className="fas fa-palette text-accent-blue mr-2"></i>
              Appearance
            </CardTitle>
          </CardHeader>
          <CardContent className="space-y-4">
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div>
                <Label htmlFor="theme">Theme</Label>
                <Select value={settings.theme} onValueChange={(value) => updateSettings('theme', value)}>
                  <SelectTrigger>
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="dark">Dark</SelectItem>
                    <SelectItem value="light">Light</SelectItem>
                    <SelectItem value="auto">Auto</SelectItem>
                  </SelectContent>
                </Select>
              </div>
              <div>
                <Label htmlFor="language">Language</Label>
                <Select value={settings.language} onValueChange={(value) => updateSettings('language', value)}>
                  <SelectTrigger>
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="en">English</SelectItem>
                    <SelectItem value="es">Español</SelectItem>
                    <SelectItem value="fr">Français</SelectItem>
                    <SelectItem value="de">Deutsch</SelectItem>
                    <SelectItem value="ar">العربية</SelectItem>
                  </SelectContent>
                </Select>
              </div>
            </div>
          </CardContent>
        </Card>

        {/* Export/Import Settings */}
        <Card className="bg-secondary border-border">
          <CardHeader>
            <CardTitle className="flex items-center">
              <i className="fas fa-download text-accent-blue mr-2"></i>
              Data Management
            </CardTitle>
          </CardHeader>
          <CardContent className="space-y-4">
            <div className="flex items-center justify-between">
              <div>
                <h4 className="font-medium">Export Settings</h4>
                <p className="text-xs text-muted">Download your settings as a JSON file</p>
              </div>
              <Button variant="outline" size="sm">
                <i className="fas fa-download mr-2"></i>
                Export
              </Button>
            </div>
            
            <div className="flex items-center justify-between">
              <div>
                <h4 className="font-medium">Import Settings</h4>
                <p className="text-xs text-muted">Upload a settings JSON file</p>
              </div>
              <Button variant="outline" size="sm">
                <i className="fas fa-upload mr-2"></i>
                Import
              </Button>
            </div>
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
