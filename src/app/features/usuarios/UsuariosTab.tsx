import React, { useMemo, useState } from "react";
import { Building2, ChevronDown, ChevronRight, GraduationCap, Pencil, Save, Search, ShieldCheck, Trash2, UserPlus, Users, X } from "lucide-react";
import { CustomSelect, Field } from "../../components/controls";
import { cleanStr, getAccesoDivisionLabel, normalizeAsignaciones } from "../../domain";
import type { AccesoDivision, Account, ManagedProfile, ManagedRole, UnidadAcademica, UsuarioAsignacion } from "../../domain";

const ROLE_OPTIONS = [
  { label: "Admin", value: "admin" },
  { label: "Asistente", value: "operador" },
];

const DIVISION_OPTIONS = [
  { label: "Bachillerato (Preparatorias)", value: "bachillerato" },
  { label: "Licenciatura (Facultades)", value: "licenciatura" },
  { label: "Ambas divisiones", value: "ambas" },
];

function roleLabel(role: ManagedRole) {
  if (role === "admin") return "Admin";
  if (role === "consulta") return "Consulta";
  return "Asistente";
}

function normalizeText(value: string) {
  return value.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().trim();
}

function StatusBadge({ active }: { active: boolean }) {
  return (
    <span className={`inline-flex items-center rounded-full px-2 py-1 text-[10px] font-bold ${
      active
        ? "bg-emerald-500/10 text-emerald-600 dark:text-emerald-300"
        : "bg-muted text-muted-foreground"
    }`}>
      {active ? "Activo" : "Inactivo"}
    </span>
  );
}

function RoleBadge({ role }: { role: ManagedRole }) {
  const isAdmin = role === "admin";
  return (
    <span className={`inline-flex items-center gap-1.5 rounded-full px-2 py-1 text-[10px] font-bold ${
      isAdmin
        ? "bg-amber-400/15 text-amber-700 dark:text-amber-300"
        : "bg-blue-500/10 text-blue-600 dark:text-blue-300"
    }`}>
      {isAdmin && <ShieldCheck className="h-3 w-3" />}
      {roleLabel(role)}
    </span>
  );
}

function resolveProfileDivision(division?: AccesoDivision, role?: ManagedRole): AccesoDivision {
  if (division === "bachillerato" || division === "licenciatura" || division === "ambas") {
    return division;
  }
  return role === "admin" ? "ambas" : "bachillerato";
}

function DivisionBadge({ division, role }: { division?: AccesoDivision; role: ManagedRole }) {
  const resolved = resolveProfileDivision(division, role);
  const styleClass =
    resolved === "licenciatura"
      ? "bg-indigo-500/10 text-indigo-600 dark:text-indigo-300"
      : resolved === "ambas"
        ? "bg-purple-500/10 text-purple-600 dark:text-purple-300"
        : "bg-sky-500/10 text-sky-600 dark:text-sky-300";

  return (
    <span className={`inline-flex items-center gap-1.5 rounded-full px-2 py-1 text-[10px] font-bold ${styleClass}`}>
      <GraduationCap className="h-3 w-3" />
      {getAccesoDivisionLabel(resolved)}
    </span>
  );
}

function AsignacionesBadge({
  asignaciones,
  unidadesMap,
}: {
  asignaciones?: UsuarioAsignacion[];
  unidadesMap: Map<string, UnidadAcademica>;
}) {
  const list = asignaciones ?? [];
  if (list.length === 0) {
    return (
      <span className="inline-flex items-center rounded-full bg-secondary px-2 py-1 text-[10px] font-semibold text-muted-foreground">
        Sin filtro (Todas)
      </span>
    );
  }

  const uniqueUnits = new Set(list.map(a => a.unidadClave)).size;
  const summaryTitle = list
    .map(a => {
      const unit = unidadesMap.get(a.unidadClave);
      const base = unit ? `${a.unidadClave} ${unit.nombre}` : a.unidadClave;
      return a.programa ? `${base} (${a.programa})` : base;
    })
    .join("\n");

  return (
    <span
      title={summaryTitle}
      className="inline-flex items-center gap-1.5 rounded-full bg-amber-400/15 border border-amber-400/30 px-2 py-1 text-[10px] font-bold text-amber-700 dark:text-amber-300 cursor-help"
    >
      <Building2 className="h-3 w-3" />
      {uniqueUnits} {uniqueUnits === 1 ? "unidad" : "unidades"}
      {list.some(a => a.programa) ? ` (${list.length})` : ""}
    </span>
  );
}

function UserFormModal({
  mode,
  profile,
  currentAccount,
  profiles,
  unidades,
  onClose,
  onCreate,
  onUpdate,
}: {
  mode: "create" | "edit";
  profile?: ManagedProfile;
  currentAccount: Account;
  profiles: ManagedProfile[];
  unidades: UnidadAcademica[];
  onClose: () => void;
  onCreate: (input: {
    email: string;
    displayName: string;
    role: ManagedRole;
    division: AccesoDivision;
    asignaciones?: UsuarioAsignacion[];
  }) => Promise<void> | void;
  onUpdate: (
    id: string,
    changes: {
      displayName?: string;
      role?: ManagedRole;
      division?: AccesoDivision;
      active?: boolean;
      asignaciones?: UsuarioAsignacion[];
    }
  ) => Promise<void> | void;
}) {
  const [displayName, setDisplayName] = useState(profile?.displayName ?? "");
  const [email, setEmail] = useState(profile?.email ?? "");
  const [role, setRole] = useState<ManagedRole>(profile?.role === "admin" ? "admin" : "operador");
  const [division, setDivision] = useState<AccesoDivision>(
    resolveProfileDivision(profile?.division, profile?.role)
  );
  const [active, setActive] = useState(profile?.active ?? true);
  const [asignaciones, setAsignaciones] = useState<UsuarioAsignacion[]>(() =>
    normalizeAsignaciones(profile?.asignaciones ?? [])
  );
  const [unitSearch, setUnitSearch] = useState("");
  const [expandedUnits, setExpandedUnits] = useState<Set<string>>(() => {
    const set = new Set<string>();
    for (const a of profile?.asignaciones ?? []) {
      if (a.programa) set.add(a.unidadClave);
    }
    return set;
  });
  const [error, setError] = useState("");
  const [saving, setSaving] = useState(false);

  const activeAdminCount = profiles.filter(item => item.role === "admin" && item.active).length;
  const isLastActiveAdmin = Boolean(profile && profile.role === "admin" && profile.active && activeAdminCount <= 1);
  const disablesLastAdmin = mode === "edit" && isLastActiveAdmin && (role !== "admin" || !active);
  const isCurrentUser = Boolean(profile?.id && currentAccount.id === profile.id);

  const handleRoleChange = (value: string) => {
    const nextRole = value as ManagedRole;
    setRole(nextRole);
    if (nextRole === "admin") {
      setDivision("ambas");
    }
  };

  const visibleUnits = useMemo(() => {
    const needle = cleanStr(unitSearch.trim());
    return unidades.filter(u => {
      if (u.activo === false) return false;
      if (division !== "ambas" && u.division !== division) return false;
      if (!needle) return true;
      return cleanStr(`${u.clave} ${u.nombre} ${u.programas.join(" ")}`).includes(needle);
    });
  }, [division, unitSearch, unidades]);

  const toggleWholeUnit = (unidad: UnidadAcademica) => {
    setAsignaciones(prev => {
      const hasFull = prev.some(a => a.unidadClave === unidad.clave && !a.programa);
      const withoutUnit = prev.filter(a => a.unidadClave !== unidad.clave);
      if (hasFull) return withoutUnit;
      return normalizeAsignaciones([...withoutUnit, { unidadClave: unidad.clave, programa: null }]);
    });
  };

  const toggleProgram = (unidad: UnidadAcademica, programa: string) => {
    setAsignaciones(prev => {
      const hasFull = prev.some(a => a.unidadClave === unidad.clave && !a.programa);
      if (hasFull) {
        // Switching from whole unit to all programs except the unchecked one
        const others = prev.filter(a => a.unidadClave !== unidad.clave);
        const remainingProgs = unidad.programas
          .filter(p => p !== programa)
          .map(p => ({ unidadClave: unidad.clave, programa: p }));
        return normalizeAsignaciones([...others, ...remainingProgs]);
      }

      const exists = prev.some(a => a.unidadClave === unidad.clave && a.programa === programa);
      if (exists) {
        return prev.filter(a => !(a.unidadClave === unidad.clave && a.programa === programa));
      }

      const next = normalizeAsignaciones([...prev, { unidadClave: unidad.clave, programa }]);
      const selectedCount = next.filter(a => a.unidadClave === unidad.clave && a.programa).length;
      if (unidad.programas.length > 0 && selectedCount >= unidad.programas.length) {
        return normalizeAsignaciones([
          ...next.filter(a => a.unidadClave !== unidad.clave),
          { unidadClave: unidad.clave, programa: null },
        ]);
      }
      return next;
    });
  };

  const toggleExpandUnit = (clave: string) => {
    setExpandedUnits(prev => {
      const next = new Set(prev);
      if (next.has(clave)) next.delete(clave);
      else next.add(clave);
      return next;
    });
  };

  const handleSubmit = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();

    if (!displayName.trim()) {
      setError("El nombre no puede estar vacío.");
      return;
    }

    if (mode === "create" && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim())) {
      setError("Ingresa un correo válido.");
      return;
    }

    if (disablesLastAdmin) {
      setError("Debe existir al menos un administrador activo.");
      return;
    }

    const cleanAsigs = normalizeAsignaciones(asignaciones);

    setSaving(true);
    setError("");
    try {
      if (mode === "create") {
        await onCreate({
          email: email.trim(),
          displayName: displayName.trim(),
          role,
          division,
          asignaciones: cleanAsigs,
        });
      } else if (profile) {
        await onUpdate(profile.id, {
          displayName: displayName.trim(),
          role,
          division,
          active,
          asignaciones: cleanAsigs,
        });
      }
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : "No se pudo guardar el usuario.");
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 bg-background/70 backdrop-blur-sm flex items-center justify-center p-4">
      <form onSubmit={handleSubmit} className="w-full max-w-2xl max-h-[90vh] bg-card border border-border rounded-xl shadow-xl overflow-hidden flex flex-col app-modal-in">
        <div className="px-5 py-4 border-b border-border flex items-center justify-between flex-shrink-0">
          <div>
            <h2 className="text-base font-bold text-foreground">{mode === "create" ? "Nuevo usuario" : "Editar usuario"}</h2>
            <p className="text-xs text-muted-foreground mt-0.5">
              {mode === "create" ? "Alta de perfil interno con acceso al sistema." : profile?.email}
            </p>
          </div>
          <button type="button" onClick={onClose} className="w-8 h-8 rounded-lg text-muted-foreground hover:text-foreground hover:bg-secondary flex items-center justify-center transition-colors">
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto p-5 space-y-4">
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <Field label="Nombre" value={displayName} onChange={setDisplayName} required />
            {mode === "create" ? (
              <Field label="Correo" value={email} onChange={setEmail} type="email" placeholder="" required />
            ) : (
              <div className="flex flex-col gap-1.5">
                <label className="text-[11px] font-semibold uppercase tracking-widest text-muted-foreground">Correo</label>
                <div className="h-[42px] flex items-center rounded-lg border border-border bg-secondary/30 px-3 text-sm text-muted-foreground truncate">
                  {email}
                </div>
              </div>
            )}
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div className="flex flex-col gap-1.5">
              <label className="text-[11px] font-semibold uppercase tracking-widest text-muted-foreground">Rol</label>
              <CustomSelect value={role} onChange={handleRoleChange} options={ROLE_OPTIONS} />
            </div>

            <div className="flex flex-col gap-1.5">
              <label className="text-[11px] font-semibold uppercase tracking-widest text-muted-foreground">División asignada</label>
              <CustomSelect value={division} onChange={value => setDivision(value as AccesoDivision)} options={DIVISION_OPTIONS} />
            </div>
          </div>

          <p className="text-[11px] text-muted-foreground leading-relaxed">
            Al iniciar sesión, este correo entrará automáticamente a la división seleccionada
            {division === "ambas" ? " y podrá alternar entre Bachillerato y Licenciatura." : "."}
          </p>

          {/* Escuelas / Programas asignados */}
          <div className="rounded-xl border border-border bg-secondary/20 p-3.5 space-y-2.5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <p className="text-[11px] font-bold uppercase tracking-widest text-foreground">
                  Escuelas / Programas asignados
                </p>
                <p className="text-[11px] text-muted-foreground">
                  Si se deja vacío, la usuaria verá todas las escuelas de su división sin filtro inicial.
                </p>
              </div>
              <div className="flex items-center gap-2">
                <span className="rounded-full bg-amber-400/15 px-2.5 py-0.5 text-[10px] font-bold text-amber-700 dark:text-amber-300 font-mono">
                  {asignaciones.length === 0 ? "Todas" : `${asignaciones.length} sel.`}
                </span>
                {asignaciones.length > 0 && (
                  <button
                    type="button"
                    onClick={() => setAsignaciones([])}
                    className="text-[11px] font-semibold text-muted-foreground hover:text-foreground underline underline-offset-2"
                  >
                    Limpiar
                  </button>
                )}
              </div>
            </div>

            <div className="relative">
              <Search className="absolute left-2.5 top-1/2 -translate-y-1/2 w-3.5 h-3.5 text-muted-foreground" />
              <input
                value={unitSearch}
                onChange={e => setUnitSearch(e.target.value)}
                placeholder="Buscar clave, preparatoria, facultad o programa..."
                className="w-full h-8 rounded-lg border border-border bg-card pl-8 pr-3 text-xs text-foreground placeholder:text-muted-foreground/50 focus:outline-none focus:ring-2 focus:ring-amber-400/25"
              />
            </div>

            <div className="max-h-52 overflow-y-auto space-y-1 pr-1">
              {visibleUnits.map(unit => {
                const hasFull = asignaciones.some(a => a.unidadClave === unit.clave && !a.programa);
                const selectedProgs = asignaciones
                  .filter(a => a.unidadClave === unit.clave && a.programa)
                  .map(a => a.programa as string);
                const isPartial = !hasFull && selectedProgs.length > 0;
                const isExpanded = expandedUnits.has(unit.clave);

                return (
                  <div key={unit.clave} className="rounded-lg border border-border/70 bg-card overflow-hidden">
                    <div className="flex items-center gap-2 px-2.5 py-1.5 hover:bg-secondary/30 transition-colors">
                      <input
                        type="checkbox"
                        checked={hasFull}
                        ref={el => {
                          if (el) el.indeterminate = isPartial;
                        }}
                        onChange={() => toggleWholeUnit(unit)}
                        className="w-3.5 h-3.5 rounded border-border accent-amber-400 cursor-pointer flex-shrink-0"
                      />
                      <button
                        type="button"
                        onClick={() => toggleWholeUnit(unit)}
                        className="flex-1 min-w-0 text-left flex items-center gap-2 text-xs"
                      >
                        <span className="font-mono font-bold text-amber-500 flex-shrink-0">{unit.clave}</span>
                        <span className="font-medium text-foreground truncate">{unit.nombre}</span>
                        {isPartial && (
                          <span className="text-[10px] font-mono font-bold text-amber-600 dark:text-amber-300 flex-shrink-0">
                            ({selectedProgs.length}/{unit.programas.length})
                          </span>
                        )}
                      </button>
                      {unit.programas.length > 0 && (
                        <button
                          type="button"
                          onClick={() => toggleExpandUnit(unit.clave)}
                          title={isExpanded ? "Ocultar programas" : "Elegir programas específicos"}
                          className="h-6 px-1.5 rounded text-[10px] font-semibold text-muted-foreground hover:text-foreground hover:bg-secondary flex items-center gap-0.5 flex-shrink-0"
                        >
                          {isExpanded ? <ChevronDown className="w-3.5 h-3.5" /> : <ChevronRight className="w-3.5 h-3.5" />}
                          Prog.
                        </button>
                      )}
                    </div>

                    {isExpanded && unit.programas.length > 0 && (
                      <div className="border-t border-border/50 bg-secondary/15 px-3 py-2 space-y-1">
                        {unit.programas.map(prog => {
                          const progChecked = hasFull || selectedProgs.includes(prog);
                          return (
                            <label key={prog} className="flex items-center gap-2 text-[11px] text-foreground cursor-pointer select-none py-0.5">
                              <input
                                type="checkbox"
                                checked={progChecked}
                                onChange={() => toggleProgram(unit, prog)}
                                className="w-3.5 h-3.5 rounded border-border accent-amber-400"
                              />
                              <span className="truncate">{prog}</span>
                            </label>
                          );
                        })}
                      </div>
                    )}
                  </div>
                );
              })}

              {visibleUnits.length === 0 && (
                <p className="py-4 text-center text-xs text-muted-foreground">
                  No se encontraron escuelas o programas con ese filtro.
                </p>
              )}
            </div>
          </div>

          {mode === "edit" && (
            <div className="flex flex-col gap-1.5">
              <label className="text-[11px] font-semibold uppercase tracking-widest text-muted-foreground">Estado</label>
              <button
                type="button"
                onClick={() => setActive(value => !value)}
                className={`h-10 rounded-lg border px-3 text-sm font-semibold flex items-center justify-between transition-colors ${
                  active
                    ? "border-emerald-500/25 bg-emerald-500/10 text-emerald-600 dark:text-emerald-300"
                    : "border-border bg-secondary/50 text-muted-foreground"
                }`}
              >
                {active ? "Activo" : "Inactivo"}
                <span className={`h-5 w-9 rounded-full p-0.5 transition-colors ${active ? "bg-emerald-500" : "bg-muted-foreground/30"}`}>
                  <span className={`block h-4 w-4 rounded-full bg-white transition-transform ${active ? "translate-x-4" : ""}`} />
                </span>
              </button>
            </div>
          )}

          {mode === "create" && (
            <div className="rounded-lg border border-amber-400/25 bg-amber-400/10 px-3 py-2 text-xs text-amber-700 dark:text-amber-300">
              Contraseña inicial: <span className="font-mono font-bold">123456</span>
            </div>
          )}

          {isCurrentUser && mode === "edit" && (
            <div className="rounded-lg border border-blue-500/20 bg-blue-500/10 px-3 py-2 text-xs text-blue-600 dark:text-blue-300">
              Estás editando tu propio perfil. Si cambias permisos o asignaciones, se aplicarán de inmediato.
            </div>
          )}

          {error && <p className="text-xs text-destructive">{error}</p>}
        </div>

        <div className="px-5 py-4 border-t border-border bg-secondary/20 flex justify-end gap-2 flex-shrink-0">
          <button type="button" onClick={onClose} className="h-9 px-4 rounded-lg border border-border bg-card text-xs font-semibold text-foreground hover:bg-secondary transition-colors">
            Cancelar
          </button>
          <button type="submit" disabled={saving || disablesLastAdmin} className="h-9 px-4 rounded-lg bg-amber-400 hover:bg-amber-500 disabled:opacity-60 text-white text-xs font-bold flex items-center gap-2 transition-colors">
            <Save className="w-3.5 h-3.5" />
            {saving ? "Guardando..." : "Guardar"}
          </button>
        </div>
      </form>
    </div>
  );
}

function UserDeleteModal({
  profile,
  onClose,
  onDelete,
}: {
  profile: ManagedProfile;
  onClose: () => void;
  onDelete: (profile: ManagedProfile) => Promise<void> | void;
}) {
  const [deleting, setDeleting] = useState(false);
  const [error, setError] = useState("");

  const handleDelete = async () => {
    setDeleting(true);
    setError("");
    try {
      await onDelete(profile);
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : "No se pudo eliminar el usuario.");
    } finally {
      setDeleting(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-background/70 p-5 backdrop-blur-sm">
      <section role="dialog" aria-modal="true" aria-labelledby="delete-user-title" className="w-full max-w-md overflow-hidden rounded-xl border border-border bg-card shadow-xl app-modal-in">
        <div className="flex items-center justify-between border-b border-border px-5 py-4">
          <div>
            <h2 id="delete-user-title" className="text-base font-bold text-foreground">Eliminar usuario</h2>
            <p className="mt-0.5 text-xs text-muted-foreground">Esta accion no se puede deshacer.</p>
          </div>
          <button type="button" onClick={onClose} disabled={deleting} className="flex h-8 w-8 items-center justify-center rounded-lg text-muted-foreground transition-colors hover:bg-secondary hover:text-foreground disabled:opacity-50" aria-label="Cerrar eliminacion de usuario">
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="space-y-3 p-5">
          <p className="text-sm leading-relaxed text-foreground">Eliminaras el acceso de <strong>{profile.displayName}</strong>.</p>
          <p className="text-xs text-muted-foreground">{profile.email}</p>
          {error && <p className="text-xs text-destructive">{error}</p>}
        </div>

        <div className="flex justify-end gap-2 border-t border-border bg-secondary/20 px-5 py-4">
          <button type="button" onClick={onClose} disabled={deleting} className="h-9 rounded-lg border border-border bg-card px-4 text-xs font-semibold text-foreground transition-colors hover:bg-secondary disabled:opacity-50">Cancelar</button>
          <button type="button" onClick={() => void handleDelete()} disabled={deleting} className="inline-flex h-9 items-center gap-2 rounded-lg bg-destructive px-4 text-xs font-bold text-white transition-colors hover:bg-destructive/90 disabled:opacity-60">
            <Trash2 className="h-3.5 w-3.5" />
            {deleting ? "Eliminando..." : "Eliminar"}
          </button>
        </div>
      </section>
    </div>
  );
}

export function UsuariosTab({
  profiles,
  unidades,
  account,
  onCreateUser,
  onUpdateProfile,
  onDeleteUser,
}: {
  profiles: ManagedProfile[];
  unidades: UnidadAcademica[];
  account: Account;
  onCreateUser: (input: {
    email: string;
    displayName: string;
    role: ManagedRole;
    division: AccesoDivision;
    asignaciones?: UsuarioAsignacion[];
  }) => Promise<void> | void;
  onUpdateProfile: (
    id: string,
    changes: {
      displayName?: string;
      role?: ManagedRole;
      division?: AccesoDivision;
      active?: boolean;
      asignaciones?: UsuarioAsignacion[];
    }
  ) => Promise<void> | void;
  onDeleteUser: (profile: ManagedProfile) => Promise<void> | void;
}) {
  const [query, setQuery] = useState("");
  const [modal, setModal] = useState<{ mode: "create" } | { mode: "edit"; profile: ManagedProfile } | null>(null);
  const [profileToDelete, setProfileToDelete] = useState<ManagedProfile | null>(null);

  const unidadesMap = useMemo(() => new Map(unidades.map(u => [u.clave, u])), [unidades]);

  const filteredProfiles = useMemo(() => {
    const needle = normalizeText(query);
    if (!needle) return profiles;
    return profiles.filter(profile => {
      const divLabel = getAccesoDivisionLabel(resolveProfileDivision(profile.division, profile.role));
      return (
        normalizeText(profile.displayName).includes(needle) ||
        normalizeText(profile.email).includes(needle) ||
        normalizeText(roleLabel(profile.role)).includes(needle) ||
        normalizeText(divLabel).includes(needle)
      );
    });
  }, [profiles, query]);

  return (
    <div className="flex-1 min-h-0 flex flex-col overflow-hidden">
      {modal && (
        <UserFormModal
          mode={modal.mode}
          profile={modal.mode === "edit" ? modal.profile : undefined}
          currentAccount={account}
          profiles={profiles}
          unidades={unidades}
          onClose={() => setModal(null)}
          onCreate={onCreateUser}
          onUpdate={onUpdateProfile}
        />
      )}
      {profileToDelete && (
        <UserDeleteModal
          profile={profileToDelete}
          onClose={() => setProfileToDelete(null)}
          onDelete={onDeleteUser}
        />
      )}

      <div className="flex items-center justify-between gap-4 mb-5">
        <div className="min-w-0">
          <h1 className="text-xl font-bold text-foreground">Usuarios</h1>
          <p className="text-xs text-muted-foreground mt-1">Alta y administración de perfiles internos, su división académica y escuelas asignadas.</p>
        </div>
        <div className="flex items-center gap-2">
          <button type="button" onClick={() => setModal({ mode: "create" })} className="h-9 px-3 rounded-lg bg-amber-400 hover:bg-amber-500 text-white text-xs font-bold flex items-center gap-2 transition-colors">
            <UserPlus className="w-3.5 h-3.5" />
            Nuevo usuario
          </button>
        </div>
      </div>

      <div className="mb-4 flex items-center gap-3 rounded-xl border border-border bg-background/50 px-3 py-2">
        <Search className="h-4 w-4 text-muted-foreground" />
        <input
          value={query}
          onChange={event => setQuery(event.target.value)}
          placeholder="Buscar por nombre, correo, rol o división"
          className="h-8 flex-1 bg-transparent text-sm text-foreground placeholder:text-muted-foreground/50 focus:outline-none"
        />
      </div>

      <div className="flex-1 min-h-0 overflow-auto rounded-xl border border-border">
        <table className="w-full min-w-[900px] text-sm">
          <thead className="sticky top-0 z-10 bg-secondary text-[10px] uppercase tracking-widest text-muted-foreground">
            <tr>
              <th className="px-4 py-3 text-left font-bold">Usuario</th>
              <th className="px-4 py-3 text-left font-bold">Rol</th>
              <th className="px-4 py-3 text-left font-bold">División</th>
              <th className="px-4 py-3 text-left font-bold">Escuelas asignadas</th>
              <th className="px-4 py-3 text-left font-bold">Estado</th>
              <th className="px-4 py-3 text-right font-bold">Acción</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-border bg-card">
            {filteredProfiles.map(profile => (
              <tr key={profile.id} className="hover:bg-secondary/35 transition-colors">
                <td className="px-4 py-3">
                  <div className="flex items-center gap-3 min-w-0">
                    <div className="h-8 w-8 rounded-lg bg-amber-400/15 text-amber-600 dark:text-amber-300 flex items-center justify-center flex-shrink-0">
                      <Users className="h-4 w-4" />
                    </div>
                    <div className="min-w-0">
                      <p className="font-semibold text-foreground truncate">{profile.displayName}</p>
                      <p className="text-xs text-muted-foreground truncate">{profile.email}</p>
                    </div>
                  </div>
                </td>
                <td className="px-4 py-3"><RoleBadge role={profile.role} /></td>
                <td className="px-4 py-3"><DivisionBadge division={profile.division} role={profile.role} /></td>
                <td className="px-4 py-3">
                  <AsignacionesBadge asignaciones={profile.asignaciones} unidadesMap={unidadesMap} />
                </td>
                <td className="px-4 py-3"><StatusBadge active={profile.active} /></td>
                <td className="px-4 py-3 text-right">
                  <div className="inline-flex items-center gap-2">
                    <button type="button" onClick={() => setModal({ mode: "edit", profile })} className="h-8 px-3 rounded-lg border border-border bg-card text-xs font-semibold text-foreground hover:bg-secondary transition-colors inline-flex items-center gap-2">
                      <Pencil className="h-3.5 w-3.5" />
                      Editar
                    </button>
                    <button
                      type="button"
                      onClick={() => setProfileToDelete(profile)}
                      disabled={profile.id === account.id}
                      title={profile.id === account.id ? "No puedes eliminar tu propio perfil" : "Eliminar usuario"}
                      aria-label={profile.id === account.id ? "No puedes eliminar tu propio perfil" : `Eliminar a ${profile.displayName}`}
                      className="flex h-8 w-8 items-center justify-center rounded-lg border border-border bg-card text-muted-foreground transition-colors hover:border-destructive/30 hover:bg-destructive/10 hover:text-destructive disabled:cursor-not-allowed disabled:opacity-40 disabled:hover:border-border disabled:hover:bg-card disabled:hover:text-muted-foreground"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </div>
                </td>
              </tr>
            ))}
            {filteredProfiles.length === 0 && (
              <tr>
                <td colSpan={6} className="px-4 py-10 text-center text-sm text-muted-foreground">
                  No hay usuarios que coincidan con la búsqueda.
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
}
