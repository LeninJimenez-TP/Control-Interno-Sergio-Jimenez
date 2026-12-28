import { apiFetch } from './api';

export interface LoteGasto {
  id: string;
  fecha: string;
  concepto: string;
  montoUsd: number;
}

export interface LoteCarga {
  id: string;
  codigo: string;
  fechaCarga: string;
  rubro: 'CARNE' | 'CERDO' | 'QUESO';
  kgVivoComprado: number;
  kgCanalTotal: number;
  kgCanalDespachado: number;
  costoCompraUsd: number;
  gastoInicialUsd: number;
  totalGastos: number;
  inversionTotal: number;
  ingresosTotales: number;
  stockDisponibleCanal: number;
  rendimientoPct: number;
  gananciaNeta: number;
  gastos: LoteGasto[];
}

export async function listarLotesApi(): Promise<LoteCarga[]> {
  const data = await apiFetch<{ lotes: LoteCarga[] }>('/lotes');
  return data.lotes;
}

export async function crearLoteApi(payload: {
  codigo: string;
  fechaCarga: string;
  rubro: 'CARNE' | 'CERDO' | 'QUESO';
  kgVivoComprado: number;
  kgCanalTotal: number;
  costoCompraUsd: number;
  gastoInicialUsd?: number;
}) {
  return apiFetch<{ lote: LoteCarga }>('/lotes', {
    method: 'POST',
    body: JSON.stringify(payload),
  });
}

export async function agregarGastoLoteApi(
  loteId: string,
  payload: { fecha: string; concepto: string; montoUsd: number }
) {
  return apiFetch<{ gasto: LoteGasto }>(`/lotes/${loteId}/gastos`, {
    method: 'POST',
    body: JSON.stringify(payload),
  });
}

export async function eliminarGastoLoteApi(loteId: string, gastoId: string) {
  return apiFetch<{ ok: boolean }>(`/lotes/${loteId}/gastos/${gastoId}`, {
    method: 'DELETE',
  });
}

export async function eliminarLoteApi(loteId: string) {
  return apiFetch<{ ok: boolean }>(`/lotes/${loteId}`, {
    method: 'DELETE',
  });
}