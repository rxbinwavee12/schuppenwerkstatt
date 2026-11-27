import { Haptics, ImpactStyle } from '@capacitor/haptics';
import { Capacitor } from '@capacitor/core';

export const triggerHaptic = async (style: 'light' | 'medium' | 'heavy' | 'success' | 'warning' = 'light') => {
  if (!Capacitor.isNativePlatform()) {
    // Web fallback
    if ('vibrate' in navigator) {
      if (style === 'success') navigator.vibrate([50, 50, 50]);
      else if (style === 'warning') navigator.vibrate([50, 50, 150]);
      else navigator.vibrate(20);
    }
    return;
  }

  try {
    switch (style) {
      case 'light':
        await Haptics.impact({ style: ImpactStyle.Light });
        break;
      case 'medium':
        await Haptics.impact({ style: ImpactStyle.Medium });
        break;
      case 'heavy':
        await Haptics.impact({ style: ImpactStyle.Heavy });
        break;
      case 'success':
        await Haptics.notification({ type: window.Capacitor.Plugins.Haptics.NotificationType?.SUCCESS || 'SUCCESS' } as any);
        break;
      case 'warning':
        await Haptics.notification({ type: window.Capacitor.Plugins.Haptics.NotificationType?.WARNING || 'WARNING' } as any);
        break;
    }
  } catch (e) {
    console.error('Haptics not available', e);
  }
};
