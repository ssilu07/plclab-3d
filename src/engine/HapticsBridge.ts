import { Capacitor } from '@capacitor/core';
import { Haptics, ImpactStyle, NotificationType } from '@capacitor/haptics';

/**
 * Safe Capacitor Haptics bridge that triggers native tactile feedback on Android/iOS
 * and degrades gracefully with zero errors in desktop/headless browsers.
 */
export const HapticsBridge = {
  light(): void {
    try {
      if (Capacitor.isNativePlatform()) {
        void Haptics.impact({ style: ImpactStyle.Light });
      }
    } catch {
      // ignore on unsupported web environments
    }
  },

  medium(): void {
    try {
      if (Capacitor.isNativePlatform()) {
        void Haptics.impact({ style: ImpactStyle.Medium });
      }
    } catch {
      // ignore
    }
  },

  success(): void {
    try {
      if (Capacitor.isNativePlatform()) {
        void Haptics.notification({ type: NotificationType.Success });
      }
    } catch {
      // ignore
    }
  },

  warning(): void {
    try {
      if (Capacitor.isNativePlatform()) {
        void Haptics.notification({ type: NotificationType.Warning });
      }
    } catch {
      // ignore
    }
  },
};
