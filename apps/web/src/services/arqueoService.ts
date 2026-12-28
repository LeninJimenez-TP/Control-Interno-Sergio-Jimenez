import { apiFetch } from './api';
import type { Pedido } from './pedidosService';

export interface ArqueoResponse {
  desde: string;
  hasta: string;
  resumen: {
    totalPedidos: number;
    totalFacturadoUsd: number;
    totalAbonadoUsd: number;
    saldoPendienteBcvUsd: number;
    saldoPendienteDivisaUsd: number;
  };
  pedidos: Pedido[];
}

export async function obtenerArqueoApi(params: {
  desde: string;
  hasta: string;
  incluirCancelados?: boolean;
  q?: string;
}): Promise<ArqueoResponse> {
  const search = new URLSearchParams({
    desde: params.desde,
    hasta: params.hasta,
    incluirCancelados: String(params.incluirCancelados ?? true),
  });
  if (params.q?.trim()) {
    search.set('q', params.q.trim());
  }
  return apiFetch<ArqueoResponse>(`/arqueo?${search.toString()}`);
}