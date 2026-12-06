import { Link, NavLink, Outlet, useNavigate } from 'react-router';
import { useAuth } from '../auth/AuthContext';
import { useCarrinho } from '../carrinho/CarrinhoContext';
import type { Perfil } from '../lib/tipos';
import { Notificacoes } from './Notificacoes';

const links: { para: string; texto: string; perfis: Perfil[] }[] = [
  { para: '/', texto: 'Cardápio', perfis: ['CLIENTE', 'ATENDENTE', 'ADMIN'] },
  { para: '/pedidos', texto: 'Meus pedidos', perfis: ['CLIENTE'] },
  { para: '/cozinha', texto: 'Cozinha', perfis: ['ATENDENTE', 'ADMIN'] },
  { para: '/admin/produtos', texto: 'Produtos', perfis: ['ADMIN'] },
  { para: '/admin/turnos', texto: 'Turnos', perfis: ['ADMIN'] },
  { para: '/admin/funcionarios', texto: 'Funcionários', perfis: ['ADMIN'] },
  { para: '/admin/relatorios', texto: 'Relatórios', perfis: ['ADMIN'] },
  { para: '/admin/auditoria', texto: 'Auditoria', perfis: ['ADMIN'] },
];

export function Layout() {
  const { usuario, sair } = useAuth();
  const { quantidadeTotal } = useCarrinho();
  const navegar = useNavigate();
  const perfil = usuario?.perfil ?? 'CLIENTE';

  return (
    <div className="flex min-h-dvh flex-col">
      <header className="sticky top-0 z-20 border-b border-stone-200 bg-white/90 backdrop-blur">
        <div className="mx-auto flex max-w-6xl items-center gap-3 px-4 py-3">
          <Link to="/" className="flex items-center gap-2 font-black text-marca">
            <span className="grid h-9 w-9 place-items-center rounded-xl bg-marca text-white">CE</span>
            <span className="hidden sm:inline">Cantina Express</span>
          </Link>
          <nav className="flex flex-1 gap-1 overflow-x-auto text-sm">
            {links
              .filter((l) => l.perfis.includes(perfil))
              .map((l) => (
                <NavLink
                  key={l.para}
                  to={l.para}
                  end
                  className={({ isActive }) => `whitespace-nowrap rounded-lg px-3 py-1.5 font-medium ${isActive ? 'bg-orange-100 text-marca-escura' : 'text-stone-600 hover:bg-stone-100'}`}
                >
                  {l.texto}
                </NavLink>
              ))}
          </nav>
          {perfil === 'CLIENTE' && (
            <Link to="/carrinho" className="btn-secundario relative px-3" aria-label="Carrinho">
              🛒
              {quantidadeTotal > 0 && (
                <span className="absolute -right-1.5 -top-1.5 grid h-5 min-w-5 place-items-center rounded-full bg-marca px-1 text-xs text-white">{quantidadeTotal}</span>
              )}
            </Link>
          )}
          {usuario && (
            <Link to="/conta" className="btn-secundario px-3 text-sm" title="Minha conta">
              👤
            </Link>
          )}
          {usuario ? (
            <button
              className="btn-secundario px-3 text-sm"
              onClick={() => {
                sair();
                navegar('/');
              }}
              title={usuario.email}
            >
              Sair
            </button>
          ) : (
            <Link to="/entrar" className="btn-primario px-3 text-sm">
              Entrar
            </Link>
          )}
        </div>
      </header>
      <main className="mx-auto w-full max-w-6xl flex-1 px-4 py-6">
        <Outlet />
      </main>
      {usuario && <Notificacoes usuarioId={usuario.id} />}
      <footer className="py-6 text-center text-xs text-stone-400">Cantina Express · projeto acadêmico</footer>
    </div>
  );
}
