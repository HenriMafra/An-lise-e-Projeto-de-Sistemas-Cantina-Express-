import PDFDocument from 'pdfkit';
import type { Db } from '../database/Database.js';
import { instanteLocal, partesLocais } from '../domain/horario.js';

export interface RelatorioVendas {
  de: string;
  ate: string;
  totalCentavos: number;
  pedidos: number;
  ticketMedioCentavos: number;
  porDia: { dia: string; pedidos: number; totalCentavos: number }[];
  porProduto: { produto: string; quantidade: number; totalCentavos: number }[];
  porMetodo: { metodo: string; totalCentavos: number }[];
}

const brl = (c: number) => (c / 100).toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' });

/**
 * RF13 — relatório de vendas. A venda é contada pelo PAGAMENTO confirmado e não
 * estornado (critério de aceite: "o total bate com a soma dos pagamentos não
 * estornados do período"). Pedido cancelado com estorno não entra.
 */
export class RelatorioService {
  constructor(private readonly db: Db) {}

  /** Período em datas locais (AAAA-MM-DD), inclusivo. */
  async vendas(de: string, ate: string): Promise<RelatorioVendas> {
    const [a1, m1, d1] = de.split('-').map(Number);
    const [a2, m2, d2] = ate.split('-').map(Number);
    const inicio = instanteLocal(a1, m1, d1, 0, 0);
    const fim = new Date(instanteLocal(a2, m2, d2, 0, 0).getTime() + 24 * 3600_000);

    const pagamentos = await this.db.pagamento.findMany({
      where: { status: 'CONFIRMADO', confirmadoEm: { gte: inicio, lt: fim } },
      include: { pedido: { include: { itens: { include: { adicionais: true } } } } },
    });

    const porDia = new Map<string, { pedidos: number; totalCentavos: number }>();
    const porProduto = new Map<string, { quantidade: number; totalCentavos: number }>();
    const porMetodo = new Map<string, number>();
    let total = 0;

    for (const pg of pagamentos) {
      total += pg.valorCentavos;
      const p = partesLocais(pg.confirmadoEm!);
      const dia = `${p.ano}-${String(p.mes).padStart(2, '0')}-${String(p.dia).padStart(2, '0')}`;
      const d = porDia.get(dia) ?? { pedidos: 0, totalCentavos: 0 };
      d.pedidos++;
      d.totalCentavos += pg.valorCentavos;
      porDia.set(dia, d);
      porMetodo.set(pg.metodo, (porMetodo.get(pg.metodo) ?? 0) + pg.valorCentavos);
      for (const item of pg.pedido.itens) {
        const prod = porProduto.get(item.nomeProduto) ?? { quantidade: 0, totalCentavos: 0 };
        prod.quantidade += item.quantidade;
        prod.totalCentavos += item.precoUnitarioCentavos * item.quantidade;
        porProduto.set(item.nomeProduto, prod);
      }
    }

    return {
      de,
      ate,
      totalCentavos: total,
      pedidos: pagamentos.length,
      ticketMedioCentavos: pagamentos.length ? Math.round(total / pagamentos.length) : 0,
      porDia: [...porDia].map(([dia, v]) => ({ dia, ...v })).sort((a, b) => a.dia.localeCompare(b.dia)),
      porProduto: [...porProduto].map(([produto, v]) => ({ produto, ...v })).sort((a, b) => b.totalCentavos - a.totalCentavos),
      porMetodo: [...porMetodo].map(([metodo, totalCentavos]) => ({ metodo, totalCentavos })),
    };
  }

  /** CSV com ";" e vírgula decimal: abre direto no Excel em português. */
  paraCsv(r: RelatorioVendas) {
    const v = (c: number) => (c / 100).toFixed(2).replace('.', ',');
    const linhas = [
      `Relatório de vendas;${r.de} a ${r.ate}`,
      `Total;${v(r.totalCentavos)}`,
      `Pedidos pagos;${r.pedidos}`,
      '',
      'Dia;Pedidos;Total (R$)',
      ...r.porDia.map((d) => `${d.dia};${d.pedidos};${v(d.totalCentavos)}`),
      '',
      'Produto;Quantidade;Total (R$)',
      ...r.porProduto.map((p) => `"${p.produto.replace(/"/g, '""')}";${p.quantidade};${v(p.totalCentavos)}`),
    ];
    return '﻿' + linhas.join('\r\n'); // BOM: acentos corretos no Excel
  }

  paraPdf(r: RelatorioVendas): Promise<Buffer> {
    return new Promise((resolve, reject) => {
      const doc = new PDFDocument({ size: 'A4', margin: 50 });
      const partes: Buffer[] = [];
      doc.on('data', (b: Buffer) => partes.push(b));
      doc.on('end', () => resolve(Buffer.concat(partes)));
      doc.on('error', reject);

      doc.fontSize(20).fillColor('#c2410c').text('Cantina Express', { continued: false });
      doc.fontSize(14).fillColor('#000').text(`Relatório de vendas — ${r.de} a ${r.ate}`);
      doc.moveDown();
      doc.fontSize(11).text(`Total vendido: ${brl(r.totalCentavos)}`);
      doc.text(`Pedidos pagos: ${r.pedidos}    Ticket médio: ${brl(r.ticketMedioCentavos)}`);
      doc.text(`Por método: ${r.porMetodo.map((m) => `${m.metodo} ${brl(m.totalCentavos)}`).join('   ') || '—'}`);

      const tabela = (titulo: string, cab: string[], linhas: string[][]) => {
        doc.moveDown().fontSize(13).text(titulo).fontSize(10);
        const xs = [50, 300, 400];
        const linha = (cols: string[], negrito = false) => {
          const y = doc.y;
          doc.font(negrito ? 'Helvetica-Bold' : 'Helvetica');
          cols.forEach((c, i) => doc.text(c, xs[i], y, { width: i === 0 ? 240 : 90 }));
          doc.moveDown(0.3);
        };
        linha(cab, true);
        linhas.forEach((l) => linha(l));
        if (!linhas.length) linha(['Sem vendas no período']);
        doc.x = 50;
      };
      tabela('Vendas por dia', ['Dia', 'Pedidos', 'Total'], r.porDia.map((d) => [d.dia, String(d.pedidos), brl(d.totalCentavos)]));
      tabela('Vendas por produto', ['Produto', 'Qtd.', 'Total'], r.porProduto.map((p) => [p.produto, String(p.quantidade), brl(p.totalCentavos)]));
      doc.moveDown().fontSize(8).fillColor('#666').text(`Gerado em ${new Date().toLocaleString('pt-BR', { timeZone: 'America/Sao_Paulo' })}. Considera pagamentos confirmados e não estornados.`, 50);
      doc.end();
    });
  }
}
