export interface DadosCartao {
  numero: string;
  validade: string;
  cvv: string;
}

/** Formulário de cartão do SANDBOX. Cartões de teste: 4111 1111 1111 1111 (aprova) e 4000 0000 0000 0002 (recusa). */
export function FormCartao({ valor, onChange }: { valor: DadosCartao; onChange(v: DadosCartao): void }) {
  return (
    <div className="space-y-2 rounded-xl bg-stone-50 p-3">
      <input className="campo" inputMode="numeric" placeholder="Número do cartão" value={valor.numero} onChange={(e) => onChange({ ...valor, numero: e.target.value })} />
      <div className="grid grid-cols-2 gap-2">
        <input className="campo" placeholder="MM/AA" value={valor.validade} onChange={(e) => onChange({ ...valor, validade: e.target.value })} />
        <input className="campo" inputMode="numeric" placeholder="CVV" value={valor.cvv} onChange={(e) => onChange({ ...valor, cvv: e.target.value })} />
      </div>
      <p className="text-xs text-stone-500">Ambiente de testes: 4111… aprova, 4000 0000 0000 0002 recusa. Os dados vão direto ao gateway; a cantina só recebe um token.</p>
    </div>
  );
}
