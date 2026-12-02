import type * as ExcelJSTypes from "exceljs";
import { saveCsvFile } from "../platform/saveCsv";
import { saveJsonFile } from "../platform/saveJson";
import { saveSqlFile } from "../platform/saveSql";
import { saveXlsxFile } from "../platform/saveXlsx";
import schemaInitSqlRaw from "../../supabase/sql/001_microfilm_init.sql?raw";

// -- Types ----------------------------------------------------------------------

export type DivisionAcademica = "bachillerato" | "licenciatura";
export type AccesoDivision = "bachillerato" | "licenciatura" | "ambas";
export type ModalidadPrepa = "Escolarizada" | "Semiescolarizada" | "Nocturno" | (string & {});
export type Procedencia = "uas" | "no uas";
export type EstadoDocumento = "pendiente" | "aceptado" | "rechazado";
export type TrimestreMicrofilm = "AGOSTO-OCT" | "NOV-ENE" | "FEB-ABR" | "MAY-JUL";
export type EstadoResumenMicrofilm = "pendiente" | "rechazado" | "completo";
export type AdminTab = "microfilm" | "metricas" | "catalogos" | "usuarios" | "mantenimiento";
export type ThemeMode = "light" | "dark";
export type ManagedRole = "admin" | "operador" | "consulta";

export interface UsuarioAsignacion {
  id?: string;
  profileId?: string;
  unidadClave: string;
  programa?: string | null;
}

export interface Account {
  id?: string;
  displayName: string;
  email: string;
  password: string;
  role?: ManagedRole;
  division?: AccesoDivision;
  asignaciones?: UsuarioAsignacion[];
}

export interface ManagedProfile {
  id: string;
  email: string;
  displayName: string;
  role: ManagedRole;
  division: AccesoDivision;
  active: boolean;
  asignaciones?: UsuarioAsignacion[];
  createdAt: string;
  updatedAt: string;
}

export interface UnidadAcademica {
  clave: string;
  nombre: string;
  division: DivisionAcademica;
  programas: string[];
  activo?: boolean;
}

export interface Catalogos {
  unidades: UnidadAcademica[];
}

export interface RegistroMicrofilm {
  id: string;
  division: DivisionAcademica;
  unidadClave: string;
  unidadNombre: string;
  programa: string;
  nombreAlumno: string;
  procedencia: Procedencia;
  numeroCuenta: string;
  numeroFolio: string;
  actaEstado: EstadoDocumento;
  certificadoEstado: EstadoDocumento;
  dictamenEstado: EstadoDocumento;
  consentimientoEstado: EstadoDocumento;
  protestaEstado: EstadoDocumento;
  numeroMicrofilm: string;
  usuarioResponsable: string;
  usuarioId?: string | null;
  ciclo: string;
  trimestre: TrimestreMicrofilm;
  observaciones: string;
  createdAt?: string;
  updatedAt?: string;
}

export type RegistroMicrofilmBulkChanges = Partial<Pick<
  RegistroMicrofilm,
  | "actaEstado"
  | "certificadoEstado"
  | "dictamenEstado"
  | "consentimientoEstado"
  | "protestaEstado"
  | "numeroMicrofilm"
  | "usuarioResponsable"
  | "observaciones"
>>;

export interface CycleSummary {
  cicloAnioFin: number;
  label: string;
  isCurrent: boolean;
  total: number;
  pendiente: number;
  rechazado: number;
  completo: number;
  sinMicrofilm: number;
}

export interface DatabaseBackupPayload {
  app: "APP Microfilm";
  version: "1.0.0";
  exportedAt: string;
  unidades: UnidadAcademica[];
  registros: RegistroMicrofilm[];
  asignaciones?: UsuarioAsignacion[];
}

// -- Constants ------------------------------------------------------------------

export const MODALIDADES_BACHILLERATO: string[] = [
  "Escolarizada",
  "Semiescolarizada",
  "Nocturno",
];

export const TRIMESTRES: TrimestreMicrofilm[] = [
  "AGOSTO-OCT",
  "NOV-ENE",
  "FEB-ABR",
  "MAY-JUL",
];

export const DOCUMENTO_FIELDS: {
  key: "actaEstado" | "certificadoEstado" | "dictamenEstado" | "consentimientoEstado" | "protestaEstado";
  label: string;
  shortLabel: string;
}[] = [
  { key: "actaEstado", label: "ACTA", shortLabel: "ACTA" },
  { key: "certificadoEstado", label: "CERTIFICADO", shortLabel: "CERTIFICADO" },
  { key: "dictamenEstado", label: "DICTAMEN", shortLabel: "DICTAMEN" },
  { key: "consentimientoEstado", label: "C. CONSENTIMIENTO", shortLabel: "C. CONSENT." },
  { key: "protestaEstado", label: "C. PROTESTA", shortLabel: "C. PROTESTA" },
];

export const MICROFILM_SIN_ASIGNAR = "sin asignar";

export const PREPARATORIAS: UnidadAcademica[] = [
  { clave: "8210", nombre: "PREPARATORIA CONCORDIA", programas: ["Escolarizada", "Semiescolarizada"], division: "bachillerato", activo: true },
  { clave: "8212", nombre: "PREPARATORIA CONCORDIA EXTENSIÓN POTRERILLOS", programas: ["Escolarizada", "Semiescolarizada"], division: "bachillerato", activo: true },
  { clave: "8213", nombre: "PREPARATORIA CONCORDIA EXTENSIÓN AGUA CALIENTE", programas: ["Escolarizada", "Semiescolarizada"], division: "bachillerato", activo: true },
  { clave: "8215", nombre: "PREPARATORIA CONCORDIA EXTENSIÓN EL VERDE", programas: ["Escolarizada"], division: "bachillerato", activo: true },
  { clave: "8220", nombre: "PREPARATORIA EL ROSARIO", programas: ["Escolarizada"], division: "bachillerato", activo: true },
  { clave: "8221", nombre: "PREPARATORIA EL ROSARIO EXTENSIÓN AGUA VERDE", programas: ["Escolarizada"], division: "bachillerato", activo: true },
  { clave: "8222", nombre: "PREPARATORIA EL ROSARIO EXTENSIÓN LOS POZOS", programas: ["Escolarizada"], division: "bachillerato", activo: true },
  { clave: "8230", nombre: "PREPARATORIA ESCUINAPA", programas: ["Escolarizada", "Semiescolarizada"], division: "bachillerato", activo: true },
  { clave: "8231", nombre: "PREPARATORIA ESCUINAPA EXTENSIÓN ISLA DEL BOSQUE", programas: ["Escolarizada"], division: "bachillerato", activo: true },
  { clave: "8232", nombre: "PREPARATORIA ESCUINAPA EXTENSIÓN TEACAPÁN", programas: ["Escolarizada"], division: "bachillerato", activo: true },
  { clave: "8240", nombre: "PREPARATORIA MAZATLÁN", programas: ["Escolarizada"], division: "bachillerato", activo: true },
  { clave: "8242", nombre: "PREPARATORIA MAZATLÁN EXT. LA NORIA", programas: ["Escolarizada"], division: "bachillerato", activo: true },
  { clave: "8250", nombre: "PREPARATORIA ANTONIO ROSALES", programas: ["Escolarizada"], division: "bachillerato", activo: true },
  { clave: "8251", nombre: "PREPARATORIA ANTONIO ROSALES EXTENSIÓN MÁRMOL", programas: ["Escolarizada", "Semiescolarizada"], division: "bachillerato", activo: true },
  { clave: "8260", nombre: "PREPARATORIA RUBÉN JARAMILLO", programas: ["Escolarizada", "Nocturno"], division: "bachillerato", activo: true },
  { clave: "8261", nombre: "PREPARATORIA VILLA UNIÓN", programas: ["Escolarizada"], division: "bachillerato", activo: true },
  { clave: "8262", nombre: "PREPARATORIA RUBÉN JARAMILLO EXTENSIÓN EL QUELITE", programas: ["Escolarizada"], division: "bachillerato", activo: true },
  { clave: "8270", nombre: "PREPARATORIA SAN IGNACIO", programas: ["Escolarizada"], division: "bachillerato", activo: true },
  { clave: "8271", nombre: "PREPARATORIA SAN IGNACIO EXTENSIÓN PIAXTLA", programas: ["Escolarizada"], division: "bachillerato", activo: true },
];

export const FACULTADES_LICENCIATURA: UnidadAcademica[] = [
  {
    clave: "2206",
    nombre: "FAC. DE MEDICINA (EXT. MAZATLÁN)",
    division: "licenciatura",
    programas: ["MÉDICO GENERAL"],
    activo: true,
  },
  {
    clave: "4500",
    nombre: "FAC. DE CIENCIAS SOCIALES MAZATLÁN",
    division: "licenciatura",
    programas: [
      "LICENCIATURA EN CIENCIAS DE LA COMUNICACIÓN",
      "LICENCIATURA EN COMERCIO INTERNACIONAL",
      "LICENCIATURA EN ECONOMÍA",
      "LICENCIATURA EN SOCIOLOGÍA",
    ],
    activo: true,
  },
  {
    clave: "4510",
    nombre: "FAC. DE CIENCIAS ECONÓMICO ADMINISTRATIVAS DE MAZATLÁN",
    division: "licenciatura",
    programas: [
      "LICENCIATURA EN ADMINISTRACIÓN DE EMPRESAS",
      "LICENCIATURA EN ADMINISTRACIÓN DE RECURSOS HUMANOS",
      "LICENCIATURA EN CONTADURÍA PÚBLICA",
      "LICENCIATURA EN MERCADOTECNIA",
    ],
    activo: true,
  },
  {
    clave: "4520",
    nombre: "FAC. DE DERECHO MAZATLÁN",
    division: "licenciatura",
    programas: [
      "LICENCIATURA EN CRIMINALÍSTICA Y CIENCIAS FORENSES",
      "LICENCIATURA EN DERECHO",
      "LICENCIATURA EN DERECHO MODALIDAD SEMIESCOLARIZADA",
    ],
    activo: true,
  },
  {
    clave: "4530",
    nombre: "FAC. DE PSICOLOGÍA MAZATLÁN",
    division: "licenciatura",
    programas: [
      "LICENCIATURA EN PSICOLOGÍA",
      "LICENCIATURA EN PSICOLOGÍA SEMIESCOLARIZADA",
    ],
    activo: true,
  },
  {
    clave: "4540",
    nombre: "UA DE GASTRONOMÍA Y NUTRICIÓN MAZATLÁN",
    division: "licenciatura",
    programas: [
      "LICENCIATURA EN GASTRONOMÍA",
      "LICENCIATURA EN NUTRICIÓN",
    ],
    activo: true,
  },
  {
    clave: "4550",
    nombre: "FAC. DE ARQUITECTURA Y DISEÑO INDUSTRIAL",
    division: "licenciatura",
    programas: [
      "LICENCIATURA EN ARQUITECTURA",
      "LICENCIATURA EN DISEÑO INDUSTRIAL",
    ],
    activo: true,
  },
  {
    clave: "4560",
    nombre: "UA DE EDUCACIÓN FÍSICA Y DEPORTE MAZATLÁN",
    division: "licenciatura",
    programas: [
      "LICENCIATURA EN EDUCACIÓN FÍSICA",
      "LICENCIATURA EN EDUCACIÓN DEPORTIVA (SEMIESCOLARIZADA)",
    ],
    activo: true,
  },
  {
    clave: "4570",
    nombre: "UA DE CIENCIAS DE LA EDUCACIÓN",
    division: "licenciatura",
    programas: [
      "LICENCIATURA EN CIENCIAS DE LA EDUCACIÓN",
      "LICENCIATURA EN CIENCIAS DE LA EDUCACIÓN SEMIESCOLARIZADA",
      "LICENCIATURA EN EDUCACIÓN MEDIA EN EL AREA DE ESPAÑOL",
      "LICENCIATURA EN EDUCACIÓN MEDIA EN EL ÁREA DE ESPAÑOL, MODALIDAD SEMIESCOLARIZADA",
    ],
    activo: true,
  },
  {
    clave: "4610",
    nombre: "ESCUELA DE TURISMO MAZATLÁN",
    division: "licenciatura",
    programas: ["LICENCIATURA EN TURISMO"],
    activo: true,
  },
  {
    clave: "4700",
    nombre: "FAC. DE INGENIERÍA Y TECNOLOGÍA DE MAZATLÁN",
    division: "licenciatura",
    programas: [
      "LICENCIATURA EN INGENIERÍA CIVIL",
      "LICENCIATURA EN INGENIERIA EN ENERGÍAS RENOVABLES",
      "LICENCIATURA EN INGENIERÍA EN PROCESOS INDUSTRIALES",
    ],
    activo: true,
  },
  {
    clave: "4800",
    nombre: "FAC. DE INFORMÁTICA MAZATLÁN",
    division: "licenciatura",
    programas: [
      "LICENCIATURA EN INFORMÁTICA",
      "LICENCIATURA EN INGENIERÍA EN SISTEMAS DE INFORMACIÓN",
      "LICENCIATURA EN INGENIERÍA EN SISTEMAS DE INFORMACIÓN (MODALIDAD VIRTUAL)",
    ],
    activo: true,
  },
  {
    clave: "4900",
    nombre: "FAC. DE CIENCIAS DEL MAR",
    division: "licenciatura",
    programas: [
      "LICENCIATURA EN BIOLOGÍA ACUÍCOLA",
      "LICENCIATURA EN BIOLOGÍA PESQUERA",
      "LICENCIATURA EN GESTIÓN DE ZONA COSTERA",
      "LICENCIATURA EN INGENIERÍA BIOTECNOLOGÍA ACUÁTICA",
    ],
    activo: true,
  },
  {
    clave: "4920",
    nombre: "CENTRO DE ESTUDIOS SUPERIORES DE EL ROSARIO",
    division: "licenciatura",
    programas: [
      "LICENCIATURA EN ADMINISTRACIÓN DE EMPRESAS",
      "LICENCIATURA EN INGENIERÍA AGRONÓMICA",
    ],
    activo: true,
  },
  {
    clave: "5810",
    nombre: "FAC. DE TRABAJO SOCIAL MAZATLÁN",
    division: "licenciatura",
    programas: [
      "LICENCIATURA EN TRABAJO SOCIAL",
      "LICENCIATURA EN TRABAJO SOCIAL SEMIESCOLARIZADA",
    ],
    activo: true,
  },
  {
    clave: "5820",
    nombre: "FAC. DE ENFERMERÍA MAZATLÁN",
    division: "licenciatura",
    programas: ["LICENCIATURA EN ENFERMERÍA"],
    activo: true,
  },
  {
    clave: "9054",
    nombre: "UA DE ARTES EXTENSIÓN MAZATLÁN",
    division: "licenciatura",
    programas: ["LICENCIATURA EN EDUCACIÓN ARTÍSTICA"],
    activo: true,
  },
  {
    clave: "9811",
    nombre: "CENTRO DE ESTUDIOS DE IDIOMAS MAZATLÁN",
    division: "licenciatura",
    programas: ["LICENCIATURA EN ENSEÑANZA DEL IDIOMA INGLES"],
    activo: true,
  },
];

export const UNIDADES_ACADEMICAS: UnidadAcademica[] = [
  ...PREPARATORIAS,
  ...FACULTADES_LICENCIATURA,
];

// -- Business Rules & Helpers ---------------------------------------------------

export function getDivisionFromClave(clave?: string | null): DivisionAcademica {
  const clean = (clave ?? "").trim();
  if (!clean || clean.startsWith("82")) {
    return "bachillerato";
  }
  return "licenciatura";
}

export function getDivisionLabel(division: DivisionAcademica): string {
  return division === "licenciatura" ? "Licenciatura" : "Bachillerato";
}

export function getAccesoDivisionLabel(division?: AccesoDivision): string {
  if (division === "licenciatura") return "Licenciatura";
  if (division === "bachillerato") return "Bachillerato";
  return "Ambas divisiones";
}

export function cleanStr(s: string): string {
  return s.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase();
}

export function getCicloEscolarAnioFin(date = new Date()): number {
  const mes = date.getMonth() + 1;
  return mes >= 8 ? date.getFullYear() + 1 : date.getFullYear();
}

export function getCicloEscolarLabel(cicloAnioFin: number): string {
  return `${cicloAnioFin - 1}-${cicloAnioFin}`;
}

export function parseCicloAnioFin(ciclo: string): number {
  const parts = ciclo.trim().split("-");
  if (parts.length === 2) {
    const endYear = Number(parts[1]);
    if (Number.isFinite(endYear) && endYear > 1900) return endYear;
  }
  const single = Number(ciclo.trim());
  if (Number.isFinite(single) && single > 1900) return single;
  return getCicloEscolarAnioFin();
}

export function getCurrentTrimestre(date = new Date()): TrimestreMicrofilm {
  const month = date.getMonth() + 1;
  if (month >= 8 && month <= 10) return "AGOSTO-OCT";
  if (month === 11 || month === 12 || month === 1) return "NOV-ENE";
  if (month >= 2 && month <= 4) return "FEB-ABR";
  return "MAY-JUL";
}

export function isMicrofilmAsignado(numeroMicrofilm?: string | null): boolean {
  const clean = (numeroMicrofilm ?? "").trim().toLowerCase();
  return Boolean(clean && clean !== MICROFILM_SIN_ASIGNAR);
}

export function normalizeNumeroMicrofilm(numeroMicrofilm?: string | null): string {
  const clean = (numeroMicrofilm ?? "").trim();
  if (!clean || clean.toLowerCase() === MICROFILM_SIN_ASIGNAR) {
    return MICROFILM_SIN_ASIGNAR;
  }
  return clean;
}

export function getEstadoResumen(
  reg: Pick<
    RegistroMicrofilm,
    | "actaEstado"
    | "certificadoEstado"
    | "dictamenEstado"
    | "consentimientoEstado"
    | "protestaEstado"
    | "numeroMicrofilm"
  >
): EstadoResumenMicrofilm {
  const estados: EstadoDocumento[] = [
    reg.actaEstado,
    reg.certificadoEstado,
    reg.dictamenEstado,
    reg.consentimientoEstado,
    reg.protestaEstado,
  ];
  if (estados.some(e => e === "rechazado")) {
    return "rechazado";
  }
  if (estados.every(e => e === "aceptado") && isMicrofilmAsignado(reg.numeroMicrofilm)) {
    return "completo";
  }
  return "pendiente";
}

export function sugerirNumeroMicrofilm(
  registros: Pick<RegistroMicrofilm, "numeroMicrofilm">[],
  unidadClave: string,
  anio = new Date().getFullYear()
): string {
  const cleanClave = unidadClave.trim().replace(/\s+/g, "");
  if (!cleanClave) return "";
  const prefix = `${cleanClave}${anio}`;
  let maxSeq = 0;

  for (const reg of registros) {
    const val = (reg.numeroMicrofilm ?? "").trim();
    if (!val.startsWith(prefix)) continue;
    const suffix = val.slice(prefix.length);
    if (/^\d+$/.test(suffix)) {
      const num = Number(suffix);
      if (Number.isFinite(num) && num > maxSeq) {
        maxSeq = num;
      }
    }
  }

  return `${prefix}${String(maxSeq + 1).padStart(4, "0")}`;
}

export function normalizeAsignaciones(list: UsuarioAsignacion[]): UsuarioAsignacion[] {
  const cleaned: UsuarioAsignacion[] = [];
  const fullUnits = new Set<string>();
  const seen = new Set<string>();

  for (const item of list) {
    const clave = (item.unidadClave ?? "").trim();
    if (!clave) continue;
    const prog = (item.programa ?? "").trim() || null;
    if (prog === null) {
      fullUnits.add(clave);
    }
    const key = `${clave}::${prog ?? ""}`;
    if (seen.has(key)) continue;
    seen.add(key);
    cleaned.push({
      id: item.id,
      profileId: item.profileId,
      unidadClave: clave,
      programa: prog,
    });
  }

  return cleaned.filter(item => item.programa === null || !fullUnits.has(item.unidadClave));
}

export function matchesAsignaciones(
  reg: Pick<RegistroMicrofilm, "unidadClave" | "programa">,
  asignaciones?: UsuarioAsignacion[]
): boolean {
  if (!asignaciones || asignaciones.length === 0) return true;
  return asignaciones.some(asig => {
    if (asig.unidadClave !== reg.unidadClave) return false;
    return !asig.programa || asig.programa === reg.programa;
  });
}

export function isUnidadAsignada(
  unidadClave: string,
  asignaciones?: UsuarioAsignacion[]
): boolean {
  if (!asignaciones || asignaciones.length === 0) return false;
  return asignaciones.some(asig => asig.unidadClave === unidadClave);
}

// -- Excel & CSV Export (13 Official Columns from IMagenFormatoMicro.jpeg) ------

export const MICROFILM_EXPORT_HEADERS = [
  "NOMBRE ALUMNO",
  "procedencia",
  "N° CUENTA",
  "N° FOLIO",
  "ACTA",
  "CERTIFICADO",
  "DICTAMEN",
  "C. CONSENTIMIENTO",
  "C. PROTESTA",
  "N° MICROFILM",
  "USUARIO",
  "CICLO",
  "TRIMESTRE",
] as const;

const MICROFILM_COLUMN_WIDTHS = [34, 14, 15, 14, 13, 14, 13, 19, 14, 17, 16, 13, 15];

function toOfficialRowValues(r: RegistroMicrofilm): (string | number)[] {
  return [
    r.nombreAlumno,
    r.procedencia,
    r.numeroCuenta,
    r.numeroFolio,
    r.actaEstado,
    r.certificadoEstado,
    r.dictamenEstado,
    r.consentimientoEstado,
    r.protestaEstado,
    normalizeNumeroMicrofilm(r.numeroMicrofilm),
    r.usuarioResponsable,
    r.ciclo,
    r.trimestre,
  ];
}

async function getExcelJS(): Promise<typeof ExcelJSTypes> {
  const mod = await import("exceljs");
  return ((mod as unknown as { default?: typeof ExcelJSTypes }).default ?? mod) as typeof ExcelJSTypes;
}

const THIN_BORDER: Partial<ExcelJSTypes.Borders> = {
  top: { style: "thin", color: { argb: "FFD1D5DB" } },
  left: { style: "thin", color: { argb: "FFD1D5DB" } },
  bottom: { style: "thin", color: { argb: "FFD1D5DB" } },
  right: { style: "thin", color: { argb: "FFD1D5DB" } },
};

function applyStatusCellStyle(cell: ExcelJSTypes.Cell, value: EstadoDocumento) {
  if (value === "aceptado") {
    cell.font = { name: "Calibri", size: 11, color: { argb: "FF006100" } };
  } else if (value === "rechazado") {
    cell.font = { name: "Calibri", size: 11, color: { argb: "FF9C0006" } };
  } else {
    cell.font = { name: "Calibri", size: 11, color: { argb: "FF9C6500" } };
  }
}

export async function buildMicrofilmWorkbook(
  registros: RegistroMicrofilm[],
  sheetName = "Microfilm"
): Promise<ExcelJSTypes.Workbook> {
  const ExcelJS = await getExcelJS();
  const workbook = new ExcelJS.Workbook();
  workbook.creator = "APP Microfilm";
  workbook.created = new Date();

  const sheet = workbook.addWorksheet(sheetName.slice(0, 31));
  sheet.views = [{ state: "frozen", ySplit: 1 }];

  const headerRow = sheet.addRow([...MICROFILM_EXPORT_HEADERS]);
  headerRow.height = 20;
  headerRow.eachCell((cell, colNumber) => {
    cell.fill = {
      type: "pattern",
      pattern: "solid",
      fgColor: { argb: "FFC6EFCE" },
    };
    cell.font = {
      name: "Calibri",
      size: 11,
      bold: true,
      color: { argb: "FF006100" },
    };
    cell.alignment = {
      vertical: "middle",
      horizontal: colNumber === 1 ? "left" : "center",
      wrapText: false,
    };
    cell.border = THIN_BORDER;
  });

  MICROFILM_COLUMN_WIDTHS.forEach((width, index) => {
    sheet.getColumn(index + 1).width = width;
  });

  for (const reg of registros) {
    const row = sheet.addRow(toOfficialRowValues(reg));
    row.height = 18;
    row.eachCell({ includeEmpty: true }, (cell, colNumber) => {
      cell.font = { name: "Calibri", size: 11, color: { argb: "FF111827" } };
      cell.alignment = {
        vertical: "middle",
        horizontal: colNumber === 1 ? "left" : "center",
        wrapText: false,
      };
      cell.border = THIN_BORDER;

      if (colNumber === 3 || colNumber === 4 || colNumber === 10) {
        cell.numFmt = "@";
      }
      if (colNumber === 5) applyStatusCellStyle(cell, reg.actaEstado);
      if (colNumber === 6) applyStatusCellStyle(cell, reg.certificadoEstado);
      if (colNumber === 7) applyStatusCellStyle(cell, reg.dictamenEstado);
      if (colNumber === 8) applyStatusCellStyle(cell, reg.consentimientoEstado);
      if (colNumber === 9) applyStatusCellStyle(cell, reg.protestaEstado);
      if (colNumber === 10 && !isMicrofilmAsignado(reg.numeroMicrofilm)) {
        cell.font = { name: "Calibri", size: 11, italic: true, color: { argb: "FF9C6500" } };
      }
    });
  }

  return workbook;
}

export async function exportMicrofilmXlsx(
  registros: RegistroMicrofilm[],
  filenameLabel: string
): Promise<void> {
  const workbook = await buildMicrofilmWorkbook(registros);
  const buffer = await workbook.xlsx.writeBuffer();
  const safeLabel = filenameLabel.replace(/[^a-zA-Z0-9_-]+/g, "_");
  await saveXlsxFile(`microfilm_${safeLabel}.xlsx`, new Uint8Array(buffer as ArrayBuffer));
}

export async function exportMicrofilmCsv(
  registros: RegistroMicrofilm[],
  filenameLabel: string
): Promise<void> {
  const rows = registros.map(r => toOfficialRowValues(r));
  const csv = [MICROFILM_EXPORT_HEADERS, ...rows]
    .map(row => row.map(cell => `"${String(cell ?? "").replace(/"/g, '""')}"`).join(","))
    .join("\r\n");
  const safeLabel = filenameLabel.replace(/[^a-zA-Z0-9_-]+/g, "_");
  await saveCsvFile(`microfilm_${safeLabel}.csv`, csv);
}

export async function buildFullBackupWorkbook(
  registros: RegistroMicrofilm[],
  unidades: UnidadAcademica[]
): Promise<ExcelJSTypes.Workbook> {
  const ExcelJS = await getExcelJS();
  const workbook = new ExcelJS.Workbook();
  workbook.creator = "APP Microfilm";
  workbook.created = new Date();

  const regSheet = workbook.addWorksheet("Registros");
  regSheet.views = [{ state: "frozen", ySplit: 1 }];
  const regHeaders = [
    ...MICROFILM_EXPORT_HEADERS,
    "DIVISION",
    "CLAVE UA",
    "UNIDAD ACADEMICA",
    "PROGRAMA",
    "ESTADO RESUMEN",
    "OBSERVACIONES",
  ];
  const regHeaderRow = regSheet.addRow(regHeaders);
  regHeaderRow.height = 20;
  regHeaderRow.eachCell(cell => {
    cell.fill = { type: "pattern", pattern: "solid", fgColor: { argb: "FFC6EFCE" } };
    cell.font = { name: "Calibri", size: 11, bold: true, color: { argb: "FF006100" } };
    cell.alignment = { vertical: "middle", horizontal: "center", wrapText: false };
    cell.border = THIN_BORDER;
  });

  const regWidths = [...MICROFILM_COLUMN_WIDTHS, 14, 12, 34, 34, 16, 36];
  regWidths.forEach((w, i) => {
    regSheet.getColumn(i + 1).width = w;
  });

  for (const r of registros) {
    const row = regSheet.addRow([
      ...toOfficialRowValues(r),
      r.division,
      r.unidadClave,
      r.unidadNombre,
      r.programa,
      getEstadoResumen(r),
      r.observaciones,
    ]);
    row.height = 18;
    row.eachCell({ includeEmpty: true }, (cell, colNumber) => {
      cell.font = { name: "Calibri", size: 11, color: { argb: "FF111827" } };
      cell.alignment = {
        vertical: "middle",
        horizontal: colNumber === 1 || colNumber >= 16 ? "left" : "center",
        wrapText: false,
      };
      cell.border = THIN_BORDER;
      if (colNumber === 3 || colNumber === 4 || colNumber === 10 || colNumber === 15) {
        cell.numFmt = "@";
      }
    });
  }

  const uaSheet = workbook.addWorksheet("Unidades Academicas");
  uaSheet.views = [{ state: "frozen", ySplit: 1 }];
  const uaHeaderRow = uaSheet.addRow(["CLAVE", "NOMBRE", "DIVISION", "PROGRAMAS", "ACTIVO"]);
  uaHeaderRow.height = 20;
  uaHeaderRow.eachCell(cell => {
    cell.fill = { type: "pattern", pattern: "solid", fgColor: { argb: "FFC6EFCE" } };
    cell.font = { name: "Calibri", size: 11, bold: true, color: { argb: "FF006100" } };
    cell.alignment = { vertical: "middle", horizontal: "center", wrapText: false };
    cell.border = THIN_BORDER;
  });
  [12, 42, 15, 60, 10].forEach((w, i) => {
    uaSheet.getColumn(i + 1).width = w;
  });

  for (const u of unidades) {
    const row = uaSheet.addRow([
      u.clave,
      u.nombre,
      u.division,
      u.programas.join(" | "),
      u.activo === false ? "NO" : "SI",
    ]);
    row.height = 18;
    row.eachCell({ includeEmpty: true }, (cell, colNumber) => {
      cell.font = { name: "Calibri", size: 11, color: { argb: "FF111827" } };
      cell.alignment = {
        vertical: "middle",
        horizontal: colNumber === 2 || colNumber === 4 ? "left" : "center",
        wrapText: false,
      };
      cell.border = THIN_BORDER;
      if (colNumber === 1) cell.numFmt = "@";
    });
  }

  return workbook;
}

export async function exportFullBackupXlsx(
  registros: RegistroMicrofilm[],
  unidades: UnidadAcademica[]
): Promise<void> {
  const workbook = await buildFullBackupWorkbook(registros, unidades);
  const buffer = await workbook.xlsx.writeBuffer();
  const stamp = new Date().toISOString().slice(0, 10);
  await saveXlsxFile(`respaldo_microfilm_completo_${stamp}.xlsx`, new Uint8Array(buffer as ArrayBuffer));
}

export async function exportFullBackupJson(backup: DatabaseBackupPayload): Promise<void> {
  const stamp = new Date().toISOString().slice(0, 10);
  await saveJsonFile(`respaldo_microfilm_bd_${stamp}.json`, JSON.stringify(backup, null, 2));
}

// -- SQL Full Backup Export (Executable in Supabase SQL Editor) -----------------

function sqlText(value: string): string {
  const clean = value.replace(/\0/g, "");
  if (/[\\\r\n]/.test(clean)) {
    const escaped = clean
      .replace(/\\/g, "\\\\")
      .replace(/'/g, "''")
      .replace(/\r/g, "\\r")
      .replace(/\n/g, "\\n");
    return `E'${escaped}'`;
  }
  return `'${clean.replace(/'/g, "''")}'`;
}

function sqlTextArray(items: string[]): string {
  if (!items || items.length === 0) return "'{}'::text[]";
  return `ARRAY[${items.map(sqlText).join(", ")}]::text[]`;
}

function sqlUuid(rawId: string): string {
  const trimmed = rawId.trim();
  if (/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(trimmed)) {
    return `'${trimmed.toLowerCase()}'::uuid`;
  }
  let h1 = 0x811c9dc5;
  let h2 = 0x9e3779b9;
  let h3 = 0x85ebca6b;
  let h4 = 0xc2b2ae35;
  for (let i = 0; i < trimmed.length; i += 1) {
    const c = trimmed.charCodeAt(i);
    h1 = Math.imul(h1 ^ c, 0x01000193) >>> 0;
    h2 = Math.imul(h2 ^ (c + i), 0x85ebca6b) >>> 0;
    h3 = Math.imul(h3 ^ (c * 31), 0xc2b2ae35) >>> 0;
    h4 = Math.imul(h4 ^ (c + 7), 0x27d4eb2f) >>> 0;
  }
  const hex = [h1, h2, h3, h4].map(n => n.toString(16).padStart(8, "0")).join("");
  const deterministic = `${hex.slice(0, 8)}-${hex.slice(8, 12)}-4${hex.slice(13, 16)}-a${hex.slice(17, 20)}-${hex.slice(20, 32)}`;
  return `'${deterministic}'::uuid`;
}

function sqlSafeProfileFk(rawUsuarioId?: string | null): string {
  const trimmed = (rawUsuarioId ?? "").trim();
  if (!trimmed) return "null";
  return `(select id from public.profiles where id = ${sqlUuid(trimmed)} limit 1)`;
}

function sqlTimestamptz(iso?: string): string {
  if (iso) {
    const parsed = new Date(iso);
    if (!Number.isNaN(parsed.getTime())) {
      return `${sqlText(parsed.toISOString())}::timestamptz`;
    }
  }
  return "now()";
}

function extractDdlFromSchema(rawSql: string): string {
  const marker = "-- 4. Catálogo inicial";
  const idx = rawSql.indexOf(marker);
  const ddl = idx >= 0 ? rawSql.slice(0, idx) : rawSql;
  return ddl.trim();
}

export function buildFullBackupSql(
  backup: DatabaseBackupPayload,
  profiles: ManagedProfile[] = []
): string {
  const ddl = extractDdlFromSchema(schemaInitSqlRaw);
  const lines: string[] = [
    "-- ============================================================================",
    "-- APP Microfilm — Respaldo Completo de Base de Datos (.sql)",
    `-- Versión: ${backup.version}`,
    `-- Exportado: ${backup.exportedAt}`,
    `-- Unidades académicas: ${backup.unidades.length}`,
    `-- Expedientes de microfilm: ${backup.registros.length}`,
    "-- Compatible con Supabase SQL Editor (proyecto nuevo o existente).",
    "-- ============================================================================",
    "",
    ddl,
    "",
    "-- ----------------------------------------------------------------------------",
    "-- 4. Restauración de datos (unidades_academicas y microfilm_registros)",
    "-- ----------------------------------------------------------------------------",
    "",
    "begin;",
    "",
  ];

  if (backup.unidades.length > 0) {
    const uaValues = backup.unidades.map(
      u =>
        `  (${sqlText(u.clave)}, ${sqlText(u.nombre)}, ${sqlText(u.division)}, ${sqlTextArray(u.programas)}, ${u.activo === false ? "false" : "true"})`
    );
    lines.push(
      "insert into public.unidades_academicas (clave, nombre, division, programas, activo)",
      "values",
      uaValues.join(",\n"),
      "on conflict (clave) do update",
      "set",
      "  nombre = excluded.nombre,",
      "  division = excluded.division,",
      "  programas = excluded.programas,",
      "  activo = excluded.activo;",
      ""
    );
  } else {
    lines.push("-- (Sin unidades académicas en el respaldo)", "");
  }

  if (backup.registros.length > 0) {
    const chunkSize = 250;
    for (let i = 0; i < backup.registros.length; i += chunkSize) {
      const chunk = backup.registros.slice(i, i + chunkSize);
      const regValues = chunk.map(r => {
        const values = [
          sqlUuid(r.id),
          sqlText(r.division),
          sqlText(r.unidadClave),
          sqlText(r.unidadNombre),
          sqlText(r.programa ?? ""),
          sqlText(r.nombreAlumno),
          sqlText(r.procedencia),
          sqlText(r.numeroCuenta ?? ""),
          sqlText(r.numeroFolio ?? ""),
          sqlText(r.actaEstado),
          sqlText(r.certificadoEstado),
          sqlText(r.dictamenEstado),
          sqlText(r.consentimientoEstado),
          sqlText(r.protestaEstado),
          sqlText(normalizeNumeroMicrofilm(r.numeroMicrofilm)),
          sqlText(r.usuarioResponsable ?? ""),
          sqlSafeProfileFk(r.usuarioId),
          sqlText(r.ciclo),
          sqlText(r.trimestre),
          sqlText(r.observaciones ?? ""),
          sqlTimestamptz(r.createdAt),
          sqlTimestamptz(r.updatedAt),
        ];
        return `  (${values.join(", ")})`;
      });

      lines.push(
        "insert into public.microfilm_registros (",
        "  id, division, unidad_clave, unidad_nombre, programa,",
        "  nombre_alumno, procedencia, numero_cuenta, numero_folio,",
        "  acta_estado, certificado_estado, dictamen_estado, consentimiento_estado, protesta_estado,",
        "  numero_microfilm, usuario_responsable, usuario_id, ciclo, trimestre, observaciones,",
        "  created_at, updated_at",
        ")",
        "values",
        regValues.join(",\n"),
        "on conflict (id) do update",
        "set",
        "  division = excluded.division,",
        "  unidad_clave = excluded.unidad_clave,",
        "  unidad_nombre = excluded.unidad_nombre,",
        "  programa = excluded.programa,",
        "  nombre_alumno = excluded.nombre_alumno,",
        "  procedencia = excluded.procedencia,",
        "  numero_cuenta = excluded.numero_cuenta,",
        "  numero_folio = excluded.numero_folio,",
        "  acta_estado = excluded.acta_estado,",
        "  certificado_estado = excluded.certificado_estado,",
        "  dictamen_estado = excluded.dictamen_estado,",
        "  consentimiento_estado = excluded.consentimiento_estado,",
        "  protesta_estado = excluded.protesta_estado,",
        "  numero_microfilm = excluded.numero_microfilm,",
        "  usuario_responsable = excluded.usuario_responsable,",
        "  usuario_id = coalesce(excluded.usuario_id, public.microfilm_registros.usuario_id),",
        "  ciclo = excluded.ciclo,",
        "  trimestre = excluded.trimestre,",
        "  observaciones = excluded.observaciones;",
        ""
      );
    }
  } else {
    lines.push("-- (Sin expedientes de microfilm en el respaldo)", "");
  }

  const asignaciones = backup.asignaciones ?? [];
  if (asignaciones.length > 0) {
    for (const asig of asignaciones) {
      if (!asig.profileId || !asig.unidadClave) continue;
      const pUuid = sqlUuid(asig.profileId);
      const uClave = sqlText(asig.unidadClave);
      const progVal = asig.programa ? sqlText(asig.programa) : "null";
      lines.push(
        "insert into public.usuario_asignaciones (profile_id, unidad_clave, programa)",
        `select ${pUuid}, ${uClave}, ${progVal}`,
        `where exists (select 1 from public.profiles where id = ${pUuid})`,
        `  and exists (select 1 from public.unidades_academicas where clave = ${uClave})`,
        "on conflict (profile_id, unidad_clave, coalesce(programa, '')) do nothing;"
      );
    }
    lines.push("");
  }

  lines.push("commit;", "");

  if (profiles.length > 0) {
    lines.push(
      "-- ----------------------------------------------------------------------------",
      "-- 5. Referencia de perfiles administrativos (solo informativo)",
      "-- Nota: En un proyecto Supabase nuevo, crea primero los usuarios en",
      "-- Authentication -> Users para generar sus registros en auth.users, y luego",
      "-- actualiza su rol/división en public.profiles:",
      "-- ----------------------------------------------------------------------------"
    );
    for (const p of profiles) {
      const safeEmail = p.email.replace(/[\r\n]/g, " ");
      const safeName = p.displayName.replace(/[\r\n]/g, " ");
      lines.push(
        `-- update public.profiles set display_name = ${sqlText(safeName)}, role = ${sqlText(p.role)}, division = ${sqlText(p.division)}, active = ${p.active ? "true" : "false"} where email = ${sqlText(safeEmail)};`
      );
    }
    lines.push("");
  }

  return lines.join("\n");
}

export async function exportFullBackupSql(
  backup: DatabaseBackupPayload,
  profiles: ManagedProfile[] = []
): Promise<void> {
  const stamp = new Date().toISOString().slice(0, 10);
  const sql = buildFullBackupSql(backup, profiles);
  await saveSqlFile(`respaldo_microfilm_bd_${stamp}.sql`, sql);
}
