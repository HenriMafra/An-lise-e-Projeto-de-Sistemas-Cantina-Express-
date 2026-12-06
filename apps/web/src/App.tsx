import { Route, Routes } from 'react-router';
import { Layout } from './components/Layout';
import { Protegida } from './components/Protegida';
import { Cardapio } from './pages/Cardapio';
import { Carrinho } from './pages/Carrinho';
import { Entrar } from './pages/Entrar';
import { Cadastro } from './pages/Cadastro';
import { AdminProdutos } from './pages/admin/Produtos';
import { AdminTurnos } from './pages/admin/Turnos';
import { Pedido } from './pages/Pedido';
import { MeusPedidos } from './pages/MeusPedidos';
import { Cozinha } from './pages/Cozinha';
import { useAuth } from './auth/AuthContext';
import { useEventosGlobais } from './lib/tempoReal';

export function App() {
  const { usuario } = useAuth();
  useEventosGlobais(usuario?.id);
  return (
    <Routes>
      <Route element={<Layout />}>
        <Route index element={<Cardapio />} />
        <Route path="carrinho" element={<Carrinho />} />
        <Route path="entrar" element={<Entrar />} />
        <Route path="cadastro" element={<Cadastro />} />
        <Route path="pedidos" element={<Protegida perfis={['CLIENTE']}><MeusPedidos /></Protegida>} />
        <Route path="pedidos/:id" element={<Protegida><Pedido /></Protegida>} />
        <Route path="cozinha" element={<Protegida perfis={['ATENDENTE', 'ADMIN']}><Cozinha /></Protegida>} />
        <Route path="admin/turnos" element={<Protegida perfis={['ADMIN']}><AdminTurnos /></Protegida>} />
        <Route path="admin/produtos" element={<Protegida perfis={['ADMIN']}><AdminProdutos /></Protegida>} />
        <Route path="*" element={<p>Página não encontrada.</p>} />
      </Route>
    </Routes>
  );
}
