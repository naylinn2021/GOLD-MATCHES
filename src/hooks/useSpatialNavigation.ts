import { useEffect } from 'react';

interface UseSpatialNavigationOptions {
  enabled?: boolean;
  onBack?: () => void;
}

function isEditableElement(el: Element | null): boolean {
  if (!el) return false;
  const tag = el.tagName.toLowerCase();
  return (
    tag === 'input' ||
    tag === 'textarea' ||
    tag === 'select' ||
    (el as HTMLElement).isContentEditable
  );
}

function getFocusableElements(): HTMLElement[] {
  const fsDoc = document as Document & { webkitFullscreenElement?: Element | null };
  const fsElement = document.fullscreenElement || fsDoc.webkitFullscreenElement;
  const modalScope =
    fsElement ||
    document.querySelector('[data-tv-scope="modal"]') ||
    document.querySelector('[data-tv-scope="menu"]');
  const root: ParentNode = modalScope || document;
  const candidates = Array.from(
    root.querySelectorAll<HTMLElement>('[data-tv-focusable="true"]')
  );

  return candidates.filter((el) => {
    if ((el as HTMLButtonElement).disabled) return false;
    const rect = el.getBoundingClientRect();
    return rect.width > 0 && rect.height > 0;
  });
}

type Direction = 'up' | 'down' | 'left' | 'right';

function findNextElement(
  current: HTMLElement,
  elements: HTMLElement[],
  direction: Direction
): HTMLElement | null {
  const currentRect = current.getBoundingClientRect();
  const cx = currentRect.left + currentRect.width / 2;
  const cy = currentRect.top + currentRect.height / 2;

  let best: HTMLElement | null = null;
  let bestScore = Number.POSITIVE_INFINITY;

  for (const el of elements) {
    if (el === current) continue;
    const rect = el.getBoundingClientRect();
    const tx = rect.left + rect.width / 2;
    const ty = rect.top + rect.height / 2;

    const dx = tx - cx;
    const dy = ty - cy;

    let primary = 0;
    let secondary = 0;

    if (direction === 'right') {
      if (dx <= 8) continue;
      primary = dx;
      secondary = Math.abs(dy);
    } else if (direction === 'left') {
      if (dx >= -8) continue;
      primary = Math.abs(dx);
      secondary = Math.abs(dy);
    } else if (direction === 'down') {
      if (dy <= 8) continue;
      primary = dy;
      secondary = Math.abs(dx);
    } else if (direction === 'up') {
      if (dy >= -8) continue;
      primary = Math.abs(dy);
      secondary = Math.abs(dx);
    }

    // Weight perpendicular drift more heavily so rows/columns stay predictable on TV D-pads.
    const score = primary + secondary * 2.4;
    if (score < bestScore) {
      bestScore = score;
      best = el;
    }
  }

  return best;
}

function safeScrollIntoView(el: HTMLElement) {
  try {
    el.scrollIntoView({ behavior: 'smooth', block: 'nearest', inline: 'nearest' });
  } catch {
    try {
      el.scrollIntoView(false);
    } catch {
      // Ignore scrollIntoView errors on restricted TV engines
    }
  }
}

function clearTvFocusClass() {
  const prev = document.querySelectorAll('.tv-focused');
  prev.forEach((node) => node.classList.remove('tv-focused'));
}

function focusTvElement(el: HTMLElement) {
  clearTvFocusClass();
  el.classList.add('tv-focused');
  el.focus();
  safeScrollIntoView(el);
}

export function useSpatialNavigation({ enabled = true, onBack }: UseSpatialNavigationOptions) {
  useEffect(() => {
    if (!enabled) return;

    const handlePointerDown = () => {
      clearTvFocusClass();
    };

    const handleKeyDown = (event: KeyboardEvent) => {
      const active = document.activeElement as HTMLElement | null;
      const inInput = isEditableElement(active);
      const key = event.key;
      const code = event.keyCode;

      const isBackKey =
        key === 'Escape' ||
        key === 'XF86Back' ||
        key === 'GoBack' ||
        key === 'BrowserBack' ||
        key === 'Return' ||
        code === 10009 || // Samsung Tizen Return/Back
        code === 461 || // LG webOS Back
        (key === 'Backspace' && !inInput);

      if (isBackKey) {
        if (onBack) {
          event.preventDefault();
          onBack();
        }
        return;
      }

      if (inInput) return;

      let direction: Direction | null = null;
      if (key === 'ArrowUp' || key === 'Up' || key === 'DPAD_UP' || code === 38) {
        direction = 'up';
      } else if (key === 'ArrowDown' || key === 'Down' || key === 'DPAD_DOWN' || code === 40) {
        direction = 'down';
      } else if (key === 'ArrowLeft' || key === 'Left' || key === 'DPAD_LEFT' || code === 37) {
        direction = 'left';
      } else if (key === 'ArrowRight' || key === 'Right' || key === 'DPAD_RIGHT' || code === 39) {
        direction = 'right';
      }

      if (direction) {
        const focusables = getFocusableElements();
        if (focusables.length === 0) return;

        event.preventDefault();

        const current = active && focusables.includes(active) ? active : null;

        if (!current) {
          focusTvElement(focusables[0]);
          return;
        }

        const next = findNextElement(current, focusables, direction);
        if (next) {
          focusTvElement(next);
        }
        return;
      }

      const isSelectKey =
        key === 'Enter' ||
        key === 'DPAD_CENTER' ||
        key === 'Select' ||
        (code === 13 && key !== 'Enter');

      if (isSelectKey && active && active.getAttribute('data-tv-focusable') === 'true') {
        const tag = active.tagName.toLowerCase();
        // Let native <button>/<a> handle standard 'Enter', but dispatch click for TV DPAD_CENTER/Select/legacy keyCode 13
        if (key !== 'Enter' || (tag !== 'button' && tag !== 'a')) {
          event.preventDefault();
          active.click();
        }
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    window.addEventListener('pointerdown', handlePointerDown);
    return () => {
      window.removeEventListener('keydown', handleKeyDown);
      window.removeEventListener('pointerdown', handlePointerDown);
    };
  }, [enabled, onBack]);
}
