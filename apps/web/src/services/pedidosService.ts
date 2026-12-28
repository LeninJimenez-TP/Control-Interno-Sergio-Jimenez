import { apiFetch } from './api';

export interface Pedido {
  id: string;
  fecha: string;
  cliente: string;
  rubro: 'CARNE' | 'CERDO' | 'QUESO';
  cuenta: 'BCV' | 'DIVISA';
  loteId: string | null;
  producto: string | null;
  otrosCortes: string | null;
  cantidad: number;
  unidad: 'kg' | 'UND';
  precioUsd: number;
  totalUsd: number;
  abonadoUsd: number;
  estado: 'PENDIENTE' | 'CANCELADO' | 'ANULADO';
  lote?: { id: string; codigo: string; rubro: string } | null;
  abonos?: Array<{
    id: string;
    fechaPago: string;
    moneda: 'BS' | 'USD';
    montoOriginal: number | string;
    tasaAplicada: number | string;
    equivalenteUsd: number | string;
    referencia: string | null;
  }>;
}

export async function listarPedidosApi(params?: {
  desde?: string;
  hasta?: string;
  estado?: string;
}): Promise<Pedido[]> {
  const q = new URLSearchParams();
  if (params?.desde) q.set('desde', params.desde);
  if (params?.hasta) q.set('hasta', params.hasta);
  if (params?.estado) q.set('estado', params.estado);
  const qs = q.toString() ? `?${q.toString()}` : '';
  const data = await apiFetch<{ pedidos: Pedido[] }>(`/pedidos${qs}`);
  return data.pedidos;
}

export async function crearPedidoApi(payload: {
  fecha: string;
  cliente: string;
  rubro: 'CARNE' | 'CERDO' | 'QUESO';
  cuenta: 'BCV' | 'DIVISA';
  loteId?: string | null;
  producto?: string | null;
  otrosCortes?: string | null;
  cantidad: number;
  unidad: 'kg' | 'UND';
  precioUsd: number;
}) {
  return apiFetch<{ pedido: Pedido }>('/pedidos', {
    method: 'POST',
    body: JSON.stringify(payload),
  });
}

export async function anularPedidoApi(pedidoId: string) {
  return apiFetch<{ pedido: Pedido }>(`/pedidos/${pedidoId}/anular`, {
    method: 'PATCH',
  });
}