import { useCallback, useEffect, useState, type FormEvent } from 'react';
import { loginApi, meApi, logoutApi, type UsuarioSesion } from './auth/authService';
import {
  listarLotesApi,
  crearLoteApi,
  agregarGastoLoteApi,
  eliminarGastoLoteApi,
  eliminarLoteApi,
  type LoteCarga,
} from './services/lotesService';
import {
  listarPedidosApi,
  crearPedidoApi,
  anularPedidoApi,
  type Pedido,
} from './services/pedidosService';
import { registrarAbonoApi } from './services/cobranzaService';
import { obtenerArqueoApi, type ArqueoResponse } from './services/arqueoService';
import { PagosPanel } from './components/PagosPanel';

function formatUsd(value: number | string | null | undefined): string {
  const num = Number(value ?? 0);
  if (!Number.isFinite(num)) return '0.00$';
  return `${num.toFixed(2)}$`;
}

function formatNumber(value: number | string | null | undefined): string {
  const num = Number(value ?? 0);
  return Number.isFinite(num) ? num.toFixed(2) : '0.00';
}

function formatCuenta(cuenta: Pedido['cuenta']): string {
  return cuenta === 'BCV' ? 'DOLAR' : 'DIVISA';
}

function getTodayIso(): string {
  const now = new Date();
  const year = now.getFullYear();
  const month = String(now.getMonth() + 1).padStart(2, '0');
  const day = String(now.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

function toIsoDate(date: Date): string {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

export function App() {
  const [usuario, setUsuario] = useState<UsuarioSesion | null>(null);
  const [cargandoSesion, setCargandoSesion] = useState(true);
  const [cargandoDatos, setCargandoDatos] = useState(false);

  const [username, setUsername] = useState('NORELYS');
  const [password, setPassword] = useState('');
  const [errorLogin, setErrorLogin] = useState('');

  const [tab, setTab] = useState<'operacion' | 'arqueo' | 'cargas' | 'pagos'>('operacion');
  const [lotes, setLotes] = useState<LoteCarga[]>([]);
  const [pedidos, setPedidos] = useState<Pedido[]>([]);
  const [arqueo, setArqueo] = useState<ArqueoResponse | null>(null);
  const [errorApi, setErrorApi] = useState('');
  const [mensajeOk, setMensajeOk] = useState('');
  const [arqueoDesde, setArqueoDesde] = useState('2026-01-01');
  const [arqueoHasta, setArqueoHasta] = useState(getTodayIso());
  const [arqueoBusqueda, setArqueoBusqueda] = useState('');
  const [arqueoBusquedaAplicada, setArqueoBusquedaAplicada] = useState('');
  const [incluirCancelados, setIncluirCancelados] = useState(true);
  const [cargandoArqueo, setCargandoArqueo] = useState(false);
  const [filtroPedidos, setFiltroPedidos] = useState('');
  const [estadoPedidos, setEstadoPedidos] = useState<'TODOS' | 'PENDIENTE' | 'CANCELADO'>('TODOS');
  const [anulandoPedidoId, setAnulandoPedidoId] = useState('');

  // Estado: Nuevo Pedido
  const [pedidoFecha, setPedidoFecha] = useState(getTodayIso());
  const [pedidoCliente, setPedidoCliente] = useState('');
  const [pedidoLoteId, setPedidoLoteId] = useState('');
  const [pedidoRubro, setPedidoRubro] = useState<Pedido['rubro']>('CARNE');
  const [pedidoCuenta, setPedidoCuenta] = useState<Pedido['cuenta']>('DIVISA');
  const [pedidoProducto, setPedidoProducto] = useState('');
  const [pedidoOtrosCortes, setPedidoOtrosCortes] = useState('');
  const [pedidoCantidad, setPedidoCantidad] = useState('');
  const [pedidoUnidad, setPedidoUnidad] = useState<Pedido['unidad']>('kg');
  const [pedidoPrecioUsd, setPedidoPrecioUsd] = useState('');
  const [guardandoPedido, setGuardandoPedido] = useState(false);

  // Estado: Registrar Abono / Cobranza
  const [abonoCliente, setAbonoCliente] = useState('');
  const [abonoPedidoId, setAbonoPedidoId] = useState('');
  const [abonoMoneda, setAbonoMoneda] = useState<'USD' | 'BS'>('USD');
  const [abonoMonto, setAbonoMonto] = useState('');
  const [abonoTasa, setAbonoTasa] = useState('1');
  const [abonoReferencia, setAbonoReferencia] = useState('');
  const [guardandoAbono, setGuardandoAbono] = useState(false);

  // Estado: Nuevo Lote / Carga
  const [loteFecha, setLoteFecha] = useState(getTodayIso());
  const [loteCodigo, setLoteCodigo] = useState('');
  const [loteRubro, setLoteRubro] = useState<LoteCarga['rubro']>('CARNE');
  const [loteKgVivo, setLoteKgVivo] = useState('');
  const [loteKgCanal, setLoteKgCanal] = useState('');
  const [loteCostoCompra, setLoteCostoCompra] = useState('');
  const [loteGastoInicial, setLoteGastoInicial] = useState('0');
  const [guardandoLote, setGuardandoLote] = useState(false);
  const [filtroLotes, setFiltroLotes] = useState('');
  const [gastoLoteId, setGastoLoteId] = useState('');
  const [gastoFecha, setGastoFecha] = useState(getTodayIso());
  const [gastoConcepto, setGastoConcepto] = useState('');
  const [gastoMonto, setGastoMonto] = useState('');
  const [guardandoGasto, setGuardandoGasto] = useState(false);
  const [movimientoLoteId, setMovimientoLoteId] = useState('TODOS');
  const [movimientoTipo, setMovimientoTipo] = useState<'TODOS' | 'COMPRA' | 'GASTO' | 'VENTA' | 'COBRO'>('TODOS');

  const cargarDatosSistema = useCallback(async () => {
    try {
      setCargandoDatos(true);
      setErrorApi('');
      const hoy = getTodayIso();
      const [lotesData, pedidosData, arqueoData] = await Promise.all([
        listarLotesApi(),
        listarPedidosApi(),
        obtenerArqueoApi({ desde: '2026-01-01', hasta: hoy, incluirCancelados: true }),
      ]);
      const lotesList = Array.isArray(lotesData) ? lotesData : [];
      const pedidosList = Array.isArray(pedidosData) ? pedidosData : [];
      setLotes(lotesList);
      setPedidos(pedidosList);
      setArqueo(arqueoData ?? null);
      if (lotesList.length > 0) {
        setPedidoLoteId((prev) => prev || String(lotesList[0].id));
        setGastoLoteId((prev) => prev || String(lotesList[0].id));
      }
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Error al cargar datos de la API';
      setErrorApi(message);
    } finally {
      setCargandoDatos(false);
    }
  }, []);

  const cargarArqueo = useCallback(async (
    query = arqueoBusquedaAplicada,
    desde = arqueoDesde,
    hasta = arqueoHasta,
    incluir = incluirCancelados
  ) => {
    try {
      setCargandoArqueo(true);
      setErrorApi('');
      const data = await obtenerArqueoApi({
        desde,
        hasta,
        incluirCancelados: incluir,
        q: query,
      });
      setArqueo(data);
    } catch (err) {
      setErrorApi(err instanceof Error ? err.message : 'Error al generar arqueo');
    } finally {
      setCargandoArqueo(false);
    }
  }, [arqueoDesde, arqueoHasta, incluirCancelados, arqueoBusquedaAplicada]);

  useEffect(() => {
    let active = true;

    meApi()
      .then(async (user) => {
        if (!active) return;
        setUsuario(user);
        await cargarDatosSistema();
      })
      .catch(() => {
        if (!active) return;
        logoutApi();
        setUsuario(null);
      })
      .finally(() => {
        if (active) setCargandoSesion(false);
      });

    return () => {
      active = false;
    };
  }, [cargarDatosSistema]);

  async function handleLogin(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    try {
      setErrorLogin('');
      setCargandoSesion(true);
      const user = await loginApi(username.trim().toUpperCase(), password);
      setUsuario(user);
      setPassword('');
      await cargarDatosSistema();
    } catch (err) {
      setErrorLogin(err instanceof Error ? err.message : 'Credenciales inválidas');
    } finally {
      setCargandoSesion(false);
    }
  }

  function handleLogout() {
    logoutApi();
    setUsuario(null);
    setLotes([]);
    setPedidos([]);
    setArqueo(null);
    setErrorApi('');
    setMensajeOk('');
  }

  function handleCambiarTab(nextTab: 'operacion' | 'arqueo' | 'cargas' | 'pagos') {
    setTab(nextTab);
    if (nextTab === 'arqueo') {
      void cargarArqueo();
    }
  }

  function seleccionarPedidoParaAbono(pedido: Pedido) {
    setAbonoPedidoId(String(pedido.id));
    setAbonoCliente(pedido.cliente);
    setTab('operacion');
    setMensajeOk(`Pedido seleccionado para abono: ${pedido.cliente}.`);
    window.requestAnimationFrame(() => {
      document.getElementById('abono-pedido')?.scrollIntoView({
        behavior: 'smooth',
        block: 'center',
      });
      document.getElementById('abono-pedido')?.focus({ preventScroll: true });
    });
  }

  async function handleAnularPedido(pedido: Pedido) {
    if (!window.confirm(`¿Anular el pedido de ${pedido.cliente}?`)) return;

    try {
      setAnulandoPedidoId(pedido.id);
      setErrorApi('');
      setMensajeOk('');
      await anularPedidoApi(pedido.id);
      setMensajeOk('Pedido anulado y stock restaurado cuando corresponde.');
      await cargarDatosSistema();
    } catch (err) {
      setErrorApi(err instanceof Error ? err.message : 'Error al anular pedido');
    } finally {
      setAnulandoPedidoId('');
    }
  }

  function aplicarRangoArqueo(tipo: 'hoy' | 'semana' | 'mes' | 'anio') {
      const hoy = new Date();
      let desde = toIsoDate(hoy);
      if (tipo === 'semana') {
        const inicio = new Date(hoy);
        const dia = inicio.getDay() || 7;
        inicio.setDate(inicio.getDate() - dia + 1);
        desde = toIsoDate(inicio);
      } else if (tipo === 'mes') {
        desde = toIsoDate(new Date(hoy.getFullYear(), hoy.getMonth(), 1));
      } else if (tipo === 'anio') {
        desde = toIsoDate(new Date(hoy.getFullYear(), 0, 1));
      }
      const hasta = toIsoDate(hoy);
      setArqueoDesde(desde);
      setArqueoHasta(hasta);
      void cargarArqueo(arqueoBusquedaAplicada, desde, hasta, incluirCancelados);
    }

  function handleBuscarArqueo() {
      const query = arqueoBusqueda.trim();
      setArqueoBusquedaAplicada(query);
      const watchdogId = window.setTimeout(() => setCargandoArqueo(false), 8_000);
      void cargarArqueo(query).finally(() => window.clearTimeout(watchdogId));
    }

  function handleExportarArqueoWord() {
    const pedidosReporte = arqueo?.pedidos ?? [];
    const escaparHtml = (valor: unknown) =>
      String(valor ?? '')
        .replace(/&/g, '&amp;')
        .replace(/</g, '&lt;')
        .replace(/>/g, '&gt;')
        .replace(/"/g, '&quot;')
        .replace(/'/g, '&#039;');

    const filas = pedidosReporte.map((pedido) => `
      <tr>
        <td style="white-space: nowrap">${escaparHtml(pedido.fecha.slice(0, 10))}</td>
        <td>${escaparHtml(pedido.cliente)}</td>
        <td>${escaparHtml(pedido.rubro)}</td>
        <td>${escaparHtml(pedido.lote?.codigo ?? '')}</td>
        <td>${escaparHtml(formatCuenta(pedido.cuenta))}</td>
        <td>${Number(pedido.totalUsd).toFixed(2)}</td>
        <td>${Number(pedido.abonadoUsd).toFixed(2)}</td>
        <td>${Math.max(0, Number(pedido.totalUsd) - Number(pedido.abonadoUsd)).toFixed(2)}</td>
        <td>${escaparHtml(pedido.estado)}</td>
      </tr>
    `).join('');

    const contenido = `
      <!DOCTYPE html>
      <html xmlns:o="urn:schemas-microsoft-com:office:office"
            xmlns:w="urn:schemas-microsoft-com:office:word"
            xmlns="http://www.w3.org/TR/REC-html40">
        <head>
          <meta charset="utf-8">
          <title>Reporte de Arqueo</title>
          <style>
            body { font-family: Arial, sans-serif; color: #1e293b; }
            h1 { color: #1B365D; font-size: 20pt; }
            p { font-size: 10pt; }
            table { border-collapse: collapse; width: 100%; }
            th { background: #1B365D; color: white; font-weight: bold; }
            th, td { border: 1px solid #94a3b8; padding: 6px; font-size: 9pt; }
            th:first-child, td:first-child { white-space: nowrap; }
            td:nth-child(n+6) { text-align: right; }
          </style>
        </head>
        <body>
          <h1>Reporte de Arqueo</h1>
          <p><b>Periodo:</b> ${escaparHtml(arqueoDesde)} al ${escaparHtml(arqueoHasta)}</p>
          <p><b>Cliente:</b> ${escaparHtml(arqueoBusquedaAplicada || 'Todos')}</p>
          <p><b>Total facturado:</b> ${formatUsd(arqueo?.resumen.totalFacturadoUsd)}</p>
          <p><b>Total abonado:</b> ${formatUsd(arqueo?.resumen.totalAbonadoUsd)}</p>
          <p><b>Saldo pendiente DOLAR:</b> ${formatUsd(arqueo?.resumen.saldoPendienteBcvUsd)}</p>
          <p><b>Saldo pendiente DIVISA:</b> ${formatUsd(arqueo?.resumen.saldoPendienteDivisaUsd)}</p>
          <table>
            <thead>
              <tr>
                <th>Fecha</th><th>Cliente</th><th>Rubro</th><th>Lote</th><th>Cuenta</th>
                <th>Total USD</th><th>Abonado USD</th><th>Saldo USD</th><th>Estado</th>
              </tr>
            </thead>
            <tbody>${filas}</tbody>
          </table>
        </body>
      </html>
    `;

    const url = URL.createObjectURL(new Blob(['\ufeff', contenido], {
      type: 'application/msword;charset=utf-8',
    }));
    const enlace = document.createElement('a');
    enlace.href = url;
    enlace.download = `arqueo_${arqueoDesde}_${arqueoHasta}.doc`;
    enlace.click();
    URL.revokeObjectURL(url);
  }

  async function handleCrearPedido(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    try {
      setGuardandoPedido(true);
      setErrorApi('');
      setMensajeOk('');

      const cantidad = Number(pedidoCantidad);
      const precioUsd = Number(pedidoPrecioUsd);
      if (!Number.isFinite(cantidad) || cantidad <= 0) {
        throw new Error('Ingresa una cantidad válida mayor que 0.');
      }
      if (!Number.isFinite(precioUsd) || precioUsd <= 0) {
        throw new Error('Ingresa un precio válido mayor que 0.');
      }

      await crearPedidoApi({
        fecha: pedidoFecha,
        cliente: pedidoCliente.trim().toUpperCase(),
        loteId: pedidoLoteId || null,
        rubro: pedidoRubro,
        cuenta: pedidoCuenta,
        producto: pedidoProducto.trim() || null,
        otrosCortes: pedidoOtrosCortes.trim() || null,
        cantidad,
        unidad: pedidoUnidad,
        precioUsd,
      });

      setPedidoCliente('');
      setPedidoProducto('');
      setPedidoOtrosCortes('');
      setPedidoCantidad('');
      setPedidoPrecioUsd('');
      setMensajeOk('Pedido creado y sincronizado con PostgreSQL.');
      await cargarDatosSistema();
    } catch (err) {
      setErrorApi(err instanceof Error ? err.message : 'Error al crear pedido');
    } finally {
      setGuardandoPedido(false);
    }
  }

  async function handleRegistrarAbono(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    try {
      setGuardandoAbono(true);
      setErrorApi('');
      setMensajeOk('');

      const monto = Number(abonoMonto);
      const tasa = Number(abonoTasa);
      if (!Number.isFinite(monto) || monto <= 0) {
        throw new Error('Ingresa un monto de abono válido mayor que 0.');
      }
      if (!Number.isFinite(tasa) || tasa <= 0) {
        throw new Error('Ingresa una tasa DOLAR/aplicada válida mayor que 0.');
      }

      await registrarAbonoApi({
        fechaPago: getTodayIso(),
        cliente: abonoCliente.trim().toUpperCase(),
        pedidoId: abonoPedidoId.trim() || undefined,
        moneda: abonoMoneda,
        montoOriginal: monto,
        tasaAplicada: tasa,
        referencia: abonoReferencia.trim() || null,
      });

      setAbonoMonto('');
      setAbonoReferencia('');
      setMensajeOk('Abono registrado y arqueo actualizado.');
      await cargarDatosSistema();
    } catch (err) {
      setErrorApi(err instanceof Error ? err.message : 'Error al registrar abono');
    } finally {
      setGuardandoAbono(false);
    }
  }

  async function handleCrearLote(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    try {
      setGuardandoLote(true);
      setErrorApi('');
      setMensajeOk('');

      const kgVivo = Number(loteKgVivo);
      const kgCanal = Number(loteKgCanal);
      const costoCompra = Number(loteCostoCompra);
      const gastoInicial = Number(loteGastoInicial);
      if (!Number.isFinite(kgVivo) || kgVivo <= 0) {
        throw new Error('Ingresa kg vivo comprados válidos.');
      }

      if (!Number.isFinite(kgCanal) || kgCanal <= 0) {
        throw new Error('Ingresa kg canal totales válidos.');
      }

      if (!Number.isFinite(costoCompra) || costoCompra < 0) {
        throw new Error('Ingresa un costo de compra válido.');
      }
      if (!Number.isFinite(gastoInicial) || gastoInicial < 0) {
        throw new Error('Ingresa un gasto inicial válido.');
      }

      await crearLoteApi({
        codigo: loteCodigo.trim().toUpperCase(),
        fechaCarga: loteFecha,
        rubro: loteRubro,
        kgVivoComprado: kgVivo,
        kgCanalTotal: kgCanal,
        costoCompraUsd: costoCompra,
        gastoInicialUsd: gastoInicial,
      });

      setLoteCodigo('');
      setLoteKgVivo('');
      setLoteKgCanal('');
      setLoteCostoCompra('');
      setLoteGastoInicial('0');
      setMensajeOk('Lote/carga registrado en PostgreSQL.');
      await cargarDatosSistema();
    } catch (err) {
      setErrorApi(err instanceof Error ? err.message : 'Error al crear lote');
    } finally {
      setGuardandoLote(false);
    }
  }

  async function handleAgregarGasto(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    try {
      setGuardandoGasto(true);
      setErrorApi('');
      setMensajeOk('');
      const monto = Number(gastoMonto);
      if (!gastoLoteId || !gastoConcepto.trim() || !Number.isFinite(monto) || monto <= 0) {
        throw new Error('Completa lote, concepto y monto del gasto.');
      }
      await agregarGastoLoteApi(gastoLoteId, {
        fecha: gastoFecha,
        concepto: gastoConcepto,
        montoUsd: monto,
      });
      setGastoConcepto('');
      setGastoMonto('');
      setMensajeOk('Gasto registrado en el lote.');
      await cargarDatosSistema();
    } catch (err) {
      setErrorApi(err instanceof Error ? err.message : 'Error al registrar gasto');
    } finally {
      setGuardandoGasto(false);
    }
  }

  async function handleEliminarGasto(loteId: string, gastoId: string) {
    if (!window.confirm('¿Eliminar este gasto del lote?')) return;
    try {
      setErrorApi('');
      await eliminarGastoLoteApi(loteId, gastoId);
      setMensajeOk('Gasto eliminado.');
      await cargarDatosSistema();
    } catch (err) {
      setErrorApi(err instanceof Error ? err.message : 'Error al eliminar gasto');
    }
  }

  async function handleEliminarLote(lote: LoteCarga) {
    if (!window.confirm(`¿Eliminar el lote ${lote.codigo}? Los pedidos quedarán sin lote.`)) return;
    try {
      setErrorApi('');
      await eliminarLoteApi(lote.id);
      setGastoLoteId('');
      setMensajeOk('Lote eliminado.');
      await cargarDatosSistema();
    } catch (err) {
      setErrorApi(err instanceof Error ? err.message : 'Error al eliminar lote');
    }
  }

  const clienteAbonoNormalizado = abonoCliente.trim().toUpperCase();
  const pedidoVinculadoAbono = pedidos.find((pedido) => String(pedido.id) === abonoPedidoId);
  const pedidosClienteAbono = pedidos.filter(
    (pedido) => pedido.cliente === clienteAbonoNormalizado && pedido.estado === 'PENDIENTE'
  );
  const deudaClienteAbono = pedidoVinculadoAbono
    ? Math.max(
        0,
        Number(pedidoVinculadoAbono.totalUsd) - Number(pedidoVinculadoAbono.abonadoUsd)
      )
    : pedidosClienteAbono.reduce(
        (total, pedido) =>
          total + Math.max(0, Number(pedido.totalUsd) - Number(pedido.abonadoUsd)),
        0
      );
  const clienteAbonoEncontrado =
    Boolean(pedidoVinculadoAbono) ||
    pedidos.some((pedido) => pedido.cliente === clienteAbonoNormalizado);

  if (cargandoSesion) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-slate-100 text-slate-700 font-bold">
        Verificando sesión...
      </div>
    );
  }

  if (!usuario) {
    return (
      <div className="min-h-screen bg-slate-900 flex items-center justify-center p-4">
        <div className="w-full max-w-md bg-white rounded-2xl shadow-2xl overflow-hidden">
          <div className="bg-[#1B365D] text-white px-6 py-5 text-center">
            <div className="w-12 h-12 mx-auto mb-2.5 rounded-xl bg-amber-400 text-[#1B365D] font-black flex items-center justify-center text-xl shadow">
              CA
            </div>
            <h1 className="text-base sm:text-lg font-extrabold uppercase tracking-wide">
              Acceso al Sistema
            </h1>
            <p className="text-xs text-blue-200 mt-0.5">
              Control de Arqueo y Balance de Clientes
            </p>
          </div>
          <form onSubmit={handleLogin} className="p-6 space-y-4">
            <div>
              <label htmlFor="login-username" className="block text-[11px] font-bold uppercase text-slate-600 mb-1">
                Usuario *
              </label>
              <input
                id="login-username"
                value={username}
                onChange={(e) => setUsername(e.target.value)}
                placeholder="Ej. norelys"
                className="w-full px-3.5 py-2.5 text-sm border border-slate-300 rounded-xl font-bold uppercase"
                autoComplete="username"
                required
              />
            </div>
            <div>
              <label htmlFor="login-password" className="block text-[11px] font-bold uppercase text-slate-600 mb-1">
                Contraseña *
              </label>
              <input
                id="login-password"
                type="password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="••••••••"
                className="w-full px-3.5 py-2.5 text-sm border border-slate-300 rounded-xl"
                autoComplete="current-password"
                required
              />
            </div>
            {errorLogin && (
              <p role="alert" className="bg-rose-50 border border-rose-300 text-rose-700 text-xs font-bold px-3 py-2 rounded-xl">
                {errorLogin}
              </p>
            )}
            <button
              type="submit"
              className="w-full bg-[#1B365D] hover:bg-blue-900 text-white font-extrabold text-sm py-3 rounded-xl shadow"
            >
              Iniciar Sesión
            </button>
          </form>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-slate-100 text-slate-900 lg:flex">
      <aside className="bg-[#0b1f3a] text-white shadow-2xl lg:fixed lg:inset-y-0 lg:left-0 lg:w-[280px]">
        <div className="h-full flex flex-col px-5 py-5 lg:px-6 lg:py-7">
          <div className="flex items-center gap-3 pb-5 border-b border-white/10">
            <div className="w-12 h-12 rounded-full border-2 border-emerald-400 bg-[#12344d] text-white font-black flex items-center justify-center text-lg shadow-lg shrink-0">
              CA
            </div>
            <div className="min-w-0">
              <p className="text-sm font-extrabold uppercase tracking-wide truncate">
                {usuario.responsableNombre}
              </p>
              <p className="text-[10px] font-bold uppercase tracking-widest text-emerald-300">
                {usuario.username} · {usuario.rol}
              </p>
            </div>
          </div>

          <nav aria-label="Navegación principal" className="py-5">
            <p className="text-[10px] font-extrabold uppercase tracking-[0.18em] text-slate-400 mb-3">
              Módulos
            </p>
            <div className="grid grid-cols-1 sm:grid-cols-3 lg:grid-cols-1 gap-2">
              <button
                type="button"
                onClick={() => handleCambiarTab('operacion')}
                className={`w-full px-4 py-3 rounded-xl text-left text-sm font-bold transition ${
                  tab === 'operacion'
                    ? 'bg-emerald-400 text-[#0b1f3a] shadow-lg shadow-emerald-950/30'
                    : 'text-slate-200 hover:bg-white/10'
                }`}
              >
                Pedidos y Caja
              </button>
              <button
                type="button"
                onClick={() => handleCambiarTab('arqueo')}
                className={`w-full px-4 py-3 rounded-xl text-left text-sm font-bold transition ${
                  tab === 'arqueo'
                    ? 'bg-emerald-400 text-[#0b1f3a] shadow-lg shadow-emerald-950/30'
                    : 'text-slate-200 hover:bg-white/10'
                }`}
              >
                Generar Arqueo
              </button>
              <button
                type="button"
                onClick={() => handleCambiarTab('cargas')}
                className={`w-full px-4 py-3 rounded-xl text-left text-sm font-bold transition ${
                  tab === 'cargas'
                    ? 'bg-emerald-400 text-[#0b1f3a] shadow-lg shadow-emerald-950/30'
                    : 'text-slate-200 hover:bg-white/10'
                }`}
              >
                Cargas y Rentabilidad
              </button>
              <button
                type="button"
                onClick={() => handleCambiarTab('pagos')}
                className={`w-full px-4 py-3 rounded-xl text-left text-sm font-bold transition ${
                  tab === 'pagos'
                    ? 'bg-emerald-400 text-[#0b1f3a] shadow-lg shadow-emerald-950/30'
                    : 'text-slate-200 hover:bg-white/10'
                }`}
              >
                Control de Pagos
              </button>
            </div>
          </nav>

          <div className="mt-auto">
            <div className="grid grid-cols-2 gap-2 pt-3 border-t border-white/10">
              <button
                type="button"
                onClick={() => void cargarDatosSistema()}
                disabled={cargandoDatos}
                className="px-3 py-2.5 rounded-xl border border-white/15 text-xs font-bold text-slate-200 hover:bg-white/10 disabled:opacity-60"
              >
                {cargandoDatos ? 'Actualizando...' : 'Refrescar'}
              </button>
              <button
                type="button"
                onClick={handleLogout}
                className="px-3 py-2.5 rounded-xl bg-amber-400 text-[#0b1f3a] text-xs font-extrabold hover:bg-amber-300"
              >
                Cerrar sesión
              </button>
            </div>
          </div>
        </div>
      </aside>

      <main className="w-full max-w-7xl mx-auto p-4 sm:p-6 space-y-4 lg:ml-[280px] lg:w-[calc(100%-280px)]">
        {errorApi && (
          <div
            role="alert"
            className="bg-rose-50 border border-rose-300 text-rose-700 p-3 rounded-xl text-xs font-bold"
          >
            {errorApi}
          </div>
        )}

        {mensajeOk && (
          <div
            role="status"
            className="bg-emerald-50 border border-emerald-300 text-emerald-800 p-3 rounded-xl text-xs font-bold"
          >
            {mensajeOk}
          </div>
        )}

        {tab === 'operacion' && (
          <div className="space-y-4">
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
              <form
                onSubmit={handleCrearPedido}
                className="bg-white rounded-2xl shadow-sm border border-slate-200 overflow-hidden flex flex-col"
              >
                <div className="bg-[#1B365D] text-white px-5 py-3.5 flex items-center justify-between">
                  <div>
                    <h2 className="text-sm sm:text-base font-extrabold uppercase tracking-wide">
                      Ingresar Pedido / Despacho
                    </h2>
                    <p className="text-[11px] text-blue-200">Registra salidas por kilos o unidades</p>
                  </div>
                  <span className="text-xs bg-blue-800/80 px-2.5 py-1 rounded-lg font-bold text-blue-100">
                    Salida
                  </span>
                </div>
                <div className="p-5 space-y-4 flex-1">
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                    <div>
                      <label htmlFor="pedido-fecha" className="block text-[11px] font-bold uppercase text-slate-600 mb-1">
                        Fecha *
                      </label>
                      <input
                        id="pedido-fecha"
                        type="date"
                        value={pedidoFecha}
                        onChange={(e) => setPedidoFecha(e.target.value)}
                        className="w-full px-3 py-2 text-sm border border-slate-300 rounded-xl font-semibold"
                        required
                      />
                    </div>
                    <div className="sm:col-span-2">
                      <label htmlFor="pedido-cliente" className="block text-[11px] font-bold uppercase text-slate-600 mb-1">
                        Cliente *
                      </label>
                      <input
                        id="pedido-cliente"
                        value={pedidoCliente}
                        onChange={(e) => setPedidoCliente(e.target.value)}
                        placeholder="Escribe el nombre del cliente..."
                        className="w-full px-3 py-2 text-sm border border-slate-300 rounded-xl uppercase font-bold"
                        required
                      />
                    </div>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div>
                      <label htmlFor="pedido-rubro" className="block text-[11px] font-bold uppercase text-slate-600 mb-1">
                        Rubro *
                      </label>
                      <select
                        id="pedido-rubro"
                        value={pedidoRubro}
                        onChange={(e) => setPedidoRubro(e.target.value as Pedido['rubro'])}
                        className="w-full px-3 py-2 text-sm border border-slate-300 rounded-xl bg-white font-semibold"
                      >
                        <option value="CARNE">Carne</option>
                        <option value="CERDO">Cerdo</option>
                        <option value="QUESO">Queso</option>
                      </select>
                    </div>
                    <div>
                      <label htmlFor="pedido-cuenta" className="block text-[11px] font-bold uppercase text-slate-600 mb-1">
                        Tipo de Cuenta *
                      </label>
                      <select
                        id="pedido-cuenta"
                        value={pedidoCuenta}
                        onChange={(e) => setPedidoCuenta(e.target.value as Pedido['cuenta'])}
                        className="w-full px-3 py-2 text-sm border border-slate-300 rounded-xl bg-white font-bold"
                      >
                        <option value="BCV">DOLAR</option>
                        <option value="DIVISA">DIVISA</option>
                      </select>
                    </div>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 bg-blue-50/50 p-3 rounded-xl border border-blue-200/80">
                    <div className="sm:col-span-2">
                      <label htmlFor="pedido-lote" className="block text-[11px] font-bold uppercase text-slate-700 mb-1">
                        Escoger Lote (Stock Kg Canal)
                      </label>
                      <select
                        id="pedido-lote"
                        value={pedidoLoteId}
                        onChange={(e) => setPedidoLoteId(e.target.value)}
                        className="w-full px-3 py-2 text-sm border border-slate-300 rounded-xl bg-white font-bold text-[#1B365D]"
                      >
                        <option value="">Sin lote específico</option>
                        {lotes.map((lote) => (
                          <option key={lote.id} value={lote.id}>
                            {lote.codigo} - {lote.stockDisponibleCanal} kg disponibles
                          </option>
                        ))}
                      </select>
                    </div>
                    <div>
                      <label htmlFor="pedido-producto" className="block text-[11px] font-bold uppercase text-slate-600 mb-1">
                        Producto / Nota
                      </label>
                      <input
                        id="pedido-producto"
                        value={pedidoProducto}
                        onChange={(e) => setPedidoProducto(e.target.value)}
                        placeholder="Ej. Canal, Queso..."
                        className="w-full px-3 py-2 text-sm border border-slate-300 rounded-xl"
                      />
                    </div>
                    <div>
                      <label htmlFor="pedido-otros-cortes" className="block text-[11px] font-bold uppercase text-amber-800 mb-1">
                        Otros Cortes
                      </label>
                      <input
                        id="pedido-otros-cortes"
                        value={pedidoOtrosCortes}
                        onChange={(e) => setPedidoOtrosCortes(e.target.value)}
                        placeholder="Ej. Pata, lengua..."
                        className="w-full px-3 py-2 text-sm border border-amber-300 rounded-xl bg-amber-50/60"
                      />
                    </div>
                  </div>

                  <div className="grid grid-cols-3 gap-3 bg-slate-50 p-3.5 rounded-xl border border-slate-200">
                    <div>
                      <label htmlFor="pedido-cantidad" className="block text-[11px] font-bold uppercase text-slate-600 mb-1">
                        Cantidad *
                      </label>
                      <input
                        id="pedido-cantidad"
                        type="number"
                        step="0.00001"
                        min="0.00001"
                        value={pedidoCantidad}
                        onChange={(e) => setPedidoCantidad(e.target.value)}
                        className="w-full px-3 py-2 text-sm border border-slate-300 rounded-xl bg-white font-bold"
                        required
                      />
                    </div>
                    <div>
                      <label htmlFor="pedido-unidad" className="block text-[11px] font-bold uppercase text-slate-600 mb-1">
                        Unidad
                      </label>
                      <select
                        id="pedido-unidad"
                        value={pedidoUnidad}
                        onChange={(e) => setPedidoUnidad(e.target.value as Pedido['unidad'])}
                        className="w-full px-3 py-2 text-sm border border-slate-300 rounded-xl bg-white"
                      >
                        <option value="kg">Kg</option>
                        <option value="UND">UND</option>
                      </select>
                    </div>
                    <div>
                      <label htmlFor="pedido-precio" className="block text-[11px] font-bold uppercase text-slate-600 mb-1">
                        Precio ($) *
                      </label>
                      <input
                        id="pedido-precio"
                        type="number"
                        step="0.00001"
                        min="0.00001"
                        value={pedidoPrecioUsd}
                        onChange={(e) => setPedidoPrecioUsd(e.target.value)}
                        className="w-full px-3 py-2 text-sm border border-slate-300 rounded-xl bg-white font-bold"
                        required
                      />
                    </div>
                  </div>
                </div>
                <div className="p-5 pt-3 border-t border-slate-200 flex items-center justify-between gap-3">
                  <div>
                    <span className="block text-[10px] font-bold uppercase text-slate-400">Total Pedido</span>
                    <span className="text-2xl font-black text-[#1B365D]">
                      {formatUsd(Number(pedidoCantidad || 0) * Number(pedidoPrecioUsd || 0))}
                    </span>
                  </div>
                  <button
                    type="submit"
                    disabled={guardandoPedido}
                    className="bg-[#1B365D] hover:bg-blue-900 disabled:opacity-60 text-white font-bold text-sm px-5 py-3 rounded-xl shadow"
                  >
                    {guardandoPedido ? 'Guardando...' : '+ Registrar Pedido'}
                  </button>
                </div>
              </form>

              <form
                onSubmit={handleRegistrarAbono}
                className="bg-white rounded-2xl shadow-sm border border-slate-200 overflow-hidden flex flex-col"
              >
                <div className="bg-emerald-700 text-white px-5 py-3.5 flex items-center justify-between">
                  <div>
                    <h2 className="text-sm sm:text-base font-extrabold uppercase tracking-wide">
                      Caja y Cobranza
                    </h2>
                    <p className="text-[11px] text-emerald-100">Registro de abonos y cierre automático</p>
                  </div>
                  <span className="text-xs bg-emerald-900/70 px-2.5 py-1 rounded-lg font-bold text-emerald-100">
                    Entrada
                  </span>
                </div>
                <div className="p-5 space-y-4 flex-1">
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div>
                      <label htmlFor="abono-cliente" className="block text-[11px] font-bold uppercase text-slate-600 mb-1">
                        Cliente con saldo *
                      </label>
                      <input
                        id="abono-cliente"
                        value={abonoCliente}
                        onChange={(e) => {
                          setAbonoCliente(e.target.value);
                          setAbonoPedidoId('');
                        }}
                        className="w-full px-3 py-2 text-sm border border-slate-300 rounded-xl font-bold uppercase"
                        required
                      />
                    </div>
                    <div>
                      <label htmlFor="abono-pedido" className="block text-[11px] font-bold uppercase text-slate-600 mb-1">
                        Pedido vinculado
                      </label>
                      <select
                        id="abono-pedido"
                        value={abonoPedidoId}
                        onChange={(e) => {
                          const nextId = e.target.value;
                          setAbonoPedidoId(nextId);
                          const found = pedidos.find((p) => String(p.id) === nextId);
                          if (found) setAbonoCliente(found.cliente);
                        }}
                        className="w-full px-3 py-2 text-sm border border-slate-300 rounded-xl bg-white font-semibold"
                      >
                        <option value="">Abono general / FIFO</option>
                        {pedidos.map((p) => (
                          <option key={p.id} value={p.id}>
                            {p.cliente} — Lote: {p.lote?.codigo ?? 'SIN LOTE'} — {formatUsd(p.totalUsd)} ({p.estado})
                          </option>
                        ))}
                      </select>
                    </div>
                  </div>

                  {clienteAbonoEncontrado && (
                    <div className="bg-slate-50 p-3.5 rounded-xl border border-slate-200 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2">
                      <div>
                        <span className="block text-[10px] font-bold uppercase text-slate-500">
                          Deuda pendiente
                        </span>
                        {pedidoVinculadoAbono && (
                          <span className="block text-[10px] font-bold uppercase text-indigo-700">
                            Lote: {pedidoVinculadoAbono.lote?.codigo ?? 'SIN LOTE'}
                          </span>
                        )}
                      </div>
                      <span className="font-black text-slate-900 text-lg">
                        {formatUsd(deudaClienteAbono)}
                      </span>
                    </div>
                  )}

                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                    <div>
                      <label htmlFor="abono-moneda" className="block text-[11px] font-bold uppercase text-slate-600 mb-1">
                        Moneda *
                      </label>
                      <select
                        id="abono-moneda"
                        value={abonoMoneda}
                        onChange={(e) => {
                          const next = e.target.value === 'BS' ? 'BS' : 'USD';
                          setAbonoMoneda(next);
                          if (next === 'USD') setAbonoTasa('1');
                        }}
                        className="w-full px-3 py-2 text-sm border border-slate-300 rounded-xl bg-white font-bold"
                      >
                        <option value="USD">Dólares ($)</option>
                        <option value="BS">Bolívares (Bs)</option>
                      </select>
                    </div>
                    <div>
                      <label htmlFor="abono-monto" className="block text-[11px] font-bold uppercase text-slate-600 mb-1">
                        Monto Recibido *
                      </label>
                      <input
                        id="abono-monto"
                        type="number"
                        step="0.00001"
                        min="0.00001"
                        value={abonoMonto}
                        onChange={(e) => setAbonoMonto(e.target.value)}
                        className="w-full px-3 py-2 text-sm border border-slate-300 rounded-xl font-extrabold"
                        required
                      />
                    </div>
                    <div>
                      <label htmlFor="abono-tasa" className="block text-[11px] font-bold uppercase text-slate-600 mb-1">
                        Tasa Día (Bs/$)
                      </label>
                      <input
                        id="abono-tasa"
                        type="number"
                        step="0.00001"
                        min="0.00001"
                        value={abonoTasa}
                        onChange={(e) => setAbonoTasa(e.target.value)}
                        className="w-full px-3 py-2 text-sm border border-slate-300 rounded-xl font-bold text-blue-900 bg-blue-50/40"
                        required
                      />
                    </div>
                  </div>
                  <div>
                    <label htmlFor="abono-ref" className="block text-[11px] font-bold uppercase text-slate-600 mb-1">
                      Referencia / Banco
                    </label>
                    <input
                      id="abono-ref"
                      value={abonoReferencia}
                      onChange={(e) => setAbonoReferencia(e.target.value)}
                      placeholder="Ej. Transf. #1234"
                      className="w-full px-3 py-2 text-sm border border-slate-300 rounded-xl"
                    />
                  </div>
                </div>
                <div className="p-5 pt-3 border-t border-slate-200 flex items-center justify-between gap-3">
                  <div>
                    <span className="block text-[10px] font-bold uppercase text-slate-400">Abono en $</span>
                    <span className="text-2xl font-black text-emerald-700">
                      {formatUsd(
                        abonoMoneda === 'BS'
                          ? Number(abonoMonto || 0) / Number(abonoTasa || 1)
                          : Number(abonoMonto || 0)
                      )}
                    </span>
                  </div>
                  <button
                    type="submit"
                    disabled={guardandoAbono}
                    className="bg-emerald-600 hover:bg-emerald-500 disabled:opacity-60 text-white font-bold text-sm px-5 py-3 rounded-xl shadow"
                  >
                    {guardandoAbono ? 'Registrando...' : '✓ Registrar Abono'}
                  </button>
                </div>
              </form>
            </div>

            <div className="bg-white rounded-2xl shadow-sm border border-slate-200 overflow-hidden">
              <div className="px-5 py-4 border-b border-slate-200 flex flex-col gap-3">
                <div>
                  <h2 className="text-sm sm:text-base font-extrabold text-slate-800 uppercase">
                    Historial de Pedidos y Movimientos Recientes
                  </h2>
                  <p className="text-xs text-slate-500">
                    Busca, filtra, cobra o anula pedidos registrados
                  </p>
                </div>
                <div className="flex flex-col sm:flex-row sm:items-center gap-2">
                  <input
                    type="text"
                    value={filtroPedidos}
                    onChange={(e) => setFiltroPedidos(e.target.value)}
                    placeholder="Buscar cliente, rubro o lote..."
                    className="w-full sm:flex-1 px-3 py-1.5 text-xs sm:text-sm border border-slate-300 rounded-xl"
                  />
                  <div className="inline-flex rounded-xl bg-slate-100 p-1 text-xs font-bold">
                    {(['TODOS', 'PENDIENTE', 'CANCELADO'] as const).map((estado) => (
                      <button
                        key={estado}
                        type="button"
                        onClick={() => setEstadoPedidos(estado)}
                        className={`px-3 py-1 rounded-lg transition ${
                          estadoPedidos === estado
                            ? 'bg-[#1B365D] text-white'
                            : 'text-slate-600 hover:text-slate-900'
                        }`}
                      >
                        {estado === 'TODOS' ? 'Todos' : estado === 'PENDIENTE' ? 'Pendientes' : 'Cancelados'}
                      </button>
                    ))}
                  </div>
                </div>

              {pedidos.filter((pedido) => {
                const texto = `${pedido.cliente} ${pedido.rubro} ${pedido.lote?.codigo ?? ''}`.toLowerCase();
                const coincideTexto = texto.includes(filtroPedidos.trim().toLowerCase());
                const coincideEstado = estadoPedidos === 'TODOS' || pedido.estado === estadoPedidos;
                return coincideTexto && coincideEstado;
              }).length === 0 ? (
                <p className="text-xs text-slate-500">No hay pedidos registrados.</p>
              ) : (
                <div className="overflow-x-auto">
                  <table className="w-full text-left border-collapse">
                    <thead>
                      <tr className="bg-slate-100 sticky top-0 border-b border-slate-200 text-[11px] font-extrabold uppercase text-slate-600">
                        <th className="py-3 px-4 whitespace-nowrap">Fecha</th>
                        <th className="py-3 px-4">Cliente</th>
                        <th className="py-3 px-4">Rubro</th>
                        <th className="py-3 px-4">Lote</th>
                        <th className="py-3 px-4">Detalle</th>
                        <th className="py-3 px-4 text-center">Cuenta</th>
                        <th className="py-3 px-4 text-right">Total</th>
                        <th className="py-3 px-4 text-right">Abonado</th>
                        <th className="py-3 px-4 text-right">Saldo</th>
                        <th className="py-3 px-4 text-center">Estado</th>
                        <th className="py-3 px-4 text-center whitespace-nowrap">Acciones</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-200 text-xs sm:text-sm">
                      {pedidos
                        .filter((pedido) => {
                          const texto = `${pedido.cliente} ${pedido.rubro} ${pedido.lote?.codigo ?? ''}`.toLowerCase();
                          return (
                            texto.includes(filtroPedidos.trim().toLowerCase()) &&
                            (estadoPedidos === 'TODOS' || pedido.estado === estadoPedidos)
                          );
                        })
                        .map((pedido) => (
                        <tr key={pedido.id}>
                          <td className="py-3 px-4 whitespace-nowrap">{pedido.fecha.slice(0, 10)}</td>
                          <td className="py-3 px-4 font-bold">{pedido.cliente}</td>
                          <td className="py-3 px-4">{pedido.rubro}</td>
                          <td className="py-3 px-4">{pedido.lote?.codigo ?? 'SIN LOTE'}</td>
                          <td className="py-3 px-4">
                            {pedido.producto || pedido.otrosCortes || `${pedido.cantidad} ${pedido.unidad}`}
                          </td>
                          <td className="py-3 px-4 text-center">{formatCuenta(pedido.cuenta)}</td>
                          <td className="py-3 px-4 text-right font-semibold">
                            {formatUsd(pedido.totalUsd)}
                          </td>
                          <td className="py-3 px-4 text-right">{formatUsd(pedido.abonadoUsd)}</td>
                          <td className="py-3 px-4 text-right font-semibold">
                            {formatUsd(Math.max(0, Number(pedido.totalUsd) - Number(pedido.abonadoUsd)))}
                          </td>
                          <td className="py-3 px-4 text-center">
                            <span className={`px-2 py-1 rounded-full text-[10px] font-bold ${
                              pedido.estado === 'CANCELADO'
                                ? 'bg-emerald-100 text-emerald-800'
                                : 'bg-amber-100 text-amber-800'
                            }`}>
                              {pedido.estado}
                            </span>
                          </td>
                          <td className="py-3 px-4 text-center whitespace-nowrap">
                            <button
                              type="button"
                              onClick={() => seleccionarPedidoParaAbono(pedido)}
                              disabled={pedido.estado === 'CANCELADO'}
                              className="px-2.5 py-1 rounded-lg bg-emerald-100 hover:bg-emerald-200 text-emerald-800 font-bold disabled:opacity-40"
                            >
                              Abonar
                            </button>
                            {usuario.rol === 'ADMIN' && (
                              <button
                                type="button"
                                onClick={() => void handleAnularPedido(pedido)}
                                disabled={anulandoPedidoId === pedido.id}
                                className="ml-2 px-2.5 py-1 rounded-lg bg-rose-100 hover:bg-rose-200 text-rose-800 font-bold disabled:opacity-50"
                              >
                                {anulandoPedidoId === pedido.id ? 'Anulando...' : 'Anular'}
                              </button>
                            )}
                          </td>
                        </tr>
                        ))}
                    </tbody>
                  </table>
                </div>
              )}
            </div>
          </div>
          </div>
        )}

        {tab === 'arqueo' && (
          <div className="space-y-6">
            <div className="bg-white p-5 rounded-2xl shadow-sm border border-slate-200 space-y-4">
              <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-4">
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 flex-1">
                  <div>
                    <label htmlFor="arqueo-desde" className="block text-[11px] font-bold uppercase text-slate-600 mb-1">
                      Desde
                    </label>
                    <input
                      id="arqueo-desde"
                      type="date"
                      value={arqueoDesde}
                      onChange={(e) => setArqueoDesde(e.target.value)}
                      className="w-full px-3 py-2 text-sm border border-slate-300 rounded-xl font-bold"
                    />
                  </div>
                  <div>
                    <label htmlFor="arqueo-hasta" className="block text-[11px] font-bold uppercase text-slate-600 mb-1">
                      Hasta
                    </label>
                    <input
                      id="arqueo-hasta"
                      type="date"
                      value={arqueoHasta}
                      onChange={(e) => setArqueoHasta(e.target.value)}
                      className="w-full px-3 py-2 text-sm border border-slate-300 rounded-xl font-bold"
                    />
                  </div>
                  <label className="flex items-center gap-2 pt-5 text-xs sm:text-sm font-semibold text-slate-700">
                    <input
                      type="checkbox"
                      checked={incluirCancelados}
                      onChange={(e) => setIncluirCancelados(e.target.checked)}
                      className="w-4 h-4"
                    />
                    Incluir facturas canceladas
                  </label>
                </div>
                <div className="flex flex-col sm:flex-row flex-wrap lg:items-end gap-2">
                  <div className="flex-1 sm:w-52">
                    <label htmlFor="arqueo-busqueda" className="block text-[11px] font-bold uppercase text-slate-600 mb-1">
                      Buscar cliente / detalle
                    </label>
                    <input
                      id="arqueo-busqueda"
                      value={arqueoBusqueda}
                      onChange={(e) => setArqueoBusqueda(e.target.value)}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter') handleBuscarArqueo();
                      }}
                      placeholder="Ej. Hato Grill, Queso..."
                      className="w-full px-3 py-2.5 text-xs sm:text-sm border border-slate-300 rounded-xl"
                    />
                  </div>
                  <button
                    type="button"
                    onClick={handleBuscarArqueo}
                    disabled={cargandoArqueo}
                    className="bg-amber-500 hover:bg-amber-400 disabled:opacity-60 text-slate-950 text-xs sm:text-sm font-extrabold px-4 py-2.5 rounded-xl shadow"
                  >
                    {cargandoArqueo ? 'Consultando...' : 'Consultar'}
                  </button>
                  <button
                    type="button"
                    onClick={handleExportarArqueoWord}
                    className="bg-emerald-600 hover:bg-emerald-500 text-white text-xs sm:text-sm font-bold px-4 py-2.5 rounded-xl shadow"
                  >
                    Descargar Word (.doc)
                  </button>
                  <button
                    type="button"
                    onClick={() => window.print()}
                    className="bg-[#0f294a] hover:bg-blue-900 text-white text-xs sm:text-sm font-bold px-4 py-2.5 rounded-xl shadow"
                  >
                    Imprimir / PDF
                  </button>
                </div>
              </div>
              <div className="pt-3 border-t border-slate-100 flex flex-wrap items-center gap-2 text-xs">
                <span className="font-bold text-slate-500 uppercase">Rangos rápidos:</span>
                {[
                  ['hoy', 'Hoy'],
                  ['semana', 'Esta Semana'],
                  ['mes', 'Este Mes'],
                  ['anio', 'Todo el Año'],
                ].map(([tipo, etiqueta]) => (
                  <button
                    key={tipo}
                    type="button"
                    onClick={() => aplicarRangoArqueo(tipo as 'hoy' | 'semana' | 'mes' | 'anio')}
                    className="px-3 py-1.5 rounded-lg bg-slate-100 hover:bg-slate-200 font-semibold text-slate-700"
                  >
                    {etiqueta}
                  </button>
                ))}
              </div>
            </div>

            <div className="bg-[#1B365D] text-white rounded-2xl p-6 text-center shadow-sm">
              <h2 className="text-lg sm:text-2xl font-extrabold tracking-wide uppercase">
                Control de Arqueo y Balance de Clientes
              </h2>
              <p className="text-xs sm:text-sm text-blue-200 italic mt-1">
                Registro General de Saldos Pendientes — Carne, Cerdo y Queso
              </p>
              <div className="mt-4 grid grid-cols-1 sm:grid-cols-2 gap-2 text-xs text-left bg-[#132744] p-3.5 rounded-xl border border-blue-800/80">
                <div><strong>FECHA DEL ARQUEO:</strong> {getTodayIso()}</div>
                <div><strong>RESPONSABLE:</strong> {usuario.responsableNombre}</div>
                <div><strong>PERÍODO AUDITADO:</strong> {arqueoDesde} — {arqueoHasta}</div>
                <div><strong>ESTATUS GLOBAL:</strong> {arqueo?.resumen.saldoPendienteBcvUsd || arqueo?.resumen.saldoPendienteDivisaUsd ? 'CON SALDOS PENDIENTES' : 'SIN SALDOS PENDIENTES'}</div>
              </div>
            </div>

            <div className="grid grid-cols-2 lg:grid-cols-5 gap-3">
              {[
                ['Pedidos', arqueo?.resumen.totalPedidos ?? 0],
                ['Facturado', formatUsd(arqueo?.resumen.totalFacturadoUsd)],
                ['Abonado', formatUsd(arqueo?.resumen.totalAbonadoUsd)],
                ['Pendiente DOLAR', formatUsd(arqueo?.resumen.saldoPendienteBcvUsd)],
                ['Pendiente DIVISA', formatUsd(arqueo?.resumen.saldoPendienteDivisaUsd)],
              ].map(([titulo, valor]) => (
                <div key={String(titulo)} className="bg-white rounded-2xl p-4 border border-slate-200 shadow-sm">
                  <span className="block text-[10px] font-extrabold uppercase text-slate-500">{titulo}</span>
                  <span className="block text-base sm:text-lg font-black text-[#1B365D] mt-1">{valor}</span>
                </div>
              ))}
            </div>

            {(['CARNE', 'CERDO', 'QUESO'] as const).map((rubro) => {
              const pedidosRubro = arqueo?.pedidos.filter((pedido) => pedido.rubro === rubro) ?? [];
              return (
                <div key={rubro} className="bg-white rounded-2xl shadow-sm border border-slate-300 overflow-hidden">
                  <div className="bg-[#1B365D] text-white px-5 py-3 text-center">
                    <h3 className="text-xs sm:text-sm font-extrabold uppercase tracking-wider">
                      Control de Arqueo y Balance de Clientes
                    </h3>
                    <p className="text-[11px] text-blue-200 italic">Registro General de Saldos Pendientes — {rubro}</p>
                  </div>
                  <div className="overflow-x-auto">
                    <table className="w-full text-left border-collapse">
                      <thead className="bg-slate-200/80 border-b border-slate-300 text-[11px] font-extrabold uppercase text-slate-800">
                        <tr>
                          <th className="py-2.5 px-4">Cliente</th>
                          <th className="py-2.5 px-4">Fecha / Lote</th>
                          <th className="py-2.5 px-4 text-right">Monto Registrado</th>
                          <th className="py-2.5 px-4 text-right">Saldo</th>
                          <th className="py-2.5 px-4 text-center">Cuenta</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-200 text-xs sm:text-sm">
                        {pedidosRubro.length === 0 ? (
                          <tr>
                            <td colSpan={5} className="py-4 px-4 text-center text-xs text-slate-400 italic">
                              Sin movimientos en este rubro para el rango seleccionado.
                            </td>
                          </tr>
                        ) : pedidosRubro.map((pedido) => (
                          <tr key={pedido.id} className={pedido.estado === 'CANCELADO' ? 'bg-emerald-50/40' : ''}>
                            <td className="py-2.5 px-4 font-bold">{pedido.cliente}</td>
                            <td className="py-2.5 px-4">
                              {pedido.fecha.slice(0, 10)}
                              <span className="block text-[10px] text-indigo-800 font-extrabold">
                                Lote: {pedido.lote?.codigo ?? 'SIN LOTE'}
                              </span>
                            </td>
                            <td className="py-2.5 px-4 text-right font-bold">{formatUsd(pedido.totalUsd)}</td>
                            <td className="py-2.5 px-4 text-right font-extrabold">
                              {formatUsd(Math.max(0, Number(pedido.totalUsd) - Number(pedido.abonadoUsd)))}
                            </td>
                            <td className="py-2.5 px-4 text-center">
                              <span className={`px-2 py-0.5 rounded text-[11px] font-extrabold ${
                                pedido.cuenta === 'DIVISA'
                                  ? 'bg-emerald-100 text-emerald-800'
                                  : 'bg-blue-100 text-blue-800'
                              }`}>
                                {formatCuenta(pedido.cuenta)}
                              </span>
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </div>
              );
            })}

            <div className="bg-white rounded-2xl shadow-sm border border-slate-300 overflow-hidden">
              <div className="bg-[#1B365D] text-white px-5 py-3">
                <h3 className="text-xs sm:text-sm font-extrabold uppercase tracking-wider">
                  Detalle Completo de Facturas / Pedidos y Abonos Registrados
                </h3>
              </div>
              <div className="p-4 sm:p-5 space-y-4">
                {(arqueo?.pedidos ?? []).length === 0 ? (
                  <p className="text-center text-xs text-slate-400 italic py-4">
                    No hay pedidos ni abonos registrados en el rango seleccionado.
                  </p>
                ) : (arqueo?.pedidos ?? []).map((pedido) => (
                  <div key={pedido.id} className="border border-slate-200 rounded-xl overflow-hidden">
                    <div className="bg-slate-50 px-4 py-3 flex flex-wrap items-center justify-between gap-2">
                      <div>
                        <span className="font-black text-slate-900">{pedido.cliente}</span>
                        <span className="ml-2 text-xs text-slate-500">{pedido.fecha.slice(0, 10)} • {pedido.rubro}</span>
                      </div>
                      <span className="text-xs font-bold text-[#1B365D]">
                        Total {formatUsd(pedido.totalUsd)} • Saldo {formatUsd(Math.max(0, Number(pedido.totalUsd) - Number(pedido.abonadoUsd)))}
                      </span>
                    </div>
                    <div className="overflow-x-auto">
                      <table className="w-full text-left border-collapse text-xs">
                        <thead className="bg-slate-100 text-[10px] uppercase text-slate-600">
                          <tr>
                            <th className="py-2 px-3">Fecha Pago</th>
                            <th className="py-2 px-3">Moneda</th>
                            <th className="py-2 px-3 text-right">Monto Original</th>
                            <th className="py-2 px-3 text-right">Tasa</th>
                            <th className="py-2 px-3 text-right">Equivalente USD</th>
                            <th className="py-2 px-3">Referencia</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-slate-100">
                          {(pedido.abonos ?? []).length === 0 ? (
                            <tr><td colSpan={6} className="py-2 px-3 text-slate-400 italic">Sin abonos registrados.</td></tr>
                          ) : (pedido.abonos ?? []).map((abono) => (
                            <tr key={abono.id}>
                              <td className="py-2 px-3">{abono.fechaPago.slice(0, 10)}</td>
                              <td className="py-2 px-3">{abono.moneda}</td>
                              <td className="py-2 px-3 text-right">{formatUsd(abono.montoOriginal)}</td>
                              <td className="py-2 px-3 text-right">{formatUsd(abono.tasaAplicada)}</td>
                              <td className="py-2 px-3 text-right">{formatUsd(abono.equivalenteUsd)}</td>
                              <td className="py-2 px-3">{abono.referencia ?? '-'}</td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          </div>
        )}

        {tab === 'pagos' && (
          <PagosPanel puedeEliminarTodo={usuario.rol === 'ADMIN'} />
        )}

        {tab === 'cargas' && (() => {
          const loteGasto = lotes.find((lote) => lote.id === gastoLoteId);
          const kgVivo = Number(loteKgVivo || 0);
          const kgCanal = Number(loteKgCanal || 0);
          const costoCompra = Number(loteCostoCompra || 0);
          const gastoInicial = Number(loteGastoInicial || 0);
          const rendimiento = kgVivo > 0 ? (kgCanal / kgVivo) * 100 : 0;
          const costoKg = kgCanal > 0 ? (costoCompra + gastoInicial) / kgCanal : 0;
          const lotesFiltrados = lotes.filter((lote) =>
            `${lote.codigo} ${lote.rubro}`.toLowerCase().includes(filtroLotes.trim().toLowerCase())
          );
          const lotesMovimiento = movimientoLoteId === 'TODOS'
            ? lotes
            : lotes.filter((lote) => lote.id === movimientoLoteId);
          const movimientoRows = lotesMovimiento.flatMap((lote) => {
            const rows: Array<{
              fecha: string;
              lote: string;
              tipo: 'COMPRA' | 'GASTO' | 'VENTA' | 'COBRO';
              detalle: string;
              cantidad: number;
              compras: number;
              gastos: number;
              ventas: number;
              cobrado: number;
            }> = [{
              fecha: lote.fechaCarga,
              lote: lote.codigo,
              tipo: 'COMPRA',
              detalle: `Compra ${lote.rubro}`,
              cantidad: Number(lote.kgVivoComprado),
              compras: Number(lote.costoCompraUsd),
              gastos: 0,
              ventas: 0,
              cobrado: 0,
            }];

            if (Number(lote.gastoInicialUsd) > 0) {
              rows.push({
                fecha: lote.fechaCarga,
                lote: lote.codigo,
                tipo: 'GASTO',
                detalle: 'Gasto inicial / flete',
                cantidad: 0,
                compras: 0,
                gastos: Number(lote.gastoInicialUsd),
                ventas: 0,
                cobrado: 0,
              });
            }
            lote.gastos.forEach((gasto) => rows.push({
              fecha: gasto.fecha,
              lote: lote.codigo,
              tipo: 'GASTO',
              detalle: gasto.concepto,
              cantidad: 0,
              compras: 0,
              gastos: Number(gasto.montoUsd),
              ventas: 0,
              cobrado: 0,
            }));
            pedidos.filter((pedido) => pedido.loteId === lote.id).forEach((pedido) => {
              rows.push({
                fecha: pedido.fecha,
                lote: lote.codigo,
                tipo: 'VENTA',
                detalle: `${pedido.cliente} — ${pedido.producto || pedido.otrosCortes || 'Venta'}`,
                cantidad: Number(pedido.cantidad),
                compras: 0,
                gastos: 0,
                ventas: Number(pedido.totalUsd),
                cobrado: 0,
              });
              (pedido.abonos ?? []).forEach((abono) => rows.push({
                fecha: abono.fechaPago,
                lote: lote.codigo,
                tipo: 'COBRO',
                detalle: `${pedido.cliente} — ${abono.referencia || 'Abono'}`,
                cantidad: 0,
                compras: 0,
                gastos: 0,
                ventas: 0,
                cobrado: Number(abono.equivalenteUsd),
              }));
            });
            return rows;
          }).filter((row) => movimientoTipo === 'TODOS' || row.tipo === movimientoTipo)
            .sort((a, b) => a.fecha.localeCompare(b.fecha));

          let gananciaAcumulada = 0;
          let inversionAcumulada = 0;
          const movimientosCalculados = movimientoRows.map((row) => {
            inversionAcumulada += row.compras + row.gastos;
            gananciaAcumulada += row.ventas - row.compras - row.gastos;
            const rentabilidad = inversionAcumulada > 0 ? (gananciaAcumulada / inversionAcumulada) * 100 : 0;
            return { ...row, gananciaAcumulada, rentabilidad };
          });
          const inversionSeleccionada = lotesMovimiento.reduce((acc, lote) => acc + Number(lote.inversionTotal), 0);
          const ingresosSeleccionados = lotesMovimiento.reduce((acc, lote) => acc + Number(lote.ingresosTotales), 0);
          const gastosSeleccionados = lotesMovimiento.reduce((acc, lote) => acc + Number(lote.totalGastos), 0);
          const cobradoSeleccionado = pedidos
            .filter((pedido) => lotesMovimiento.some((lote) => lote.id === pedido.loteId))
            .reduce((acc, pedido) => acc + Number(pedido.abonadoUsd), 0);
          const gananciaSeleccionada = ingresosSeleccionados - inversionSeleccionada;
          const rentabilidadSeleccionada = inversionSeleccionada > 0
            ? (gananciaSeleccionada / inversionSeleccionada) * 100
            : 0;
          const saludSeleccionada = gananciaSeleccionada > 0
            ? 'SALUDABLE'
            : gananciaSeleccionada < 0 ? 'EN RIESGO' : 'NEUTRAL';

          return (
            <div className="space-y-6">
              <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
                <form onSubmit={handleCrearLote} className="bg-white rounded-2xl shadow-sm border border-slate-200 overflow-hidden">
                  <div className="bg-[#1B365D] text-white px-5 py-3.5 flex items-center justify-between">
                    <div>
                      <h2 className="text-sm sm:text-base font-extrabold uppercase tracking-wide">Registrar Carga / Lote</h2>
                      <p className="text-[11px] text-blue-200">Separa kg vivo de kg canal y calcula rentabilidad</p>
                    </div>
                    <span className="text-xs bg-blue-800/80 px-2.5 py-1 rounded-lg font-bold">Lote</span>
                  </div>
                  <div className="p-5 space-y-4">
                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                      <div>
                        <label htmlFor="lote-fecha" className="block text-[11px] font-bold uppercase text-slate-600 mb-1">Fecha Carga *</label>
                        <input id="lote-fecha" type="date" value={loteFecha} onChange={(e) => setLoteFecha(e.target.value)} className="w-full px-3 py-2 text-sm border border-slate-300 rounded-xl" required />
                      </div>
                      <div>
                        <label htmlFor="lote-codigo" className="block text-[11px] font-bold uppercase text-slate-600 mb-1">Código / Lote *</label>
                        <input id="lote-codigo" value={loteCodigo} onChange={(e) => setLoteCodigo(e.target.value)} placeholder="Ej. LOTE-001" className="w-full px-3 py-2 text-sm border border-slate-300 rounded-xl uppercase font-bold" required />
                      </div>
                      <div>
                        <label htmlFor="lote-rubro" className="block text-[11px] font-bold uppercase text-slate-600 mb-1">Rubro *</label>
                        <select id="lote-rubro" value={loteRubro} onChange={(e) => setLoteRubro(e.target.value as LoteCarga['rubro'])} className="w-full px-3 py-2 text-sm border border-slate-300 rounded-xl bg-white">
                          <option value="CARNE">Carne</option><option value="CERDO">Cerdo</option><option value="QUESO">Queso</option>
                        </select>
                      </div>
                    </div>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 bg-slate-50 p-3.5 rounded-xl border border-slate-200">
                      <div><label htmlFor="lote-kg-vivo" className="block text-[11px] font-bold uppercase text-slate-600 mb-1">Kg Vivo Comprado *</label><input id="lote-kg-vivo" type="number" step="0.00001" min="0.00001" value={loteKgVivo} onChange={(e) => setLoteKgVivo(e.target.value)} className="w-full px-3 py-2 text-sm border border-slate-300 rounded-xl bg-white font-bold" required /></div>
                      <div><label htmlFor="lote-kg-canal" className="block text-[11px] font-bold uppercase text-slate-600 mb-1">Kg Canal Total *</label><input id="lote-kg-canal" type="number" step="0.00001" min="0.00001" value={loteKgCanal} onChange={(e) => setLoteKgCanal(e.target.value)} className="w-full px-3 py-2 text-sm border border-slate-300 rounded-xl bg-white font-bold" required /></div>
                    </div>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 bg-slate-50 p-3.5 rounded-xl border border-slate-200">
                      <div><label htmlFor="lote-costo" className="block text-[11px] font-bold uppercase text-slate-600 mb-1">Costo Compra ($) *</label><input id="lote-costo" type="number" step="0.00001" min="0" value={loteCostoCompra} onChange={(e) => setLoteCostoCompra(e.target.value)} className="w-full px-3 py-2 text-sm border border-slate-300 rounded-xl bg-white font-bold" required /></div>
                      <div><label htmlFor="lote-gasto" className="block text-[11px] font-bold uppercase text-slate-600 mb-1">Gasto Inicial / Flete ($)</label><input id="lote-gasto" type="number" step="0.00001" min="0" value={loteGastoInicial} onChange={(e) => setLoteGastoInicial(e.target.value)} className="w-full px-3 py-2 text-sm border border-slate-300 rounded-xl bg-white font-bold" /></div>
                    </div>
                    <div className="bg-blue-50/70 border border-blue-200 rounded-xl p-3 grid grid-cols-2 sm:grid-cols-4 gap-2 text-xs">
                      <div><span className="block text-[10px] font-bold uppercase text-slate-500">Stock Canal Inicial</span><span className="font-extrabold text-[#1B365D]">{formatNumber(kgCanal)} kg</span></div>
                      <div><span className="block text-[10px] font-bold uppercase text-slate-500">Rend. Potencial</span><span className="font-extrabold text-indigo-700">{formatNumber(rendimiento)}%</span></div>
                      <div><span className="block text-[10px] font-bold uppercase text-slate-500">Inversión Inicial</span><span className="font-extrabold text-slate-800">{formatUsd(costoCompra + gastoInicial)}</span></div>
                      <div><span className="block text-[10px] font-bold uppercase text-slate-500">Costo / Kg Canal</span><span className="font-extrabold text-emerald-700">{formatUsd(costoKg)}</span></div>
                    </div>
                  </div>
                  <div className="px-5 py-3 border-t border-slate-200 flex justify-end">
                    <button type="submit" disabled={guardandoLote} className="bg-[#1B365D] hover:bg-blue-900 disabled:opacity-60 text-white font-bold text-sm px-5 py-3 rounded-xl shadow">
                      {guardandoLote ? 'Guardando...' : '+ Registrar Carga / Lote'}
                    </button>
                  </div>
                </form>

                <div className="bg-white rounded-2xl shadow-sm border border-slate-200 overflow-hidden">
                  <div className="bg-rose-800 text-white px-5 py-3.5 flex items-center justify-between">
                    <h2 className="text-sm sm:text-base font-extrabold uppercase tracking-wide">Registro de Gastos por Carga</h2>
                    <span className="text-xs bg-rose-950/70 px-2.5 py-1 rounded-lg font-bold">Gastos</span>
                  </div>
                  <form onSubmit={handleAgregarGasto} className="p-5 space-y-4">
                    <div>
                      <label htmlFor="gasto-lote" className="block text-[11px] font-bold uppercase text-slate-600 mb-1">Seleccionar Lote *</label>
                      <select id="gasto-lote" value={gastoLoteId} onChange={(e) => setGastoLoteId(e.target.value)} className="w-full px-3 py-2 text-sm border border-slate-300 rounded-xl bg-white font-bold">
                        <option value="">Sin cargas registradas</option>
                        {lotes.map((lote) => <option key={lote.id} value={lote.id}>{lote.codigo} — {lote.rubro}</option>)}
                      </select>
                    </div>
                    {loteGasto && (
                      <div className="bg-slate-50 p-3 rounded-xl border border-slate-200 grid grid-cols-2 sm:grid-cols-4 gap-2 text-xs">
                        <div><span className="text-slate-500 block">Ingresos:</span><span className="font-extrabold text-[#1B365D]">{formatUsd(loteGasto.ingresosTotales)}</span></div>
                        <div><span className="text-slate-500 block">Gastos:</span><span className="font-extrabold text-rose-700">{formatUsd(loteGasto.totalGastos)}</span></div>
                        <div><span className="text-slate-500 block">Inversión:</span><span className="font-extrabold">{formatUsd(loteGasto.inversionTotal)}</span></div>
                        <div><span className="text-slate-500 block">Ganancia:</span><span className="font-extrabold text-emerald-700">{formatUsd(loteGasto.gananciaNeta)}</span></div>
                      </div>
                    )}
                    <div className="grid grid-cols-1 sm:grid-cols-12 gap-2.5 bg-rose-50/50 p-3 rounded-xl border border-rose-200/80">
                      <div className="sm:col-span-3"><label htmlFor="gasto-fecha" className="block text-[10px] font-bold uppercase text-slate-600 mb-1">Fecha *</label><input id="gasto-fecha" type="date" value={gastoFecha} onChange={(e) => setGastoFecha(e.target.value)} className="w-full px-2.5 py-2 text-xs border border-slate-300 rounded-xl" required /></div>
                      <div className="sm:col-span-5"><label htmlFor="gasto-concepto" className="block text-[10px] font-bold uppercase text-slate-600 mb-1">Concepto *</label><input id="gasto-concepto" value={gastoConcepto} onChange={(e) => setGastoConcepto(e.target.value)} placeholder="Ej. Transporte" className="w-full px-2.5 py-2 text-xs border border-slate-300 rounded-xl" required /></div>
                      <div className="sm:col-span-2"><label htmlFor="gasto-monto" className="block text-[10px] font-bold uppercase text-slate-600 mb-1">Monto ($) *</label><input id="gasto-monto" type="number" step="0.00001" min="0.00001" value={gastoMonto} onChange={(e) => setGastoMonto(e.target.value)} className="w-full px-2.5 py-2 text-xs border border-slate-300 rounded-xl" required /></div>
                      <div className="sm:col-span-2 flex items-end"><button type="submit" disabled={guardandoGasto} className="w-full bg-rose-700 hover:bg-rose-600 disabled:opacity-60 text-white font-bold text-xs py-2 px-2.5 rounded-xl">{guardandoGasto ? '...' : '+ Gasto'}</button></div>
                    </div>
                    <div className="border border-slate-200 rounded-xl overflow-hidden max-h-44 overflow-y-auto">
                      <table className="w-full text-left border-collapse text-xs">
                        <thead className="bg-slate-100 text-[10px] font-extrabold uppercase text-slate-600"><tr><th className="py-2 px-3">Fecha</th><th className="py-2 px-3">Concepto</th><th className="py-2 px-3 text-right">Monto</th><th className="py-2 px-3 text-center">Quitar</th></tr></thead>
                        <tbody className="divide-y divide-slate-100">
                          {(loteGasto?.gastos ?? []).length === 0 ? <tr><td colSpan={4} className="py-4 px-3 text-center text-slate-400 italic">Sin gastos registrados.</td></tr> : loteGasto?.gastos.map((gasto) => (
                            <tr key={gasto.id}><td className="py-2 px-3">{gasto.fecha.slice(0, 10)}</td><td className="py-2 px-3">{gasto.concepto}</td><td className="py-2 px-3 text-right">{formatUsd(gasto.montoUsd)}</td><td className="py-2 px-3 text-center"><button type="button" onClick={() => void handleEliminarGasto(loteGasto.id, gasto.id)} className="text-rose-700 font-bold">Quitar</button></td></tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  </form>
                </div>
              </div>

              <div className="bg-white rounded-2xl shadow-sm border border-slate-200 overflow-hidden">
                <div className="px-5 py-4 border-b border-slate-200 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                  <div><h3 className="text-sm sm:text-base font-extrabold text-slate-800 uppercase">Control de Cargas, Rendimiento, Stock Canal y Rentabilidad</h3><p className="text-xs text-slate-500">Fórmulas activas con precisión de hasta 5 decimales</p></div>
                  <input value={filtroLotes} onChange={(e) => setFiltroLotes(e.target.value)} placeholder="Buscar lote o rubro..." className="px-3 py-1.5 text-xs sm:text-sm border border-slate-300 rounded-xl" />
                </div>
                <div className="overflow-x-auto">
                  <table className="w-full text-left border-collapse">
                    <thead className="bg-slate-100 border-b border-slate-200 text-[11px] font-extrabold uppercase text-slate-600"><tr><th className="py-3 px-3">Fecha / Lote</th><th className="py-3 px-3">Rubro</th><th className="py-3 px-3 text-right">Kg Vivo</th><th className="py-3 px-3 text-right">Kg Canal</th><th className="py-3 px-3 text-right">Desp.</th><th className="py-3 px-3 text-right">Stock</th><th className="py-3 px-3 text-right">Rendimiento</th><th className="py-3 px-3 text-right">Costo/Kg</th><th className="py-3 px-3 text-right">Ingresos</th><th className="py-3 px-3 text-right">Gastos</th><th className="py-3 px-3 text-right">Ganancia</th><th className="py-3 px-3 text-center">Acción</th></tr></thead>
                    <tbody className="divide-y divide-slate-200 text-xs">
                      {lotesFiltrados.length === 0 ? <tr><td colSpan={12} className="py-4 px-3 text-center text-slate-400 italic">No hay cargas para el filtro seleccionado.</td></tr> : lotesFiltrados.map((lote) => (
                        <tr key={lote.id}>
                          <td className="py-3 px-3"><span className="font-bold">{lote.codigo}</span><span className="block text-[10px] text-slate-500">{lote.fechaCarga.slice(0, 10)}</span></td>
                          <td className="py-3 px-3">{lote.rubro}</td><td className="py-3 px-3 text-right">{formatNumber(lote.kgVivoComprado)}</td><td className="py-3 px-3 text-right">{formatNumber(lote.kgCanalTotal)}</td><td className="py-3 px-3 text-right">{formatNumber(lote.kgCanalDespachado)}</td><td className="py-3 px-3 text-right">{formatNumber(lote.stockDisponibleCanal)}</td><td className="py-3 px-3 text-right">{formatNumber(lote.rendimientoPct)}%</td><td className="py-3 px-3 text-right">{formatUsd(Number(lote.kgCanalTotal) > 0 ? Number(lote.inversionTotal) / Number(lote.kgCanalTotal) : 0)}</td><td className="py-3 px-3 text-right">{formatUsd(lote.ingresosTotales)}</td><td className="py-3 px-3 text-right">{formatUsd(lote.totalGastos)}</td><td className="py-3 px-3 text-right font-bold">{formatUsd(lote.gananciaNeta)}</td><td className="py-3 px-3 text-center">{usuario.rol === 'ADMIN' && <button type="button" onClick={() => void handleEliminarLote(lote)} className="px-2 py-1 rounded-lg bg-rose-100 text-rose-800 font-bold">Eliminar</button>}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>

              <div className="bg-white rounded-2xl shadow-sm border border-slate-200 overflow-hidden">
                <div className="bg-[#1B365D] text-white px-5 py-4 flex flex-col lg:flex-row lg:items-center justify-between gap-3">
                  <div>
                    <h3 className="text-sm sm:text-base font-extrabold uppercase tracking-wide">
                      Detalle de Movimientos por Lote y Salud Financiera
                    </h3>
                    <p className="text-[11px] text-blue-200">
                      Cronología de compras, gastos, ventas y cobros por lote
                    </p>
                  </div>
                  <div className="flex flex-wrap items-center gap-2">
                    <select
                      value={movimientoLoteId}
                      onChange={(e) => setMovimientoLoteId(e.target.value)}
                      className="px-3 py-1.5 text-xs sm:text-sm border border-blue-700 rounded-xl bg-[#112440] text-white font-bold"
                    >
                      <option value="TODOS">Todos los lotes</option>
                      {lotes.map((lote) => (
                        <option key={lote.id} value={lote.id}>{lote.codigo}</option>
                      ))}
                    </select>
                    <select
                      value={movimientoTipo}
                      onChange={(e) => setMovimientoTipo(e.target.value as typeof movimientoTipo)}
                      className="px-3 py-1.5 text-xs sm:text-sm border border-blue-700 rounded-xl bg-[#112440] text-white font-bold"
                    >
                      <option value="TODOS">Todos los movimientos</option>
                      <option value="COMPRA">Compras</option>
                      <option value="GASTO">Gastos</option>
                      <option value="VENTA">Ventas</option>
                      <option value="COBRO">Cobros / Abonos</option>
                    </select>
                  </div>
                </div>

                <div className="p-4 sm:p-5 bg-slate-50 border-b border-slate-200 grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-7 gap-3 text-xs">
                  {[
                    ['Inversión', formatUsd(inversionSeleccionada)],
                    ['Ingresos', formatUsd(ingresosSeleccionados)],
                    ['Gastos', formatUsd(gastosSeleccionados)],
                    ['Cobrado', formatUsd(cobradoSeleccionado)],
                    ['Ganancia', formatUsd(gananciaSeleccionada)],
                    ['Rentabilidad', `${formatNumber(rentabilidadSeleccionada)}%`],
                    ['Salud', saludSeleccionada],
                  ].map(([titulo, valor]) => (
                    <div key={titulo} className="bg-white border border-slate-200 rounded-xl p-3">
                      <span className="block text-[10px] font-bold uppercase text-slate-500">{titulo}</span>
                      <span className={`block mt-1 font-black ${
                        titulo === 'Salud'
                          ? saludSeleccionada === 'SALUDABLE'
                            ? 'text-emerald-700'
                            : saludSeleccionada === 'EN RIESGO' ? 'text-rose-700' : 'text-slate-700'
                          : 'text-[#1B365D]'
                      }`}>{valor}</span>
                    </div>
                  ))}
                </div>

                <div className="overflow-x-auto max-h-[500px]">
                  <table className="w-full text-left border-collapse">
                    <thead className="bg-slate-100 sticky top-0 border-b border-slate-200 text-[10px] sm:text-[11px] font-extrabold uppercase text-slate-600">
                      <tr>
                        <th className="py-3 px-3">Fecha</th>
                        <th className="py-3 px-3">Lote</th>
                        <th className="py-3 px-3 text-center">Tipo</th>
                        <th className="py-3 px-3">Detalle / Cliente</th>
                        <th className="py-3 px-3 text-right">Peso / Cant.</th>
                        <th className="py-3 px-3 text-right">Compras</th>
                        <th className="py-3 px-3 text-right">Gastos</th>
                        <th className="py-3 px-3 text-right">Ventas</th>
                        <th className="py-3 px-3 text-right">Cobrado</th>
                        <th className="py-3 px-3 text-right">Ganancia Acum.</th>
                        <th className="py-3 px-3 text-right">Rentabilidad</th>
                        <th className="py-3 px-3 text-center">Salud</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-200 text-xs">
                      {movimientosCalculados.length === 0 ? (
                        <tr>
                          <td colSpan={12} className="py-4 px-3 text-center text-slate-400 italic">
                            No hay movimientos para los filtros seleccionados.
                          </td>
                        </tr>
                      ) : movimientosCalculados.map((row, index) => (
                        <tr key={`${row.tipo}-${row.fecha}-${row.detalle}-${index}`}>
                          <td className="py-3 px-3">{row.fecha.slice(0, 10)}</td>
                          <td className="py-3 px-3 font-bold">{row.lote}</td>
                          <td className="py-3 px-3 text-center">
                            <span className={`px-2 py-0.5 rounded text-[10px] font-extrabold ${
                              row.tipo === 'COMPRA' ? 'bg-blue-100 text-blue-800'
                                : row.tipo === 'GASTO' ? 'bg-rose-100 text-rose-800'
                                  : row.tipo === 'VENTA' ? 'bg-amber-100 text-amber-800'
                                    : 'bg-emerald-100 text-emerald-800'
                            }`}>{row.tipo}</span>
                          </td>
                          <td className="py-3 px-3">{row.detalle}</td>
                          <td className="py-3 px-3 text-right">{row.cantidad > 0 ? formatNumber(row.cantidad) : '-'}</td>
                          <td className="py-3 px-3 text-right">{row.compras > 0 ? formatUsd(row.compras) : '-'}</td>
                          <td className="py-3 px-3 text-right">{row.gastos > 0 ? formatUsd(row.gastos) : '-'}</td>
                          <td className="py-3 px-3 text-right">{row.ventas > 0 ? formatUsd(row.ventas) : '-'}</td>
                          <td className="py-3 px-3 text-right">{row.cobrado > 0 ? formatUsd(row.cobrado) : '-'}</td>
                          <td className="py-3 px-3 text-right font-bold">{formatUsd(row.gananciaAcumulada)}</td>
                          <td className="py-3 px-3 text-right">{formatNumber(row.rentabilidad)}%</td>
                          <td className="py-3 px-3 text-center">
                            <span className={`px-2 py-0.5 rounded text-[10px] font-extrabold ${
                              row.gananciaAcumulada >= 0 ? 'bg-emerald-100 text-emerald-800' : 'bg-rose-100 text-rose-800'
                            }`}>
                              {row.gananciaAcumulada >= 0 ? 'SALUDABLE' : 'EN RIESGO'}
                            </span>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            </div>
          );
        })()}
      </main>
    </div>
  );
}

export default App;
