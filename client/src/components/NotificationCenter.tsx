import React, { useState, useEffect } from 'react';
import { Card, CardHeader, CardTitle, CardContent } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { Switch } from '@/components/ui/switch';
import { Label } from '@/components/ui/label';
import { useWebSocket } from '@/hooks/useWebSocket';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { useToast } from '@/hooks/use-toast';

interface Notification {
  id: string;
  type: 'signal' | 'pattern' | 'trade' | 'alert' | 'system';
  title: string;
  message: string;
  timestamp: Date;
  read: boolean;
  priority: 'low' | 'medium' | 'high' | 'critical';
  data?: any;
}

interface NotificationSettings {
  signalAlerts: boolean;
  patternAlerts: boolean;
  tradeAlerts: boolean;
  systemAlerts: boolean;
  soundEnabled: boolean;
  browserNotifications: boolean;
  emailNotifications: boolean;
  telegramNotifications: boolean;
}

export default function NotificationCenter() {
  const [notifications, setNotifications] = useState<Notification[]>([]);
  const [selectedTab, setSelectedTab] = useState('all');
  const [settings, setSettings] = useState<NotificationSettings>({
    signalAlerts: true,
    patternAlerts: true,
    tradeAlerts: true,
    systemAlerts: true,
    soundEnabled: true,
    browserNotifications: true,
    emailNotifications: false,
    telegramNotifications: false
  });
  const [isOpen, setIsOpen] = useState(false);

  const { lastMessage } = useWebSocket();
  const { toast } = useToast();
  const queryClient = useQueryClient();

  // Mark all as read mutation
  const markAllReadMutation = useMutation({
    mutationFn: async () => {
      const response = await fetch('/api/notifications/mark-read', {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({})
      });
      
      if (!response.ok) throw new Error('Failed to mark notifications as read');
      return response.json();
    },
    onSuccess: () => {
      setNotifications(prev => 
        prev.map(notif => ({ ...notif, read: true }))
      );
      toast({
        title: "Notifications Marked Read",
        description: "All notifications have been marked as read",
      });
    },
    onError: () => {
      toast({
        title: "Failed to Mark Read",
        description: "Failed to mark notifications as read",
        variant: "destructive"
      });
    }
  });

  // Clear all notifications mutation
  const clearAllMutation = useMutation({
    mutationFn: async () => {
      const response = await fetch('/api/notifications/clear', {
        method: 'DELETE',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({})
      });
      
      if (!response.ok) throw new Error('Failed to clear notifications');
      return response.json();
    },
    onSuccess: () => {
      setNotifications([]);
      toast({
        title: "Notifications Cleared",
        description: "All notifications have been cleared",
      });
    },
    onError: () => {
      toast({
        title: "Failed to Clear",
        description: "Failed to clear notifications",
        variant: "destructive"
      });
    }
  });

  // Handle WebSocket messages for real-time notifications
  useEffect(() => {
    if (lastMessage) {
      const message = lastMessage; // lastMessage is already parsed from useWebSocket hook
      
      if (message.type === 'signal_created' || message.type === 'pattern_detected' || message.type === 'trade_executed') {
        const notification: Notification = {
          id: `notif_${Date.now()}`,
          type: message.type === 'signal_created' ? 'signal' : 
                message.type === 'pattern_detected' ? 'pattern' : 'trade',
          title: message.type === 'signal_created' ? 'New Trading Signal' :
                 message.type === 'pattern_detected' ? 'Pattern Detected' : 'Trade Executed',
          message: message.data?.message || 'New activity detected',
          timestamp: new Date(),
          read: false,
          priority: 'medium',
          data: message.data
        };

        setNotifications(prev => [notification, ...prev]);
        
        // Show browser notification if enabled
        if (settings.browserNotifications && 'Notification' in window) {
          if (Notification.permission === 'granted') {
            new Notification(notification.title, {
              body: notification.message,
              icon: '/favicon.ico'
            });
          }
        }

        // Play sound if enabled
        if (settings.soundEnabled) {
          this.playNotificationSound();
        }
      }
    }
  }, [lastMessage, settings.browserNotifications, settings.soundEnabled]);

  const playNotificationSound = () => {
    try {
      const audio = new Audio('/notification.mp3'); // You'd need to add this file
      audio.volume = 0.5;
      audio.play().catch(() => {
        // Fallback to system beep
        console.log('\u0007'); // ASCII bell character
      });
    } catch (error) {
      console.log('\u0007'); // Fallback to system beep
    }
  };

  const markAsRead = (notificationId: string) => {
    setNotifications(prev => 
      prev.map(notif => 
        notif.id === notificationId ? { ...notif, read: true } : notif
      )
    );
  };

  const markAllAsRead = () => {
    markAllReadMutation.mutate();
  };

  const deleteNotification = (notificationId: string) => {
    setNotifications(prev => prev.filter(notif => notif.id !== notificationId));
  };

  const clearAllNotifications = () => {
    clearAllMutation.mutate();
  };

  const requestNotificationPermission = async () => {
    if ('Notification' in window && Notification.permission === 'default') {
      const permission = await Notification.requestPermission();
      if (permission === 'granted') {
        console.log('Notification permission granted');
      }
    }
  };

  const filteredNotifications = notifications.filter(notif => {
    if (selectedTab === 'all') return true;
    if (selectedTab === 'unread') return !notif.read;
    return notif.type === selectedTab;
  });

  const unreadCount = notifications.filter(notif => !notif.read).length;

  const getPriorityColor = (priority: string) => {
    switch (priority) {
      case 'critical': return 'bg-red-500';
      case 'high': return 'bg-orange-500';
      case 'medium': return 'bg-blue-500';
      case 'low': return 'bg-gray-500';
      default: return 'bg-gray-500';
    }
  };

  const getTypeIcon = (type: string) => {
    switch (type) {
      case 'signal': return 'fas fa-signal';
      case 'pattern': return 'fas fa-chart-area';
      case 'trade': return 'fas fa-exchange-alt';
      case 'alert': return 'fas fa-exclamation-triangle';
      case 'system': return 'fas fa-cog';
      default: return 'fas fa-bell';
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <h2 className="text-2xl font-bold">Notifications</h2>
        <div className="flex items-center space-x-2">
          {unreadCount > 0 && (
            <Badge variant="destructive" className="text-sm">
              {unreadCount} unread
            </Badge>
          )}
          <Button
            variant="outline"
            size="sm"
            onClick={() => setIsOpen(!isOpen)}
          >
            <i className="fas fa-cog mr-2"></i>
            Settings
          </Button>
        </div>
      </div>

      <Tabs value={selectedTab} onValueChange={setSelectedTab} className="w-full">
        <TabsList className="grid w-full grid-cols-5">
          <TabsTrigger value="all">All</TabsTrigger>
          <TabsTrigger value="unread">Unread</TabsTrigger>
          <TabsTrigger value="signal">Signals</TabsTrigger>
          <TabsTrigger value="pattern">Patterns</TabsTrigger>
          <TabsTrigger value="trade">Trades</TabsTrigger>
        </TabsList>

        <TabsContent value={selectedTab} className="space-y-4">
          <div className="flex justify-between items-center">
            <p className="text-sm text-muted-foreground">
              {filteredNotifications.length} notification{filteredNotifications.length !== 1 ? 's' : ''}
            </p>
            <div className="flex space-x-2">
              <Button
                variant="outline"
                size="sm"
                onClick={markAllAsRead}
                disabled={unreadCount === 0}
              >
                Mark All Read
              </Button>
              <Button
                variant="outline"
                size="sm"
                onClick={clearAllNotifications}
                disabled={notifications.length === 0}
              >
                Clear All
              </Button>
            </div>
          </div>

          <div className="space-y-2 max-h-96 overflow-y-auto">
            {filteredNotifications.length === 0 ? (
              <Card>
                <CardContent className="flex flex-col items-center justify-center py-8">
                  <i className="fas fa-bell-slash text-4xl text-muted-foreground mb-4"></i>
                  <p className="text-muted-foreground">No notifications</p>
                </CardContent>
              </Card>
            ) : (
              filteredNotifications.map((notification) => (
                <Card 
                  key={notification.id} 
                  className={`cursor-pointer transition-colors hover:bg-muted/50 ${
                    !notification.read ? 'border-l-4 border-l-blue-500' : ''
                  }`}
                  onClick={() => markAsRead(notification.id)}
                >
                  <CardContent className="p-4">
                    <div className="flex items-start space-x-3">
                      <div className={`w-2 h-2 rounded-full mt-2 ${getPriorityColor(notification.priority)}`}></div>
                      <div className="flex-1 min-w-0">
                        <div className="flex items-center justify-between">
                          <div className="flex items-center space-x-2">
                            <i className={`${getTypeIcon(notification.type)} text-sm`}></i>
                            <h4 className="font-medium text-sm">{notification.title}</h4>
                            {!notification.read && (
                              <div className="w-2 h-2 bg-blue-500 rounded-full"></div>
                            )}
                          </div>
                          <div className="flex items-center space-x-2">
                            <span className="text-xs text-muted-foreground">
                              {new Date(notification.timestamp).toLocaleTimeString()}
                            </span>
                            <Button
                              variant="ghost"
                              size="sm"
                              onClick={(e) => {
                                e.stopPropagation();
                                deleteNotification(notification.id);
                              }}
                              className="h-6 w-6 p-0"
                            >
                              <i className="fas fa-times text-xs"></i>
                            </Button>
                          </div>
                        </div>
                        <p className="text-sm text-muted-foreground mt-1">
                          {notification.message}
                        </p>
                        {notification.data && (
                          <div className="mt-2 text-xs text-muted-foreground">
                            <span className="font-medium">Symbol:</span> {notification.data.symbol} • 
                            <span className="font-medium ml-1">Confidence:</span> {notification.data.confidence}%
                          </div>
                        )}
                      </div>
                    </div>
                  </CardContent>
                </Card>
              ))
            )}
          </div>
        </TabsContent>
      </Tabs>

      {/* Settings Panel */}
      {isOpen && (
        <Card>
          <CardHeader>
            <CardTitle>Notification Settings</CardTitle>
          </CardHeader>
          <CardContent className="space-y-6">
            <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
              <div className="space-y-4">
                <h4 className="font-medium">Alert Types</h4>
                <div className="space-y-3">
                  <div className="flex items-center justify-between">
                    <Label htmlFor="signal-alerts">Signal Alerts</Label>
                    <Switch
                      id="signal-alerts"
                      checked={settings.signalAlerts}
                      onCheckedChange={(checked) => 
                        setSettings(prev => ({ ...prev, signalAlerts: checked }))
                      }
                    />
                  </div>
                  <div className="flex items-center justify-between">
                    <Label htmlFor="pattern-alerts">Pattern Alerts</Label>
                    <Switch
                      id="pattern-alerts"
                      checked={settings.patternAlerts}
                      onCheckedChange={(checked) => 
                        setSettings(prev => ({ ...prev, patternAlerts: checked }))
                      }
                    />
                  </div>
                  <div className="flex items-center justify-between">
                    <Label htmlFor="trade-alerts">Trade Alerts</Label>
                    <Switch
                      id="trade-alerts"
                      checked={settings.tradeAlerts}
                      onCheckedChange={(checked) => 
                        setSettings(prev => ({ ...prev, tradeAlerts: checked }))
                      }
                    />
                  </div>
                  <div className="flex items-center justify-between">
                    <Label htmlFor="system-alerts">System Alerts</Label>
                    <Switch
                      id="system-alerts"
                      checked={settings.systemAlerts}
                      onCheckedChange={(checked) => 
                        setSettings(prev => ({ ...prev, systemAlerts: checked }))
                      }
                    />
                  </div>
                </div>
              </div>

              <div className="space-y-4">
                <h4 className="font-medium">Notification Methods</h4>
                <div className="space-y-3">
                  <div className="flex items-center justify-between">
                    <Label htmlFor="sound-enabled">Sound Alerts</Label>
                    <Switch
                      id="sound-enabled"
                      checked={settings.soundEnabled}
                      onCheckedChange={(checked) => 
                        setSettings(prev => ({ ...prev, soundEnabled: checked }))
                      }
                    />
                  </div>
                  <div className="flex items-center justify-between">
                    <Label htmlFor="browser-notifications">Browser Notifications</Label>
                    <Switch
                      id="browser-notifications"
                      checked={settings.browserNotifications}
                      onCheckedChange={(checked) => {
                        setSettings(prev => ({ ...prev, browserNotifications: checked }));
                        if (checked) {
                          requestNotificationPermission();
                        }
                      }}
                    />
                  </div>
                  <div className="flex items-center justify-between">
                    <Label htmlFor="email-notifications">Email Notifications</Label>
                    <Switch
                      id="email-notifications"
                      checked={settings.emailNotifications}
                      onCheckedChange={(checked) => 
                        setSettings(prev => ({ ...prev, emailNotifications: checked }))
                      }
                    />
                  </div>
                  <div className="flex items-center justify-between">
                    <Label htmlFor="telegram-notifications">Telegram Notifications</Label>
                    <Switch
                      id="telegram-notifications"
                      checked={settings.telegramNotifications}
                      onCheckedChange={(checked) => 
                        setSettings(prev => ({ ...prev, telegramNotifications: checked }))
                      }
                    />
                  </div>
                </div>
              </div>
            </div>

            <div className="flex justify-end space-x-2">
              <Button variant="outline" onClick={() => setIsOpen(false)}>
                Cancel
              </Button>
              <Button onClick={() => setIsOpen(false)}>
                Save Settings
              </Button>
            </div>
          </CardContent>
        </Card>
      )}
    </div>
  );
}
