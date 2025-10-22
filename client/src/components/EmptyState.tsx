import { Card, CardContent } from "@/components/ui/card";
import { Button } from "@/components/ui/button";

interface EmptyStateProps {
  icon?: string;
  title: string;
  description: string;
  action?: {
    label: string;
    onClick: () => void;
  };
  size?: 'sm' | 'md' | 'lg';
}

export default function EmptyState({ 
  icon = "fas fa-inbox",
  title,
  description,
  action,
  size = 'md'
}: EmptyStateProps) {
  const sizeClasses = {
    sm: 'h-16',
    md: 'h-32',
    lg: 'h-64'
  };

  return (
    <Card className="bg-secondary border-border">
      <CardContent className={`flex items-center justify-center ${sizeClasses[size]}`}>
        <div className="text-center">
          <i className={`${icon} text-4xl text-muted mb-4`}></i>
          <h3 className="text-lg font-medium mb-2">{title}</h3>
          <p className="text-muted mb-4">{description}</p>
          {action && (
            <Button
              variant="outline"
              size="sm"
              onClick={action.onClick}
            >
              {action.label}
            </Button>
          )}
        </div>
      </CardContent>
    </Card>
  );
}
