// Device capability detection (Node-test safe; desktop always stays on full quality).

function mobileQueryOverride() {
  if (typeof window === 'undefined') return null;
  try {
    const v = new URLSearchParams(window.location.search).get('mobile');
    if (v === '1' || v === 'true') return true;
    if (v === '0' || v === 'false') return false;
  } catch {}
  return null;
}

export function isMobileDevice() {
  const override = mobileQueryOverride();
  if (override !== null) return override;
  if (typeof window === 'undefined' || typeof navigator === 'undefined') return false;
  const ua = navigator.userAgent || '';
  if (/Android|iPhone|iPod|IEMobile|Opera Mini|Mobile/i.test(ua)) return true;
  const coarse = typeof window.matchMedia === 'function' && window.matchMedia('(pointer: coarse)').matches;
  const minDim = Math.min(window.screen?.width || window.innerWidth, window.screen?.height || window.innerHeight);
  // Treat touch tablets (including iPadOS reporting MacIntel with maxTouchPoints > 1) as mobile
  if (coarse && minDim <= 1024) return true;
  if (navigator.maxTouchPoints > 1 && minDim <= 900) return true;
  return false;
}

export function isTouchUI() {
  const override = mobileQueryOverride();
  if (override !== null) return override;
  if (typeof window === 'undefined') return false;
  const coarse = typeof window.matchMedia === 'function' && window.matchMedia('(pointer: coarse)').matches;
  return coarse || isMobileDevice();
}

export function applyDeviceClasses() {
  if (typeof document === 'undefined') return;
  const root = document.documentElement;
  root.classList.toggle('mobile-device', isMobileDevice());
  root.classList.toggle('touch-device', isTouchUI());
}
