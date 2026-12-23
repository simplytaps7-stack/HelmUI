// @ts-nocheck
import { ArrowUpRight, Check, ChevronRight, Minus, X, type LucideIcon } from 'lucide-react';
import { useEffect, useRef, useState, type ReactNode, type CSSProperties, type ElementType } from 'react';

type BtnProps = {
  children?: ReactNode; onClick?: () => void; icon?: LucideIcon | ElementType;
  primary?: boolean; soft?: boolean; ghost?: boolean; small?: boolean; danger?: boolean; disabled?: boolean;
  style?: CSSProperties; title?: string;
};
export function Btn({ children, onClick, icon: Icon, primary, soft, ghost, small, danger, disabled, style, title }: BtnProps) {
  const cls = ['btn', primary && 'primary', soft && 'soft', ghost && 'ghost', small && 'small', danger && 'danger'].filter(Boolean).join(' ');
  return <button className={cls} disabled={disabled} onClick={onClick} style={style} title={title}>{Icon && <Icon size={small ? 14 : 16} />}{children}</button>;
}

export function IconBtn({ icon: Icon, label, onClick, children }: { icon: LucideIcon; label: string; onClick?: () => void; children?: ReactNode }) {
  return <button className="icon-btn" aria-label={label} title={label} onClick={onClick}><Icon size={20} strokeWidth={1.8} />{children}</button>;
}

export function Card({ children, style, className = '', onClick }: { children: ReactNode; style?: CSSProperties; className?: string; onClick?: () => void }) {
  return <div className={`card ${onClick ? 'interactive' : ''} ${className}`} style={style} onClick={onClick}>{children}</div>;
}

export function Chip({ children, tint, tone }: { children: ReactNode; tint?: string; tone?: 'accent' | 'success' }) {
  return <span className={`chip ${tone || ''}`} style={tint ? { background: tint } : undefined}>{children}</span>;
}

export function Field({ label, textarea, ...props }: any) {
  const id = label.replace(/\s+/g, '-').toLowerCase();
  return <div className="field"><label htmlFor={id}>{label}</label>{textarea ? <textarea id={id} className="input" {...props} /> : <input id={id} className="input" {...props} />}</div>;
}

export function Empty({ icon: Icon, title, detail, children }: { icon: LucideIcon; title: string; detail: string; children?: ReactNode }) {
  return <div className="empty"><div className="empty-icon"><Icon size={24} /></div><div className="h3">{title}</div><div className="muted" style={{ maxWidth: 360 }}>{detail}</div>{children}</div>;
}

export function ErrorNotice({ error }: { error?: string }) { return error ? <div className="error" role="alert">{error}</div> : null; }

type Edge = 'n' | 's' | 'e' | 'w' | 'ne' | 'nw' | 'se' | 'sw';
export function Sheet({ title, subtitle, children, onClose, wide, floating, minimized: controlledMin, onMinimizedChange, hidden }: { title: string; subtitle?: string; children: ReactNode; onClose: () => void; wide?: boolean; floating?: boolean; minimized?: boolean; onMinimizedChange?: (v: boolean) => void; hidden?: boolean }) {
  const ref = useRef<HTMLDivElement>(null);
  const [localMin, setLocalMin] = useState(false);
  const minimized = controlledMin ?? localMin;
  const setMinimized = (v: boolean | ((p: boolean) => boolean)) => { const next = typeof v === 'function' ? v(minimized) : v; if (onMinimizedChange) onMinimizedChange(next); else setLocalMin(next); };
  const [pos, setPos] = useState(() => {
    const w = Math.min(wide ? 1040 : 760, window.innerWidth - 40);
    const h = Math.min(window.innerHeight * 0.82, window.innerHeight - 40);
    return { x: Math.max(20, (window.innerWidth - w) / 2), y: Math.max(20, (window.innerHeight - h) / 2), w, h };
  });
  const drag = useRef<{x:number;y:number,px:number,py:number}|null>(null);
  const resize = useRef<{x:number;y:number,w:number,h:number,px:number,py:number,edge:Edge}|null>(null);
  useEffect(() => {
    if (!floating) return;
    const minW = 360, minH = 220;
    const move = (e: PointerEvent) => {
      if (drag.current) {
        const nx = Math.min(window.innerWidth - 120, Math.max(0, drag.current.px + e.clientX - drag.current.x));
        const ny = Math.min(window.innerHeight - 80, Math.max(0, drag.current.py + e.clientY - drag.current.y));
        setPos(p => ({ ...p, x: nx, y: ny }));
      } else if (resize.current) {
        const r = resize.current;
        const dx = e.clientX - r.x;
        const dy = e.clientY - r.y;
        let { px: x, py: y, w, h } = r;
        if (r.edge.includes('e')) w = r.w + dx;
        if (r.edge.includes('s')) h = r.h + dy;
        if (r.edge.includes('w')) { w = r.w - dx; x = r.px + dx; }
        if (r.edge.includes('n')) { h = r.h - dy; y = r.py + dy; }
        if (w < minW) { if (r.edge.includes('w')) x = r.px + r.w - minW; w = minW; }
        if (h < minH) { if (r.edge.includes('n')) y = r.py + r.h - minH; h = minH; }
        w = Math.min(w, window.innerWidth);
        h = Math.min(h, window.innerHeight);
        if (x < 0) { w += x; x = 0; if (w < minW) w = minW; }
        if (y < 0) { h += y; y = 0; if (h < minH) h = minH; }
        if (x + w > window.innerWidth) w = window.innerWidth - x;
        if (y + h > window.innerHeight) h = window.innerHeight - y;
        setPos({ x, y, w: Math.max(minW, w), h: Math.max(minH, h) });
      }
    };
    const up = () => { drag.current = null; resize.current = null; document.body.style.userSelect = ''; };
    window.addEventListener('pointermove', move); window.addEventListener('pointerup', up);
    return () => { window.removeEventListener('pointermove', move); window.removeEventListener('pointerup', up); };
  }, [floating]);
  useEffect(() => { // keyboard: start inside the sheet (so Escape closes it) and go back to the button that opened it
    if (floating || hidden) return;
    const from = document.activeElement as HTMLElement | null;
    if (!ref.current?.contains(from)) ref.current?.focus({ preventScroll: true });
    return () => from?.focus?.({ preventScroll: true });
  }, []);
  const startDrag = (e: React.PointerEvent) => { if (!floating) return; const t = e.target as HTMLElement; if (t.closest('button,input,textarea,select,a,[role="button"]')) return; drag.current = { x: e.clientX, y: e.clientY, px: pos.x, py: pos.y }; document.body.style.userSelect = 'none'; (e.currentTarget as HTMLElement).setPointerCapture?.(e.pointerId); };
  const startResize = (edge: Edge) => (e: React.PointerEvent) => { if (!floating || minimized) return; e.preventDefault(); e.stopPropagation(); resize.current = { x: e.clientX, y: e.clientY, w: pos.w, h: pos.h, px: pos.x, py: pos.y, edge }; document.body.style.userSelect = 'none'; (e.currentTarget as HTMLElement).setPointerCapture?.(e.pointerId); };
  const cls = `sheet ${wide ? 'wide' : ''} ${floating ? 'floating' : ''} ${minimized ? 'minimized' : ''}`;
  const style = floating ? { position: 'fixed' as const, left: pos.x, top: minimized ? undefined : pos.y, bottom: minimized ? 16 : undefined, width: minimized ? Math.min(360, pos.w) : pos.w, height: minimized ? undefined : pos.h, maxHeight: 'none', margin: 0, zIndex: 70 } : undefined;
  const edgeHit = 8;
  const handles: { edge: Edge; style: CSSProperties }[] = floating && !minimized ? [
    { edge: 'n', style: { top: 0, left: edgeHit, right: edgeHit, height: edgeHit, cursor: 'ns-resize' } },
    { edge: 's', style: { bottom: 0, left: edgeHit, right: edgeHit, height: edgeHit, cursor: 'ns-resize' } },
    { edge: 'e', style: { right: 0, top: edgeHit, bottom: edgeHit, width: edgeHit, cursor: 'ew-resize' } },
    { edge: 'w', style: { left: 0, top: edgeHit, bottom: edgeHit, width: edgeHit, cursor: 'ew-resize' } },
    { edge: 'ne', style: { top: 0, right: 0, width: edgeHit + 8, height: edgeHit + 8, cursor: 'nesw-resize' } },
    { edge: 'nw', style: { top: 0, left: 0, width: edgeHit + 8, height: edgeHit + 8, cursor: 'nwse-resize' } },
    { edge: 'se', style: { bottom: 0, right: 0, width: edgeHit + 8, height: edgeHit + 8, cursor: 'nwse-resize' } },
    { edge: 'sw', style: { bottom: 0, left: 0, width: edgeHit + 8, height: edgeHit + 8, cursor: 'nesw-resize' } },
  ] : [];
  return <div className={`sheet-backdrop ${floating ? 'floating' : ''}`} onClick={(e) => { if (!hidden && !floating && e.target === e.currentTarget) onClose(); }} onKeyDown={(e) => { if (!hidden && e.key === 'Escape') onClose(); }} style={hidden ? { position: 'fixed' as const, left: -99999, top: 0, width: 1, height: 1, opacity: 0.01, pointerEvents: 'none' as const, overflow: 'hidden' } : undefined} aria-hidden={hidden ? true : undefined}>
    <div ref={ref} tabIndex={-1} className={cls} style={hidden ? { ...(style || {}), position: 'fixed' as const, left: -99999, top: 0, width: 1, height: 1, maxHeight: 1, overflow: 'hidden', opacity: 0.01, pointerEvents: 'none' as const } : style} role="dialog" aria-modal={!floating && !hidden} aria-label={title} aria-hidden={hidden ? true : undefined}>
      {!floating && <div className="sheet-head" onPointerDown={startDrag}>
        <div className="grow"><h2 className="sheet-title">{title}</h2>{subtitle && <p className="muted" style={{ marginTop: 4 }}>{subtitle}</p>}</div>
        <IconBtn icon={X} label="Close" onClick={onClose} />
      </div>}
      {!minimized && <div className="sheet-body" onPointerDown={floating ? startDrag : undefined} style={floating ? { flex: 1, minHeight: 0, position: 'relative', cursor: 'grab' } : undefined}>
        {floating && <div className="sheet-float-bar" onPointerDown={(e) => e.stopPropagation()}>
          <div className="sheet-float-title" onPointerDown={startDrag} style={{ cursor: 'grab' }}>{title}</div>
          <div className="row" style={{ gap: 2 }}>
            <IconBtn icon={Minus} label="Minimize" onClick={() => setMinimized(v => !v)} />
            <IconBtn icon={X} label="Close" onClick={onClose} />
          </div>
        </div>}
        {children}
      </div>}
      {floating && minimized && <div className="sheet-head" onPointerDown={startDrag} style={{ cursor: 'grab', padding: '6px 10px', minHeight: 0 }}>
        <div className="grow" style={{ minWidth: 0 }}><h2 className="sheet-title" style={{ fontSize: 14, lineHeight: '18px', margin: 0 }}>{title}</h2></div>
        <div className="row" style={{ gap: 2 }}>
          <IconBtn icon={Minus} label="Restore" onClick={() => setMinimized(v => !v)} />
          <IconBtn icon={X} label="Close" onClick={onClose} />
        </div>
      </div>}
      {handles.map(h => <div key={h.edge} onPointerDown={startResize(h.edge)} style={{ position: 'absolute', zIndex: 5, ...h.style }} aria-hidden="true" />)}
    </div>
  </div>;
}

export function SectionHeading({ title, action, onClick }: { title: string; action?: string; onClick?: () => void }) {
  return <div className="section-head"><div className="h3">{title}</div>{action && onClick && <button className="link" onClick={onClick}>{action}<ArrowUpRight size={14} /></button>}</div>;
}

export function LinkRow({ title, detail, onClick, icon: Icon, tint }: { title: string; detail?: string; onClick: () => void; icon: LucideIcon; tint?: string }) {
  return <button className="link-row" onClick={onClick}><div className="link-icon" style={tint ? { background: tint } : undefined}><Icon size={19} /></div><div className="grow"><div className="link-title">{title}</div>{detail && <div className="small">{detail}</div>}</div><ChevronRight size={16} color="var(--faint)" /></button>;
}

export function CheckRow({ label, checked, onChange }: { label: string; checked: boolean; onChange: () => void }) {
  return <label className="check-row"><span className={`checkbox ${checked ? 'checked' : ''}`}>{checked && <Check size={13} strokeWidth={3} />}</span><span style={{ fontSize: 15, textDecoration: checked ? 'line-through' : undefined, color: checked ? 'var(--muted)' : 'var(--text)' }}>{label}</span><input type="checkbox" checked={checked} onChange={onChange} style={{ display: 'none' }} /></label>;
}

const halos = { bunny: 'var(--accent-soft)', man: 'var(--warm-soft)', woman: 'var(--violet-soft)', sky: 'var(--accent-soft)', sand: 'var(--warm-soft)', lilac: 'var(--violet-soft)' } as const;
const presetSrc: Record<string, string> = { bunny: `${import.meta.env.BASE_URL}avatar-bunny.jpg`, man: `${import.meta.env.BASE_URL}avatar-man.jpg`, woman: `${import.meta.env.BASE_URL}avatar-woman.webp`, sky: `${import.meta.env.BASE_URL}avatar-bunny.jpg`, sand: `${import.meta.env.BASE_URL}avatar-man.jpg`, lilac: `${import.meta.env.BASE_URL}avatar-woman.webp` };
export function Mascot({ size = 42, variant = 'bunny', busy }: { size?: number; variant?: string; busy?: boolean }) {
  const preset = variant && presetSrc[variant] ? variant : null;
  const halo = halos[(preset as keyof typeof halos) || 'bunny'];
  const isCustom = !!variant && !preset;
  return <div className={`mascot ${busy ? 'busy' : ''}`} aria-hidden="true" style={{ width: size, height: size }}>
    <div className="halo" style={{ top: size * 0.14, left: size * 0.12, width: size * 0.76, height: size * 0.76, background: halo }} />
    {isCustom
      ? <img src={variant} alt="" style={{ width: size, height: size, borderRadius: '50%', objectFit: 'cover', position: 'relative' }} />
      : <img src={presetSrc[preset || 'bunny']} alt="" style={{ width: size, height: size, borderRadius: '50%', objectFit: 'cover', position: 'relative' }} />}
  </div>;
}
