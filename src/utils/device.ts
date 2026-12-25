/**
 * Device detection utilities
 */

/**
 * Check if the device has touch capabilities
 */
export function isTouchDevice(): boolean {
  return 'ontouchstart' in window || navigator.maxTouchPoints > 0;
}
