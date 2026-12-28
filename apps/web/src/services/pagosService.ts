import { apiFetch } from './api';

export type BancoPago = 'MERCANTIL' | 'BDV';

export interface PagoProveedor {
  id: string;
  empresa: string;
  banco: BancoPago;
  fecha: string;
  referencia: string;
  hora?: string | null;
  cuentaOrigen?: string | null;
  lote?: string | null;
  proveedor: string;
  factura?: string | null;
  concepto: string;
  montoBs: number;
  comprobanteNombre?: string | null;
  comprobanteTipo?: string | null;
  comprobanteTamano?: number | null;
  comprobanteDataUrl?: string | null;
  creadoEn: string;
}

export interface PagoPayload {
  empresa: string;
  banco: BancoPago;
  fecha: string;
  referencia: string;
  hora?: string;
  cuentaOrigen?: string;
  lote?: string;
  proveedor: string;
  factura?: string;
  concepto: string;
  montoBs: number;
  comprobanteDataUrl?: string;
  comprobanteNombre?: string;
  comprobanteTipo?: string;
  comprobanteTamano?: number;
}

export async function listarPagosApi(): Promise<PagoProveedor[]> {
  const data = await apiFetch<{ pagos: PagoProveedor[] }>('/pagos');
  return data.pagos;
}

export async function crearPagoApi(payload: PagoPayload): Promise<PagoProveedor> {
  const data = await apiFetch<{ pago: PagoProveedor }>('/pagos', {
    method: 'POST',
    body: JSON.stringify(payload),
  });
  return data.pago;
}

export async function eliminarPagoApi(id: string): Promise<void> {
  await apiFetch<{ ok: boolean }>(`/pagos/${id}`, { method: 'DELETE' });
}

export async function eliminarTodosPagosApi(): Promise<void> {
  await apiFetch<{ ok: boolean }>('/pagos', { method: 'DELETE' });
}
