import { useEffect, useMemo, useRef, useState, type ChangeEvent, type FormEvent } from 'react';
import {
  crearPagoApi,
  eliminarPagoApi,
  eliminarTodosPagosApi,
  listarPagosApi,
  type BancoPago,
  type PagoProveedor,
} from '../services/pagosService';

interface PagosPanelProps {
  puedeEliminarTodo: boolean;
}

interface ComprobanteActual {
  dataUrl: string;
  name: string;
  type: string;
  size: number;
}

const MAX_FILE_SIZE = 2 * 1024 * 1024;

function getTodayIso(): string {
  const now = new Date();
  const year = now.getFullYear();
  const month = String(now.getMonth() + 1).padStart(2, '0');
  const day = String(now.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

function parseMontoBs(value: unknown): number {
  if (typeof value === 'number') {
    return Number.isFinite(value) ? value : 0;
  }
  if (typeof value !== 'string') return 0;

  const limpio = value.trim().replace(/\s+/g, '').replace(/^Bs\.?/i, '');
  if (!limpio) return 0;

  if (limpio.includes(',') && limpio.includes('.')) {
    const num = Number(limpio.replace(/\./g, '').replace(',', '.'));
    return Number.isFinite(num) ? num : 0;
  }
  if (limpio.includes(',')) {
    const num = Number(limpio.replace(',', '.'));
    return Number.isFinite(num) ? num : 0;
  }
  const num = Number(limpio);
  return Number.isFinite(num) ? num : 0;
}

function normalizarBanco(banco: unknown): string {
  return String(banco ?? '').trim().toUpperCase();
}

function formatBs(value: number | string | null | undefined): string {
  return parseMontoBs(value).toLocaleString('es-VE', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  });
}

function formatFileSize(size: number): string {
  return `${(size / 1024).toFixed(1)} KB`;
}

function emptyForm() {
  return {
    empresa: '',
    banco: 'MERCANTIL' as BancoPago,
    fecha: getTodayIso(),
    referencia: '',
    hora: '',
    cuentaOrigen: '',
    lote: '',
    proveedor: '',
    factura: '',
    concepto: '',
    montoBs: '',
  };
}

export function PagosPanel({ puedeEliminarTodo }: PagosPanelProps) {
  const [pagos, setPagos] = useState<PagoProveedor[]>([]);
  const [form, setForm] = useState(emptyForm);
  const [comprobante, setComprobante] = useState<ComprobanteActual | null>(null);
  const [filtroDesde, setFiltroDesde] = useState('');
  const [filtroHasta, setFiltroHasta] = useState('');
  const [filtroEmpresa, setFiltroEmpresa] = useState('');
  const [filtroBanco, setFiltroBanco] = useState('');
  const [cargando, setCargando] = useState(true);
  const [error, setError] = useState('');
  const [mensaje, setMensaje] = useState('');
  const [pagoSeleccionado, setPagoSeleccionado] = useState<PagoProveedor | null>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    let active = true;
    listarPagosApi()
      .then((data) => {
        if (active) setPagos(Array.isArray(data) ? data : []);
      })
      .catch((err: unknown) => {
        if (active) setError(err instanceof Error ? err.message : 'Error al cargar pagos');
      })
      .finally(() => {
        if (active) setCargando(false);
      });
    return () => {
      active = false;
    };
  }, []);

  const empresas = useMemo(() => {
    return Array.from(new Set(pagos.map((pago) => pago.empresa)))
      .sort((a, b) => a.localeCompare(b));
  }, [pagos]);

  const pagosFiltrados = useMemo(() => {
    const bancoFiltroNorm = normalizarBanco(filtroBanco);
    return pagos
      .filter((pago) => {
        const fechaPago = String(pago.fecha ?? '').slice(0, 10);
        const bancoPago = normalizarBanco(pago.banco);
        const coincideDesde = !filtroDesde || fechaPago >= filtroDesde;
        const coincideHasta = !filtroHasta || fechaPago <= filtroHasta;
        const coincideEmpresa = !filtroEmpresa || pago.empresa === filtroEmpresa;
        const coincideBanco = !bancoFiltroNorm || bancoPago === bancoFiltroNorm;
        return coincideDesde && coincideHasta && coincideEmpresa && coincideBanco;
      })
      .sort((a, b) => String(b.fecha ?? '').localeCompare(String(a.fecha ?? '')));
  }, [pagos, filtroDesde, filtroHasta, filtroEmpresa, filtroBanco]);

  const totales = useMemo(() => {
    return pagosFiltrados.reduce(
      (acc, pago) => {
        const monto = parseMontoBs(pago.montoBs);
        const banco = normalizarBanco(pago.banco);
        acc.total += monto;
        if (banco === 'MERCANTIL') acc.mercantil += monto;
        if (banco === 'BDV') acc.bdv += monto;
        return acc;
      },
      { total: 0, mercantil: 0, bdv: 0 }
    );
  }, [pagosFiltrados]);

  function actualizarCampo(campo: keyof typeof form, value: string) {
    setForm((prev) => ({ ...prev, [campo]: value }));
  }

  function limpiarComprobante() {
    setComprobante(null);
    if (fileInputRef.current) fileInputRef.current.value = '';
  }

  function limpiarFormulario() {
    setForm(emptyForm());
    limpiarComprobante();
  }

  function manejarArchivo(e: ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) {
      limpiarComprobante();
      return;
    }
    const tiposPermitidos = ['image/jpeg', 'image/png', 'image/webp', 'application/pdf'];
    if (!tiposPermitidos.includes(file.type)) {
      setError('Formato no permitido. Solo se aceptan JPG, PNG, WEBP o PDF.');
      limpiarComprobante();
      return;
    }
    if (file.size > MAX_FILE_SIZE) {
      setError('El comprobante supera el máximo de 2 MB.');
      limpiarComprobante();
      return;
    }
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        setComprobante({
          dataUrl: reader.result,
          name: file.name,
          type: file.type,
          size: file.size,
        });
      }
    };
    reader.onerror = () => setError('No se pudo leer el comprobante seleccionado.');
    reader.readAsDataURL(file);
  }

  async function handleSubmit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setError('');
    setMensaje('');
    try {
      const montoBs = parseMontoBs(form.montoBs);
      const pago = await crearPagoApi({
        empresa: form.empresa.trim(),
        banco: form.banco,
        fecha: form.fecha,
        referencia: form.referencia.trim(),
        hora: form.banco === 'MERCANTIL' ? form.hora : undefined,
        cuentaOrigen: form.banco === 'MERCANTIL' ? form.cuentaOrigen : undefined,
        lote: form.banco === 'BDV' ? form.lote : undefined,
        proveedor: form.proveedor.trim(),
        factura: form.factura || undefined,
        concepto: form.concepto.trim(),
        montoBs,
        comprobanteDataUrl: comprobante?.dataUrl,
        comprobanteNombre: comprobante?.name,
        comprobanteTipo: comprobante?.type,
        comprobanteTamano: comprobante?.size,
      });
      const pagosActualizados = await listarPagosApi();
      setPagos(Array.isArray(pagosActualizados) ? pagosActualizados : []);
      const fechaPago = String(pago.fecha ?? '').slice(0, 10);
      setFiltroDesde((prev) => (prev && fechaPago < prev ? fechaPago : prev));
      setFiltroHasta((prev) => (prev && fechaPago > prev ? fechaPago : prev));
      limpiarFormulario();
      setMensaje('Pago guardado correctamente.');
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Error al guardar pago');
    }
  }

  async function handleEliminar(pago: PagoProveedor) {
    if (!window.confirm(`¿Eliminar el pago con referencia ${pago.referencia}?`)) return;
    try {
      setError('');
      await eliminarPagoApi(pago.id);
      setPagos((prev) => prev.filter((item) => item.id !== pago.id));
      setMensaje('Pago eliminado.');
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Error al eliminar pago');
    }
  }

  async function handleEliminarTodos() {
    if (!window.confirm('¿Eliminar permanentemente todos los pagos registrados?')) return;
    try {
      setError('');
      await eliminarTodosPagosApi();
      setPagos([]);
      setMensaje('Todos los pagos fueron eliminados.');
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Error al eliminar pagos');
    }
  }

  function exportarCsv() {
    if (pagosFiltrados.length === 0) {
      setError('No hay registros filtrados para exportar.');
      return;
    }
    const encabezados = [
      'Fecha', 'Empresa', 'Banco', 'Referencia', 'Lote', 'Hora', 'Cuenta Origen',
      'Proveedor', 'Factura', 'Concepto', 'Monto (Bs.)',
    ];
    const escapar = (value: unknown) => `"${String(value ?? '').replace(/"/g, '""')}"`;
    const filas = pagosFiltrados.map((pago) => [
      String(pago.fecha ?? '').slice(0, 10),
      pago.empresa,
      normalizarBanco(pago.banco),
      pago.referencia,
      pago.lote,
      pago.hora,
      pago.cuentaOrigen,
      pago.proveedor,
      pago.factura,
      pago.concepto,
      parseMontoBs(pago.montoBs).toFixed(2).replace('.', ','),
    ].map(escapar).join(';'));
    const blob = new Blob(['\uFEFF' + [encabezados.join(';'), ...filas].join('\n')], {
      type: 'text/csv;charset=utf-8;',
    });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `corte_pagos_${filtroDesde || 'inicio'}_${filtroHasta || 'fin'}.csv`;
    link.click();
    URL.revokeObjectURL(url);
    setMensaje('Archivo CSV exportado correctamente.');
  }

  async function exportarPdf() {
    if (pagosFiltrados.length === 0) {
      setError('No hay registros filtrados para generar el PDF.');
      return;
    }
    try {
      const [{ jsPDF }, { default: autoTable }] = await Promise.all([
        import('jspdf'),
        import('jspdf-autotable'),
      ]);
      const doc = new jsPDF({ orientation: 'landscape', unit: 'mm', format: 'a4' });
      doc.setFillColor(15, 23, 42);
      doc.rect(0, 0, 297, 24, 'F');
      doc.setTextColor(255, 255, 255);
      doc.setFontSize(15);
      doc.setFont('helvetica', 'bold');
      doc.text('Reporte de Corte Mensual de Pagos a Proveedores', 14, 11);
      doc.setFontSize(9);
      doc.setFont('helvetica', 'normal');
      doc.text(`Generado el: ${new Date().toLocaleString('es-VE')}`, 14, 18);
      doc.setTextColor(51, 65, 85);
      doc.text(
        `Periodo: ${filtroDesde || 'Inicio'} - ${filtroHasta || 'Fin'} | Empresa: ${filtroEmpresa || 'Todas'} | Banco: ${filtroBanco || 'Todos'}`,
        14,
        32
      );
      autoTable(doc, {
        startY: 38,
        head: [['Fecha', 'Empresa', 'Banco', 'Referencia / Lote', 'Proveedor', 'Concepto', 'Monto (Bs.)']],
        body: pagosFiltrados.map((pago) => [
          String(pago.fecha ?? '').slice(0, 10),
          pago.empresa,
          normalizarBanco(pago.banco),
          pago.lote ? `${pago.referencia}\nLote: ${pago.lote}` : pago.referencia,
          pago.proveedor,
          pago.factura ? `[Fact: ${pago.factura}] ${pago.concepto}` : pago.concepto,
          `Bs. ${formatBs(pago.montoBs)}`,
        ]),
        foot: [['', '', '', '', '', 'TOTAL DEL CORTE:', `Bs. ${formatBs(totales.total)}`]],
        theme: 'grid',
        headStyles: { fillColor: [30, 41, 59], textColor: 255, fontSize: 8.5 },
        bodyStyles: { fontSize: 8, textColor: [30, 41, 59] },
        footStyles: { fillColor: [241, 245, 249], textColor: [15, 23, 42], fontStyle: 'bold' },
        margin: { left: 14, right: 14 },
      });
      doc.save(`corte_pagos_${filtroDesde || 'inicio'}_${filtroHasta || 'fin'}.pdf`);
      setMensaje('Reporte PDF descargado correctamente.');
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Error al generar el PDF');
    }
  }

  return (
    <div className="space-y-6">
      {error && (
        <div role="alert" className="bg-rose-50 border border-rose-300 text-rose-700 p-3 rounded-xl text-xs font-bold">
          {error}
        </div>
      )}
      {mensaje && (
        <div role="status" className="bg-emerald-50 border border-emerald-300 text-emerald-800 p-3 rounded-xl text-xs font-bold">
          {mensaje}
        </div>
      )}

      <section className="bg-white rounded-2xl shadow-sm border border-slate-200 overflow-hidden">
        <div className="bg-slate-50 border-b border-slate-200 px-5 py-4 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
          <div>
            <h2 className="text-lg font-extrabold text-slate-900">Registrar Nuevo Pago</h2>
            <p className="text-xs text-slate-500 mt-1">El formulario adapta sus campos según el banco elegido.</p>
          </div>
          {puedeEliminarTodo && (
            <button
              type="button"
              onClick={() => void handleEliminarTodos()}
              disabled={pagos.length === 0}
              className="px-3.5 py-2 rounded-xl border border-rose-200 bg-rose-50 text-rose-700 text-xs font-bold hover:bg-rose-100 disabled:opacity-50"
            >
              Limpiar todos los datos
            </button>
          )}
        </div>

        <form onSubmit={handleSubmit} className="p-5 space-y-5">
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
            <div className="lg:col-span-2">
              <label htmlFor="pagos-empresa" className="block text-xs font-bold text-slate-700 mb-1">Empresa pagadora *</label>
              <input
                id="pagos-empresa"
                list="pagos-empresas"
                value={form.empresa}
                onChange={(e) => actualizarCampo('empresa', e.target.value)}
                placeholder="Selecciona o escribe el nombre..."
                className="w-full rounded-xl border border-slate-300 px-3 py-2.5 text-sm"
                required
              />
              <datalist id="pagos-empresas">
                {empresas.map((empresa) => <option key={empresa} value={empresa} />)}
              </datalist>
            </div>
            <div>
              <label htmlFor="pagos-banco" className="block text-xs font-bold text-slate-700 mb-1">Banco *</label>
              <select
                id="pagos-banco"
                value={form.banco}
                onChange={(e) => actualizarCampo('banco', e.target.value)}
                className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2.5 text-sm"
              >
                <option value="MERCANTIL">Mercantil</option>
                <option value="BDV">BDV (Banco de Venezuela)</option>
              </select>
            </div>
            <div>
              <label htmlFor="pagos-fecha" className="block text-xs font-bold text-slate-700 mb-1">Fecha de pago *</label>
              <input id="pagos-fecha" type="date" value={form.fecha} onChange={(e) => actualizarCampo('fecha', e.target.value)} className="w-full rounded-xl border border-slate-300 px-3 py-2.5 text-sm" required />
            </div>
            <div>
              <label htmlFor="pagos-referencia" className="block text-xs font-bold text-slate-700 mb-1">N° de Referencia *</label>
              <input id="pagos-referencia" value={form.referencia} onChange={(e) => actualizarCampo('referencia', e.target.value)} placeholder="Ej: 0047900078857" className="w-full rounded-xl border border-slate-300 px-3 py-2.5 text-sm" required />
            </div>
            <div>
              <label htmlFor="pagos-monto" className="block text-xs font-bold text-slate-700 mb-1">Monto (Bs.) *</label>
              <input id="pagos-monto" type="number" step="0.01" min="0.01" value={form.montoBs} onChange={(e) => actualizarCampo('montoBs', e.target.value)} placeholder="0.00" className="w-full rounded-xl border border-slate-300 px-3 py-2.5 text-sm" required />
            </div>

            {form.banco === 'MERCANTIL' ? (
              <div className="lg:col-span-3 grid grid-cols-1 md:grid-cols-2 gap-4 bg-blue-50 border border-blue-100 rounded-xl p-4">
                <div>
                  <label htmlFor="pagos-hora" className="block text-xs font-bold text-blue-900 mb-1">Hora de pago (Mercantil)</label>
                  <input id="pagos-hora" type="time" value={form.hora} onChange={(e) => actualizarCampo('hora', e.target.value)} className="w-full rounded-xl border border-blue-200 bg-white px-3 py-2 text-sm" />
                </div>
                <div>
                  <label htmlFor="pagos-cuenta" className="block text-xs font-bold text-blue-900 mb-1">Cuenta Origen (Mercantil)</label>
                  <input id="pagos-cuenta" value={form.cuentaOrigen} onChange={(e) => actualizarCampo('cuentaOrigen', e.target.value)} placeholder="Ej: ****6978" className="w-full rounded-xl border border-blue-200 bg-white px-3 py-2 text-sm" />
                </div>
              </div>
            ) : (
              <div className="lg:col-span-3 bg-amber-50 border border-amber-200 rounded-xl p-4">
                <label htmlFor="pagos-lote" className="block text-xs font-bold text-amber-900 mb-1">N° de Lote (Exclusivo BDV)</label>
                <input id="pagos-lote" value={form.lote} onChange={(e) => actualizarCampo('lote', e.target.value)} placeholder="Ej: 54604527" className="w-full rounded-xl border border-amber-300 bg-white px-3 py-2 text-sm" />
              </div>
            )}

            <div className="lg:col-span-2">
              <label htmlFor="pagos-proveedor" className="block text-xs font-bold text-slate-700 mb-1">Proveedor / Beneficiario *</label>
              <input id="pagos-proveedor" value={form.proveedor} onChange={(e) => actualizarCampo('proveedor', e.target.value)} placeholder="Nombre del proveedor..." className="w-full rounded-xl border border-slate-300 px-3 py-2.5 text-sm" required />
            </div>
            <div>
              <label htmlFor="pagos-factura" className="block text-xs font-bold text-slate-700 mb-1">N° de Factura (opcional)</label>
              <input id="pagos-factura" value={form.factura} onChange={(e) => actualizarCampo('factura', e.target.value)} placeholder="Ej: 000017" className="w-full rounded-xl border border-slate-300 px-3 py-2.5 text-sm" />
            </div>
            <div className="lg:col-span-3">
              <label htmlFor="pagos-concepto" className="block text-xs font-bold text-slate-700 mb-1">Concepto *</label>
              <textarea id="pagos-concepto" rows={2} value={form.concepto} onChange={(e) => actualizarCampo('concepto', e.target.value)} placeholder="Describe el motivo o factura cancelada..." className="w-full rounded-xl border border-slate-300 px-3 py-2.5 text-sm" required />
            </div>
            <div className="lg:col-span-3">
              <label htmlFor="pagos-comprobante" className="block text-xs font-bold text-slate-700 mb-1">Comprobante (JPG, PNG, WEBP o PDF — máx. 2 MB)</label>
              <label htmlFor="pagos-comprobante" className="flex items-center justify-center gap-2 border-2 border-dashed border-slate-300 hover:border-blue-500 rounded-xl px-4 py-4 cursor-pointer">
                <span className="text-sm text-slate-600">{comprobante?.name || 'Haz clic para seleccionar una imagen o PDF'}</span>
                <input ref={fileInputRef} id="pagos-comprobante" type="file" accept="image/jpeg,image/png,image/webp,application/pdf" onChange={manejarArchivo} className="hidden" />
              </label>
              {comprobante && (
                <div className="mt-3 p-3 bg-slate-50 border border-slate-200 rounded-xl flex items-center gap-3">
                  <div className="w-14 h-14 rounded-lg overflow-hidden bg-white border border-slate-200 flex items-center justify-center shrink-0">
                    {comprobante.type === 'application/pdf'
                      ? <span className="text-xs font-bold text-rose-600">PDF</span>
                      : <img src={comprobante.dataUrl} alt="Vista previa" className="w-full h-full object-cover" />}
                  </div>
                  <div className="min-w-0 flex-1">
                    <p className="text-sm font-medium text-slate-800 truncate">{comprobante.name}</p>
                    <p className="text-xs text-slate-500">{formatFileSize(comprobante.size)}</p>
                  </div>
                  <button type="button" onClick={limpiarComprobante} className="px-3 py-2 rounded-lg border border-rose-200 text-rose-700 text-xs font-bold">Quitar</button>
                </div>
              )}
            </div>
          </div>
          <div className="flex flex-col sm:flex-row sm:justify-end gap-3">
            <button type="button" onClick={limpiarFormulario} className="px-5 py-2.5 rounded-xl border border-slate-300 text-slate-700 text-sm font-bold">Limpiar formulario</button>
            <button type="submit" className="px-6 py-2.5 rounded-xl bg-blue-700 hover:bg-blue-800 text-white text-sm font-bold">
              Guardar Pago
            </button>
          </div>
        </form>
      </section>

      <section className="space-y-5">
        <div className="flex flex-col md:flex-row md:items-end md:justify-between gap-3">
          <div>
            <h2 className="text-xl font-extrabold text-slate-900">Corte Mensual y Auditoría</h2>
            <p className="text-sm text-slate-500">Filtra movimientos por rango de fechas, empresa o banco.</p>
          </div>
          <div className="flex flex-wrap gap-2">
            <button type="button" onClick={() => void exportarPdf()} className="px-4 py-2.5 rounded-xl bg-rose-600 hover:bg-rose-700 text-white text-sm font-bold">Descargar PDF</button>
            <button type="button" onClick={exportarCsv} className="px-4 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-sm font-bold">Exportar a CSV</button>
          </div>
        </div>

        <div className="bg-white rounded-2xl shadow-sm border border-slate-200 p-4 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          <div>
            <label htmlFor="pagos-filtro-desde" className="block text-[10px] font-bold uppercase text-slate-600 mb-1">Desde</label>
            <input id="pagos-filtro-desde" type="date" value={filtroDesde} onChange={(e) => setFiltroDesde(e.target.value)} className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm" />
          </div>
          <div>
            <label htmlFor="pagos-filtro-hasta" className="block text-[10px] font-bold uppercase text-slate-600 mb-1">Hasta</label>
            <input id="pagos-filtro-hasta" type="date" value={filtroHasta} min={filtroDesde || undefined} onChange={(e) => setFiltroHasta(e.target.value)} className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm" />
          </div>
          <div>
            <label htmlFor="pagos-filtro-empresa" className="block text-[10px] font-bold uppercase text-slate-600 mb-1">Empresa</label>
            <select id="pagos-filtro-empresa" value={filtroEmpresa} onChange={(e) => setFiltroEmpresa(e.target.value)} className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm">
              <option value="">Todas las empresas</option>
              {empresas.map((empresa) => <option key={empresa} value={empresa}>{empresa}</option>)}
            </select>
          </div>
          <div>
            <label htmlFor="pagos-filtro-banco" className="block text-[10px] font-bold uppercase text-slate-600 mb-1">Banco</label>
            <select id="pagos-filtro-banco" value={filtroBanco} onChange={(e) => setFiltroBanco(e.target.value)} className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm">
              <option value="">Todos los bancos</option>
              <option value="MERCANTIL">Mercantil</option>
              <option value="BDV">BDV</option>
            </select>
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          <div className="bg-slate-900 text-white rounded-2xl p-5">
            <p className="text-xs font-bold uppercase text-slate-300">Total Pagado (Bs.)</p>
            <p className="text-2xl font-black mt-2">Bs. {formatBs(totales.total)}</p>
          </div>
          <div className="bg-white border border-slate-200 rounded-2xl p-5">
            <p className="text-xs font-bold uppercase text-slate-500">Cantidad de Pagos</p>
            <p className="text-2xl font-black text-slate-900 mt-2">{pagosFiltrados.length}</p>
          </div>
          <div className="bg-white border border-blue-200 rounded-2xl p-5">
            <p className="text-xs font-bold uppercase text-blue-700">Total Mercantil (Bs.)</p>
            <p className="text-2xl font-black text-blue-900 mt-2">Bs. {formatBs(totales.mercantil)}</p>
          </div>
          <div className="bg-white border border-amber-200 rounded-2xl p-5">
            <p className="text-xs font-bold uppercase text-amber-700">Total BDV (Bs.)</p>
            <p className="text-2xl font-black text-amber-900 mt-2">Bs. {formatBs(totales.bdv)}</p>
          </div>
        </div>

        <div className="bg-white rounded-2xl shadow-sm border border-slate-200 overflow-hidden">
          <div className="overflow-x-auto">
            <table className="min-w-full divide-y divide-slate-200">
              <thead className="bg-slate-50">
                <tr>
                  {[
                    'Fecha',
                    'Empresa',
                    'Banco',
                    'Referencia / Lote',
                    'Proveedor',
                    'Concepto',
                    'Comprobante',
                    'Monto (Bs.)',
                    'Acción',
                  ].map((heading) => (
                    <th
                      key={heading}
                      className="px-4 py-3 text-left text-[10px] font-extrabold text-slate-600 uppercase tracking-wider"
                    >
                      {heading}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 text-sm">
                {pagosFiltrados.map((pago) => {
                  const bancoNorm = normalizarBanco(pago.banco);
                  return (
                    <tr key={pago.id} className="hover:bg-slate-50">
                      <td className="px-4 py-3.5 whitespace-nowrap">{String(pago.fecha ?? '').slice(0, 10)}</td>
                      <td className="px-4 py-3.5 min-w-[180px]">{pago.empresa}</td>
                      <td className="px-4 py-3.5">
                        <span
                          className={`inline-flex px-2.5 py-1 rounded-full text-xs font-bold ${
                            bancoNorm === 'MERCANTIL'
                              ? 'bg-blue-100 text-blue-800'
                              : 'bg-amber-100 text-amber-800'
                          }`}
                        >
                          {bancoNorm === 'MERCANTIL' ? 'Mercantil' : 'BDV'}
                        </span>
                      </td>
                      <td className="px-4 py-3.5 whitespace-nowrap">
                        <span className="font-mono text-xs">{pago.referencia}</span>
                        {pago.lote && <span className="block text-xs text-slate-500">Lote: {pago.lote}</span>}
                        {(pago.hora || pago.cuentaOrigen) && (
                          <span className="block text-xs text-slate-500">
                            {pago.hora} {pago.cuentaOrigen}
                          </span>
                        )}
                      </td>
                      <td className="px-4 py-3.5 min-w-[150px]">{pago.proveedor}</td>
                      <td className="px-4 py-3.5 min-w-[180px]">
                        {pago.factura && (
                          <span className="mr-1 px-1.5 py-0.5 bg-slate-100 rounded text-xs">
                            Fact: {pago.factura}
                          </span>
                        )}
                        {pago.concepto}
                      </td>
                      <td className="px-4 py-3.5 text-center">
                        {pago.comprobanteDataUrl ? (
                          <button
                            type="button"
                            onClick={() => setPagoSeleccionado(pago)}
                            className="px-2.5 py-1.5 rounded-lg bg-blue-50 text-blue-700 text-xs font-bold"
                          >
                            {pago.comprobanteTipo === 'application/pdf' ? 'PDF' : 'Foto'}
                          </button>
                        ) : (
                          <span className="text-slate-400">—</span>
                        )}
                      </td>
                      <td className="px-4 py-3.5 text-right font-bold whitespace-nowrap">
                        {formatBs(pago.montoBs)}
                      </td>
                      <td className="px-4 py-3.5 text-center">
                        <button
                          type="button"
                          onClick={() => void handleEliminar(pago)}
                          className="px-2.5 py-1.5 rounded-lg text-rose-700 hover:bg-rose-50 text-xs font-bold"
                        >
                          Eliminar
                        </button>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
          {pagosFiltrados.length === 0 && (
            <div className="py-14 px-4 text-center">
              <p className="text-slate-800 font-bold">
                {cargando
                  ? 'Cargando pagos...'
                  : pagos.length === 0
                    ? 'Aún no hay pagos registrados'
                    : 'Sin resultados para este filtro'}
              </p>
              {!cargando && (
                <p className="text-slate-500 text-sm mt-1">
                  {pagos.length === 0
                    ? 'Usa el formulario superior para registrar tu primer pago.'
                    : 'Prueba cambiando los filtros.'}
                </p>
              )}
            </div>
          )}
        </div>
      </section>

      {pagoSeleccionado?.comprobanteDataUrl && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/75 p-4"
          onClick={() => setPagoSeleccionado(null)}
        >
          <div
            className="bg-white rounded-2xl shadow-2xl max-w-3xl w-full overflow-hidden"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="px-5 py-3.5 border-b border-slate-200 flex items-center justify-between gap-3">
              <div>
                <p className="text-sm font-bold text-slate-900">
                  {pagoSeleccionado.comprobanteNombre || 'Comprobante de pago'}
                </p>
                <p className="text-xs text-slate-500">
                  {pagoSeleccionado.empresa} · {pagoSeleccionado.referencia}
                </p>
              </div>
              <div className="flex gap-2">
                <a
                  href={pagoSeleccionado.comprobanteDataUrl}
                  download={pagoSeleccionado.comprobanteNombre || 'comprobante'}
                  className="px-3 py-1.5 rounded-lg bg-blue-600 text-white text-xs font-bold"
                >
                  Descargar
                </a>
                <button
                  type="button"
                  onClick={() => setPagoSeleccionado(null)}
                  className="px-3 py-1.5 rounded-lg border border-slate-300 text-xs font-bold"
                >
                  Cerrar
                </button>
              </div>
            </div>
            <div className="p-4 bg-slate-100 min-h-[300px] flex items-center justify-center">
              {pagoSeleccionado.comprobanteTipo === 'application/pdf' ? (
                <iframe
                  title="Comprobante PDF"
                  src={pagoSeleccionado.comprobanteDataUrl}
                  className="w-full h-[65vh] bg-white"
                />
              ) : (
                <img
                  src={pagoSeleccionado.comprobanteDataUrl}
                  alt="Comprobante de pago"
                  className="max-h-[65vh] max-w-full rounded-lg"
                />
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
