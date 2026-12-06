import React, { useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  Check,
  CheckCircle2,
  Copy,
  ExternalLink,
  ShieldAlert,
  WifiOff,
} from 'lucide-react';
import { ServiceOrder } from '../types/lab';
import {
  findLocalImeiHistory,
  validateImeiLuhn,
} from '../utils/pricing';

interface ImeiTriageInsightProps {
  imei: string;
  orders: ServiceOrder[];
  excludeOrderId?: number;
  compact?: boolean;
  isNotebook?: boolean;
}

export const ImeiTriageInsight: React.FC<ImeiTriageInsightProps> = ({
  imei,
  orders,
  excludeOrderId,
  compact = false,
  isNotebook = false,
}) => {
  const [copiedMsg, setCopiedMsg] = useState('');
  const [offlineWarn, setOfflineWarn] = useState(false);
  const anatelLinkRef = useRef<HTMLAnchorElement>(null);

  const luhn = useMemo(() => validateImeiLuhn(imei), [imei]);
  const history = useMemo(
    () => findLocalImeiHistory(imei, orders, excludeOrderId),
    [imei, orders, excludeOrderId]
  );

  const handleCopyAndConsultAnatel = async () => {
    const valueToCopy = luhn.digits || imei.trim();
    if (valueToCopy) {
      try {
        await navigator.clipboard.writeText(valueToCopy);
      } catch {
        // Fallback silencioso caso permissão de área de transferência esteja restrita
      }
    }

    if (typeof navigator !== 'undefined' && navigator.onLine === false) {
      setOfflineWarn(true);
      setCopiedMsg(
        valueToCopy
          ? `IMEI ${valueToCopy} copiado. Sem internet no momento — consulte no site da Anatel quando reconectar.`
          : 'Sem conexão com a internet para abrir o portal da Anatel.'
      );
      return;
    }

    setOfflineWarn(false);
    setCopiedMsg(
      valueToCopy
        ? `IMEI ${valueToCopy} copiado! Abrindo consulta oficial Anatel...`
        : 'Abrindo consulta oficial Anatel...'
    );
    anatelLinkRef.current?.click();
    window.setTimeout(() => setCopiedMsg(''), 4000);
  };

  if (isNotebook && history.matches.length === 0) {
    return null;
  }

  return (
    <div className="space-y-1.5">
      {!isNotebook && (
        <div className="flex flex-wrap items-center gap-1.5">
          {luhn.status === 'valid' && (
            <span className="inline-flex items-center gap-1 rounded-md bg-[var(--ok-soft)] border border-[var(--ok)]/30 px-2 py-0.5 text-[10px] font-bold text-[var(--ok)]">
              <CheckCircle2 className="w-3 h-3 shrink-0" />
              <span>{luhn.label}</span>
            </span>
          )}
          {luhn.status === 'invalid' && (
            <span className="inline-flex items-center gap-1 rounded-md bg-[var(--err-soft)] border border-[var(--err)]/30 px-2 py-0.5 text-[10px] font-bold text-[var(--err)]">
              <AlertTriangle className="w-3 h-3 shrink-0" />
              <span>{luhn.label}</span>
            </span>
          )}
          {luhn.status === 'incomplete' && (
            <span className="inline-flex items-center gap-1 rounded-md bg-[var(--warn-soft)] border border-[var(--warn)]/30 px-2 py-0.5 text-[10px] font-semibold text-[var(--warn)]">
              <AlertTriangle className="w-3 h-3 shrink-0" />
              <span>{luhn.label}</span>
            </span>
          )}

          <button
            type="button"
            onClick={handleCopyAndConsultAnatel}
            className={`inline-flex items-center gap-1 rounded-lg border border-[var(--accent)]/30 bg-[var(--accent-soft)] text-[var(--accent)] hover:bg-[var(--accent-soft-hover)] font-semibold cursor-pointer transition-colors ${
              compact ? 'px-2 py-0.5 text-[10px]' : 'px-2.5 py-1 text-[11px]'
            }`}
          >
            {copiedMsg && !offlineWarn ? (
              <Check className="w-3 h-3 text-[var(--ok)] shrink-0" />
            ) : (
              <Copy className="w-3 h-3 shrink-0" />
            )}
            <span>Copiar e Consultar Anatel</span>
            <ExternalLink className="w-2.5 h-2.5 shrink-0 opacity-75" />
          </button>

          <a
            ref={anatelLinkRef}
            href="https://consultaaparelhoimpedido.com.br"
            target="_blank"
            rel="noopener noreferrer"
            className="hidden"
            aria-hidden="true"
            tabIndex={-1}
          >
            Anatel
          </a>
        </div>
      )}

      {!isNotebook && copiedMsg && (
        <div
          className={`rounded-lg px-2.5 py-1.5 text-[10px] font-medium flex items-center gap-1.5 ${
            offlineWarn
              ? 'bg-[var(--warn-soft)] border border-[var(--warn)]/35 text-[var(--warn)]'
              : 'bg-[var(--accent-soft)] border border-[var(--accent)]/25 text-[var(--accent)]'
          }`}
        >
          {offlineWarn ? (
            <WifiOff className="w-3.5 h-3.5 text-[var(--warn)] shrink-0" />
          ) : (
            <CheckCircle2 className="w-3.5 h-3.5 text-[var(--ok)] shrink-0" />
          )}
          <span>{copiedMsg}</span>
        </div>
      )}

      {history.matches.length > 0 && (
        <div
          className={`rounded-lg p-2 text-[10px] leading-snug flex items-start gap-1.5 ${
            history.hasFlagged
              ? 'bg-[var(--err-soft)] border border-[var(--err)]/40 text-[var(--err)] font-semibold'
              : 'bg-[var(--warn-soft)] border border-[var(--warn)]/35 text-[var(--warn)]'
          }`}
        >
          <ShieldAlert
            className={`w-3.5 h-3.5 shrink-0 mt-0.5 ${
              history.hasFlagged ? 'text-[var(--err)]' : 'text-[var(--warn)]'
            }`}
          />
          <div>
            <strong className="block">
              {history.flaggedStatus === 'impedido'
                ? 'ALERTA CRÍTICO: Este IMEI já foi marcado como IMPEDIDO neste banco!'
                : history.flaggedStatus === 'suspeito'
                ? 'ATENÇÃO: Este IMEI já possui registro SUSPEITO no histórico local!'
                : `Histórico local encontrado (${history.matches.length} OS anterior${
                    history.matches.length > 1 ? 'es' : ''
                  }):`}
            </strong>
            <span className="text-[var(--text)]">
              {history.matches
                .slice(0, 3)
                .map(
                  (m) =>
                    `${m.code} (${m.device} · ${m.status}${
                      m.triage?.imeiSt ? ` · IMEI ${m.triage.imeiSt}` : ''
                    })`
                )
                .join(' | ')}
            </span>
          </div>
        </div>
      )}
    </div>
  );
};
