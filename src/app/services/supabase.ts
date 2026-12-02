import { createClient } from "@supabase/supabase-js";
import {
  FACULTADES_LICENCIATURA,
  MICROFILM_SIN_ASIGNAR,
  PREPARATORIAS,
  UNIDADES_ACADEMICAS,
  getCicloEscolarAnioFin,
  getCicloEscolarLabel,
  getDivisionFromClave,
  getEstadoResumen,
  isMicrofilmAsignado,
  normalizeAsignaciones,
  normalizeNumeroMicrofilm,
  parseCicloAnioFin,
} from "../domain";
import type {
  AccesoDivision,
  Account,
  Catalogos,
  CycleSummary,
  DatabaseBackupPayload,
  DivisionAcademica,
  EstadoDocumento,
  ManagedProfile,
  ManagedRole,
  Procedencia,
  RegistroMicrofilm,
  RegistroMicrofilmBulkChanges,
  TrimestreMicrofilm,
  UnidadAcademica,
  UsuarioAsignacion,
} from "../domain";

const IS_DEV = Boolean(import.meta.env.DEV);

const rawSupabaseUrl = (import.meta.env.VITE_SUPABASE_URL ?? "").trim();
const supabaseUrl = rawSupabaseUrl.replace(/\/rest\/v1\/?$/, "").replace(/\/+$/, "");
const supabaseKey = (
  import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY ??
  import.meta.env.VITE_SUPABASE_ANON_KEY ??
  ""
).trim();

// En producción limpiamos cualquier bandera residual de modo mock guardada previamente
if (!IS_DEV && typeof window !== "undefined") {
  window.localStorage.removeItem("app_force_mock");
  window.localStorage.removeItem("app_mock_division");
}

const forceMock =
  IS_DEV &&
  (import.meta.env.VITE_USE_MOCK === "true" ||
    import.meta.env.VITE_USE_MOCK === "1" ||
    (typeof window !== "undefined" && window.localStorage.getItem("app_force_mock") === "true"));

export let isMockMode = IS_DEV && Boolean(forceMock || !supabaseUrl || !supabaseKey);

export function enableMockMode(mockDivision?: AccesoDivision) {
  if (!IS_DEV) return;
  isMockMode = true;
  if (typeof window !== "undefined") {
    window.localStorage.removeItem("app_mock_signed_out");
    window.localStorage.setItem("app_force_mock", "true");
    if (mockDivision) {
      window.localStorage.setItem("app_mock_division", mockDivision);
    }
  }
}

export function disableMockMode() {
  isMockMode = IS_DEV && Boolean(!supabaseUrl || !supabaseKey);
  if (typeof window !== "undefined") {
    window.localStorage.removeItem("app_force_mock");
    window.localStorage.removeItem("app_mock_division");
  }
}

function assertSupabaseConfigured() {
  if (!supabaseUrl || !supabaseKey) {
    throw new Error("Falta configurar la conexión a Supabase (VITE_SUPABASE_URL / VITE_SUPABASE_PUBLISHABLE_KEY).");
  }
}

export const supabase = supabaseUrl && supabaseKey
  ? createClient(supabaseUrl, supabaseKey, {
      auth: {
        persistSession: true,
        autoRefreshToken: true,
      },
    })
  : (null as unknown as ReturnType<typeof createClient>);

function normalizeAccesoDivision(
  rawDivision?: string | null,
  role?: ManagedRole
): AccesoDivision {
  if (rawDivision === "bachillerato" || rawDivision === "licenciatura" || rawDivision === "ambas") {
    return rawDivision;
  }
  return role === "admin" ? "ambas" : "bachillerato";
}

function normalizeEstadoDoc(raw?: string | null): EstadoDocumento {
  if (raw === "aceptado" || raw === "rechazado") return raw;
  return "pendiente";
}

function normalizeProcedencia(raw?: string | null): Procedencia {
  return raw === "no uas" ? "no uas" : "uas";
}

function normalizeTrimestre(raw?: string | null): TrimestreMicrofilm {
  if (raw === "AGOSTO-OCT" || raw === "NOV-ENE" || raw === "FEB-ABR" || raw === "MAY-JUL") {
    return raw;
  }
  return "AGOSTO-OCT";
}

function isMissingTableError(error: unknown): boolean {
  const err = error as { code?: string; message?: string; status?: number } | null;
  const msg = (err?.message ?? "").toLowerCase();
  return (
    err?.code === "42P01" ||
    err?.code === "PGRST205" ||
    err?.status === 404 ||
    msg.includes("does not exist") ||
    msg.includes("could not find the table")
  );
}

// -- Database Row Types ---------------------------------------------------------

type ProfileRow = {
  id: string;
  email: string | null;
  display_name: string;
  role: ManagedRole;
  division?: AccesoDivision | null;
  active: boolean;
};

type ProfileAdminRow = ProfileRow & {
  created_at: string;
  updated_at: string;
};

type UsuarioAsignacionRow = {
  id: string;
  profile_id: string;
  unidad_clave: string;
  programa: string | null;
};

type UnidadAcademicaRow = {
  clave: string;
  nombre: string;
  division: DivisionAcademica;
  programas: string[] | null;
  activo: boolean;
};

type MicrofilmRegistroRow = {
  id: string;
  division: DivisionAcademica;
  unidad_clave: string;
  unidad_nombre: string;
  programa: string | null;
  nombre_alumno: string;
  procedencia: Procedencia;
  numero_cuenta: string | null;
  numero_folio: string | null;
  acta_estado: EstadoDocumento;
  certificado_estado: EstadoDocumento;
  dictamen_estado: EstadoDocumento;
  consentimiento_estado: EstadoDocumento;
  protesta_estado: EstadoDocumento;
  numero_microfilm: string | null;
  usuario_responsable: string | null;
  usuario_id: string | null;
  ciclo: string;
  trimestre: TrimestreMicrofilm;
  observaciones: string | null;
  created_at?: string;
  updated_at?: string;
};

// -- Mappers --------------------------------------------------------------------

function mapUnidad(row: UnidadAcademicaRow): UnidadAcademica {
  return {
    clave: row.clave,
    nombre: row.nombre,
    division: row.division ?? getDivisionFromClave(row.clave),
    programas: Array.isArray(row.programas) ? row.programas : [],
    activo: row.activo ?? true,
  };
}

function mapRegistro(row: MicrofilmRegistroRow): RegistroMicrofilm {
  return {
    id: row.id,
    division: row.division ?? getDivisionFromClave(row.unidad_clave),
    unidadClave: row.unidad_clave,
    unidadNombre: row.unidad_nombre,
    programa: row.programa ?? "",
    nombreAlumno: row.nombre_alumno,
    procedencia: normalizeProcedencia(row.procedencia),
    numeroCuenta: row.numero_cuenta ?? "",
    numeroFolio: row.numero_folio ?? "",
    actaEstado: normalizeEstadoDoc(row.acta_estado),
    certificadoEstado: normalizeEstadoDoc(row.certificado_estado),
    dictamenEstado: normalizeEstadoDoc(row.dictamen_estado),
    consentimientoEstado: normalizeEstadoDoc(row.consentimiento_estado),
    protestaEstado: normalizeEstadoDoc(row.protesta_estado),
    numeroMicrofilm: normalizeNumeroMicrofilm(row.numero_microfilm),
    usuarioResponsable: (row.usuario_responsable ?? "").trim(),
    usuarioId: row.usuario_id ?? null,
    ciclo: row.ciclo,
    trimestre: normalizeTrimestre(row.trimestre),
    observaciones: row.observaciones ?? "",
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

function mapManagedProfile(row: ProfileAdminRow): ManagedProfile {
  return {
    id: row.id,
    email: row.email ?? "",
    displayName: row.display_name,
    role: row.role,
    division: normalizeAccesoDivision(row.division, row.role),
    active: row.active,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

function toDbRegistroPayload(r: RegistroMicrofilm, unidades: UnidadAcademica[]) {
  const matchedUnidad = unidades.find(u => u.clave === r.unidadClave);
  const division = r.division ?? matchedUnidad?.division ?? getDivisionFromClave(r.unidadClave);
  return {
    division,
    unidad_clave: r.unidadClave.trim(),
    unidad_nombre: (r.unidadNombre || matchedUnidad?.nombre || "").trim(),
    programa: (r.programa ?? "").trim(),
    nombre_alumno: r.nombreAlumno.trim().toUpperCase(),
    procedencia: normalizeProcedencia(r.procedencia),
    numero_cuenta: r.numeroCuenta.trim(),
    numero_folio: r.numeroFolio.trim(),
    acta_estado: normalizeEstadoDoc(r.actaEstado),
    certificado_estado: normalizeEstadoDoc(r.certificadoEstado),
    dictamen_estado: normalizeEstadoDoc(r.dictamenEstado),
    consentimiento_estado: normalizeEstadoDoc(r.consentimientoEstado),
    protesta_estado: normalizeEstadoDoc(r.protestaEstado),
    numero_microfilm: normalizeNumeroMicrofilm(r.numeroMicrofilm),
    usuario_responsable: r.usuarioResponsable.trim().toUpperCase(),
    usuario_id: r.usuarioId ?? null,
    ciclo: r.ciclo.trim(),
    trimestre: normalizeTrimestre(r.trimestre),
    observaciones: (r.observaciones ?? "").trim(),
  };
}

// -- Local Mock Mode (DEV ONLY) -------------------------------------------------

const MOCK_REGISTROS_KEY = "app_microfilm_mock_registros_v1";
const MOCK_UNIDADES_KEY = "app_microfilm_mock_unidades_v1";
const MOCK_PROFILES_KEY = "app_microfilm_mock_profiles_v1";
const MOCK_ASIGNACIONES_KEY = "app_microfilm_mock_asignaciones_v1";

const DEFAULT_MOCK_ASIGNACIONES: UsuarioAsignacion[] = [
  { id: "asig-1", profileId: "usr-thalia-02", unidadClave: "4700", programa: null },
  { id: "asig-2", profileId: "usr-thalia-02", unidadClave: "4800", programa: null },
  { id: "asig-3", profileId: "usr-karla-03", unidadClave: "8240", programa: null },
  { id: "asig-4", profileId: "usr-karla-03", unidadClave: "8260", programa: null },
];

const DEFAULT_MOCK_PROFILES: ManagedProfile[] = [
  {
    id: "usr-admin-01",
    email: "admin.microfilm@uas.edu.mx",
    displayName: "ADMIN",
    role: "admin",
    division: "ambas",
    active: true,
    createdAt: "2026-01-10T09:00:00.000Z",
    updatedAt: "2026-01-10T09:00:00.000Z",
  },
  {
    id: "usr-thalia-02",
    email: "thalia@uas.edu.mx",
    displayName: "THALIA",
    role: "operador",
    division: "ambas",
    active: true,
    createdAt: "2026-01-11T09:00:00.000Z",
    updatedAt: "2026-01-11T09:00:00.000Z",
  },
  {
    id: "usr-karla-03",
    email: "karla@uas.edu.mx",
    displayName: "KARLA",
    role: "operador",
    division: "ambas",
    active: true,
    createdAt: "2026-01-12T09:00:00.000Z",
    updatedAt: "2026-01-12T09:00:00.000Z",
  },
  {
    id: "usr-mayra-04",
    email: "mayra@uas.edu.mx",
    displayName: "MAYRA",
    role: "operador",
    division: "ambas",
    active: true,
    createdAt: "2026-01-13T09:00:00.000Z",
    updatedAt: "2026-01-13T09:00:00.000Z",
  },
];

const DEFAULT_MOCK_REGISTROS: RegistroMicrofilm[] = [
  {
    id: "mic-001",
    division: "licenciatura",
    unidadClave: "4700",
    unidadNombre: FACULTADES_LICENCIATURA[10].nombre,
    programa: "LICENCIATURA EN INGENIERÍA CIVIL",
    nombreAlumno: "VALDEZ MORALES LUIS FERNANDO",
    procedencia: "uas",
    numeroCuenta: "19450123",
    numeroFolio: "F-2026-001",
    actaEstado: "aceptado",
    certificadoEstado: "aceptado",
    dictamenEstado: "aceptado",
    consentimientoEstado: "aceptado",
    protestaEstado: "aceptado",
    numeroMicrofilm: "470020260001",
    usuarioResponsable: "THALIA",
    usuarioId: "usr-thalia-02",
    ciclo: "2026-2027",
    trimestre: "AGOSTO-OCT",
    observaciones: "",
  },
  {
    id: "mic-002",
    division: "licenciatura",
    unidadClave: "4800",
    unidadNombre: FACULTADES_LICENCIATURA[11].nombre,
    programa: "LICENCIATURA EN INGENIERÍA EN SISTEMAS DE INFORMACIÓN",
    nombreAlumno: "SANCHEZ LIZARRAGA ANDREA SOFIA",
    procedencia: "no uas",
    numeroCuenta: "20481145",
    numeroFolio: "F-2026-002",
    actaEstado: "aceptado",
    certificadoEstado: "rechazado",
    dictamenEstado: "aceptado",
    consentimientoEstado: "aceptado",
    protestaEstado: "pendiente",
    numeroMicrofilm: MICROFILM_SIN_ASIGNAR,
    usuarioResponsable: "KARLA",
    usuarioId: "usr-karla-03",
    ciclo: "2026-2027",
    trimestre: "AGOSTO-OCT",
    observaciones: "Certificado sin legalización de origen.",
  },
  {
    id: "mic-003",
    division: "licenciatura",
    unidadClave: "4520",
    unidadNombre: FACULTADES_LICENCIATURA[3].nombre,
    programa: "LICENCIATURA EN DERECHO",
    nombreAlumno: "TIRADO OSUNA MARCO ANTONIO",
    procedencia: "uas",
    numeroCuenta: "18452099",
    numeroFolio: "F-2026-003",
    actaEstado: "aceptado",
    certificadoEstado: "aceptado",
    dictamenEstado: "aceptado",
    consentimientoEstado: "pendiente",
    protestaEstado: "aceptado",
    numeroMicrofilm: MICROFILM_SIN_ASIGNAR,
    usuarioResponsable: "MAYRA",
    usuarioId: "usr-mayra-04",
    ciclo: "2026-2027",
    trimestre: "NOV-ENE",
    observaciones: "Falta firma en carta de consentimiento.",
  },
  {
    id: "mic-004",
    division: "bachillerato",
    unidadClave: "8240",
    unidadNombre: PREPARATORIAS[10].nombre,
    programa: "Escolarizada",
    nombreAlumno: "MENDOZA QUINTERO DANIELA",
    procedencia: "uas",
    numeroCuenta: "22824011",
    numeroFolio: "B-2026-014",
    actaEstado: "aceptado",
    certificadoEstado: "aceptado",
    dictamenEstado: "aceptado",
    consentimientoEstado: "aceptado",
    protestaEstado: "aceptado",
    numeroMicrofilm: "824020260001",
    usuarioResponsable: "THALIA",
    usuarioId: "usr-thalia-02",
    ciclo: "2026-2027",
    trimestre: "NOV-ENE",
    observaciones: "",
  },
  {
    id: "mic-005",
    division: "bachillerato",
    unidadClave: "8260",
    unidadNombre: PREPARATORIAS[14].nombre,
    programa: "Escolarizada",
    nombreAlumno: "LOPEZ CAMACHO HECTOR JAVIER",
    procedencia: "no uas",
    numeroCuenta: "21826078",
    numeroFolio: "B-2025-119",
    actaEstado: "aceptado",
    certificadoEstado: "aceptado",
    dictamenEstado: "aceptado",
    consentimientoEstado: "aceptado",
    protestaEstado: "aceptado",
    numeroMicrofilm: "826020250001",
    usuarioResponsable: "KARLA",
    usuarioId: "usr-karla-03",
    ciclo: "2025-2026",
    trimestre: "MAY-JUL",
    observaciones: "",
  },
];

function loadLocalRegistros(): RegistroMicrofilm[] {
  if (typeof window === "undefined") return DEFAULT_MOCK_REGISTROS;
  try {
    const raw = window.localStorage.getItem(MOCK_REGISTROS_KEY);
    if (!raw) return DEFAULT_MOCK_REGISTROS;
    const parsed = JSON.parse(raw) as RegistroMicrofilm[];
    return Array.isArray(parsed) ? parsed : DEFAULT_MOCK_REGISTROS;
  } catch {
    return DEFAULT_MOCK_REGISTROS;
  }
}

function saveLocalRegistros(registros: RegistroMicrofilm[]) {
  if (typeof window !== "undefined") {
    window.localStorage.setItem(MOCK_REGISTROS_KEY, JSON.stringify(registros));
  }
}

function loadLocalUnidades(): UnidadAcademica[] {
  if (typeof window === "undefined") return UNIDADES_ACADEMICAS;
  try {
    const raw = window.localStorage.getItem(MOCK_UNIDADES_KEY);
    if (!raw) return UNIDADES_ACADEMICAS;
    const parsed = JSON.parse(raw) as UnidadAcademica[];
    return Array.isArray(parsed) && parsed.length ? parsed : UNIDADES_ACADEMICAS;
  } catch {
    return UNIDADES_ACADEMICAS;
  }
}

function saveLocalUnidades(unidades: UnidadAcademica[]) {
  if (typeof window !== "undefined") {
    window.localStorage.setItem(MOCK_UNIDADES_KEY, JSON.stringify(unidades));
  }
}

function loadLocalProfiles(): ManagedProfile[] {
  if (typeof window === "undefined") return DEFAULT_MOCK_PROFILES;
  try {
    const raw = window.localStorage.getItem(MOCK_PROFILES_KEY);
    if (!raw) return DEFAULT_MOCK_PROFILES;
    const parsed = JSON.parse(raw) as ManagedProfile[];
    return Array.isArray(parsed) && parsed.length ? parsed : DEFAULT_MOCK_PROFILES;
  } catch {
    return DEFAULT_MOCK_PROFILES;
  }
}

function saveLocalProfiles(profiles: ManagedProfile[]) {
  if (typeof window !== "undefined") {
    window.localStorage.setItem(MOCK_PROFILES_KEY, JSON.stringify(profiles));
  }
}

function loadLocalAsignaciones(): UsuarioAsignacion[] {
  if (typeof window === "undefined") return DEFAULT_MOCK_ASIGNACIONES;
  try {
    const raw = window.localStorage.getItem(MOCK_ASIGNACIONES_KEY);
    if (!raw) return DEFAULT_MOCK_ASIGNACIONES;
    const parsed = JSON.parse(raw) as UsuarioAsignacion[];
    return Array.isArray(parsed) ? parsed : DEFAULT_MOCK_ASIGNACIONES;
  } catch {
    return DEFAULT_MOCK_ASIGNACIONES;
  }
}

function saveLocalAsignaciones(asignaciones: UsuarioAsignacion[]) {
  if (typeof window !== "undefined") {
    window.localStorage.setItem(MOCK_ASIGNACIONES_KEY, JSON.stringify(asignaciones));
  }
}

function mapAsignacion(row: UsuarioAsignacionRow): UsuarioAsignacion {
  return {
    id: row.id,
    profileId: row.profile_id,
    unidadClave: row.unidad_clave,
    programa: row.programa ?? null,
  };
}

async function fetchAsignacionesByProfileId(profileId: string): Promise<UsuarioAsignacion[]> {
  if (isMockMode) {
    return loadLocalAsignaciones().filter(a => a.profileId === profileId);
  }
  const { data, error } = await supabase
    .from("usuario_asignaciones")
    .select("id,profile_id,unidad_clave,programa")
    .eq("profile_id", profileId);

  if (error) {
    if (isMissingTableError(error)) return [];
    throw error;
  }
  return ((data ?? []) as UsuarioAsignacionRow[]).map(mapAsignacion);
}

async function fetchAllAsignaciones(): Promise<UsuarioAsignacion[]> {
  if (isMockMode) {
    return loadLocalAsignaciones();
  }
  const { data, error } = await supabase
    .from("usuario_asignaciones")
    .select("id,profile_id,unidad_clave,programa");

  if (error) {
    if (isMissingTableError(error)) return [];
    throw error;
  }
  return ((data ?? []) as UsuarioAsignacionRow[]).map(mapAsignacion);
}

export async function saveUsuarioAsignaciones(
  profileId: string,
  asignaciones: UsuarioAsignacion[]
): Promise<UsuarioAsignacion[]> {
  const normalized = normalizeAsignaciones(
    asignaciones.map(a => ({ ...a, profileId }))
  );

  if (isMockMode) {
    const others = loadLocalAsignaciones().filter(a => a.profileId !== profileId);
    const created: UsuarioAsignacion[] = normalized.map((a, idx) => ({
      ...a,
      id: `asig-${Date.now()}-${idx}`,
      profileId,
    }));
    saveLocalAsignaciones([...others, ...created]);
    return created;
  }

  assertSupabaseConfigured();
  const { error: deleteError } = await supabase
    .from("usuario_asignaciones")
    .delete()
    .eq("profile_id", profileId);

  if (deleteError) {
    if (isMissingTableError(deleteError)) {
      throw new Error(
        "Falta la tabla 'public.usuario_asignaciones' en Supabase. Ejecuta el script supabase/sql/002_usuario_asignaciones.sql en el SQL Editor."
      );
    }
    throw deleteError;
  }

  if (normalized.length === 0) return [];

  const { data, error: insertError } = await supabase
    .from("usuario_asignaciones")
    .insert(
      normalized.map(a => ({
        profile_id: profileId,
        unidad_clave: a.unidadClave,
        programa: a.programa ?? null,
      }))
    )
    .select("id,profile_id,unidad_clave,programa");

  if (insertError) throw insertError;
  return ((data ?? []) as UsuarioAsignacionRow[]).map(mapAsignacion);
}

// -- Catalogos (Unidades Academicas) --------------------------------------------

export async function fetchCatalogos(): Promise<Catalogos> {
  if (isMockMode) {
    return {
      unidades: loadLocalUnidades().filter(u => u.activo !== false),
    };
  }

  assertSupabaseConfigured();

  const { data, error } = await supabase
    .from("unidades_academicas")
    .select("clave,nombre,division,programas,activo")
    .eq("activo", true)
    .order("clave");

  if (error) throw error;
  return {
    unidades: ((data ?? []) as UnidadAcademicaRow[]).map(mapUnidad),
  };
}

export async function fetchCatalogosAdmin(): Promise<Catalogos> {
  if (isMockMode) {
    return {
      unidades: loadLocalUnidades(),
    };
  }

  assertSupabaseConfigured();

  const { data, error } = await supabase
    .from("unidades_academicas")
    .select("clave,nombre,division,programas,activo")
    .order("clave");

  if (error) throw error;
  return {
    unidades: ((data ?? []) as UnidadAcademicaRow[]).map(mapUnidad),
  };
}

export async function createUnidad(unidad: UnidadAcademica): Promise<void> {
  const clean: UnidadAcademica = {
    clave: unidad.clave.trim(),
    nombre: unidad.nombre.trim(),
    division: unidad.division ?? getDivisionFromClave(unidad.clave),
    programas: unidad.programas.map(p => p.trim()).filter(Boolean),
    activo: unidad.activo ?? true,
  };

  if (isMockMode) {
    const list = loadLocalUnidades();
    if (list.some(u => u.clave === clean.clave)) {
      throw new Error(`Ya existe una unidad académica con clave ${clean.clave}.`);
    }
    saveLocalUnidades([...list, clean].sort((a, b) => a.clave.localeCompare(b.clave)));
    return;
  }

  assertSupabaseConfigured();
  const { error } = await supabase
    .from("unidades_academicas")
    .insert({
      clave: clean.clave,
      nombre: clean.nombre,
      division: clean.division,
      programas: clean.programas,
      activo: clean.activo ?? true,
    });

  if (error) throw error;
}

export async function updateUnidad(unidad: UnidadAcademica): Promise<void> {
  const clean: UnidadAcademica = {
    clave: unidad.clave.trim(),
    nombre: unidad.nombre.trim(),
    division: unidad.division ?? getDivisionFromClave(unidad.clave),
    programas: unidad.programas.map(p => p.trim()).filter(Boolean),
    activo: unidad.activo ?? true,
  };

  if (isMockMode) {
    const list = loadLocalUnidades();
    saveLocalUnidades(list.map(u => (u.clave === clean.clave ? clean : u)));
    return;
  }

  assertSupabaseConfigured();
  const { error } = await supabase
    .from("unidades_academicas")
    .update({
      nombre: clean.nombre,
      division: clean.division,
      programas: clean.programas,
      activo: clean.activo ?? true,
    })
    .eq("clave", clean.clave);

  if (error) throw error;
}

export async function deleteUnidad(clave: string): Promise<void> {
  if (isMockMode) {
    saveLocalUnidades(loadLocalUnidades().filter(u => u.clave !== clave));
    return;
  }

  assertSupabaseConfigured();
  const { error } = await supabase
    .from("unidades_academicas")
    .delete()
    .eq("clave", clave);

  if (error) throw error;
}

// -- Microfilm Registros CRUD ---------------------------------------------------

export async function fetchRegistros(): Promise<RegistroMicrofilm[]> {
  if (isMockMode) {
    return loadLocalRegistros();
  }

  assertSupabaseConfigured();

  const pageSize = 1000;
  let from = 0;
  const rows: MicrofilmRegistroRow[] = [];

  while (true) {
    const { data, error } = await supabase
      .from("microfilm_registros")
      .select("*")
      .order("created_at", { ascending: false })
      .range(from, from + pageSize - 1);

    if (error) throw error;
    const chunk = (data ?? []) as MicrofilmRegistroRow[];
    rows.push(...chunk);
    if (chunk.length < pageSize) break;
    from += pageSize;
  }

  return rows.map(mapRegistro);
}

export async function createRegistro(
  registro: RegistroMicrofilm,
  catalogos: Catalogos
): Promise<RegistroMicrofilm> {
  const payload = toDbRegistroPayload(registro, catalogos.unidades);

  if (isMockMode) {
    const created: RegistroMicrofilm = {
      ...registro,
      id: `mic-${Date.now()}`,
      division: payload.division,
      unidadClave: payload.unidad_clave,
      unidadNombre: payload.unidad_nombre,
      programa: payload.programa,
      nombreAlumno: payload.nombre_alumno,
      procedencia: payload.procedencia,
      numeroCuenta: payload.numero_cuenta,
      numeroFolio: payload.numero_folio,
      actaEstado: payload.acta_estado,
      certificadoEstado: payload.certificado_estado,
      dictamenEstado: payload.dictamen_estado,
      consentimientoEstado: payload.consentimiento_estado,
      protestaEstado: payload.protesta_estado,
      numeroMicrofilm: payload.numero_microfilm,
      usuarioResponsable: payload.usuario_responsable,
      usuarioId: payload.usuario_id,
      ciclo: payload.ciclo,
      trimestre: payload.trimestre,
      observaciones: payload.observaciones,
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
    };
    const current = loadLocalRegistros();
    saveLocalRegistros([created, ...current]);
    return created;
  }

  assertSupabaseConfigured();
  const { data, error } = await supabase
    .from("microfilm_registros")
    .insert(payload)
    .select("*")
    .single<MicrofilmRegistroRow>();

  if (error || !data) throw error ?? new Error("No se pudo crear el registro.");
  return mapRegistro(data);
}

export async function updateRegistro(
  registro: RegistroMicrofilm,
  catalogos: Catalogos
): Promise<RegistroMicrofilm> {
  const payload = toDbRegistroPayload(registro, catalogos.unidades);

  if (isMockMode) {
    const updated: RegistroMicrofilm = {
      ...registro,
      division: payload.division,
      unidadClave: payload.unidad_clave,
      unidadNombre: payload.unidad_nombre,
      programa: payload.programa,
      nombreAlumno: payload.nombre_alumno,
      procedencia: payload.procedencia,
      numeroCuenta: payload.numero_cuenta,
      numeroFolio: payload.numero_folio,
      actaEstado: payload.acta_estado,
      certificadoEstado: payload.certificado_estado,
      dictamenEstado: payload.dictamen_estado,
      consentimientoEstado: payload.consentimiento_estado,
      protestaEstado: payload.protesta_estado,
      numeroMicrofilm: payload.numero_microfilm,
      usuarioResponsable: payload.usuario_responsable,
      usuarioId: payload.usuario_id,
      ciclo: payload.ciclo,
      trimestre: payload.trimestre,
      observaciones: payload.observaciones,
      updatedAt: new Date().toISOString(),
    };
    const current = loadLocalRegistros();
    saveLocalRegistros(current.map(r => (r.id === updated.id ? updated : r)));
    return updated;
  }

  assertSupabaseConfigured();
  const { data, error } = await supabase
    .from("microfilm_registros")
    .update(payload)
    .eq("id", registro.id)
    .select("*")
    .single<MicrofilmRegistroRow>();

  if (error || !data) throw error ?? new Error("No se pudo actualizar el registro.");
  return mapRegistro(data);
}

export async function bulkUpdateRegistros(
  ids: string[],
  changes: RegistroMicrofilmBulkChanges
): Promise<string[]> {
  if (ids.length === 0) return [];

  if (isMockMode) {
    const idSet = new Set(ids);
    const current = loadLocalRegistros();
    saveLocalRegistros(
      current.map(r =>
        idSet.has(r.id)
          ? {
              ...r,
              ...changes,
              numeroMicrofilm:
                changes.numeroMicrofilm !== undefined
                  ? normalizeNumeroMicrofilm(changes.numeroMicrofilm)
                  : r.numeroMicrofilm,
              updatedAt: new Date().toISOString(),
            }
          : r
      )
    );
    return ids;
  }

  assertSupabaseConfigured();
  const dbChanges: Record<string, string> = {};
  if (changes.actaEstado !== undefined) dbChanges.acta_estado = changes.actaEstado;
  if (changes.certificadoEstado !== undefined) dbChanges.certificado_estado = changes.certificadoEstado;
  if (changes.dictamenEstado !== undefined) dbChanges.dictamen_estado = changes.dictamenEstado;
  if (changes.consentimientoEstado !== undefined) dbChanges.consentimiento_estado = changes.consentimientoEstado;
  if (changes.protestaEstado !== undefined) dbChanges.protesta_estado = changes.protestaEstado;
  if (changes.numeroMicrofilm !== undefined) dbChanges.numero_microfilm = normalizeNumeroMicrofilm(changes.numeroMicrofilm);
  if (changes.usuarioResponsable !== undefined) dbChanges.usuario_responsable = changes.usuarioResponsable.trim().toUpperCase();
  if (changes.observaciones !== undefined) dbChanges.observaciones = changes.observaciones.trim();

  const { data, error } = await supabase
    .from("microfilm_registros")
    .update(dbChanges)
    .in("id", ids)
    .select("id");

  if (error) throw error;
  return ((data ?? []) as { id: string }[]).map(row => row.id);
}

export async function deleteRegistro(id: string): Promise<void> {
  if (isMockMode) {
    saveLocalRegistros(loadLocalRegistros().filter(r => r.id !== id));
    return;
  }

  assertSupabaseConfigured();
  const { error } = await supabase
    .from("microfilm_registros")
    .delete()
    .eq("id", id);

  if (error) throw error;
}

// -- Cycle Summaries & Maintenance ----------------------------------------------

export function buildCycleSummaries(registros: RegistroMicrofilm[]): CycleSummary[] {
  const currentCycle = getCicloEscolarAnioFin();
  const summaries = new Map<number, CycleSummary>();

  for (const r of registros) {
    const cicloAnioFin = parseCicloAnioFin(r.ciclo);
    const label = getCicloEscolarLabel(cicloAnioFin);
    const existing = summaries.get(cicloAnioFin) ?? {
      cicloAnioFin,
      label,
      isCurrent: cicloAnioFin === currentCycle,
      total: 0,
      pendiente: 0,
      rechazado: 0,
      completo: 0,
      sinMicrofilm: 0,
    };

    existing.total += 1;
    const estado = getEstadoResumen(r);
    existing[estado] += 1;
    if (!isMicrofilmAsignado(r.numeroMicrofilm)) {
      existing.sinMicrofilm += 1;
    }
    summaries.set(cicloAnioFin, existing);
  }

  return Array.from(summaries.values()).sort((a, b) => b.cicloAnioFin - a.cicloAnioFin);
}

export async function fetchCycleSummaries(): Promise<CycleSummary[]> {
  const registros = await fetchRegistros();
  return buildCycleSummaries(registros);
}

export async function deleteCycleRegistros(
  cicloAnioFin: number,
  division?: DivisionAcademica
): Promise<number> {
  const currentCycle = getCicloEscolarAnioFin();
  if (cicloAnioFin >= currentCycle) {
    throw new Error("El ciclo actual está protegido y no se puede borrar desde mantenimiento.");
  }

  const cicloLabel = getCicloEscolarLabel(cicloAnioFin);

  if (isMockMode) {
    const list = loadLocalRegistros();
    const filtered = list.filter(r => {
      if (r.ciclo !== cicloLabel) return true;
      if (!division) return false;
      return r.division !== division;
    });
    const deleted = list.length - filtered.length;
    saveLocalRegistros(filtered);
    return deleted;
  }

  assertSupabaseConfigured();
  let query = supabase
    .from("microfilm_registros")
    .delete()
    .eq("ciclo", cicloLabel);

  if (division) {
    query = query.eq("division", division);
  }

  const { data, error } = await query.select("id");
  if (error) throw error;
  return data?.length ?? 0;
}

// -- Full Backup & Restore (Admin) ----------------------------------------------

export async function exportFullDatabaseBackup(): Promise<DatabaseBackupPayload> {
  const [catalogos, registros, asignaciones] = await Promise.all([
    fetchCatalogosAdmin(),
    fetchRegistros(),
    fetchAllAsignaciones(),
  ]);

  return {
    app: "APP Microfilm",
    version: "1.0.0",
    exportedAt: new Date().toISOString(),
    unidades: catalogos.unidades,
    registros,
    asignaciones,
  };
}

export async function restoreFullDatabaseBackup(
  backup: DatabaseBackupPayload
): Promise<{ unidadesRestored: number; registrosRestored: number }> {
  if (!backup || backup.app !== "APP Microfilm" || !Array.isArray(backup.unidades) || !Array.isArray(backup.registros)) {
    throw new Error("El archivo JSON no corresponde a un respaldo válido de APP Microfilm.");
  }

  const cleanUnidades: UnidadAcademica[] = backup.unidades.map(u => ({
    clave: String(u.clave ?? "").trim(),
    nombre: String(u.nombre ?? "").trim(),
    division: u.division === "licenciatura" ? "licenciatura" : "bachillerato",
    programas: Array.isArray(u.programas) ? u.programas.map(p => String(p).trim()).filter(Boolean) : [],
    activo: u.activo !== false,
  })).filter(u => u.clave && u.nombre);

  const cleanRegistros: RegistroMicrofilm[] = backup.registros.map(r => ({
    id: String(r.id ?? "").trim() || crypto.randomUUID(),
    division: r.division === "licenciatura" ? "licenciatura" : "bachillerato",
    unidadClave: String(r.unidadClave ?? "").trim(),
    unidadNombre: String(r.unidadNombre ?? "").trim(),
    programa: String(r.programa ?? "").trim(),
    nombreAlumno: String(r.nombreAlumno ?? "").trim().toUpperCase(),
    procedencia: normalizeProcedencia(r.procedencia),
    numeroCuenta: String(r.numeroCuenta ?? "").trim(),
    numeroFolio: String(r.numeroFolio ?? "").trim(),
    actaEstado: normalizeEstadoDoc(r.actaEstado),
    certificadoEstado: normalizeEstadoDoc(r.certificadoEstado),
    dictamenEstado: normalizeEstadoDoc(r.dictamenEstado),
    consentimientoEstado: normalizeEstadoDoc(r.consentimientoEstado),
    protestaEstado: normalizeEstadoDoc(r.protestaEstado),
    numeroMicrofilm: normalizeNumeroMicrofilm(r.numeroMicrofilm),
    usuarioResponsable: String(r.usuarioResponsable ?? "").trim().toUpperCase(),
    usuarioId: r.usuarioId ?? null,
    ciclo: String(r.ciclo ?? "").trim() || getCicloEscolarLabel(getCicloEscolarAnioFin()),
    trimestre: normalizeTrimestre(r.trimestre),
    observaciones: String(r.observaciones ?? "").trim(),
  })).filter(r => r.nombreAlumno && r.unidadClave);

  if (isMockMode) {
    const existingUnidades = new Map(loadLocalUnidades().map(u => [u.clave, u]));
    for (const u of cleanUnidades) existingUnidades.set(u.clave, u);
    saveLocalUnidades(Array.from(existingUnidades.values()).sort((a, b) => a.clave.localeCompare(b.clave)));

    const existingReg = new Map(loadLocalRegistros().map(r => [r.id, r]));
    for (const r of cleanRegistros) existingReg.set(r.id, r);
    saveLocalRegistros(Array.from(existingReg.values()));

    if (Array.isArray(backup.asignaciones) && backup.asignaciones.length > 0) {
      const merged = new Map<string, UsuarioAsignacion>();
      for (const a of loadLocalAsignaciones()) {
        merged.set(`${a.profileId ?? ""}::${a.unidadClave}::${a.programa ?? ""}`, a);
      }
      for (const a of backup.asignaciones) {
        if (!a.profileId || !a.unidadClave) continue;
        const cleanAsig: UsuarioAsignacion = {
          id: a.id ?? `asig-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
          profileId: a.profileId,
          unidadClave: a.unidadClave,
          programa: a.programa ?? null,
        };
        merged.set(`${cleanAsig.profileId}::${cleanAsig.unidadClave}::${cleanAsig.programa ?? ""}`, cleanAsig);
      }
      saveLocalAsignaciones(Array.from(merged.values()));
    }

    return {
      unidadesRestored: cleanUnidades.length,
      registrosRestored: cleanRegistros.length,
    };
  }

  assertSupabaseConfigured();

  if (cleanUnidades.length > 0) {
    const { error: uaError } = await supabase
      .from("unidades_academicas")
      .upsert(
        cleanUnidades.map(u => ({
          clave: u.clave,
          nombre: u.nombre,
          division: u.division,
          programas: u.programas,
          activo: u.activo ?? true,
        })),
        { onConflict: "clave" }
      );
    if (uaError) throw uaError;
  }

  const chunkSize = 200;
  for (let i = 0; i < cleanRegistros.length; i += chunkSize) {
    const chunk = cleanRegistros.slice(i, i + chunkSize).map(r => ({
      id: r.id,
      ...toDbRegistroPayload(r, cleanUnidades),
    }));
    const { error: regError } = await supabase
      .from("microfilm_registros")
      .upsert(chunk, { onConflict: "id" });
    if (regError) throw regError;
  }

  if (Array.isArray(backup.asignaciones) && backup.asignaciones.length > 0) {
    const profileIds = Array.from(new Set(backup.asignaciones.map(a => a.profileId).filter(Boolean))) as string[];
    if (profileIds.length > 0) {
      const { data: existingProfiles, error: profErr } = await supabase
        .from("profiles")
        .select("id")
        .in("id", profileIds);
      if (!profErr && existingProfiles && existingProfiles.length > 0) {
        const validProfileIds = new Set(existingProfiles.map(p => (p as { id: string }).id));
        const grouped = new Map<string, UsuarioAsignacion[]>();
        for (const asig of backup.asignaciones) {
          if (!asig.profileId || !validProfileIds.has(asig.profileId)) continue;
          const list = grouped.get(asig.profileId) ?? [];
          list.push(asig);
          grouped.set(asig.profileId, list);
        }
        for (const [profileId, list] of grouped.entries()) {
          await saveUsuarioAsignaciones(profileId, list).catch(() => {});
        }
      }
    }
  }

  return {
    unidadesRestored: cleanUnidades.length,
    registrosRestored: cleanRegistros.length,
  };
}

// -- Auth and User Management ---------------------------------------------------

export async function signInAdmin(email: string, password: string) {
  const forceMockActive =
    IS_DEV &&
    isMockMode &&
    ((typeof window !== "undefined" && window.localStorage.getItem("app_force_mock") === "true") ||
      !supabaseUrl ||
      !supabaseKey);

  if (forceMockActive) {
    if (typeof window !== "undefined") {
      window.localStorage.removeItem("app_mock_signed_out");
      window.localStorage.setItem("app_mock_email", email.trim().toLowerCase());
    }
    return;
  }

  disableMockMode();
  assertSupabaseConfigured();

  const { error } = await supabase.auth.signInWithPassword({ email, password });
  if (error) throw error;
}

export async function requestPasswordRecovery(email: string) {
  if (isMockMode) return;
  assertSupabaseConfigured();
  const { error } = await supabase.auth.resetPasswordForEmail(email);
  if (error) throw error;
}

function getRecoveryToken(input: string) {
  const value = input.trim();
  try {
    const url = new URL(value);
    return {
      token: null,
      tokenHash: url.searchParams.get("token_hash") ?? url.searchParams.get("token"),
    };
  } catch {
    return { token: value, tokenHash: null };
  }
}

export async function verifyPasswordRecoveryInput(email: string, recoveryInput: string) {
  if (isMockMode) return;
  assertSupabaseConfigured();
  const { token, tokenHash } = getRecoveryToken(recoveryInput);
  if (!token && !tokenHash) throw new Error("El código o enlace de recuperación no es válido.");

  const { error: verificationError } = tokenHash
    ? await supabase.auth.verifyOtp({ token_hash: tokenHash, type: "recovery" })
    : await supabase.auth.verifyOtp({ email, token: token!, type: "recovery" });
  if (verificationError) throw verificationError;
}

export async function updatePasswordFromRecovery(password: string) {
  if (isMockMode) return;
  assertSupabaseConfigured();
  try {
    const { error } = await supabase.auth.updateUser({ password });
    if (error) throw error;
  } finally {
    await supabase.auth.signOut();
  }
}

export async function signOutAdmin() {
  if (isMockMode) {
    if (typeof window !== "undefined") {
      window.localStorage.setItem("app_mock_signed_out", "true");
      window.localStorage.removeItem("app_mock_email");
    }
    disableMockMode();
    return;
  }
  assertSupabaseConfigured();
  await supabase.auth.signOut();
}

export async function getCurrentAccount(): Promise<Account | null> {
  if (IS_DEV && isMockMode) {
    if (typeof window !== "undefined" && window.localStorage.getItem("app_mock_signed_out") === "true") {
      return null;
    }

    const profiles = loadLocalProfiles();
    const mockEmail = typeof window !== "undefined" ? window.localStorage.getItem("app_mock_email") : null;
    const mockDivision = typeof window !== "undefined"
      ? (window.localStorage.getItem("app_mock_division") as AccesoDivision | null)
      : null;

    const matched =
      (mockEmail ? profiles.find(p => p.email.toLowerCase() === mockEmail.toLowerCase()) : undefined) ??
      (mockDivision ? profiles.find(p => p.division === mockDivision) : undefined) ??
      profiles[0] ??
      DEFAULT_MOCK_PROFILES[0];

    if (!matched.active) {
      throw new Error("La cuenta está desactivada.");
    }

    const asignaciones = await fetchAsignacionesByProfileId(matched.id);

    return {
      id: matched.id,
      displayName: matched.displayName,
      email: matched.email,
      password: "",
      role: matched.role,
      division: normalizeAccesoDivision(matched.division, matched.role),
      asignaciones,
    };
  }

  if (!supabaseUrl || !supabaseKey) return null;

  const { data: sessionData } = await supabase.auth.getSession();
  const user = sessionData.session?.user;
  if (!user) return null;

  const { data, error } = await supabase
    .from("profiles")
    .select("id,email,display_name,role,division,active")
    .eq("id", user.id)
    .single<ProfileRow>();

  if (error || !data) throw error ?? new Error("No se encontró el perfil del usuario.");
  if (!data.active) throw new Error("La cuenta está desactivada.");

  const asignaciones = await fetchAsignacionesByProfileId(data.id);

  return {
    id: data.id,
    displayName: data.display_name,
    email: data.email ?? user.email ?? "",
    password: "",
    role: data.role,
    division: normalizeAccesoDivision(data.division, data.role),
    asignaciones,
  };
}

export async function updateCurrentAccount(account: Account) {
  if (isMockMode) {
    const profiles = loadLocalProfiles();
    const next = profiles.map(p =>
      p.id === account.id ? { ...p, displayName: account.displayName.trim(), updatedAt: new Date().toISOString() } : p
    );
    saveLocalProfiles(next);
    return;
  }

  assertSupabaseConfigured();
  const { data: userData, error: userError } = await supabase.auth.getUser();
  if (userError) throw userError;
  const user = userData.user;
  if (!user) throw new Error("No hay una sesión activa.");

  if (account.password.trim()) {
    const { error } = await supabase.auth.updateUser({ password: account.password });
    if (error) throw error;
  }

  const { error } = await supabase
    .from("profiles")
    .update({ display_name: account.displayName.trim() })
    .eq("id", user.id);

  if (error) throw error;
}

export async function fetchProfiles(): Promise<ManagedProfile[]> {
  if (isMockMode) {
    const profiles = loadLocalProfiles();
    const allAsigs = loadLocalAsignaciones();
    return profiles.map(p => ({
      ...p,
      asignaciones: allAsigs.filter(a => a.profileId === p.id),
    }));
  }

  assertSupabaseConfigured();
  const [{ data, error }, allAsigs] = await Promise.all([
    supabase
      .from("profiles")
      .select("id,email,display_name,role,division,active,created_at,updated_at")
      .order("created_at", { ascending: false }),
    fetchAllAsignaciones(),
  ]);

  if (error) throw error;
  const byProfile = new Map<string, UsuarioAsignacion[]>();
  for (const a of allAsigs) {
    if (!a.profileId) continue;
    const list = byProfile.get(a.profileId) ?? [];
    list.push(a);
    byProfile.set(a.profileId, list);
  }

  return ((data ?? []) as ProfileAdminRow[]).map(row => ({
    ...mapManagedProfile(row),
    asignaciones: byProfile.get(row.id) ?? [],
  }));
}

export async function createManagedUser(input: {
  email: string;
  displayName: string;
  role: ManagedRole;
  division?: AccesoDivision;
  asignaciones?: UsuarioAsignacion[];
}): Promise<ManagedProfile> {
  const role: ManagedRole = input.role === "admin" ? "admin" : "operador";
  const division = normalizeAccesoDivision(input.division, role);
  const cleanEmail = input.email.trim().toLowerCase();
  const cleanName = input.displayName.trim();

  if (isMockMode) {
    const profiles = loadLocalProfiles();
    if (profiles.some(p => p.email.toLowerCase() === cleanEmail)) {
      throw new Error("Ya existe un usuario con ese correo electrónico.");
    }
    const now = new Date().toISOString();
    const createdId = `usr-${Date.now()}`;
    const savedAsigs =
      input.asignaciones && input.asignaciones.length > 0
        ? await saveUsuarioAsignaciones(createdId, input.asignaciones)
        : [];
    const created: ManagedProfile = {
      id: createdId,
      email: cleanEmail,
      displayName: cleanName,
      role,
      division,
      active: true,
      asignaciones: savedAsigs,
      createdAt: now,
      updatedAt: now,
    };
    saveLocalProfiles([created, ...profiles]);
    return created;
  }

  assertSupabaseConfigured();
  const { data, error } = await supabase.functions.invoke("admin-create-user", {
    body: {
      email: cleanEmail,
      displayName: cleanName,
      role,
      division,
    },
  });

  if (error) throw error;
  if (!data?.profile) throw new Error("El usuario se creó, pero la función no regresó el perfil.");

  let createdRow = data.profile as ProfileAdminRow;
  if (createdRow.division !== division) {
    const { data: updatedRow, error: divisionError } = await supabase
      .from("profiles")
      .update({ division })
      .eq("id", createdRow.id)
      .select("id,email,display_name,role,division,active,created_at,updated_at")
      .single<ProfileAdminRow>();

    if (!divisionError && updatedRow) {
      createdRow = updatedRow;
    }
  }

  const savedAsigs =
    input.asignaciones && input.asignaciones.length > 0
      ? await saveUsuarioAsignaciones(createdRow.id, input.asignaciones)
      : [];

  return {
    ...mapManagedProfile({ ...createdRow, division }),
    asignaciones: savedAsigs,
  };
}

export async function deleteManagedUser(userId: string) {
  if (isMockMode) {
    const profiles = loadLocalProfiles().filter(p => p.id !== userId);
    saveLocalProfiles(profiles);
    saveLocalAsignaciones(loadLocalAsignaciones().filter(a => a.profileId !== userId));
    return;
  }

  assertSupabaseConfigured();
  const { data, error } = await supabase.functions.invoke("admin-delete-user", {
    body: { userId },
  });

  if (error) throw error;
  if (!data?.userId) throw new Error("La función no confirmó la eliminación del usuario.");
}

export async function updateProfileRoleActive(
  id: string,
  changes: { displayName?: string; role?: ManagedRole; division?: AccesoDivision; active?: boolean }
): Promise<ManagedProfile> {
  if (isMockMode) {
    const profiles = loadLocalProfiles();
    const existing = profiles.find(p => p.id === id);
    const nextRole = changes.role ?? existing?.role ?? "operador";
    const updated: ManagedProfile = {
      id,
      email: existing?.email ?? "operador@uas.edu.mx",
      displayName: changes.displayName?.trim() || existing?.displayName || "Usuario Microfilm",
      role: nextRole,
      division: changes.division ?? existing?.division ?? normalizeAccesoDivision(undefined, nextRole),
      active: changes.active ?? existing?.active ?? true,
      createdAt: existing?.createdAt ?? new Date().toISOString(),
      updatedAt: new Date().toISOString(),
    };
    const nextList = existing
      ? profiles.map(p => (p.id === id ? updated : p))
      : [updated, ...profiles];
    saveLocalProfiles(nextList);
    return updated;
  }

  assertSupabaseConfigured();

  const payload: Record<string, string | boolean> = {};
  if (changes.displayName !== undefined) payload.display_name = changes.displayName.trim();
  if (changes.role !== undefined) payload.role = changes.role;
  if (changes.division !== undefined) payload.division = changes.division;
  if (changes.active !== undefined) payload.active = changes.active;

  const { data, error } = await supabase
    .from("profiles")
    .update(payload)
    .eq("id", id)
    .select("id,email,display_name,role,division,active,created_at,updated_at")
    .single<ProfileAdminRow>();

  if (error || !data) throw error ?? new Error("No se pudo actualizar el perfil.");
  return mapManagedProfile(data);
}
