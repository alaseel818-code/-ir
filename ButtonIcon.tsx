import {
  Gauge,
  Minus,
  Moon,
  Plus,
  Power,
  RotateCw,
  Sparkles,
  Sun,
  Timer,
  Wind,
  Zap,
} from 'lucide-react';
import {ButtonIconKey} from '../types/remote';

interface ButtonIconProps {
  icon: ButtonIconKey;
  className?: string;
}

export function ButtonIcon({icon, className = 'w-5 h-5'}: ButtonIconProps) {
  switch (icon) {
    case 'power':
      return <Power className={className} strokeWidth={2.2} />;
    case 'plus':
      return <Plus className={className} strokeWidth={2.2} />;
    case 'minus':
      return <Minus className={className} strokeWidth={2.2} />;
    case 'wind':
      return <Wind className={className} strokeWidth={2} />;
    case 'rotate':
      return <RotateCw className={className} strokeWidth={2} />;
    case 'timer':
      return <Timer className={className} strokeWidth={2} />;
    case 'sun':
      return <Sun className={className} strokeWidth={2} />;
    case 'sparkles':
      return <Sparkles className={className} strokeWidth={2} />;
    case 'moon':
      return <Moon className={className} strokeWidth={2} />;
    case 'gauge':
      return <Gauge className={className} strokeWidth={2} />;
    case 'zap':
      return <Zap className={className} strokeWidth={2} />;
    default:
      return <Zap className={className} strokeWidth={2} />;
  }
}
