import React from 'react';
import { CheckCircle2, CloudUpload, RefreshCw, Trash2, X } from 'lucide-react';
import { useLabStore } from '../store/useLabStore';

interface PendingSyncModalProps {
  open: boolean;
  onClose: () => void;
}

export const PendingSyncModal: React.FC<PendingSyncModalProps> = ({ open, onClose }) => {
  const { syncStatus, syncNow, detalhesPendentes, descartarPendencia } = useLabStore();

  if (!open) return null;

  const items = detalhesPendentes();

  return (
    <div
      className="fixed inset-0 z-50 backdrop-blur-xs flex items-center justify-center p-4 print:hidden"
      style={{ backgroundColor: 'var(--scrim)' }}
      role="dialog"
      aria-modal="true"
      aria-labelledby="pending-sync-modal-title"
      onClick={onClose}
    >
      <div
        className="w-full max-w-xl rounded-2xl bg-[var(--card)] border border-[var(--line)] text-[var(--text)] shadow-2xl overflow-hidden flex flex-col max-h-[85vh]"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="px-5 py-4 border-b border-[var(--line)] flex items-center justify-between gap-3 bg-[var(--bg-soft)]">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="w-8 h-8 rounded-xl bg-[var(--accent-soft)] text-[var(--accent)] flex items-center justify-center shrink-0">
              <CloudUpload className="w-4 h-4" />
            </div>
            <div className="min-w-0">
              <h2
                id="pending-sync-modal-title"
                className="text-sm font-bold text-[var(--text)] truncate"
              >
                Alterações Pendentes de Sincronização
              </h2>
              <p className="text-[11px] text-[var(--muted)] tabular-nums">
                {syncStatus.pendingCount === 0
                  ? 'Nenhuma pendência na fila local'
                  : `${syncStatus.pendingCount} ${
                      syncStatus.pendingCount === 1 ? 'registro aguardando envio' : 'registros aguardando envio'
                    }`}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Fechar modal de pendências"
            className="p-1.5 rounded-lg text-[var(--muted)] hover:text-[var(--text)] hover:bg-[var(--card)] cursor-pointer transition-colors"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto p-4 sm:p-5 space-y-2.5">
          {syncStatus.error && (
            <div className="rounded-xl bg-[var(--err-soft)] border border-[var(--err)]/30 px-3.5 py-2.5 text-xs text-[var(--err)] font-medium">
              {syncStatus.error}
            </div>
          )}

          {items.length === 0 ? (
            <div className="rounded-xl bg-[var(--ok-soft)] border border-[var(--ok)]/30 px-4 py-8 text-center space-y-2">
              <CheckCircle2 className="w-8 h-8 text-[var(--ok)] mx-auto" />
              <p className="text-xs font-bold text-[var(--ok)]">
                Tudo sincronizado! Nenhuma alteração aguardando envio.
              </p>
            </div>
          ) : (
            <div className="divide-y divide-[var(--line)] rounded-xl border border-[var(--line)] overflow-hidden bg-[var(--card)]">
              {items.map((item) => {
                const isDelete = item.acao === 'Exclusão pendente';
                const isConfig = item.acao === 'Ajuste de parâmetro';
                return (
                  <div
                    key={item.chave}
                    className="px-3.5 py-2.5 flex items-center justify-between gap-3 hover:bg-[var(--bg-soft)] transition-colors"
                  >
                    <div className="min-w-0 flex-1 space-y-1">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <span className="px-1.5 py-0.5 rounded bg-[var(--accent-soft)] text-[var(--accent)] text-[10px] font-bold">
                          {item.tipo}
                        </span>
                        <span
                          className={`px-1.5 py-0.5 rounded text-[10px] font-bold ${
                            isDelete
                              ? 'bg-[var(--err-soft)] text-[var(--err)]'
                              : isConfig
                              ? 'bg-[var(--bg-soft)] text-[var(--text-soft)]'
                              : 'bg-[var(--warn-soft)] text-[var(--warn)]'
                          }`}
                        >
                          {item.acao}
                        </span>
                        <span className="text-[10px] font-mono text-[var(--muted)] truncate">
                          {item.chave}
                        </span>
                      </div>
                      <p className="text-xs font-semibold text-[var(--text)] truncate">
                        {item.titulo}
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => descartarPendencia(item.chave)}
                      title="Descartar esta pendência da fila local"
                      className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg border border-[var(--line)] bg-[var(--bg-soft)] text-[11px] font-semibold text-[var(--muted)] hover:text-[var(--err)] hover:border-[var(--err)]/40 hover:bg-[var(--err-soft)] transition-colors shrink-0 cursor-pointer"
                    >
                      <Trash2 className="w-3 h-3" />
                      <span>Limpar</span>
                    </button>
                  </div>
                );
              })}
            </div>
          )}
        </div>

        <div className="px-5 py-3.5 border-t border-[var(--line)] bg-[var(--bg-soft)] flex items-center justify-end gap-2">
          <button
            type="button"
            disabled={syncStatus.busy}
            onClick={() => void syncNow()}
            className="inline-flex items-center gap-1.5 rounded-xl bg-[var(--accent)] hover:brightness-110 disabled:opacity-55 px-3.5 py-2 text-xs font-semibold text-[var(--accent-fg)] transition-all cursor-pointer"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${syncStatus.busy ? 'animate-spin' : ''}`} />
            <span>{syncStatus.busy ? 'Sincronizando…' : 'Sincronizar Agora'}</span>
          </button>
          <button
            type="button"
            onClick={onClose}
            className="rounded-xl border border-[var(--line)] bg-[var(--card)] hover:bg-[var(--bg-soft)] px-3.5 py-2 text-xs font-semibold text-[var(--text-soft)] transition-colors cursor-pointer"
          >
            Fechar
          </button>
        </div>
      </div>
    </div>
  );
};
