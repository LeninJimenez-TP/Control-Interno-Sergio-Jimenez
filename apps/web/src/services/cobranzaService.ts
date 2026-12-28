import { apiFetch } from './api';

export async function registrarAbonoApi(payload: {
  fechaPago: string;
  cliente: string;
  pedidoId?: string;
  moneda: 'BS' | 'USD';
  montoOriginal: number;
  tasaAplicada: number;
  referencia?: string | null;
}) {
  return apiFetch<{ abonadoUsd: number; abonos: unknown[] }>('/cobranza/abonos', {
    method: 'POST',
    body: JSON.stringify(payload),
  });
}