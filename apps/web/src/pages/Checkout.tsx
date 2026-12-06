import { Link } from 'react-router';
import { useAuth } from '../auth/AuthContext';
import { Aviso } from '../components/Aviso';

/** Entrega 2: o checkout (horário + pagamento) chega na Entrega 3. */
export function Checkout(_props: { totalCentavos: number }) {
  const { usuario } = useAuth();
  return (
    <aside className="cartao h-fit space-y-3 p-4">
      <h2 className="font-bold">Finalizar pedido</h2>
      {!usuario ? (
        <Link to="/entrar?voltar=/carrinho" className="btn-primario w-full">Entrar para continuar</Link>
      ) : (
        <Aviso>Escolha de horário e pagamento: disponíveis na Entrega 3.</Aviso>
      )}
    </aside>
  );
}
