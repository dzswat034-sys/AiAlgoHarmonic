import { Card, CardContent } from "@/components/ui/card";

interface LoadingStateProps {
  message?: string;
  size?: 'sm' | 'md' | 'lg';
}

export default function LoadingState({ 
  message = "Loading...", 
  size = 'md' 
}: LoadingStateProps) {
  const sizeClasses = {
    sm: 'h-16',
    md: 'h-32',
    lg: 'h-64'
  };

  return (
    <Card className="bg-secondary border-border">
      <CardContent className={`flex items-center justify-center ${sizeClasses[size]}`}>
        <div className="text-center">
          <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-accent-blue mx-auto mb-4"></div>
          <p className="text-muted">{message}</p>
        </div>
      </CardContent>
    </Card>
  );
}
