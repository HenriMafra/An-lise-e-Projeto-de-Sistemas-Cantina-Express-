import type { ReactNode } from 'react';

const estilos = {
  erro: 'border-red-200 bg-red-50 text-red-800',
  sucesso: 'border-green-200 bg-green-50 text-green-800',
  info: 'border-sky-200 bg-sky-50 text-sky-800',
  alerta: 'border-amber-200 bg-amber-50 text-amber-900',
};
export function Aviso({ tipo = 'info', children }: { tipo?: keyof typeof estilos; children: ReactNode }) {
  if (!children) return null;
  return <div className={`rounded-xl border px-4 py-3 text-sm ${estilos[tipo]}`}>{children}</div>;
}
