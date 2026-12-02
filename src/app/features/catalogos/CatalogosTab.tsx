import { useEffect, useMemo, useState } from "react";
import { Building2, Check, Edit3, Plus, Search, Trash2, X } from "lucide-react";
import { Tooltip, TooltipContent, TooltipTrigger } from "../../components/ui/tooltip";
import { MODALIDADES_BACHILLERATO } from "../../domain";
import type { Catalogos, DivisionAcademica, UnidadAcademica } from "../../domain";

type StatusFilter = "todos" | "activos" | "inactivos";
type PanelMode = "create" | "edit";

type PanelState = {
  mode: PanelMode;
  value: UnidadAcademica;
};

export function CatalogosTab({
  catalogos,
  division = "bachillerato",
  canManage,
  onCreateUnidad,
  onUpdateUnidad,
  onDeleteUnidad,
}: {
  catalogos?: Catalogos;
  division?: DivisionAcademica;
  canManage: boolean;
  onCreateUnidad: (unidad: UnidadAcademica) => Promise<void> | void;
  onUpdateUnidad: (unidad: UnidadAcademica) => Promise<void> | void;
  onDeleteUnidad: (unidad: UnidadAcademica) => Promise<void> | void;
}) {
  const isLicenciatura = division === "licenciatura";
  const [query, setQuery] = useState("");
  const [status, setStatus] = useState<StatusFilter>("todos");
  const [panel, setPanel] = useState<PanelState | null>(null);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    setPanel(null);
    setQuery("");
  }, [division]);

  const data = catalogos ?? { unidades: [] };
  const normalizedQuery = normalize(query);

  const filtered = useMemo(() => {
    const matchesStatus = (activo?: boolean) =>
      status === "todos" || (status === "activos" ? activo !== false : activo === false);

    return (data.unidades || []).filter(
      item =>
        matchesStatus(item.activo) &&
        normalize(`${item.clave} ${item.nombre} ${(item.programas || []).join(" ")}`).includes(normalizedQuery)
    );
  }, [data.unidades, normalizedQuery, status]);

  const openCreate = () => {
    setError("");
    setPanel({
      mode: "create",
      value: {
        clave: "",
        nombre: "",
        programas: isLicenciatura ? [] : ["Escolarizada"],
        activo: true,
        division,
      },
    });
  };

  const openEdit = (value: UnidadAcademica) => {
    setError("");
    setPanel({ mode: "edit", value });
  };

  const submitPanel = async (nextValue: UnidadAcademica) => {
    if (!panel) return false;
    const validation = validateUnidad(nextValue, isLicenciatura);
    if (validation) {
      setError(validation);
      return false;
    }

    setSaving(true);
    setError("");
    try {
      if (panel.mode === "create") {
        await onCreateUnidad(nextValue);
      } else {
        await onUpdateUnidad(nextValue);
      }
      return true;
    } catch (err) {
      setError(err instanceof Error ? err.message : "Error guardando el registro.");
      return false;
    } finally {
      setSaving(false);
    }
  };

  const deletePanel = async (target: UnidadAcademica) => {
    if (!panel) return false;
    setError("");
    try {
      await onDeleteUnidad(target);
      return true;
    } catch (err) {
      setError(err instanceof Error ? err.message : "No se pudo eliminar el registro.");
      return false;
    }
  };

  return (
    <div className="flex flex-col h-full gap-4 min-h-0">
      {panel && (
        <SidePanel
          panel={panel}
          division={division}
          saving={saving}
          error={error}
          canManage={canManage}
          onClose={() => setPanel(null)}
          onChange={value => {
            setError("");
            setPanel(prev => (prev ? { ...prev, value } : prev));
          }}
          onSubmit={submitPanel}
          onDelete={deletePanel}
        />
      )}

      {/* Header */}
      <div className="flex items-center justify-between gap-3 flex-shrink-0">
        <div>
          <h2 className="text-lg font-bold text-foreground tracking-tight">
            {isLicenciatura ? "Catálogos de Licenciatura" : "Catálogos de Bachillerato"}
          </h2>
          <p className="text-xs text-muted-foreground mt-0.5">
            {isLicenciatura
              ? "Gestión de facultades y escuelas del Sector Sur y sus carreras ofertadas"
              : "Gestión de unidades académicas del Sector Sur y sus modalidades"}
          </p>
        </div>

        <div className="flex items-center gap-3">
          <div className="hidden sm:flex items-center gap-2 px-3 py-1.5 bg-secondary/50 border border-border rounded-lg text-xs text-muted-foreground">
            <Building2 className="w-3.5 h-3.5 text-amber-500" />
            <span className="font-semibold text-foreground">{(data.unidades || []).length}</span>
            <span>{isLicenciatura ? "facultades" : "preparatorias"}</span>
          </div>

          {canManage && (
            <button
              type="button"
              onClick={openCreate}
              className="h-9 px-4 rounded-lg bg-amber-400 hover:bg-amber-500 text-slate-900 text-xs font-bold flex items-center gap-2 transition-colors shadow-sm"
            >
              <Plus className="w-3.5 h-3.5" />
              {isLicenciatura ? "Nueva Facultad" : "Nueva Preparatoria"}
            </button>
          )}
        </div>
      </div>

      {!canManage && (
        <div className="rounded-xl border border-amber-400/20 bg-amber-400/10 px-4 py-3 text-xs text-amber-700 dark:text-amber-200 flex-shrink-0">
          No tienes permisos de administrador. Puedes consultar los catálogos, pero solo un administrador puede guardar cambios.
        </div>
      )}

      {/* Search and filter toolbar */}
      <div className="flex items-center gap-2 flex-shrink-0">
        <div className="relative flex-1">
          <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-3.5 h-3.5 text-muted-foreground" />
          <input
            value={query}
            onChange={event => setQuery(event.target.value)}
            placeholder={
              isLicenciatura
                ? "Buscar por clave, facultad o carrera..."
                : "Buscar por clave, preparatoria o modalidad..."
            }
            className="w-full h-9 bg-secondary/50 border border-border rounded-lg pl-9 pr-3 text-xs text-foreground placeholder:text-muted-foreground/40 focus:outline-none focus:ring-2 focus:ring-amber-400/25 focus:border-amber-400/40 transition-all"
          />
        </div>
        <select
          value={status}
          onChange={e => setStatus(e.target.value as StatusFilter)}
          className="h-9 px-3 bg-secondary/50 border border-border rounded-lg text-xs text-foreground focus:outline-none focus:ring-2 focus:ring-amber-400/25"
        >
          <option value="todos">Todos los estados</option>
          <option value="activos">Solo activos</option>
          <option value="inactivos">Solo inactivos</option>
        </select>
      </div>

      {/* Data Table */}
      <div className="flex-1 min-h-0 border border-border rounded-xl overflow-hidden bg-card shadow-sm">
        <div className="h-full overflow-auto">
          <UnidadesTable
            rows={filtered}
            isLicenciatura={isLicenciatura}
            canManage={canManage}
            onEdit={openEdit}
          />
        </div>
      </div>
    </div>
  );
}

// --------------------------------------------------------------------------------
// Sub-Table
// --------------------------------------------------------------------------------

function UnidadesTable({
  rows,
  isLicenciatura,
  canManage,
  onEdit,
}: {
  rows: UnidadAcademica[];
  isLicenciatura: boolean;
  canManage: boolean;
  onEdit: (value: UnidadAcademica) => void;
}) {
  return (
    <table className="w-full text-xs text-left">
      <thead className="sticky top-0 bg-secondary/90 backdrop-blur-sm border-b border-border text-[10px] uppercase tracking-wider text-muted-foreground font-bold">
        <tr>
          <th className="px-4 py-2.5">Clave</th>
          <th className="px-4 py-2.5">
            {isLicenciatura ? "Facultad / Unidad Académica" : "Unidad Académica (Preparatoria)"}
          </th>
          <th className="px-4 py-2.5">
            {isLicenciatura ? "Licenciaturas / Carreras" : "Programas / Modalidades"}
          </th>
          <th className="px-4 py-2.5">Estado</th>
          <th className="px-4 py-2.5" />
        </tr>
      </thead>
      <tbody className="divide-y divide-border/40">
        {rows.map(row => (
          <tr
            key={row.clave}
            tabIndex={0}
            onClick={() => onEdit(row)}
            onKeyDown={e => {
              if (e.key === "Enter" || e.key === " ") {
                e.preventDefault();
                onEdit(row);
              }
            }}
            className="border-b border-border/60 hover:bg-secondary/30 focus:bg-secondary/30 focus:outline-none cursor-pointer transition-colors"
          >
            <td className="px-4 py-3 text-xs font-mono font-bold text-amber-500">{row.clave}</td>
            <td className="px-4 py-3 text-xs font-semibold text-foreground">{row.nombre}</td>
            <td className="px-4 py-3 text-xs text-muted-foreground">
              <div className="flex flex-wrap gap-1">
                {(row.programas || []).map(p => (
                  <span
                    key={p}
                    className={`text-[10px] font-semibold px-2 py-0.5 rounded-full border ${
                      isLicenciatura
                        ? "bg-indigo-500/10 border-indigo-500/20 text-indigo-600 dark:text-indigo-300"
                        : p === "Escolarizada"
                          ? "bg-blue-500/10 border-blue-500/20 text-blue-500"
                          : p === "Semiescolarizada"
                            ? "bg-purple-500/10 border-purple-500/20 text-purple-500"
                            : "bg-orange-500/10 border-orange-500/20 text-orange-500"
                    }`}
                  >
                    {p}
                  </span>
                ))}
              </div>
            </td>
            <td className="px-4 py-3 text-xs">
              <StatusBadge active={row.activo !== false} />
            </td>
            <td className="px-4 py-3 text-right">
              {canManage && (
                <Tooltip>
                  <TooltipTrigger asChild>
                    <button
                      type="button"
                      onClick={e => {
                        e.stopPropagation();
                        onEdit(row);
                      }}
                      className="w-7 h-7 rounded-lg text-muted-foreground hover:text-foreground hover:bg-secondary inline-flex items-center justify-center transition-colors"
                    >
                      <Edit3 className="w-3.5 h-3.5" />
                    </button>
                  </TooltipTrigger>
                  <TooltipContent side="left">Editar unidad</TooltipContent>
                </Tooltip>
              )}
            </td>
          </tr>
        ))}
        {rows.length === 0 && (
          <tr>
            <td colSpan={5} className="py-12 text-center text-xs text-muted-foreground">
              No se encontraron registros que coincidan con la búsqueda.
            </td>
          </tr>
        )}
      </tbody>
    </table>
  );
}

// --------------------------------------------------------------------------------
// SidePanel Form Drawer
// --------------------------------------------------------------------------------

function SidePanel({
  panel,
  division = "bachillerato",
  saving,
  error,
  canManage,
  onClose,
  onChange,
  onSubmit,
  onDelete,
}: {
  panel: PanelState;
  division?: DivisionAcademica;
  saving: boolean;
  error: string;
  canManage: boolean;
  onClose: () => void;
  onChange: (value: UnidadAcademica) => void;
  onSubmit: (value: UnidadAcademica) => Promise<boolean>;
  onDelete: (value: UnidadAcademica) => Promise<boolean>;
}) {
  const isLicenciatura = division === "licenciatura";
  const [closing, setClosing] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [newPrograma, setNewPrograma] = useState("");

  const value = panel.value;
  const unitName = isLicenciatura ? "Facultad" : "Preparatoria";
  const title = panel.mode === "create" ? `Nueva ${unitName}` : `Editar ${unitName}`;

  const update = (patch: Partial<UnidadAcademica>) =>
    onChange({ ...value, ...patch });

  const addProgramaItem = () => {
    const clean = newPrograma.trim().toUpperCase();
    if (!clean) return;
    const current = value.programas || [];
    if (!current.includes(clean)) {
      update({ programas: [...current, clean] });
    }
    setNewPrograma("");
  };

  const requestClose = () => {
    if (closing || deleting) return;
    setClosing(true);
    window.setTimeout(onClose, 150);
  };

  const handleDelete = async () => {
    setDeleting(true);
    const deleted = await onDelete(value);
    setDeleting(false);
    if (deleted) requestClose();
  };

  return (
    <div
      className={`fixed inset-0 z-50 bg-background/70 backdrop-blur-sm flex justify-end ${
        closing ? "app-overlay-out" : "app-overlay-in"
      }`}
      onMouseDown={e => {
        if (e.target === e.currentTarget) requestClose();
      }}
    >
      <form
        onSubmit={async e => {
          e.preventDefault();
          const saved = await onSubmit(value);
          if (saved) requestClose();
        }}
        className={`h-full w-full max-w-md bg-card border-l border-border shadow-2xl flex flex-col ${
          closing ? "app-sidepanel-out" : "app-sidepanel-in"
        }`}
      >
        <div className="px-6 py-4 border-b border-border flex items-center justify-between">
          <div>
            <h3 className="text-base font-bold text-foreground">{title}</h3>
            <p className="text-xs text-muted-foreground mt-0.5">
              {isLicenciatura ? "Sector Sur — Nivel Licenciatura" : "Sector Sur — Nivel Bachillerato"}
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

        <div className="flex-1 overflow-y-auto p-6 space-y-4">
          <div>
            <label className="block text-[10px] font-bold uppercase tracking-wider text-muted-foreground mb-1">
              Clave de la Unidad <span className="text-amber-500">*</span>
            </label>
            <input
              type="text"
              value={value.clave}
              disabled={panel.mode === "edit"}
              onChange={e => update({ clave: e.target.value.trim() })}
              placeholder={isLicenciatura ? "Ej. 4800" : "Ej. 8210"}
              className="w-full h-9 bg-secondary/50 border border-border rounded-lg px-3 text-xs font-mono font-bold text-foreground focus:outline-none focus:ring-2 focus:ring-amber-400/25 disabled:opacity-50"
            />
          </div>

          <div>
            <label className="block text-[10px] font-bold uppercase tracking-wider text-muted-foreground mb-1">
              Nombre de la Unidad Académica <span className="text-amber-500">*</span>
            </label>
            <input
              type="text"
              value={value.nombre}
              onChange={e => update({ nombre: e.target.value })}
              placeholder={isLicenciatura ? "Ej. FAC. DE INFORMÁTICA MAZATLÁN" : "Ej. Preparatoria Concordia"}
              className="w-full h-9 bg-secondary/50 border border-border rounded-lg px-3 text-xs text-foreground focus:outline-none focus:ring-2 focus:ring-amber-400/25"
            />
          </div>

          <div>
            <label className="block text-[10px] font-bold uppercase tracking-wider text-muted-foreground mb-2">
              {isLicenciatura ? "Licenciaturas / Carreras Ofertadas" : "Modalidades Educativas Ofertadas"}{" "}
              <span className="text-amber-500">*</span>
            </label>
            {isLicenciatura ? (
              <div className="space-y-2.5 bg-secondary/20 p-3 rounded-xl border border-border">
                {canManage && (
                  <div className="flex gap-1.5">
                    <input
                      type="text"
                      value={newPrograma}
                      onChange={e => setNewPrograma(e.target.value.toUpperCase())}
                      onKeyDown={e => {
                        if (e.key === "Enter") {
                          e.preventDefault();
                          addProgramaItem();
                        }
                      }}
                      placeholder="LICENCIATURA EN..."
                      className="flex-1 h-8 bg-card border border-border rounded-lg px-2.5 text-xs text-foreground focus:outline-none focus:ring-2 focus:ring-amber-400/25"
                    />
                    <button
                      type="button"
                      onClick={addProgramaItem}
                      className="h-8 px-2.5 rounded-lg bg-amber-400 hover:bg-amber-500 text-slate-900 text-xs font-bold flex items-center gap-1 transition-colors"
                    >
                      <Plus className="w-3.5 h-3.5" />
                      Agregar
                    </button>
                  </div>
                )}
                <div className="space-y-1.5 max-h-52 overflow-y-auto">
                  {(value.programas || []).length === 0 ? (
                    <p className="text-[11px] text-muted-foreground py-1">
                      Agrega al menos una carrera o licenciatura.
                    </p>
                  ) : (
                    (value.programas || []).map(mod => (
                      <div
                        key={mod}
                        className="flex items-center justify-between gap-2 rounded-lg border border-border bg-card px-2.5 py-1.5 text-xs"
                      >
                        <span className="font-medium text-foreground">{mod}</span>
                        {canManage && (
                          <button
                            type="button"
                            onClick={() => {
                              update({ programas: (value.programas || []).filter(m => m !== mod) });
                            }}
                            className="text-muted-foreground hover:text-red-500 transition-colors p-0.5"
                            title="Quitar carrera"
                          >
                            <X className="w-3.5 h-3.5" />
                          </button>
                        )}
                      </div>
                    ))
                  )}
                </div>
              </div>
            ) : (
              <div className="space-y-2 bg-secondary/20 p-3 rounded-xl border border-border">
                {MODALIDADES_BACHILLERATO.map(mod => {
                  const currentMods = value.programas || [];
                  const isChecked = currentMods.includes(mod);
                  return (
                    <label key={mod} className="flex items-center gap-2.5 text-xs text-foreground cursor-pointer select-none">
                      <input
                        type="checkbox"
                        checked={isChecked}
                        onChange={e => {
                          const next = e.target.checked
                            ? [...currentMods, mod]
                            : currentMods.filter(m => m !== mod);
                          update({ programas: next });
                        }}
                        className="w-4 h-4 rounded border-border text-amber-500 focus:ring-amber-400/20"
                      />
                      <span className="font-medium">{mod}</span>
                    </label>
                  );
                })}
              </div>
            )}
          </div>

          <div className="pt-2">
            <button
              type="button"
              onClick={() => update({ activo: value.activo === false })}
              disabled={!canManage || saving || deleting}
              className={`w-full h-10 rounded-lg border text-xs font-bold flex items-center justify-center gap-2 transition-colors ${
                value.activo !== false
                  ? "border-emerald-500/30 bg-emerald-500/10 text-emerald-600 dark:text-emerald-400"
                  : "border-red-500/30 bg-red-500/10 text-red-500"
              }`}
            >
              <Check className="w-3.5 h-3.5" />
              {value.activo !== false ? "Unidad Activa" : "Unidad Inactiva"}
            </button>
          </div>

          {error && <p className="text-xs text-red-500 font-medium">{error}</p>}
        </div>

        {confirmDelete && (
          <div className="mx-6 mb-4 rounded-xl border border-red-500/20 bg-red-500/10 p-3.5">
            <p className="text-xs font-bold text-red-600 dark:text-red-300">
              ¿Eliminar {value.nombre}?
            </p>
            <p className="mt-1 text-[11px] text-muted-foreground">
              Esta acción no se puede deshacer.
            </p>
            <div className="mt-3 flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setConfirmDelete(false)}
                disabled={deleting}
                className="h-8 px-3 rounded-lg border border-border bg-card text-[11px] font-semibold text-foreground hover:bg-secondary transition-colors"
              >
                Cancelar
              </button>
              <button
                type="button"
                onClick={handleDelete}
                disabled={deleting}
                className="h-8 px-3 rounded-lg bg-red-500 hover:bg-red-600 text-white text-[11px] font-bold flex items-center gap-1.5 transition-colors"
              >
                <Trash2 className="w-3.5 h-3.5" />
                Confirmar
              </button>
            </div>
          </div>
        )}

        <div className="p-6 border-t border-border flex items-center justify-between gap-3 bg-secondary/10">
          <div>
            {panel.mode === "edit" && canManage && !confirmDelete && (
              <button
                type="button"
                onClick={() => setConfirmDelete(true)}
                disabled={saving || deleting}
                className="h-9 px-3 rounded-lg border border-red-500/25 text-red-500 hover:bg-red-500/10 text-xs font-semibold flex items-center gap-1.5 transition-colors"
              >
                <Trash2 className="w-3.5 h-3.5" />
                Eliminar
              </button>
            )}
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={requestClose}
              disabled={saving || deleting}
              className="h-9 px-4 rounded-lg border border-border bg-card text-xs font-semibold text-foreground hover:bg-secondary transition-colors"
            >
              Cancelar
            </button>
            {canManage && (
              <button
                type="submit"
                disabled={saving || deleting}
                className="h-9 px-5 rounded-lg bg-amber-400 hover:bg-amber-500 text-slate-900 text-xs font-bold flex items-center gap-2 transition-colors disabled:opacity-50 shadow-sm"
              >
                {saving ? "Guardando..." : "Guardar"}
              </button>
            )}
          </div>
        </div>
      </form>
    </div>
  );
}

function StatusBadge({ active }: { active: boolean }) {
  return (
    <span
      className={`inline-flex items-center gap-1.5 px-2 py-0.5 rounded-full text-[10px] font-bold border ${
        active
          ? "bg-emerald-500/10 border-emerald-500/20 text-emerald-600 dark:text-emerald-400"
          : "bg-red-500/10 border-red-500/20 text-red-500"
      }`}
    >
      <span className={`w-1.5 h-1.5 rounded-full ${active ? "bg-emerald-500" : "bg-red-500"}`} />
      {active ? "Activo" : "Inactivo"}
    </span>
  );
}

function normalize(value: string) {
  return value
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .trim();
}

function validateUnidad(u: UnidadAcademica, isLicenciatura = false): string | null {
  const unitNoun = isLicenciatura ? "facultad" : "preparatoria";
  if (!u.clave.trim()) return `La clave de la ${unitNoun} es obligatoria.`;
  if (!u.nombre.trim()) return `El nombre de la ${unitNoun} es obligatorio.`;
  if (!u.programas || u.programas.length === 0) {
    return isLicenciatura
      ? "Debes agregar al menos una licenciatura o carrera."
      : "Debes seleccionar al menos una modalidad.";
  }
  return null;
}
