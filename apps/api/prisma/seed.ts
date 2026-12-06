/**
 * Dados de demonstração. Rode com: npm run db:seed
 * Senha de todos os usuários: cantina123
 */
import { Database } from '../src/database/Database.js';
import { AuthService } from '../src/services/AuthService.js';

const db = Database.get();

async function main() {
  const senhaHash = await AuthService.hashSenha('cantina123');
  const usuarios = [
    { nome: 'Administradora da Cantina', email: 'admin@cantina.local', perfil: 'ADMIN' as const },
    { nome: 'Atendente da Cozinha', email: 'cozinha@cantina.local', perfil: 'ATENDENTE' as const },
    { nome: 'Aluno Demonstração', email: 'aluno@sempreceub.com', perfil: 'CLIENTE' as const },
  ];
  for (const u of usuarios) {
    await db.usuario.upsert({ where: { email: u.email }, update: {}, create: { ...u, senhaHash, emailConfirmado: true } });
  }

  const adicionais = {
    queijo: { nome: 'Queijo extra', precoCentavos: 300 },
    ovo: { nome: 'Ovo', precoCentavos: 200 },
    bacon: { nome: 'Bacon', precoCentavos: 400 },
    catupiry: { nome: 'Catupiry', precoCentavos: 250 },
    leite: { nome: 'Leite vegetal', precoCentavos: 200 },
  };
  const idAdicional: Record<string, string> = {};
  for (const [chave, a] of Object.entries(adicionais)) {
    const existente = await db.adicional.findFirst({ where: { nome: a.nome } });
    idAdicional[chave] = (existente ?? (await db.adicional.create({ data: a }))).id;
  }

  const foto = (id: string) => `https://images.unsplash.com/${id}?w=600&q=70&auto=format&fit=crop`;
  const produtos = [
    { nome: 'X-Burger', categoria: 'Lanches', precoCentavos: 1500, descricao: 'Pão, hambúrguer 120 g, queijo e salada', fotoUrl: foto('photo-1568901346375-23c9450c58cd'), adicionais: ['queijo', 'ovo', 'bacon'] },
    { nome: 'X-Salada', categoria: 'Lanches', precoCentavos: 1400, descricao: 'Hambúrguer, queijo, alface e tomate', fotoUrl: foto('photo-1550547660-d9450f859349'), adicionais: ['queijo', 'ovo', 'bacon'] },
    { nome: 'Misto quente', categoria: 'Lanches', precoCentavos: 900, descricao: 'Pão de forma, presunto e queijo', fotoUrl: foto('photo-1528735602780-2552fd46c7af'), adicionais: ['queijo', 'ovo'] },
    { nome: 'Coxinha', categoria: 'Salgados', precoCentavos: 700, descricao: 'Coxinha de frango', fotoUrl: foto('photo-1626645738196-c2a7c87a8f58'), adicionais: ['catupiry'] },
    { nome: 'Pão de queijo (3 un.)', categoria: 'Salgados', precoCentavos: 600, descricao: 'Assado na hora', fotoUrl: foto('photo-1598142982901-df6cec6c5df0'), adicionais: [] },
    { nome: 'Prato feito', categoria: 'Refeições', precoCentavos: 2200, descricao: 'Arroz, feijão, salada e proteína do dia', fotoUrl: foto('photo-1546069901-ba9599a7e63c'), adicionais: ['ovo'] },
    { nome: 'Café expresso', categoria: 'Bebidas', precoCentavos: 500, descricao: 'Café 50 ml', fotoUrl: foto('photo-1510591509098-f4fdc6d0ff04'), adicionais: ['leite'] },
    { nome: 'Suco natural', categoria: 'Bebidas', precoCentavos: 800, descricao: 'Laranja, limão ou maracujá (400 ml)', fotoUrl: foto('photo-1600271886742-f049cd451bba'), adicionais: [] },
    { nome: 'Refrigerante lata', categoria: 'Bebidas', precoCentavos: 600, descricao: '350 ml', fotoUrl: foto('photo-1622483767028-3f66f32aef97'), adicionais: [] },
  ];
  for (const { adicionais: lista, ...p } of produtos) {
    if (await db.produto.findFirst({ where: { nome: p.nome } })) continue;
    await db.produto.create({ data: { ...p, adicionais: { create: lista.map((k) => ({ adicionalId: idAdicional[k] })) } } });
  }

  await seedExtra();
  console.info('✔ Dados de demonstração criados. Logins (senha cantina123): admin@cantina.local, cozinha@cantina.local, aluno@sempreceub.com');
}

/** Semana 3: turnos de funcionamento (seg–sáb, 7h–22h) com 20 pedidos por janela de 10 min (RN01). */
async function seedExtra() {
  if ((await db.turno.count()) > 0) return;
  await db.turno.createMany({
    data: [
      { nome: 'Manhã', inicio: '07:00', fim: '12:00', capacidadePorJanela: 20 },
      { nome: 'Tarde', inicio: '12:00', fim: '18:00', capacidadePorJanela: 20 },
      { nome: 'Noite', inicio: '18:00', fim: '22:00', capacidadePorJanela: 20 },
    ],
  });
  // Para apresentar fora do horário de funcionamento: SEED_TURNO_DEMO=true npm run db:seed
  if (process.env.SEED_TURNO_DEMO === 'true') {
    await db.turno.create({ data: { nome: 'Demonstração', inicio: '00:00', fim: '23:50', capacidadePorJanela: 20, diasSemana: [0, 1, 2, 3, 4, 5, 6] } });
  }
}

main()
  .catch((e) => {
    console.error(e);
    process.exit(1);
  })
  .finally(() => Database.desconectar());
