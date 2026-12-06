import { Route, Routes } from 'react-router';
import { Layout } from './components/Layout';
import { Protegida } from './components/Protegida';
import { Cardapio } from './pages/Cardapio';
import { Carrinho } from './pages/Carrinho';
import { Entrar } from './pages/Entrar';
import { Cadastro } from './pages/Cadastro';
import { AdminProdutos } from './pages/admin/Produtos';

export function App() {
  return (
    <Routes>
      <Route element={<Layout />}>
        <Route index element={<Cardapio />} />
        <Route path="carrinho" element={<Carrinho />} />
        <Route path="entrar" element={<Entrar />} />
        <Route path="cadastro" element={<Cadastro />} />
        <Route path="admin/produtos" element={<Protegida perfis={['ADMIN']}><AdminProdutos /></Protegida>} />
        <Route path="*" element={<p>Página não encontrada.</p>} />
      </Route>
    </Routes>
  );
}
