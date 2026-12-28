import { apiFetch, setToken, clearToken } from '../services/api';

export interface UsuarioSesion {
  id: string;
  username: string;
  responsableNombre: string;
  rol: 'ADMIN' | 'CAJA' | 'DESPACHO';
}

export async function loginApi(username: string, password: string): Promise<UsuarioSesion> {
  const data = await apiFetch<{ token: string; user: UsuarioSesion }>('/auth/login', {
    method: 'POST',
    body: JSON.stringify({ username, password }),
  });
  setToken(data.token);
  return data.user;
}

export async function meApi(): Promise<UsuarioSesion> {
  const data = await apiFetch<{ user: UsuarioSesion }>('/auth/me');
  return data.user;
}

export function logoutApi(): void {
  clearToken();
}