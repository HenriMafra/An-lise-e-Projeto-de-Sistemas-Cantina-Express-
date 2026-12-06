import type { StatusPedido } from '../lib/tipos';

const cores: Record<StatusPedido, string> = {
  AGUARDANDO_PAGAMENTO: 'bg-amber-100 text-amber-800',
  PAGO: 'bg-sky-100 text-sky-800',
  EM_PREPARO: 'bg-violet-100 text-violet-800',
  PRONTO: 'bg-green-100 text-green-800',
  RETIRADO: 'bg-stone-200 text-stone-700',
  CANCELADO: 'bg-red-100 text-red-800',
  NAO_RETIRADO: 'bg-stone-200 text-stone-700',
};

export function SeloStatus({ status, rotulo }: { status: StatusPedido; rotulo: string }) {
  return <span className={`rounded-full px-3 py-1 text-xs font-semibold ${cores[status]}`}>{rotulo}</span>;
}

const etapas: { status: StatusPedido; rotulo: string }[] = [
  { status: 'AGUARDANDO_PAGAMENTO', rotulo: 'Pagamento' },
  { status: 'PAGO', rotulo: 'Pago' },
  { status: 'EM_PREPARO', rotulo: 'Em preparo' },
  { status: 'PRONTO', rotulo: 'Pronto' },
  { status: 'RETIRADO', rotulo: 'Retirado' },
];

/** Linha do tempo do pedido (RF06). */
export function LinhaDoTempo({ status }: { status: StatusPedido }) {
  const atual = etapas.findIndex((e) => e.status === status);
  return (
    <ol className="flex items-center gap-1">
      {etapas.map((e, i) => (
        <li key={e.status} className="flex flex-1 flex-col items-center gap-1 text-center">
          <span className={`h-2 w-full rounded-full ${atual >= i ? 'bg-marca' : 'bg-stone-200'}`} />
          <span className={`text-[11px] sm:text-xs ${atual === i ? 'font-bold text-marca-escura' : 'text-stone-500'}`}>{e.rotulo}</span>
        </li>
      ))}
    </ol>
  );
}
