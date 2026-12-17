import React, { useEffect, useRef, useState } from 'react';
import {
  Check,
  Copy,
  ExternalLink,
  MessageCircle,
  MessageSquareShare,
  Share2,
  X,
} from 'lucide-react';
import {
  buildWhatsAppShareUrl,
  buildXShareUrl,
  copyShareText,
  SharePayload,
  triggerNativeShare,
} from '../utils/shareUtils';

interface ShareActionMenuProps {
  payload: SharePayload;
  label?: string;
  compact?: boolean;
  onShareToCommunity?: (prefillText: string) => void;
  onShareToChat?: (prefillText: string) => void;
  className?: string;
}

export const ShareActionMenu: React.FC<ShareActionMenuProps> = ({
  payload,
  label = 'Compartir',
  compact = false,
  onShareToCommunity,
  onShareToChat,
  className = '',
}) => {
  const [open, setOpen] = useState(false);
  const [copied, setCopied] = useState(false);
  const containerRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (!open) return;
    const handleOutside = (e: MouseEvent) => {
      if (containerRef.current && !containerRef.current.contains(e.target as Node)) {
        setOpen(false);
      }
    };
    const handleEsc = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setOpen(false);
    };
    document.addEventListener('mousedown', handleOutside);
    document.addEventListener('keydown', handleEsc);
    return () => {
      document.removeEventListener('mousedown', handleOutside);
      document.removeEventListener('keydown', handleEsc);
    };
  }, [open]);

  const handleCopy = async () => {
    try {
      const ok = await copyShareText(payload);
      if (ok) {
        setCopied(true);
        setTimeout(() => {
          setCopied(false);
          setOpen(false);
        }, 1200);
      }
    } catch {
      // Clipboard blocked
    }
  };

  const handleNative = async () => {
    const res = await triggerNativeShare(payload);
    if (res === 'copied') {
      setCopied(true);
      setTimeout(() => {
        setCopied(false);
        setOpen(false);
      }, 1200);
    } else {
      setOpen(false);
    }
  };

  const whatsAppUrl = buildWhatsAppShareUrl(payload);
  const xUrl = buildXShareUrl(payload);

  return (
    <div ref={containerRef} className={`relative inline-block ${className}`}>
      <button
        type="button"
        onClick={() => setOpen((prev) => !prev)}
        aria-expanded={open}
        aria-label={label}
        className={
          compact
            ? 'min-h-[40px] min-w-[40px] px-2.5 rounded-xl border border-[var(--alba-hairline-strong)] text-zinc-700 dark:text-zinc-200 text-xs font-semibold inline-flex items-center justify-center gap-1.5 hover:bg-black/[0.04] dark:hover:bg-white/[0.04] transition-colors'
            : 'min-h-[40px] px-3.5 rounded-xl border border-[var(--alba-hairline-strong)] text-zinc-700 dark:text-zinc-200 text-xs font-semibold inline-flex items-center justify-center gap-1.5 hover:bg-black/[0.04] dark:hover:bg-white/[0.04] transition-colors whitespace-nowrap'
        }
      >
        <Share2 className="w-3.5 h-3.5 text-[#F04E23]" />
        {!compact && <span>{label}</span>}
      </button>

      {open && (
        <div
          role="menu"
          className="absolute right-0 mt-2 w-60 rounded-[var(--alba-radius-md)] bg-[var(--alba-surface)] border border-[var(--alba-hairline-strong)] shadow-xl p-2 z-50 space-y-1"
        >
          <div className="flex items-center justify-between px-2.5 py-1.5 border-b border-[var(--alba-hairline)]">
            <span className="text-xs font-bold text-zinc-500 dark:text-zinc-400">
              Compartir progreso
            </span>
            <button
              type="button"
              onClick={() => setOpen(false)}
              aria-label="Cerrar menú compartir"
              className="text-zinc-400 hover:text-zinc-700 dark:hover:text-zinc-200"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </div>

          {onShareToCommunity && (
            <button
              type="button"
              role="menuitem"
              onClick={() => {
                setOpen(false);
                onShareToCommunity(payload.communityText);
              }}
              className="w-full min-h-[40px] px-2.5 rounded-xl text-left text-xs font-semibold text-[var(--alba-ink)] hover:bg-[#F04E23]/10 hover:text-[#F04E23] flex items-center gap-2 transition-colors"
            >
              <MessageSquareShare className="w-4 h-4 text-[#F04E23] shrink-0" />
              Publicar en Comunidad
            </button>
          )}

          {onShareToChat && (
            <button
              type="button"
              role="menuitem"
              onClick={() => {
                setOpen(false);
                onShareToChat(payload.communityText);
              }}
              className="w-full min-h-[40px] px-2.5 rounded-xl text-left text-xs font-semibold text-[var(--alba-ink)] hover:bg-sky-500/10 hover:text-sky-600 dark:hover:text-sky-400 flex items-center gap-2 transition-colors"
            >
              <MessageCircle className="w-4 h-4 text-sky-500 shrink-0" />
              Enviar por chat directo
            </button>
          )}

          <button
            type="button"
            role="menuitem"
            onClick={() => void handleNative()}
            className="w-full min-h-[40px] px-2.5 rounded-xl text-left text-xs font-medium text-zinc-700 dark:text-zinc-200 hover:bg-black/[0.04] dark:hover:bg-white/[0.05] flex items-center gap-2 transition-colors"
          >
            <Share2 className="w-4 h-4 text-zinc-500 shrink-0" />
            Compartir fuera de la app...
          </button>

          <a
            href={whatsAppUrl}
            target="_blank"
            rel="noopener noreferrer"
            role="menuitem"
            onClick={() => setOpen(false)}
            className="w-full min-h-[40px] px-2.5 rounded-xl text-left text-xs font-medium text-zinc-700 dark:text-zinc-200 hover:bg-emerald-500/10 hover:text-emerald-600 dark:hover:text-emerald-400 flex items-center justify-between gap-2 transition-colors"
          >
            <span>Enviar por WhatsApp</span>
            <ExternalLink className="w-3.5 h-3.5 opacity-60 shrink-0" />
          </a>

          <a
            href={xUrl}
            target="_blank"
            rel="noopener noreferrer"
            role="menuitem"
            onClick={() => setOpen(false)}
            className="w-full min-h-[40px] px-2.5 rounded-xl text-left text-xs font-medium text-zinc-700 dark:text-zinc-200 hover:bg-black/[0.04] dark:hover:bg-white/[0.05] flex items-center justify-between gap-2 transition-colors"
          >
            <span>Compartir en X</span>
            <ExternalLink className="w-3.5 h-3.5 opacity-60 shrink-0" />
          </a>

          <button
            type="button"
            role="menuitem"
            onClick={() => void handleCopy()}
            className="w-full min-h-[40px] px-2.5 rounded-xl text-left text-xs font-medium text-zinc-700 dark:text-zinc-200 hover:bg-black/[0.04] dark:hover:bg-white/[0.05] flex items-center gap-2 transition-colors"
          >
            {copied ? (
              <Check className="w-4 h-4 text-emerald-500 shrink-0" />
            ) : (
              <Copy className="w-4 h-4 text-zinc-500 shrink-0" />
            )}
            <span>{copied ? 'Copiado al portapapeles' : 'Copiar resumen y enlace'}</span>
          </button>
        </div>
      )}
    </div>
  );
};
