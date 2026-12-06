import type { ReactNode } from 'react';
import { Navigate, useLocation } from 'react-router';
import { useAuth } from '../auth/AuthContext';
import type { Perfil } from '../lib/tipos';

/** Esconde telas de quem não tem o perfil. A segurança de verdade está na API (403). */
export function Protegida({ perfis, children }: { perfis?: Perfil[]; children: ReactNode }) {
  const { usuario, carregando } = useAuth();
  const local = useLocation();
  if (carregando) return <p className="text-stone-500">Carregando…</p>;
  if (!usuario) return <Navigate to={`/entrar?voltar=${encodeURIComponent(local.pathname)}`} replace />;
  if (perfis && !perfis.includes(usuario.perfil)) return <p className="cartao p-6">Você não tem acesso a esta página.</p>;
  return <>{children}</>;
}
