import { createContext, useCallback, useContext, useEffect, useState, type ReactNode } from 'react';
import { api, tokenStorage } from '../lib/api';
import type { Usuario } from '../lib/tipos';

interface AuthValor {
  usuario: Usuario | null;
  carregando: boolean;
  entrar(email: string, senha: string): Promise<Usuario>;
  sair(): void;
  recarregar(): Promise<void>;
}

const AuthContext = createContext<AuthValor | null>(null);

export function AuthProvider({ children }: { children: ReactNode }) {
  const [usuario, setUsuario] = useState<Usuario | null>(null);
  const [carregando, setCarregando] = useState(true);

  const recarregar = useCallback(async () => {
    if (!tokenStorage.get()) {
      setUsuario(null);
      return;
    }
    try {
      setUsuario(await api<Usuario>('/auth/eu'));
    } catch {
      tokenStorage.clear();
      setUsuario(null);
    }
  }, []);

  useEffect(() => {
    recarregar().finally(() => setCarregando(false));
  }, [recarregar]);

  const entrar = async (email: string, senha: string) => {
    const r = await api<{ token: string; usuario: Usuario }>('/auth/login', { corpo: { email, senha } });
    tokenStorage.set(r.token);
    setUsuario(r.usuario);
    return r.usuario;
  };

  const sair = () => {
    tokenStorage.clear();
    setUsuario(null);
  };

  return <AuthContext.Provider value={{ usuario, carregando, entrar, sair, recarregar }}>{children}</AuthContext.Provider>;
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth fora do AuthProvider');
  return ctx;
}
