import React, { useMemo, useState } from "react";
import { BarChart, Bar, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer, Cell } from "recharts";
import { AlertCircle, CheckCircle2, Clock, FileSpreadsheet, FolderCheck } from "lucide-react";
import { StatCard } from "../../components/controls";
import {
  DOCUMENTO_FIELDS,
  TRIMESTRES,
  exportMicrofilmXlsx,
  getCicloEscolarAnioFin,
  getCicloEscolarLabel,
  getEstadoResumen,
  isMicrofilmAsignado,
} from "../../domain";
import type { DivisionAcademica, RegistroMicrofilm, TrimestreMicrofilm } from "../../domain";

export function MetricasTab({
  registros,
  division = "bachillerato",
}: {
  registros: RegistroMicrofilm[];
  division?: DivisionAcademica;
}) {
  const isLicenciatura = division === "licenciatura";
  const currentCicloLabel = getCicloEscolarLabel(getCicloEscolarAnioFin());
  const [selectedCiclo, setSelectedCiclo] = useState(currentCicloLabel);
  const [selectedTrimestre, setSelectedTrimestre] = useState<TrimestreMicrofilm | "TODOS">("TODOS");
  const [exporting, setExporting] = useState(false);

  const availableCycles = useMemo(() => {
    const nextLabel = getCicloEscolarLabel(getCicloEscolarAnioFin() + 1);
    const set = new Set<string>([currentCicloLabel, nextLabel]);
    for (const r of registros) {
      if (r.ciclo) set.add(r.ciclo);
    }
    set.add(selectedCiclo);
    return Array.from(set).sort();
  }, [currentCicloLabel, registros, selectedCiclo]);

  const cicloRegistros = useMemo(
    () => registros.filter(r => r.ciclo === selectedCiclo),
    [registros, selectedCiclo]
  );

  const displayed = useMemo(
    () =>
      selectedTrimestre === "TODOS"
        ? cicloRegistros
        : cicloRegistros.filter(r => r.trimestre === selectedTrimestre),
    [cicloRegistros, selectedTrimestre]
  );

  const total = displayed.length;
  const completos = displayed.filter(r => getEstadoResumen(r) === "completo").length;
  const sinMicrofilm = displayed.filter(r => !isMicrofilmAsignado(r.numeroMicrofilm)).length;
  const conRechazo = displayed.filter(r => getEstadoResumen(r) === "rechazado").length;
  const pctCompleto = total > 0 ? ((completos / total) * 100).toFixed(0) : "0";

  // Volume by Trimestre (within selected ciclo)
  const trimestreData = useMemo(() => {
    return TRIMESTRES.map(t => {
      const items = cicloRegistros.filter(r => r.trimestre === t);
      return {
        trimestre: t,
        total: items.length,
        completos: items.filter(r => getEstadoResumen(r) === "completo").length,
        sinMicrofilm: items.filter(r => !isMicrofilmAsignado(r.numeroMicrofilm)).length,
        rechazados: items.filter(r => getEstadoResumen(r) === "rechazado").length,
      };
    });
  }, [cicloRegistros]);

  // Productivity by User
  const byUsuario = useMemo(() => {
    const grouped = new Map<string, { usuario: string; total: number; completos: number; sinMicrofilm: number }>();
    for (const r of displayed) {
      const key = r.usuarioResponsable || "SIN USUARIO";
      const cur = grouped.get(key) ?? { usuario: key, total: 0, completos: 0, sinMicrofilm: 0 };
      cur.total += 1;
      if (getEstadoResumen(r) === "completo") cur.completos += 1;
      if (!isMicrofilmAsignado(r.numeroMicrofilm)) cur.sinMicrofilm += 1;
      grouped.set(key, cur);
    }
    return Array.from(grouped.values()).sort((a, b) => b.total - a.total || b.completos - a.completos);
  }, [displayed]);

  // Procedencia & Microfilm distributions
  const uasCount = displayed.filter(r => r.procedencia === "uas").length;
  const noUasCount = total - uasCount;
  const asignadosCount = total - sinMicrofilm;

  // Rejections per document
  const rechazosPorDoc = useMemo(() => {
    return DOCUMENTO_FIELDS.map(doc => {
      const count = displayed.filter(r => r[doc.key] === "rechazado").length;
      return {
        key: doc.key,
        label: doc.label,
        count,
      };
    });
  }, [displayed]);
  const totalRechazosDocs = rechazosPorDoc.reduce((sum, item) => sum + item.count, 0);

  // Ranking by Unidad Academica
  const byUnidad = useMemo(() => {
    const grouped = new Map<string, { clave: string; nombre: string; total: number; completos: number; sinMicrofilm: number; rechazados: number }>();
    for (const r of displayed) {
      const cur = grouped.get(r.unidadClave) ?? {
        clave: r.unidadClave,
        nombre: r.unidadNombre,
        total: 0,
        completos: 0,
        sinMicrofilm: 0,
        rechazados: 0,
      };
      cur.total += 1;
      const estado = getEstadoResumen(r);
      if (estado === "completo") cur.completos += 1;
      if (estado === "rechazado") cur.rechazados += 1;
      if (!isMicrofilmAsignado(r.numeroMicrofilm)) cur.sinMicrofilm += 1;
      grouped.set(r.unidadClave, cur);
    }
    return Array.from(grouped.values()).sort((a, b) => b.total - a.total || b.completos - a.completos);
  }, [displayed]);

  const handleExportExcel = async () => {
    if (displayed.length === 0) return;
    setExporting(true);
    try {
      await exportMicrofilmXlsx(displayed, `metricas_${division}_${selectedCiclo}_${selectedTrimestre}`);
    } finally {
      setExporting(false);
    }
  };

  return (
    <div className="flex flex-col gap-5">
      {/* Top Controls */}
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h2 className="text-xl font-bold text-foreground tracking-tight">
            Métricas de Microfilm
          </h2>
          <p className="text-xs text-muted-foreground mt-0.5">
            {isLicenciatura ? "Nivel Licenciatura" : "Nivel Bachillerato"} &mdash; Sector Sur ({selectedCiclo})
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <select
            value={selectedCiclo}
            onChange={e => setSelectedCiclo(e.target.value)}
            className="h-9 px-3 bg-card border border-border rounded-lg text-xs font-bold text-foreground focus:outline-none focus:ring-2 focus:ring-amber-400/25 shadow-sm"
          >
            {availableCycles.map(c => (
              <option key={c} value={c}>
                Ciclo Escolar {c}
              </option>
            ))}
          </select>

          <select
            value={selectedTrimestre}
            onChange={e => setSelectedTrimestre(e.target.value as TrimestreMicrofilm | "TODOS")}
            className="h-9 px-3 bg-card border border-border rounded-lg text-xs text-foreground focus:outline-none focus:ring-2 focus:ring-amber-400/25 shadow-sm"
          >
            <option value="TODOS">Todo el Ciclo</option>
            {TRIMESTRES.map(t => (
              <option key={t} value={t}>
                {t}
              </option>
            ))}
          </select>

          <button
            type="button"
            onClick={() => void handleExportExcel()}
            disabled={exporting || displayed.length === 0}
            className="h-9 px-4 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold flex items-center gap-2 transition-colors disabled:opacity-50 shadow-sm"
          >
            <FileSpreadsheet className="w-3.5 h-3.5" />
            {exporting ? "Generando..." : "Exportar Excel (13 col)"}
          </button>
        </div>
      </div>

      {/* KPI Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <StatCard
          label="Total Expedientes"
          value={String(total)}
          sub={selectedTrimestre === "TODOS" ? `Ciclo ${selectedCiclo}` : selectedTrimestre}
          icon={FolderCheck}
          color="blue"
        />
        <StatCard
          label="Completos"
          value={`${completos} (${pctCompleto}%)`}
          sub="5 docs aceptados y con microfilm"
          icon={CheckCircle2}
          color="emerald"
        />
        <StatCard
          label="Sin Microfilm"
          value={String(sinMicrofilm)}
          sub="Pendientes de folio asignado"
          icon={Clock}
          color="amber"
        />
        <StatCard
          label="Con Rechazo"
          value={String(conRechazo)}
          sub="Con al menos 1 documento rechazado"
          icon={AlertCircle}
          color="purple"
        />
      </div>

      {/* Trimestre Chart */}
      <div className="bg-card border border-border rounded-2xl p-5 shadow-sm">
        <h3 className="text-sm font-bold text-foreground mb-1">
          Volumen por Trimestre (Ciclo {selectedCiclo})
        </h3>
        <p className="text-xs text-muted-foreground mb-4">
          Expedientes capturados en cada trimestre del ciclo escolar
        </p>
        <div className="h-60 w-full">
          <ResponsiveContainer width="100%" height="100%">
            <BarChart data={trimestreData} margin={{ top: 10, right: 10, left: -15, bottom: 0 }}>
              <CartesianGrid strokeDasharray="3 3" vertical={false} opacity={0.15} />
              <XAxis dataKey="trimestre" tick={{ fontSize: 11 }} tickLine={false} />
              <YAxis allowDecimals={false} tick={{ fontSize: 11 }} tickLine={false} />
              <Tooltip
                content={({ active, payload }) => {
                  if (active && payload && payload.length) {
                    const data = payload[0].payload;
                    return (
                      <div className="bg-card border border-border p-3 rounded-xl shadow-xl text-xs space-y-1">
                        <p className="font-bold text-foreground">{data.trimestre}</p>
                        <p className="text-amber-500 font-semibold">Total: {data.total}</p>
                        <p className="text-emerald-500">Completos: {data.completos}</p>
                        <p className="text-muted-foreground">Sin microfilm: {data.sinMicrofilm}</p>
                        <p className="text-red-500">Con rechazo: {data.rechazados}</p>
                      </div>
                    );
                  }
                  return null;
                }}
              />
              <Bar dataKey="total" radius={[6, 6, 0, 0]}>
                {trimestreData.map(entry => (
                  <Cell
                    key={entry.trimestre}
                    fill={entry.trimestre === selectedTrimestre ? "#f59e0b" : "#3b82f6"}
                  />
                ))}
              </Bar>
            </BarChart>
          </ResponsiveContainer>
        </div>
      </div>

      {/* Grid: Unidad Ranking & Breakdowns */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-5">
        {/* Ranking por Unidad Académica */}
        <div className="lg:col-span-2 bg-card border border-border rounded-2xl p-5 shadow-sm">
          <div className="flex items-center justify-between mb-4">
            <div>
              <h3 className="text-sm font-bold text-foreground">
                Expedientes por Unidad Académica
              </h3>
              <p className="text-xs text-muted-foreground mt-0.5">
                {isLicenciatura ? "Ranking de facultades del Sector Sur" : "Ranking de preparatorias del Sector Sur"}
              </p>
            </div>
            <span className="font-mono text-xs text-muted-foreground font-semibold">
              {byUnidad.length} {isLicenciatura ? "facultades" : "preparatorias"}
            </span>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-xs text-left">
              <thead className="border-b border-border text-[10px] uppercase font-bold text-muted-foreground">
                <tr>
                  <th className="pb-2">Clave</th>
                  <th className="pb-2">{isLicenciatura ? "Facultad / Unidad" : "Preparatoria"}</th>
                  <th className="pb-2 text-center">Total</th>
                  <th className="pb-2 text-center">Completos</th>
                  <th className="pb-2 text-center">Sin Microfilm</th>
                  <th className="pb-2 text-center">Rechazo</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border/40">
                {byUnidad.length === 0 ? (
                  <tr>
                    <td colSpan={6} className="py-8 text-center text-muted-foreground">
                      No hay registros para este periodo.
                    </td>
                  </tr>
                ) : (
                  byUnidad.map(u => (
                    <tr key={u.clave} className="hover:bg-secondary/30 transition-colors">
                      <td className="py-2.5 font-mono font-bold text-amber-500">{u.clave}</td>
                      <td className="py-2.5 font-semibold text-foreground">{u.nombre}</td>
                      <td className="py-2.5 text-center font-mono font-bold">{u.total}</td>
                      <td className="py-2.5 text-center font-mono text-emerald-500 font-bold">{u.completos}</td>
                      <td className="py-2.5 text-center font-mono text-amber-500 font-bold">{u.sinMicrofilm}</td>
                      <td className="py-2.5 text-center font-mono text-red-500 font-bold">{u.rechazados}</td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>

        {/* Right Column: Usuario, Procedencia/Microfilm, Rechazos por documento */}
        <div className="space-y-5">
          {/* Productividad por encargada */}
          <div className="bg-card border border-border rounded-2xl p-5 shadow-sm">
            <h3 className="text-sm font-bold text-foreground mb-1">
              Productividad por Usuario
            </h3>
            <p className="text-xs text-muted-foreground mb-4">
              Expedientes atendidos por responsable
            </p>
            <div className="space-y-3">
              {byUsuario.length === 0 ? (
                <p className="text-xs text-muted-foreground">Sin registros en el periodo.</p>
              ) : (
                byUsuario.map(u => {
                  const pct = total > 0 ? ((u.total / total) * 100).toFixed(0) : "0";
                  return (
                    <div key={u.usuario} className="space-y-1">
                      <div className="flex justify-between gap-2 text-xs font-semibold">
                        <span className="text-foreground truncate">{u.usuario}</span>
                        <span className="font-mono text-muted-foreground flex-shrink-0">
                          {u.total} ({pct}%)
                        </span>
                      </div>
                      <div className="w-full h-2 rounded-full bg-secondary overflow-hidden">
                        <div className="h-full bg-amber-400 rounded-full" style={{ width: `${pct}%` }} />
                      </div>
                    </div>
                  );
                })
              )}
            </div>
          </div>

          {/* Procedencia y Asignación de Microfilm */}
          <div className="bg-card border border-border rounded-2xl p-5 shadow-sm space-y-3">
            <h3 className="text-sm font-bold text-foreground">
              Procedencia y Asignación
            </h3>
            <div className="space-y-2.5">
              {[
                { label: "UAS", count: uasCount, color: "bg-blue-500" },
                { label: "NO UAS", count: noUasCount, color: "bg-purple-500" },
                { label: "Microfilm Asignado", count: asignadosCount, color: "bg-emerald-500" },
                { label: "Sin Asignar", count: sinMicrofilm, color: "bg-amber-400" },
              ].map(item => {
                const pct = total > 0 ? ((item.count / total) * 100).toFixed(0) : "0";
                return (
                  <div key={item.label} className="space-y-1">
                    <div className="flex justify-between text-xs font-semibold">
                      <span className="text-foreground">{item.label}</span>
                      <span className="font-mono text-muted-foreground">
                        {item.count} ({pct}%)
                      </span>
                    </div>
                    <div className="w-full h-2 rounded-full bg-secondary overflow-hidden">
                      <div className={`h-full ${item.color} rounded-full`} style={{ width: `${pct}%` }} />
                    </div>
                  </div>
                );
              })}
            </div>
          </div>

          {/* Desglose de rechazos por documento */}
          <div className="bg-card border border-border rounded-2xl p-5 shadow-sm">
            <div className="flex items-center justify-between mb-1">
              <h3 className="text-sm font-bold text-foreground">
                Rechazos por Documento
              </h3>
              <span className="font-mono text-xs font-bold text-red-500">{totalRechazosDocs}</span>
            </div>
            <p className="text-xs text-muted-foreground mb-4">
              Incidencias detectadas en los 5 documentos
            </p>
            <div className="space-y-2.5">
              {rechazosPorDoc.map(doc => {
                const pct = total > 0 ? ((doc.count / total) * 100).toFixed(0) : "0";
                return (
                  <div key={doc.key} className="space-y-1">
                    <div className="flex justify-between text-xs font-semibold">
                      <span className="text-foreground">{doc.label}</span>
                      <span className="font-mono text-red-500">{doc.count}</span>
                    </div>
                    <div className="w-full h-2 rounded-full bg-secondary overflow-hidden">
                      <div className="h-full bg-red-500 rounded-full" style={{ width: `${pct}%` }} />
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
