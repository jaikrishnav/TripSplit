// components/Modal.jsx
// Accessible dialog used for forms and confirmation dialogs.
// - Full-screen sheet on mobile, centered dialog on desktop
// - variant="side" becomes a right-side panel on desktop
// - Traps focus, closes on Escape / overlay click, locks background scroll
// - Only the topmost dialog handles Escape/Tab when dialogs are stacked

import { useEffect, useId, useRef } from 'react';
import { createPortal } from 'react-dom';
import { X } from 'lucide-react';

const SIZE_CLASSES = {
  sm: 'sm:max-w-md',
  md: 'sm:max-w-lg',
  lg: 'sm:max-w-2xl',
  xl: 'sm:max-w-3xl',
};

export default function Modal({
  open,
  onClose,
  title,
  description,
  size = 'md',
  variant = 'center',
  footer,
  children,
}) {
  const panelRef = useRef(null);
  const titleId = useId();
  const descriptionId = useId();
  const onCloseRef = useRef(onClose);
  onCloseRef.current = onClose;

  useEffect(() => {
    if (!open) return undefined;

    const previousFocus = document.activeElement;
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';

    const focusTimer = window.setTimeout(() => {
      const panel = panelRef.current;
      if (!panel) return;
      const preferred = panel.querySelector('[data-autofocus]');
      const fallback = panel.querySelector(
        'input:not([disabled]), select:not([disabled]), textarea:not([disabled]), button:not([disabled]), a[href]',
      );
      const target = preferred || fallback || panel;
      if (target && typeof target.focus === 'function') {
        target.focus({ preventScroll: true });
      }
    }, 40);

    function handleKeyDown(event) {
      const panel = panelRef.current;
      if (!panel) return;

      // If another dialog is stacked on top, let that one handle the keyboard.
      const dialogs = document.querySelectorAll('[role="dialog"]');
      if (dialogs[dialogs.length - 1] !== panel) return;

      if (event.key === 'Escape') {
        event.preventDefault();
        onCloseRef.current?.();
        return;
      }

      if (event.key !== 'Tab') return;

      const focusable = Array.from(
        panel.querySelectorAll(
          'a[href], button:not([disabled]), textarea:not([disabled]), input:not([disabled]), select:not([disabled]), [tabindex]:not([tabindex="-1"])',
        ),
      ).filter((element) => element.offsetParent !== null || element === document.activeElement);

      if (focusable.length === 0) {
        event.preventDefault();
        panel.focus();
        return;
      }

      const first = focusable[0];
      const last = focusable[focusable.length - 1];
      const active = document.activeElement;

      if (event.shiftKey) {
        if (active === first || !panel.contains(active)) {
          event.preventDefault();
          last.focus();
        }
      } else if (active === last) {
        event.preventDefault();
        first.focus();
      }
    }

    document.addEventListener('keydown', handleKeyDown);

    return () => {
      window.clearTimeout(focusTimer);
      document.removeEventListener('keydown', handleKeyDown);
      document.body.style.overflow = previousOverflow;
      if (previousFocus instanceof HTMLElement && previousFocus.isConnected) {
        previousFocus.focus({ preventScroll: true });
      }
    };
  }, [open]);

  if (!open) return null;

  const isSide = variant === 'side';

  const overlayClass = isSide
    ? 'fixed inset-0 z-50 flex items-stretch justify-end bg-navy-950/50 backdrop-blur-[2px] animate-fade-in'
    : 'fixed inset-0 z-50 flex items-stretch justify-center bg-navy-950/50 backdrop-blur-[2px] animate-fade-in sm:items-center sm:p-4';

  const panelClass = isSide
    ? 'flex h-full w-full flex-col bg-white shadow-panel animate-slide-in sm:max-w-xl'
    : `flex h-full w-full flex-col bg-white shadow-lift animate-scale-in sm:h-auto sm:max-h-[88vh] sm:rounded-2xl ${
        SIZE_CLASSES[size] || SIZE_CLASSES.md
      }`;

  return createPortal(
    <div
      className={overlayClass}
      onMouseDown={(event) => {
        if (event.target === event.currentTarget) onCloseRef.current?.();
      }}
    >
      <div
        ref={panelRef}
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
        aria-describedby={description ? descriptionId : undefined}
        tabIndex={-1}
        className={panelClass}
      >
        <div className="flex items-start justify-between gap-4 border-b border-slate-200 px-5 py-4 sm:px-6">
          <div className="min-w-0">
            <h2 id={titleId} className="font-display text-lg font-bold text-navy">
              {title}
            </h2>
            {description ? (
              <p id={descriptionId} className="mt-1 text-sm leading-5 text-slate-500">
                {description}
              </p>
            ) : null}
          </div>
          {onClose ? (
            <button
              type="button"
              onClick={() => onCloseRef.current?.()}
              className="-mr-1 flex h-11 w-11 shrink-0 items-center justify-center rounded-xl text-slate-400 transition-colors hover:bg-slate-100 hover:text-navy"
              aria-label="Close dialog"
            >
              <X size={20} />
            </button>
          ) : null}
        </div>

        <div className="flex-1 overflow-y-auto px-5 py-5 sm:px-6">{children}</div>

        {footer ? (
          <div className="border-t border-slate-200 bg-white px-5 py-4 sm:px-6">{footer}</div>
        ) : null}
      </div>
    </div>,
    document.body,
  );
}
