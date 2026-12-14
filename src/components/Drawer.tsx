import { useEffect, useId, useRef } from 'react';
import type { ReactNode } from 'react';

export function Drawer({ isOpen, onClose, children, title }: { isOpen: boolean; onClose: () => void; children: ReactNode; title?: string }) {
    const dialogRef = useRef<HTMLDialogElement>(null);
    const titleId = useId();
    useEffect(() => {
        const dialog = dialogRef.current;
        if (!isOpen || !dialog) return;
        const previous = document.activeElement;
        dialog.showModal();
        return () => {
            dialog.close();
            if (previous instanceof HTMLElement && previous.isConnected) previous.focus();
        };
    }, [isOpen]);
    return <dialog ref={dialogRef} className="drawer" aria-labelledby={titleId}
        onCancel={event => { event.preventDefault(); onClose(); }}
        onClick={event => {
            if (event.target !== event.currentTarget) return;
            const rect = event.currentTarget.getBoundingClientRect();
            if (event.clientX < rect.left || event.clientX > rect.right || event.clientY < rect.top || event.clientY > rect.bottom) onClose();
        }}>
        {isOpen && <><div className="drawer-header"><h2 id={titleId}>{title || 'Settings'}</h2><button className="drawer-close" aria-label="Close settings" onClick={onClose} autoFocus>×</button></div><div className="drawer-content">{children}</div></>}
    </dialog>;
}
