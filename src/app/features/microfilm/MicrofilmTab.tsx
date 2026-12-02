import React, { useEffect, useMemo, useState } from "react";
import { createPortal } from "react-dom";
import {
  AlertTriangle,
  Check,
  CheckCheck,
  FileSpreadsheet,
  MessageSquareText,
  Pencil,
  Save,
  Search,
  Sparkles,
  Trash2,
  UserPlus,
  X,
} from "lucide-react";
import { CustomSelect } from "../../components/controls";
import {
  DOCUMENTO_FIELDS,
  FACULTADES_LICENCIATURA,
  MICROFILM_SIN_ASIGNAR,
  PREPARATORIAS,
  TRIMESTRES,
  cleanStr,
  exportMicrofilmCsv,
  exportMicrofilmXlsx,
  getCicloEscolarAnioFin,
  getCicloEscolarLabel,
  getCurrentTrimestre,
  getDivisionFromClave,
  getEstadoResumen,
  isMicrofilmAsignado,
  isUnidadAsignada,
  matchesAsignaciones,
  normalizeNumeroMicrofilm,
  sugerirNumeroMicrofilm,
} from "../../domain";
import type {
  Account,
  Catalogos,
  DivisionAcademica,
  EstadoDocumento,
  Procedencia,
  RegistroMicrofilm,
  RegistroMicrofilmBulkChanges,
  TrimestreMicrofilm,
  UsuarioAsignacion,
} from "../../domain";

// -- Styled checkbox ------------------------------------------------------------

function Checkbox({
  checked,
  indeterminate,
  onChange,
}: {
  checked: boolean;
  indeterminate?: boolean;
  onChange: (checked: boolean) => void;
}) {
  return (
    <button
      type="button"
      onClick={() => onChange(!checked)}
      className={`w-4 h-4 rounded flex items-center justify-center flex-shrink-0 border transition-colors ${
        checked || indeterminate
          ? "bg-amber-400 border-amber-400"
          : "bg-card border-border hover:border-amber-400/60"
      }`}
    >
      {indeterminate && !checked ? (
        <span className="w-2 h-0.5 rounded-full bg-white" />
      ) : checked ? (
        <Check className="w-2.5 h-2.5 text-slate-900" strokeWidth={3} />
      ) : null}
    </button>
  );
}

// -- Badges & Status Helpers ----------------------------------------------------

function DocStatusBadge({ status }: { status: EstadoDocumento }) {
  const cls =
    status === "aceptado"
      ? "bg-emerald-500/10 text-emerald-600 dark:text-emerald-300 border-emerald-500/20"
      : status === "rechazado"
        ? "bg-red-500/10 text-red-600 dark:text-red-300 border-red-500/20"
        : "bg-amber-500/10 text-amber-600 dark:text-amber-300 border-amber-500/20";

  return (
    <span className={`inline-flex items-center justify-center rounded-full border px-2 py-0.5 text-[10px] font-bold lowercase ${cls}`}>
      {status}
    </span>
  );
}

function ProcedenciaBadge({ procedencia }: { procedencia: Procedencia }) {
  const isUas = procedencia === "uas";
  return (
    <span
      className={`inline-flex items-center justify-center rounded-full border px-2 py-0.5 text-[10px] font-bold uppercase ${
        isUas
          ? "bg-blue-500/10 text-blue-600 dark:text-blue-300 border-blue-500/20"
          : "bg-purple-500/10 text-purple-600 dark:text-purple-300 border-purple-500/20"
      }`}
    >
      {procedencia}
    </span>
  );
}

function emptyRegistro(
  ciclo: string,
  trimestre: TrimestreMicrofilm,
  catalogos: Catalogos | undefined,
  division: DivisionAcademica,
  account: Account,
  divisionAsignaciones: UsuarioAsignacion[] = []
): RegistroMicrofilm {
  const fallbackList = division === "licenciatura" ? FACULTADES_LICENCIATURA : PREPARATORIAS;
  const units = catalogos?.unidades?.length ? catalogos.unidades : fallbackList;
  const firstAssigned = divisionAsignaciones[0];
  const defaultUnit =
    (firstAssigned ? units.find(u => u.clave === firstAssigned.unidadClave) : undefined) ??
    units[0] ??
    fallbackList[0];
  const defaultPrograma =
    firstAssigned?.programa && defaultUnit.programas.includes(firstAssigned.programa)
      ? firstAssigned.programa
      : defaultUnit.programas[0] ?? "";

  return {
    id: `new-${Date.now()}`,
    division,
    unidadClave: defaultUnit.clave,
    unidadNombre: defaultUnit.nombre,
    programa: defaultPrograma,
    nombreAlumno: "",
    procedencia: "uas",
    numeroCuenta: "",
    numeroFolio: "",
    actaEstado: "pendiente",
    certificadoEstado: "pendiente",
    dictamenEstado: "pendiente",
    consentimientoEstado: "pendiente",
    protestaEstado: "pendiente",
    numeroMicrofilm: MICROFILM_SIN_ASIGNAR,
    usuarioResponsable: (account.displayName || "ADMIN").trim().toUpperCase(),
    usuarioId: account.id ?? null,
    ciclo,
    trimestre,
    observaciones: "",
  };
}

// -- Delete Confirmation Modal --------------------------------------------------

function ConfirmDeleteModal({
  registro,
  onCancel,
  onConfirm,
}: {
  registro: RegistroMicrofilm;
  onCancel: () => void;
  onConfirm: () => Promise<void>;
}) {
  const [deleting, setDeleting] = useState(false);

  const handleConfirm = async () => {
    setDeleting(true);
    try {
      await onConfirm();
      onCancel();
    } finally {
      setDeleting(false);
    }
  };

  if (typeof document === "undefined") return null;

  return createPortal(
    <div
      className="fixed inset-0 z-50 bg-background/75 backdrop-blur-sm flex items-center justify-center p-5 app-overlay-in"
      onMouseDown={e => {
        if (e.target === e.currentTarget && !deleting) onCancel();
      }}
    >
      <div className="w-full max-w-md bg-card border border-red-500/25 rounded-2xl shadow-2xl overflow-hidden app-modal-in">
        <div className="px-5 py-4 border-b border-border flex items-center gap-3">
          <div className="w-9 h-9 rounded-lg bg-red-500/10 text-red-500 flex items-center justify-center flex-shrink-0">
            <AlertTriangle className="w-4 h-4" />
          </div>
          <div className="min-w-0">
            <h3 className="text-sm font-bold text-foreground">Eliminar expediente</h3>
            <p className="text-xs text-muted-foreground truncate">{registro.nombreAlumno}</p>
          </div>
        </div>
        <div className="p-5 text-xs text-muted-foreground leading-relaxed">
          ¿Seguro que deseas eliminar este expediente de microfilm? Esta acción quitará el registro de la base de datos y no se puede deshacer.
        </div>
        <div className="px-5 py-3.5 border-t border-border bg-secondary/20 flex justify-end gap-2">
          <button
            type="button"
            disabled={deleting}
            onClick={onCancel}
            className="h-9 px-4 rounded-lg border border-border bg-card text-xs font-semibold text-foreground hover:bg-secondary transition-colors"
          >
            Cancelar
          </button>
          <button
            type="button"
            disabled={deleting}
            onClick={() => void handleConfirm()}
            className="h-9 px-4 rounded-lg bg-red-500 hover:bg-red-600 disabled:opacity-60 text-white text-xs font-bold flex items-center gap-1.5 transition-colors"
          >
            <Trash2 className="w-3.5 h-3.5" />
            {deleting ? "Eliminando..." : "Eliminar"}
          </button>
        </div>
      </div>
    </div>,
    document.body
  );
}

// -- 3-Block Capture / Edit Modal -----------------------------------------------

function EditModal({
  registro,
  ciclo,
  trimestre,
  availableCycles,
  catalogos,
  division,
  account,
  divisionAsignaciones,
  allDivisionRegistros,
  onSave,
  onClose,
}: {
  registro: RegistroMicrofilm | null;
  ciclo: string;
  trimestre: TrimestreMicrofilm;
  availableCycles: string[];
  catalogos?: Catalogos;
  division: DivisionAcademica;
  account: Account;
  divisionAsignaciones: UsuarioAsignacion[];
  allDivisionRegistros: RegistroMicrofilm[];
  onSave: (r: RegistroMicrofilm) => Promise<void> | void;
  onClose: () => void;
}) {
  const isNew = !registro;
  const isAdmin = account.role === "admin";
  const isLicenciatura = division === "licenciatura";
  const fallbackList = isLicenciatura ? FACULTADES_LICENCIATURA : PREPARATORIAS;
  const units = catalogos?.unidades?.length ? catalogos.unidades : fallbackList;

  const [form, setForm] = useState<RegistroMicrofilm>(() =>
    registro
      ? { ...registro }
      : emptyRegistro(ciclo, trimestre, catalogos, division, account, divisionAsignaciones)
  );
  const [closing, setClosing] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");

  const requestClose = () => {
    if (closing || saving) return;
    setClosing(true);
    window.setTimeout(onClose, 140);
  };

  const selectedUnit = useMemo(
    () => units.find(u => u.clave === form.unidadClave) ?? units[0],
    [form.unidadClave, units]
  );

  const unitOptions = useMemo(() => {
    const assigned = units.filter(u => isUnidadAsignada(u.clave, divisionAsignaciones));
    const others = units.filter(u => !isUnidadAsignada(u.clave, divisionAsignaciones));
    return [
      ...assigned.map(u => ({ label: `★ ${u.clave} - ${u.nombre}`, value: u.clave })),
      ...others.map(u => ({ label: `${u.clave} - ${u.nombre}`, value: u.clave })),
    ];
  }, [divisionAsignaciones, units]);

  const programaOptions = useMemo(() => {
    const base = selectedUnit?.programas ?? [];
    if (form.programa && !base.includes(form.programa)) {
      return [form.programa, ...base];
    }
    return base;
  }, [form.programa, selectedUnit]);

  const cycleOptions = useMemo(() => {
    const set = new Set(availableCycles);
    if (form.ciclo) set.add(form.ciclo);
    return Array.from(set).sort();
  }, [availableCycles, form.ciclo]);

  const handleUnidadChange = (clave: string) => {
    const nextUnit = units.find(u => u.clave === clave);
    setForm(prev => {
      const validPrograma =
        nextUnit?.programas.includes(prev.programa)
          ? prev.programa
          : nextUnit?.programas[0] ?? "";
      return {
        ...prev,
        unidadClave: clave,
        unidadNombre: nextUnit?.nombre ?? prev.unidadNombre,
        programa: validPrograma,
      };
    });
  };

  const handleAcceptAllFive = () => {
    setForm(prev => ({
      ...prev,
      actaEstado: "aceptado",
      certificadoEstado: "aceptado",
      dictamenEstado: "aceptado",
      consentimientoEstado: "aceptado",
      protestaEstado: "aceptado",
    }));
  };

  const handleSuggestMicrofilm = () => {
    const suggested = sugerirNumeroMicrofilm(allDivisionRegistros, form.unidadClave);
    if (suggested) {
      setForm(prev => ({ ...prev, numeroMicrofilm: suggested }));
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!form.nombreAlumno.trim()) {
      setError("El nombre del alumno es obligatorio.");
      return;
    }
    if (!form.unidadClave.trim()) {
      setError("Selecciona una Unidad Académica.");
      return;
    }

    setSaving(true);
    setError("");
    try {
      await onSave({
        ...form,
        nombreAlumno: form.nombreAlumno.trim().toUpperCase(),
        numeroCuenta: form.numeroCuenta.trim(),
        numeroFolio: form.numeroFolio.trim(),
        numeroMicrofilm: normalizeNumeroMicrofilm(form.numeroMicrofilm),
        usuarioResponsable: (form.usuarioResponsable || account.displayName || "ADMIN").trim().toUpperCase(),
        observaciones: form.observaciones.trim(),
      });
      requestClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : "No se pudo guardar el registro.");
      setSaving(false);
    }
  };

  if (typeof document === "undefined") return null;

  return createPortal(
    <div
      className={`fixed inset-0 z-50 bg-background/75 backdrop-blur-sm flex items-center justify-center p-4 ${
        closing ? "app-overlay-out" : "app-overlay-in"
      }`}
      onMouseDown={e => {
        if (e.target === e.currentTarget) requestClose();
      }}
    >
      <form
        onSubmit={handleSubmit}
        className={`w-full max-w-3xl max-h-[90vh] bg-card border border-border rounded-2xl shadow-2xl flex flex-col overflow-hidden ${
          closing ? "app-modal-out" : "app-modal-in"
        }`}
      >
        {/* Header */}
        <div className="px-6 py-4 border-b border-border flex items-center justify-between flex-shrink-0">
          <div>
            <h2 className="text-base font-bold text-foreground">
              {isNew ? "Nuevo Expediente de Microfilm" : "Editar Expediente de Microfilm"}
            </h2>
            <p className="text-xs text-muted-foreground mt-0.5">
              Nivel {isLicenciatura ? "Licenciatura" : "Bachillerato"} &middot; Seguimiento documental interno
            </p>
          </div>
          <button
            type="button"
            onClick={requestClose}
            className="w-8 h-8 rounded-lg text-muted-foreground hover:text-foreground hover:bg-secondary flex items-center justify-center transition-colors"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Body */}
        <div className="flex-1 overflow-y-auto p-6 space-y-6">
          {/* Bloque 1: Solicitante y Adscripción */}
          <section className="space-y-3.5">
            <div className="flex items-center gap-2">
              <span className="w-6 h-6 rounded-full bg-amber-400/15 text-amber-500 text-xs font-bold flex items-center justify-center">
                1
              </span>
              <h3 className="text-xs font-bold uppercase tracking-wider text-foreground">
                Solicitante y Adscripción
              </h3>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-12 gap-3.5">
              <div className="md:col-span-8 flex flex-col gap-1.5">
                <label className="text-[10px] font-bold uppercase tracking-widest text-muted-foreground">
                  Nombre del Alumno <span className="text-amber-500">*</span>
                </label>
                <input
                  value={form.nombreAlumno}
                  onChange={e => {
                    setError("");
                    setForm(prev => ({ ...prev, nombreAlumno: e.target.value.toUpperCase() }));
                  }}
                  placeholder="APELLIDOS Y NOMBRE(S)"
                  required
                  className="h-9 bg-secondary/60 border border-border rounded-lg px-3 text-xs font-semibold text-foreground placeholder:text-muted-foreground/40 focus:outline-none focus:ring-2 focus:ring-amber-400/25 focus:border-amber-400/40"
                />
              </div>

              <div className="md:col-span-4 flex flex-col gap-1.5">
                <label className="text-[10px] font-bold uppercase tracking-widest text-muted-foreground">
                  Procedencia <span className="text-amber-500">*</span>
                </label>
                <div className="grid grid-cols-2 gap-1 h-9 bg-secondary/60 border border-border rounded-lg p-1">
                  {(["uas", "no uas"] as const).map(proc => {
                    const active = form.procedencia === proc;
                    return (
                      <button
                        key={proc}
                        type="button"
                        onClick={() => setForm(prev => ({ ...prev, procedencia: proc }))}
                        className={`rounded-md text-[11px] font-bold uppercase transition-all ${
                          active
                            ? "bg-amber-400 text-slate-900 shadow-xs"
                            : "text-muted-foreground hover:text-foreground"
                        }`}
                      >
                        {proc}
                      </button>
                    );
                  })}
                </div>
              </div>

              <div className="md:col-span-3 flex flex-col gap-1.5">
                <label className="text-[10px] font-bold uppercase tracking-widest text-muted-foreground">
                  N° Cuenta (sin guion)
                </label>
                <input
                  value={form.numeroCuenta}
                  onChange={e =>
                    setForm(prev => ({
                      ...prev,
                      numeroCuenta: e.target.value.replace(/\D/g, "").slice(0, 12),
                    }))
                  }
                  placeholder="19450123"
                  className="h-9 bg-secondary/60 border border-border rounded-lg px-3 text-xs font-mono font-bold text-foreground placeholder:text-muted-foreground/40 focus:outline-none focus:ring-2 focus:ring-amber-400/25"
                />
              </div>

              <div className="md:col-span-3 flex flex-col gap-1.5">
                <label className="text-[10px] font-bold uppercase tracking-widest text-muted-foreground">
                  N° Folio
                </label>
                <input
                  value={form.numeroFolio}
                  onChange={e => setForm(prev => ({ ...prev, numeroFolio: e.target.value.toUpperCase() }))}
                  placeholder="F-2026-001"
                  className="h-9 bg-secondary/60 border border-border rounded-lg px-3 text-xs font-mono text-foreground placeholder:text-muted-foreground/40 focus:outline-none focus:ring-2 focus:ring-amber-400/25"
                />
              </div>

              <div className="md:col-span-6 flex flex-col gap-1.5">
                <label className="text-[10px] font-bold uppercase tracking-widest text-muted-foreground">
                  {isLicenciatura ? "Facultad / Unidad Académica" : "Preparatoria / Unidad Académica"}{" "}
                  <span className="text-amber-500">*</span>
                </label>
                <CustomSelect
                  size="sm"
                  searchable
                  searchPlaceholder="Buscar por clave o nombre..."
                  value={form.unidadClave}
                  onChange={handleUnidadChange}
                  options={unitOptions}
                  className="[&_button]:h-9 [&_button]:bg-secondary/60"
                />
              </div>

              <div className="md:col-span-12 flex flex-col gap-1.5">
                <label className="text-[10px] font-bold uppercase tracking-widest text-muted-foreground">
                  {isLicenciatura ? "Carrera / Programa" : "Modalidad / Programa"}
                </label>
                {programaOptions.length > 0 ? (
                  <CustomSelect
                    size="sm"
                    searchable={programaOptions.length > 5}
                    value={form.programa}
                    onChange={value => setForm(prev => ({ ...prev, programa: value }))}
                    options={programaOptions}
                    className="[&_button]:h-9 [&_button]:bg-secondary/60"
                  />
                ) : (
                  <input
                    value={form.programa}
                    onChange={e => setForm(prev => ({ ...prev, programa: e.target.value }))}
                    placeholder="Programa o modalidad"
                    className="h-9 bg-secondary/60 border border-border rounded-lg px-3 text-xs text-foreground focus:outline-none focus:ring-2 focus:ring-amber-400/25"
                  />
                )}
              </div>
            </div>
          </section>

          {/* Bloque 2: Revisión de 5 Documentos */}
          <section className="space-y-3 pt-2 border-t border-border">
            <div className="flex items-center justify-between gap-3">
              <div className="flex items-center gap-2">
                <span className="w-6 h-6 rounded-full bg-amber-400/15 text-amber-500 text-xs font-bold flex items-center justify-center">
                  2
                </span>
                <h3 className="text-xs font-bold uppercase tracking-wider text-foreground">
                  Revisión de 5 Documentos
                </h3>
              </div>
              <button
                type="button"
                onClick={handleAcceptAllFive}
                className="h-7 px-3 rounded-lg bg-emerald-500/10 hover:bg-emerald-500/20 border border-emerald-500/25 text-[11px] font-bold text-emerald-600 dark:text-emerald-300 flex items-center gap-1.5 transition-colors"
              >
                <CheckCheck className="w-3.5 h-3.5" />
                Aceptar los 5
              </button>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5">
              {DOCUMENTO_FIELDS.map(doc => {
                const currentVal = form[doc.key];
                return (
                  <div
                    key={doc.key}
                    className="rounded-xl border border-border bg-secondary/25 p-2.5 space-y-2"
                  >
                    <p className="text-[10px] font-bold uppercase tracking-wider text-muted-foreground">
                      {doc.label}
                    </p>
                    <div className="grid grid-cols-3 gap-1">
                      {(["pendiente", "aceptado", "rechazado"] as const).map(estado => {
                        const active = currentVal === estado;
                        const activeCls =
                          estado === "aceptado"
                            ? "bg-emerald-500 text-white shadow-xs"
                            : estado === "rechazado"
                              ? "bg-red-500 text-white shadow-xs"
                              : "bg-amber-400 text-slate-900 shadow-xs";
                        return (
                          <button
                            key={estado}
                            type="button"
                            onClick={() => setForm(prev => ({ ...prev, [doc.key]: estado }))}
                            className={`h-7 rounded-md text-[10px] font-bold capitalize transition-all ${
                              active
                                ? activeCls
                                : "bg-card border border-border/60 text-muted-foreground hover:text-foreground"
                            }`}
                          >
                            {estado === "pendiente" ? "Pend." : estado === "aceptado" ? "Acep." : "Rech."}
                          </button>
                        );
                      })}
                    </div>
                  </div>
                );
              })}
            </div>
          </section>

          {/* Bloque 3: Microfilm y Periodo */}
          <section className="space-y-3.5 pt-2 border-t border-border">
            <div className="flex items-center gap-2">
              <span className="w-6 h-6 rounded-full bg-amber-400/15 text-amber-500 text-xs font-bold flex items-center justify-center">
                3
              </span>
              <h3 className="text-xs font-bold uppercase tracking-wider text-foreground">
                Microfilm y Periodo
              </h3>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-12 gap-3.5">
              <div className="md:col-span-6 flex flex-col gap-1.5">
                <label className="text-[10px] font-bold uppercase tracking-widest text-muted-foreground">
                  N° Microfilm
                </label>
                <div className="flex gap-1.5">
                  <input
                    value={form.numeroMicrofilm}
                    onChange={e => setForm(prev => ({ ...prev, numeroMicrofilm: e.target.value }))}
                    placeholder="sin asignar"
                    className="flex-1 h-9 bg-secondary/60 border border-border rounded-lg px-3 text-xs font-mono font-bold text-foreground focus:outline-none focus:ring-2 focus:ring-amber-400/25"
                  />
                  <button
                    type="button"
                    onClick={handleSuggestMicrofilm}
                    title="Sugerir siguiente folio consecutivo para esta unidad"
                    className="h-9 px-2.5 rounded-lg bg-amber-400/15 hover:bg-amber-400/25 border border-amber-400/30 text-[11px] font-bold text-amber-600 dark:text-amber-300 flex items-center gap-1 transition-colors flex-shrink-0"
                  >
                    <Sparkles className="w-3.5 h-3.5" />
                    Sugerir
                  </button>
                  <button
                    type="button"
                    onClick={() => setForm(prev => ({ ...prev, numeroMicrofilm: MICROFILM_SIN_ASIGNAR }))}
                    className="h-9 px-2.5 rounded-lg border border-border bg-card hover:bg-secondary text-[11px] font-semibold text-muted-foreground hover:text-foreground transition-colors flex-shrink-0"
                  >
                    Sin asignar
                  </button>
                </div>
              </div>

              <div className="md:col-span-2 flex flex-col gap-1.5">
                <label className="text-[10px] font-bold uppercase tracking-widest text-muted-foreground">
                  Usuario
                </label>
                <input
                  value={form.usuarioResponsable}
                  disabled={!isAdmin}
                  onChange={e => setForm(prev => ({ ...prev, usuarioResponsable: e.target.value.toUpperCase() }))}
                  className="h-9 bg-secondary/60 border border-border rounded-lg px-3 text-xs font-bold text-foreground disabled:opacity-60 focus:outline-none focus:ring-2 focus:ring-amber-400/25"
                />
              </div>

              <div className="md:col-span-2 flex flex-col gap-1.5">
                <label className="text-[10px] font-bold uppercase tracking-widest text-muted-foreground">
                  Ciclo
                </label>
                <CustomSelect
                  size="sm"
                  value={form.ciclo}
                  onChange={value => setForm(prev => ({ ...prev, ciclo: value }))}
                  options={cycleOptions}
                  className="[&_button]:h-9 [&_button]:bg-secondary/60"
                />
              </div>

              <div className="md:col-span-2 flex flex-col gap-1.5">
                <label className="text-[10px] font-bold uppercase tracking-widest text-muted-foreground">
                  Trimestre
                </label>
                <CustomSelect
                  size="sm"
                  value={form.trimestre}
                  onChange={value => setForm(prev => ({ ...prev, trimestre: value as TrimestreMicrofilm }))}
                  options={TRIMESTRES}
                  className="[&_button]:h-9 [&_button]:bg-secondary/60"
                />
              </div>

              <div className="md:col-span-12 flex flex-col gap-1.5">
                <label className="text-[10px] font-bold uppercase tracking-widest text-muted-foreground">
                  Observaciones (motivo de rechazo o notas de seguimiento)
                </label>
                <textarea
                  rows={2}
                  value={form.observaciones}
                  onChange={e => setForm(prev => ({ ...prev, observaciones: e.target.value }))}
                  placeholder="Ej. Certificado sin legalización de origen..."
                  className="w-full bg-secondary/60 border border-border rounded-lg px-3 py-2 text-xs text-foreground placeholder:text-muted-foreground/40 focus:outline-none focus:ring-2 focus:ring-amber-400/25 resize-none"
                />
              </div>
            </div>
          </section>

          {error && (
            <div className="rounded-lg border border-red-500/25 bg-red-500/10 px-3.5 py-2.5 text-xs font-medium text-red-500">
              {error}
            </div>
          )}
        </div>

        {/* Footer */}
        <div className="px-6 py-4 border-t border-border bg-secondary/20 flex items-center justify-end gap-2 flex-shrink-0">
          <button
            type="button"
            disabled={saving}
            onClick={requestClose}
            className="h-9 px-4 rounded-lg border border-border bg-card text-xs font-semibold text-foreground hover:bg-secondary transition-colors"
          >
            Cancelar
          </button>
          <button
            type="submit"
            disabled={saving}
            className="h-9 px-5 rounded-lg bg-amber-400 hover:bg-amber-500 disabled:opacity-60 text-slate-900 text-xs font-bold flex items-center gap-2 transition-colors shadow-sm"
          >
            <Save className="w-3.5 h-3.5" />
            {saving ? "Guardando..." : isNew ? "Guardar Expediente" : "Guardar Cambios"}
          </button>
        </div>
      </form>
    </div>,
    document.body
  );
}

// -- Main MicrofilmTab ----------------------------------------------------------

export function MicrofilmTab({
  registros,
  catalogos,
  division,
  account,
  onUpdate,
  onBulkUpdate,
  onDelete,
  onAdd,
  onToast,
}: {
  registros: RegistroMicrofilm[];
  catalogos?: Catalogos;
  division: DivisionAcademica;
  account: Account;
  onUpdate: (r: RegistroMicrofilm) => Promise<void> | void;
  onBulkUpdate: (ids: string[], changes: RegistroMicrofilmBulkChanges) => Promise<void> | void;
  onDelete: (id: string) => Promise<void> | void;
  onAdd: (r: RegistroMicrofilm) => Promise<void> | void;
  onToast?: (message: string, variant?: "success" | "error" | "info") => void;
}) {
  const isLicenciatura = division === "licenciatura";
  const canWrite = account.role !== "consulta";
  const currentCicloLabel = getCicloEscolarLabel(getCicloEscolarAnioFin());

  const [selectedCiclo, setSelectedCiclo] = useState(currentCicloLabel);
  const [selectedTrimestre, setSelectedTrimestre] = useState<TrimestreMicrofilm | "TODOS">(() =>
    getCurrentTrimestre()
  );

  const [search, setSearch] = useState("");
  const [filterProcedencia, setFilterProcedencia] = useState<string>("");
  const [filterUnidad, setFilterUnidad] = useState<string>("");
  const [filterUsuario, setFilterUsuario] = useState<string>("");
  const [filterMicrofilm, setFilterMicrofilm] = useState<string>("");
  const [filterEstado, setFilterEstado] = useState<string>("");

  const [selectedIds, setSelectedIds] = useState<Set<string>>(new Set());
  const [editTarget, setEditTarget] = useState<RegistroMicrofilm | null | undefined>(undefined);
  const [deleteTarget, setDeleteTarget] = useState<RegistroMicrofilm | null>(null);
  const [exportingExcel, setExportingExcel] = useState(false);

  useEffect(() => {
    setFilterUnidad("");
    setSelectedIds(new Set());
  }, [division]);

  const fallbackUnits = isLicenciatura ? FACULTADES_LICENCIATURA : PREPARATORIAS;
  const units = catalogos?.unidades?.length ? catalogos.unidades : fallbackUnits;

  const divisionAsignaciones = useMemo(() => {
    const unitClaves = new Set(units.map(u => u.clave));
    return (account.asignaciones ?? []).filter(
      a => unitClaves.has(a.unidadClave) || getDivisionFromClave(a.unidadClave) === division
    );
  }, [account.asignaciones, division, units]);

  const hasAsignaciones = divisionAsignaciones.length > 0;
  const [scopeMode, setScopeMode] = useState<"asignadas" | "todas">(() =>
    hasAsignaciones ? "asignadas" : "todas"
  );

  useEffect(() => {
    setScopeMode(hasAsignaciones ? "asignadas" : "todas");
  }, [division, hasAsignaciones]);

  const scopedRegistros = useMemo(() => {
    if (scopeMode === "asignadas" && hasAsignaciones) {
      return registros.filter(r => matchesAsignaciones(r, divisionAsignaciones));
    }
    return registros;
  }, [divisionAsignaciones, hasAsignaciones, registros, scopeMode]);

  const availableCycles = useMemo(() => {
    const nextEnd = getCicloEscolarAnioFin() + 1;
    const set = new Set<string>([currentCicloLabel, getCicloEscolarLabel(nextEnd)]);
    for (const r of scopedRegistros) {
      if (r.ciclo) set.add(r.ciclo);
    }
    if (selectedCiclo) set.add(selectedCiclo);
    return Array.from(set).sort();
  }, [currentCicloLabel, scopedRegistros, selectedCiclo]);

  const cicloRegistros = useMemo(
    () => scopedRegistros.filter(r => r.ciclo === selectedCiclo),
    [scopedRegistros, selectedCiclo]
  );

  const periodoRegistros = useMemo(
    () =>
      selectedTrimestre === "TODOS"
        ? cicloRegistros
        : cicloRegistros.filter(r => r.trimestre === selectedTrimestre),
    [cicloRegistros, selectedTrimestre]
  );

  const usuarioOptions = useMemo(() => {
    const set = new Set<string>();
    for (const r of registros) {
      if (r.usuarioResponsable) set.add(r.usuarioResponsable);
    }
    return Array.from(set).sort();
  }, [registros]);

  const filtered = useMemo(() => {
    const q = cleanStr(search.trim());
    return periodoRegistros.filter(r => {
      if (filterProcedencia && r.procedencia !== filterProcedencia) return false;
      if (filterUnidad && r.unidadClave !== filterUnidad) return false;
      if (filterUsuario && r.usuarioResponsable !== filterUsuario) return false;
      if (filterMicrofilm === "asignado" && !isMicrofilmAsignado(r.numeroMicrofilm)) return false;
      if (filterMicrofilm === "sin_asignar" && isMicrofilmAsignado(r.numeroMicrofilm)) return false;
      if (filterEstado && getEstadoResumen(r) !== filterEstado) return false;

      if (!q) return true;
      const haystack = cleanStr(
        `${r.nombreAlumno} ${r.numeroCuenta} ${r.numeroFolio} ${r.numeroMicrofilm} ${r.unidadClave} ${r.unidadNombre} ${r.programa} ${r.usuarioResponsable}`
      );
      return haystack.includes(q);
    });
  }, [
    filterEstado,
    filterMicrofilm,
    filterProcedencia,
    filterUnidad,
    filterUsuario,
    periodoRegistros,
    search,
  ]);

  // 6 KPI metrics
  const totalPeriodo = periodoRegistros.length;
  const pendientesCount = periodoRegistros.filter(r => getEstadoResumen(r) === "pendiente").length;
  const rechazadosCount = periodoRegistros.filter(r => getEstadoResumen(r) === "rechazado").length;
  const sinMicrofilmCount = periodoRegistros.filter(r => !isMicrofilmAsignado(r.numeroMicrofilm)).length;
  const completosCount = periodoRegistros.filter(r => getEstadoResumen(r) === "completo").length;
  const uasCount = periodoRegistros.filter(r => r.procedencia === "uas").length;
  const noUasCount = totalPeriodo - uasCount;

  const exportTarget = useMemo(() => {
    if (selectedIds.size > 0) {
      return filtered.filter(r => selectedIds.has(r.id));
    }
    return filtered;
  }, [filtered, selectedIds]);

  const handleExportExcel = async () => {
    if (exportTarget.length === 0) return;
    setExportingExcel(true);
    try {
      const label = `${division}_${selectedCiclo}_${selectedTrimestre}`;
      await exportMicrofilmXlsx(exportTarget, label);
      onToast?.(`Excel generado (${exportTarget.length} registros)`, "success");
    } catch (err) {
      onToast?.(err instanceof Error ? err.message : "Error al exportar Excel", "error");
    } finally {
      setExportingExcel(false);
    }
  };

  const handleExportCsv = async () => {
    if (exportTarget.length === 0) return;
    try {
      const label = `${division}_${selectedCiclo}_${selectedTrimestre}`;
      await exportMicrofilmCsv(exportTarget, label);
      onToast?.(`CSV generado (${exportTarget.length} registros)`, "success");
    } catch (err) {
      onToast?.(err instanceof Error ? err.message : "Error al exportar CSV", "error");
    }
  };

  const handleBulkAcceptFive = async () => {
    if (selectedIds.size === 0 || !canWrite) return;
    await onBulkUpdate(Array.from(selectedIds), {
      actaEstado: "aceptado",
      certificadoEstado: "aceptado",
      dictamenEstado: "aceptado",
      consentimientoEstado: "aceptado",
      protestaEstado: "aceptado",
    });
    setSelectedIds(new Set());
  };

  const handleSave = async (reg: RegistroMicrofilm) => {
    if (editTarget === null) {
      await onAdd(reg);
    } else {
      await onUpdate(reg);
    }
  };

  const isModalOpen = editTarget !== undefined;
  const modalTrimestre: TrimestreMicrofilm =
    selectedTrimestre === "TODOS" ? getCurrentTrimestre() : selectedTrimestre;

  return (
    <div className="flex flex-col h-full gap-3 min-h-0">
      {isModalOpen && (
        <EditModal
          registro={editTarget ?? null}
          ciclo={selectedCiclo}
          trimestre={modalTrimestre}
          availableCycles={availableCycles}
          catalogos={catalogos}
          division={division}
          account={account}
          divisionAsignaciones={divisionAsignaciones}
          allDivisionRegistros={registros}
          onSave={handleSave}
          onClose={() => setEditTarget(undefined)}
        />
      )}

      {deleteTarget && (
        <ConfirmDeleteModal
          registro={deleteTarget}
          onCancel={() => setDeleteTarget(null)}
          onConfirm={async () => {
            await onDelete(deleteTarget.id);
            setSelectedIds(prev => {
              const next = new Set(prev);
              next.delete(deleteTarget.id);
              return next;
            });
          }}
        />
      )}

      {/* Top Bar: Ciclo Escolar, Bandeja por asignación & 4 Trimestres + Todo el ciclo */}
      <div className="flex flex-wrap items-center justify-between gap-3 flex-shrink-0">
        <div className="flex items-center gap-2">
          <select
            value={selectedCiclo}
            onChange={e => {
              setSelectedCiclo(e.target.value);
              setSelectedIds(new Set());
            }}
            className="h-9 px-3 bg-card border border-border rounded-lg text-xs font-bold text-foreground focus:outline-none focus:ring-2 focus:ring-amber-400/25 shadow-sm"
          >
            {availableCycles.map(c => (
              <option key={c} value={c}>
                Ciclo Escolar {c}
              </option>
            ))}
          </select>

          {hasAsignaciones && (
            <div className="inline-flex h-9 items-center rounded-lg border border-border bg-secondary/40 p-1 shadow-sm">
              <button
                type="button"
                onClick={() => {
                  setScopeMode("asignadas");
                  setSelectedIds(new Set());
                }}
                className={`h-7 px-2.5 rounded-md text-xs font-bold transition-all ${
                  scopeMode === "asignadas"
                    ? "bg-amber-400 text-slate-900 shadow-xs"
                    : "text-muted-foreground hover:text-foreground"
                }`}
              >
                Mis asignadas
              </button>
              <button
                type="button"
                onClick={() => {
                  setScopeMode("todas");
                  setSelectedIds(new Set());
                }}
                className={`h-7 px-2.5 rounded-md text-xs font-bold transition-all ${
                  scopeMode === "todas"
                    ? "bg-card text-foreground shadow-xs"
                    : "text-muted-foreground hover:text-foreground"
                }`}
              >
                Todas
              </button>
            </div>
          )}
        </div>

        <div className="flex-1 flex gap-1 bg-secondary/20 border border-border rounded-xl p-1 overflow-x-auto">
          {TRIMESTRES.map(t => {
            const isCurrent = selectedTrimestre === t;
            const count = cicloRegistros.filter(r => r.trimestre === t).length;
            return (
              <button
                key={t}
                type="button"
                onClick={() => {
                  setSelectedTrimestre(t);
                  setSelectedIds(new Set());
                }}
                className={`flex-1 min-w-[110px] h-8 rounded-lg text-xs font-semibold flex items-center justify-center gap-1.5 transition-all ${
                  isCurrent
                    ? "bg-amber-400 text-slate-900 font-bold shadow-sm"
                    : "text-muted-foreground hover:text-foreground"
                }`}
              >
                <span>{t}</span>
                {count > 0 && (
                  <span
                    className={`text-[9px] px-1.5 rounded-full font-mono ${
                      isCurrent ? "bg-slate-900/20 text-slate-900" : "bg-secondary text-muted-foreground"
                    }`}
                  >
                    {count}
                  </span>
                )}
              </button>
            );
          })}
          <button
            type="button"
            onClick={() => {
              setSelectedTrimestre("TODOS");
              setSelectedIds(new Set());
            }}
            className={`min-w-[104px] px-3 h-8 rounded-lg text-xs font-semibold flex items-center justify-center gap-1.5 transition-all ${
              selectedTrimestre === "TODOS"
                ? "bg-amber-400 text-slate-900 font-bold shadow-sm"
                : "text-muted-foreground hover:text-foreground"
            }`}
          >
            <span>Todo el ciclo</span>
            <span
              className={`text-[9px] px-1.5 rounded-full font-mono ${
                selectedTrimestre === "TODOS"
                  ? "bg-slate-900/20 text-slate-900"
                  : "bg-secondary text-muted-foreground"
              }`}
            >
              {cicloRegistros.length}
            </span>
          </button>
        </div>
      </div>

      {/* 6 KPI Cards */}
      <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3 flex-shrink-0">
        <div className="bg-card border border-border rounded-xl px-3 py-2">
          <p className="text-[10px] uppercase font-bold text-muted-foreground">Total</p>
          <p className="text-lg font-mono font-bold text-foreground">{totalPeriodo}</p>
        </div>
        <div className="bg-card border border-border rounded-xl px-3 py-2">
          <p className="text-[10px] uppercase font-bold text-amber-500">Pendientes</p>
          <p className="text-lg font-mono font-bold text-amber-500">{pendientesCount}</p>
        </div>
        <div className="bg-card border border-border rounded-xl px-3 py-2">
          <p className="text-[10px] uppercase font-bold text-red-500">Con Rechazo</p>
          <p className="text-lg font-mono font-bold text-red-500">{rechazadosCount}</p>
        </div>
        <div className="bg-card border border-border rounded-xl px-3 py-2">
          <p className="text-[10px] uppercase font-bold text-orange-500">Sin Microfilm</p>
          <p className="text-lg font-mono font-bold text-orange-500">{sinMicrofilmCount}</p>
        </div>
        <div className="bg-card border border-border rounded-xl px-3 py-2">
          <p className="text-[10px] uppercase font-bold text-emerald-500">Completos</p>
          <p className="text-lg font-mono font-bold text-emerald-500">{completosCount}</p>
        </div>
        <div className="bg-card border border-border rounded-xl px-3 py-2">
          <p className="text-[10px] uppercase font-bold text-sky-500">UAS / No UAS</p>
          <p className="text-lg font-mono font-bold text-sky-500">
            {uasCount} <span className="text-xs text-muted-foreground font-normal">/ {noUasCount}</span>
          </p>
        </div>
      </div>

      {/* Toolbar: Search, Filters, Bulk & Actions */}
      <div className="flex flex-wrap items-center justify-between gap-2.5 flex-shrink-0">
        <div className="flex flex-wrap items-center gap-2 flex-1 min-w-0">
          <div className="relative w-64">
            <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-3.5 h-3.5 text-muted-foreground" />
            <input
              value={search}
              onChange={e => setSearch(e.target.value)}
              placeholder="Buscar alumno, cuenta, folio, microfilm..."
              className="w-full h-9 bg-card border border-border rounded-lg pl-9 pr-3 text-xs text-foreground placeholder:text-muted-foreground/40 focus:outline-none focus:ring-2 focus:ring-amber-400/25"
            />
          </div>

          <select
            value={filterProcedencia}
            onChange={e => setFilterProcedencia(e.target.value)}
            className="h-9 px-2.5 bg-card border border-border rounded-lg text-xs text-foreground focus:outline-none focus:ring-2 focus:ring-amber-400/25"
          >
            <option value="">UAS y NO UAS</option>
            <option value="uas">Solo UAS</option>
            <option value="no uas">Solo NO UAS</option>
          </select>

          <select
            value={filterUnidad}
            onChange={e => setFilterUnidad(e.target.value)}
            className="h-9 px-2.5 bg-card border border-border rounded-lg text-xs text-foreground focus:outline-none focus:ring-2 focus:ring-amber-400/25 max-w-[210px]"
          >
            <option value="">{isLicenciatura ? "Todas las facultades" : "Todas las preparatorias"}</option>
            {units.map(u => (
              <option key={u.clave} value={u.clave}>
                {u.clave} - {u.nombre}
              </option>
            ))}
          </select>

          <select
            value={filterUsuario}
            onChange={e => setFilterUsuario(e.target.value)}
            className="h-9 px-2.5 bg-card border border-border rounded-lg text-xs text-foreground focus:outline-none focus:ring-2 focus:ring-amber-400/25"
          >
            <option value="">Todos los usuarios</option>
            {usuarioOptions.map(u => (
              <option key={u} value={u}>
                {u}
              </option>
            ))}
          </select>

          <select
            value={filterMicrofilm}
            onChange={e => setFilterMicrofilm(e.target.value)}
            className="h-9 px-2.5 bg-card border border-border rounded-lg text-xs text-foreground focus:outline-none focus:ring-2 focus:ring-amber-400/25"
          >
            <option value="">Microfilm: Todos</option>
            <option value="asignado">Con Microfilm</option>
            <option value="sin_asignar">Sin asignar</option>
          </select>

          <select
            value={filterEstado}
            onChange={e => setFilterEstado(e.target.value)}
            className="h-9 px-2.5 bg-card border border-border rounded-lg text-xs text-foreground focus:outline-none focus:ring-2 focus:ring-amber-400/25"
          >
            <option value="">Todos los estados</option>
            <option value="pendiente">Pendiente</option>
            <option value="rechazado">Con rechazo</option>
            <option value="completo">Completo</option>
          </select>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {selectedIds.size > 0 && (
            <>
              {canWrite && (
                <button
                  type="button"
                  onClick={() => void handleBulkAcceptFive()}
                  className="h-9 px-3 rounded-lg bg-emerald-500/15 hover:bg-emerald-500/25 border border-emerald-500/30 text-emerald-700 dark:text-emerald-300 text-xs font-bold flex items-center gap-1.5 transition-colors"
                >
                  <CheckCheck className="w-3.5 h-3.5" />
                  Aceptar los 5 ({selectedIds.size})
                </button>
              )}
              <button
                type="button"
                onClick={() => setSelectedIds(new Set())}
                className="h-9 px-2.5 rounded-lg border border-border bg-card hover:bg-secondary text-xs text-muted-foreground hover:text-foreground transition-colors"
              >
                Limpiar
              </button>
            </>
          )}

          <button
            type="button"
            disabled={exportingExcel || exportTarget.length === 0}
            onClick={() => void handleExportExcel()}
            className="h-9 px-3.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 disabled:opacity-50 text-white text-xs font-bold flex items-center gap-2 transition-colors shadow-sm"
            title="Exportar formato oficial de 13 columnas (.xlsx)"
          >
            <FileSpreadsheet className="w-3.5 h-3.5" />
            {exportingExcel
              ? "Generando..."
              : selectedIds.size > 0
                ? `Exportar Excel (${exportTarget.length})`
                : "Exportar Excel"}
          </button>

          <button
            type="button"
            disabled={exportTarget.length === 0}
            onClick={() => void handleExportCsv()}
            className="h-9 px-3 rounded-lg border border-border bg-card hover:bg-secondary disabled:opacity-50 text-xs font-semibold text-foreground flex items-center gap-1.5 transition-colors shadow-sm"
            title="Exportar vista actual a CSV"
          >
            <FileSpreadsheet className="w-3.5 h-3.5 text-emerald-500" />
            CSV
          </button>

          {canWrite && (
            <button
              type="button"
              onClick={() => setEditTarget(null)}
              className="h-9 px-4 rounded-lg bg-amber-400 hover:bg-amber-500 text-slate-900 text-xs font-bold flex items-center gap-2 transition-colors shadow-sm"
            >
              <UserPlus className="w-3.5 h-3.5" />
              Nuevo Registro
            </button>
          )}
        </div>
      </div>

      {/* Main Table (13 Official Columns + Actions) */}
      <div className="flex-1 min-h-0 border border-border rounded-xl overflow-hidden bg-card shadow-sm flex flex-col">
        <div className="overflow-auto flex-1">
          <table className="w-full min-w-[1220px] text-xs text-left">
            <thead className="sticky top-0 z-10 bg-secondary/90 backdrop-blur-sm border-b border-border text-[10px] uppercase font-bold tracking-wider text-muted-foreground">
              <tr>
                <th className="pl-3 pr-1 py-2.5 w-8">
                  <Checkbox
                    checked={filtered.length > 0 && filtered.every(r => selectedIds.has(r.id))}
                    indeterminate={
                      filtered.some(r => selectedIds.has(r.id)) &&
                      !filtered.every(r => selectedIds.has(r.id))
                    }
                    onChange={checked => {
                      if (checked) setSelectedIds(new Set(filtered.map(r => r.id)));
                      else setSelectedIds(new Set());
                    }}
                  />
                </th>
                <th className="px-2 py-2.5 w-8 text-center">#</th>
                <th className="px-3 py-2.5 min-w-[230px]">NOMBRE ALUMNO</th>
                <th className="px-2 py-2.5 text-center">PROCEDENCIA</th>
                <th className="px-2 py-2.5 text-center">N° CUENTA</th>
                <th className="px-2 py-2.5 text-center">N° FOLIO</th>
                <th className="px-2 py-2.5 text-center">ACTA</th>
                <th className="px-2 py-2.5 text-center">CERTIFICADO</th>
                <th className="px-2 py-2.5 text-center">DICTAMEN</th>
                <th className="px-2 py-2.5 text-center">C. CONSENTIMIENTO</th>
                <th className="px-2 py-2.5 text-center">C. PROTESTA</th>
                <th className="px-2 py-2.5 text-center">N° MICROFILM</th>
                <th className="px-2 py-2.5 text-center">USUARIO</th>
                <th className="px-2 py-2.5 text-center">CICLO</th>
                <th className="px-2 py-2.5 text-center">TRIMESTRE</th>
                <th className="px-3 py-2.5 text-right">ACCIONES</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border/50">
              {filtered.map((reg, index) => {
                const isSelected = selectedIds.has(reg.id);
                const asignado = isMicrofilmAsignado(reg.numeroMicrofilm);
                return (
                  <tr
                    key={reg.id}
                    className={`transition-colors ${
                      isSelected ? "bg-amber-400/10" : "hover:bg-secondary/30"
                    }`}
                  >
                    <td className="pl-3 pr-1 py-2.5">
                      <Checkbox
                        checked={isSelected}
                        onChange={checked => {
                          setSelectedIds(prev => {
                            const next = new Set(prev);
                            if (checked) next.add(reg.id);
                            else next.delete(reg.id);
                            return next;
                          });
                        }}
                      />
                    </td>
                    <td className="px-2 py-2.5 text-center font-mono text-[11px] text-muted-foreground">
                      {index + 1}
                    </td>
                    <td className="px-3 py-2.5">
                      <div className="flex items-start gap-1.5">
                        <div className="min-w-0">
                          <p className="font-semibold text-foreground leading-snug">{reg.nombreAlumno}</p>
                          <p className="text-[10px] text-muted-foreground truncate max-w-[260px]" title={`${reg.unidadClave} · ${reg.unidadNombre}${reg.programa ? ` — ${reg.programa}` : ""}`}>
                            <span className="font-mono font-bold text-amber-500">{reg.unidadClave}</span>{" "}
                            &middot; {reg.unidadNombre}
                            {reg.programa ? ` · ${reg.programa}` : ""}
                          </p>
                        </div>
                        {reg.observaciones && (
                          <span title={reg.observaciones} className="text-amber-500 mt-0.5 flex-shrink-0">
                            <MessageSquareText className="w-3.5 h-3.5" />
                          </span>
                        )}
                      </div>
                    </td>
                    <td className="px-2 py-2.5 text-center">
                      <ProcedenciaBadge procedencia={reg.procedencia} />
                    </td>
                    <td className="px-2 py-2.5 text-center font-mono font-bold text-amber-600 dark:text-amber-400">
                      {reg.numeroCuenta || "—"}
                    </td>
                    <td className="px-2 py-2.5 text-center font-mono text-foreground">
                      {reg.numeroFolio || "—"}
                    </td>
                    <td className="px-2 py-2.5 text-center">
                      <DocStatusBadge status={reg.actaEstado} />
                    </td>
                    <td className="px-2 py-2.5 text-center">
                      <DocStatusBadge status={reg.certificadoEstado} />
                    </td>
                    <td className="px-2 py-2.5 text-center">
                      <DocStatusBadge status={reg.dictamenEstado} />
                    </td>
                    <td className="px-2 py-2.5 text-center">
                      <DocStatusBadge status={reg.consentimientoEstado} />
                    </td>
                    <td className="px-2 py-2.5 text-center">
                      <DocStatusBadge status={reg.protestaEstado} />
                    </td>
                    <td className="px-2 py-2.5 text-center">
                      {asignado ? (
                        <span className="font-mono font-bold text-foreground">
                          {reg.numeroMicrofilm}
                        </span>
                      ) : (
                        <span className="inline-flex items-center rounded-full border border-amber-400/30 bg-amber-400/15 px-2 py-0.5 text-[10px] font-bold text-amber-600 dark:text-amber-300">
                          sin asignar
                        </span>
                      )}
                    </td>
                    <td className="px-2 py-2.5 text-center font-semibold text-foreground">
                      {reg.usuarioResponsable || "—"}
                    </td>
                    <td className="px-2 py-2.5 text-center font-mono text-muted-foreground">
                      {reg.ciclo}
                    </td>
                    <td className="px-2 py-2.5 text-center font-mono text-[11px] text-muted-foreground">
                      {reg.trimestre}
                    </td>
                    <td className="px-3 py-2.5 text-right">
                      <div className="inline-flex items-center gap-1">
                        {canWrite && (
                          <>
                            <button
                              type="button"
                              onClick={() => setEditTarget(reg)}
                              title="Editar expediente"
                              className="w-7 h-7 rounded-lg text-muted-foreground hover:text-foreground hover:bg-secondary flex items-center justify-center transition-colors"
                            >
                              <Pencil className="w-3.5 h-3.5" />
                            </button>
                            <button
                              type="button"
                              onClick={() => setDeleteTarget(reg)}
                              title="Eliminar expediente"
                              className="w-7 h-7 rounded-lg text-muted-foreground hover:text-red-500 hover:bg-red-500/10 flex items-center justify-center transition-colors"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          </>
                        )}
                      </div>
                    </td>
                  </tr>
                );
              })}

              {filtered.length === 0 && (
                <tr>
                  <td colSpan={16} className="py-12 text-center text-xs text-muted-foreground">
                    No hay expedientes que coincidan con el periodo o filtros seleccionados.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
