import { trigger } from 'react-native-haptic-feedback';

// iOS Taptic Engine feedback. Never let a missing haptic engine break an action.
const options = { enableVibrateFallback: false, ignoreAndroidSystemSettings: false };

function play(type: 'selection' | 'impactLight' | 'notificationSuccess' | 'notificationWarning') {
  try {
    trigger(type, options);
  } catch {
    // Haptics are a nicety.
  }
}

export const haptics = {
  /** Changing a filter or picker value. */
  selection: () => play('selection'),
  /** A button that starts something, e.g. drawing a code. */
  tap: () => play('impactLight'),
  /** A code was copied or a link opened. */
  success: () => play('notificationSuccess'),
  /** Nothing was found, or an action failed. */
  warning: () => play('notificationWarning'),
};
