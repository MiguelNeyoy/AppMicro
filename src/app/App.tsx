import { Component, useCallback, useEffect, useMemo, useRef, useState } from "react";
import type { ReactNode } from "react";
import { invoke } from "@tauri-apps/api/core";
import { getCurrentWebview } from "@tauri-apps/api/webview";
import { Database, Loader2, RefreshCw, WifiOff } from "lucide-react";
import { AdminDashboard, AppTitleBar, LoginScreen } from "./features/dashboard/AdminDashboard";
import type { TitlebarToast } from "./features/dashboard/AdminDashboard";
import {
  buildCycleSummaries,
  bulkUpdateRegistros as bulkUpdateRegistrosRecord,
  createManagedUser,
  createRegistro as createRegistroRecord,
  createUnidad,
  deleteCycleRegistros as deleteCycleRegistrosRecord,
  deleteManagedUser,
  deleteRegistro as deleteRegistroRecord,
  deleteUnidad,
  exportFullDatabaseBackup,
  fetchCatalogos,
  fetchCatalogosAdmin,
  fetchCycleSummaries,
  fetchProfiles,
  fetchRegistros,
  getCurrentAccount,
  isMockMode,
  requestPasswordRecovery,
  restoreFullDatabaseBackup,
  saveUsuarioAsignaciones,
  signInAdmin,
  signOutAdmin,
  updateCurrentAccount,
  updatePasswordFromRecovery,
  updateProfileRoleActive,
  updateRegistro as updateRegistroRecord,
  updateUnidad,
  verifyPasswordRecoveryInput,
} from "./services/supabase";
import { isTauriRuntime, resizeDesktopWindow } from "./utils/window";
import {
  UNIDADES_ACADEMICAS,
  exportFullBackupJson,
  exportFullBackupSql,
  exportFullBackupXlsx,
  getDivisionFromClave,
} from "./domain";
import type {
  AccesoDivision,
  Account,
  AdminTab,
  Catalogos,
  CycleSummary,
  DatabaseBackupPayload,
  DivisionAcademica,
  ManagedProfile,
  ManagedRole,
  RegistroMicrofilm,
  RegistroMicrofilmBulkChanges,
  ThemeMode,
  UnidadAcademica,
  UsuarioAsignacion,
} from "./domain";

const UI_SCALE_OPTIONS = [70, 80, 90, 100, 110, 120, 130, 140, 150] as const;

function normalizeUiScale(value: number): number {
  return UI_SCALE_OPTIONS.includes(value as (typeof UI_SCALE_OPTIONS)[number]) ? value : 100;
}

function getSavedUiScale(): number {
  if (typeof window === "undefined") return 100;
  return normalizeUiScale(Number(window.localStorage.getItem("app-ui-scale")));
}

function getErrorMessage(err: unknown, fallback: string) {
  return err instanceof Error && err.message ? err.message : fallback;
}

function getLoginErrorMessage(err: unknown) {
  const error = err as { message?: string; status?: number } | null;
  const message = error?.message?.toLowerCase() ?? "";

  if (error?.status === 429 || message.includes("rate limit") || message.includes("too many requests")) {
    return "Demasiados intentos de acceso. Espera un momento antes de volver a intentarlo.";
  }
  if (message.includes("invalid login credentials") || message.includes("invalid credentials")) {
    return "Correo o contrasena incorrectos.";
  }
  if (message.includes("email not confirmed")) {
    return "El correo aun no ha sido confirmado.";
  }
  if (message.includes("network") || message.includes("fetch")) {
    return "No se pudo conectar con el servicio de inicio de sesion.";
  }

  return "No se pudo iniciar sesion. Verifica tus datos e intentalo de nuevo.";
}

function getCatalogDeleteErrorMessage(err: unknown, itemLabel: string) {
  const error = err as { code?: string; message?: string; details?: string } | null;
  const rawMessage = `${error?.message ?? ""} ${error?.details ?? ""}`.toLowerCase();

  if (error?.code === "23503" || rawMessage.includes("foreign key") || rawMessage.includes("referenced")) {
    return `No se puede eliminar ${itemLabel} porque ya está en uso. Puedes desactivarlo para que deje de aparecer como opción.`;
  }

  return getErrorMessage(err, `No se pudo eliminar ${itemLabel}.`);
}

class AppErrorBoundary extends Component<
  { children: ReactNode },
  { error: Error | null }
> {
  state = { error: null };

  static getDerivedStateFromError(error: Error) {
    return { error };
  }

  render() {
    if (this.state.error) {
      return (
        <StatusScreen
          mode="offline"
          title="Algo salió mal"
          message="El panel encontró un error inesperado. Cierra y vuelve a abrir esta pantalla para continuar."
        />
      );
    }

    return this.props.children;
  }
}

function isBrowserOnline() {
  return typeof navigator === "undefined" ? true : navigator.onLine;
}

type SavedLoginCredentials = {
  email: string;
  password: string;
};

async function loadSavedLoginCredentials(): Promise<SavedLoginCredentials | null> {
  if (!isTauriRuntime()) return null;
  return invoke<SavedLoginCredentials | null>("load_saved_login_credentials");
}

async function saveLoginCredentials(credentials: SavedLoginCredentials) {
  if (!isTauriRuntime()) return;
  await invoke("save_login_credentials", credentials);
}

async function clearSavedLoginCredentials() {
  if (!isTauriRuntime()) return;
  await invoke("clear_saved_login_credentials");
}

function StatusScreen({
  title,
  message,
  mode = "loading",
  actionLabel,
  onAction,
}: {
  title: string;
  message: string;
  mode?: "loading" | "offline";
  actionLabel?: string;
  onAction?: () => void;
}) {
  const Icon = mode === "offline" ? WifiOff : Database;

  return (
    <div className="h-full w-full bg-background text-foreground overflow-hidden grid place-items-center px-6">
      <div className="w-full max-w-sm text-center">
        <div className={`mx-auto mb-5 w-12 h-12 rounded-2xl flex items-center justify-center border ${
          mode === "offline"
            ? "bg-red-500/10 border-red-500/20 text-red-500"
            : "bg-amber-400/10 border-amber-400/20 text-amber-500"
        }`}>
          {mode === "offline" ? <Icon className="w-5 h-5" /> : <Loader2 className="w-5 h-5 animate-spin" />}
        </div>
        <h1 className="text-base font-bold text-foreground">{title}</h1>
        <p className="mt-2 text-xs leading-relaxed text-muted-foreground">{message}</p>
        {actionLabel && onAction && (
          <button
            type="button"
            onClick={onAction}
            className="mt-5 inline-flex items-center gap-2 rounded-lg bg-amber-400 px-4 py-2 text-xs font-bold text-background hover:bg-amber-300 transition-colors"
          >
            <RefreshCw className="w-3.5 h-3.5" />
            {actionLabel}
          </button>
        )}
      </div>
    </div>
  );
}

export default function App() {
  const [initializing, setInitializing] = useState(true);
  const [loginLoading, setLoginLoading] = useState(false);
  const [logoutLoading, setLogoutLoading] = useState(false);
  const [dataLoading, setDataLoading] = useState(false);
  const [appError, setAppError] = useState("");
  const [isOnline, setIsOnline] = useState(isBrowserOnline);
  const [isAuthenticated, setIsAuthenticated] = useState(false);
  const [savedLoginCredentials, setSavedLoginCredentials] = useState<SavedLoginCredentials | null>(null);
  const [theme, setTheme] = useState<ThemeMode>(() => {
    if (typeof window === "undefined") return "light";
    const qTheme = new URLSearchParams(window.location.search).get("theme");
    if (qTheme === "dark" || qTheme === "light") return qTheme;
    return window.localStorage.getItem("app-theme") === "dark" ? "dark" : "light";
  });
  const [uiScale, setUiScale] = useState(() => isTauriRuntime() ? getSavedUiScale() : 100);
  const [account, setAccount] = useState<Account>({
    displayName: "Administración",
    email: "",
    password: "",
  });
  const [catalogos, setCatalogos] = useState<Catalogos>();
  const [catalogosAdmin, setCatalogosAdmin] = useState<Catalogos>();
  const [registros, setRegistros] = useState<RegistroMicrofilm[]>([]);
  const [profiles, setProfiles] = useState<ManagedProfile[]>([]);
  const [cycleSummaries, setCycleSummaries] = useState<CycleSummary[]>([]);
  const [activeDivision, setActiveDivision] = useState<DivisionAcademica>(() => {
    if (typeof window === "undefined") return "bachillerato";
    const qDiv = new URLSearchParams(window.location.search).get("division");
    if (qDiv === "licenciatura" || qDiv === "bachillerato") return qDiv;
    return window.localStorage.getItem("app_active_division") === "licenciatura"
      ? "licenciatura"
      : "bachillerato";
  });
  const [dashboardTab, setDashboardTab] = useState<AdminTab>(() => {
    if (typeof window === "undefined") return "microfilm";
    const qTab = new URLSearchParams(window.location.search).get("tab") as AdminTab;
    if (qTab && ["microfilm", "metricas", "catalogos", "usuarios", "mantenimiento"].includes(qTab)) return qTab;
    return "microfilm";
  });
  const [titlebarRefreshing, setTitlebarRefreshing] = useState(false);
  const [titlebarToast, setTitlebarToast] = useState<TitlebarToast | null>(null);
  const titlebarToastTimer = useRef<number>();

  const applyAccountDivision = useCallback((currentAccount: Account) => {
    if (currentAccount.division === "licenciatura") {
      setActiveDivision("licenciatura");
    } else if (currentAccount.division === "bachillerato") {
      setActiveDivision("bachillerato");
    } else {
      const saved =
        typeof window !== "undefined" && window.localStorage.getItem("app_active_division") === "licenciatura"
          ? "licenciatura"
          : "bachillerato";
      setActiveDivision(saved);
    }
  }, []);

  const handleDivisionChange = useCallback(
    (next: DivisionAcademica) => {
      const canSwitch = account.role === "admin" || !account.division || account.division === "ambas";
      if (!canSwitch) return;
      setActiveDivision(next);
      if (typeof window !== "undefined") {
        window.localStorage.setItem("app_active_division", next);
      }
    },
    [account.division, account.role]
  );

  const registrosDivision = useMemo(
    () => registros.filter(r => (r.division ?? getDivisionFromClave(r.unidadClave)) === activeDivision),
    [registros, activeDivision]
  );

  const catalogosDivision = useMemo<Catalogos | undefined>(() => {
    if (!catalogos) return undefined;
    return {
      unidades: catalogos.unidades.filter(
        u => (u.division ?? getDivisionFromClave(u.clave)) === activeDivision
      ),
    };
  }, [catalogos, activeDivision]);

  const catalogosAdminDivision = useMemo<Catalogos | undefined>(() => {
    if (!catalogosAdmin) return undefined;
    return {
      unidades: catalogosAdmin.unidades.filter(
        u => (u.division ?? getDivisionFromClave(u.clave)) === activeDivision
      ),
    };
  }, [catalogosAdmin, activeDivision]);

  const cycleSummariesDivision = useMemo(
    () => (cycleSummaries.length > 0 || registrosDivision.length > 0 ? buildCycleSummaries(registrosDivision) : []),
    [registrosDivision, cycleSummaries.length]
  );

  const showTitlebarToast = useCallback((variant: TitlebarToast["variant"], message: string) => {
    window.clearTimeout(titlebarToastTimer.current);
    setTitlebarToast({
      id: Date.now(),
      variant,
      message,
    });
    titlebarToastTimer.current = window.setTimeout(() => {
      setTitlebarToast(null);
    }, variant === "error" ? 4600 : 3200);
  }, []);

  const notifyDatabaseSuccess = useCallback((message: string, description?: string) => {
    showTitlebarToast("success", description ? `${message} - ${description}` : message);
  }, [showTitlebarToast]);

  const notifyDatabaseError = useCallback((err: unknown, fallback: string) => {
    showTitlebarToast("error", `No se pudo completar la acción - ${getErrorMessage(err, fallback)}`);
  }, [showTitlebarToast]);

  useEffect(() => {
    document.documentElement.classList.toggle("dark", theme === "dark");
    window.localStorage.setItem("app-theme", theme);
  }, [theme]);

  const applyUiScale = useCallback(async (requestedScale: number) => {
    if (!isTauriRuntime()) {
      setUiScale(100);
      return;
    }

    const nextScale = normalizeUiScale(requestedScale);
    const webview = getCurrentWebview();

    try {
      await webview.setZoom(nextScale / 100);
      window.localStorage.setItem("app-ui-scale", String(nextScale));
      setUiScale(nextScale);
    } catch {
      await webview.setZoom(1).catch(() => {});
      window.localStorage.setItem("app-ui-scale", "100");
      setUiScale(100);
    }
  }, []);

  useEffect(() => {
    void applyUiScale(getSavedUiScale());
  }, [applyUiScale]);

  useEffect(() => {
    return () => window.clearTimeout(titlebarToastTimer.current);
  }, []);

  useEffect(() => {
    const preventNativeContextMenu = (event: MouseEvent) => event.preventDefault();
    document.addEventListener("contextmenu", preventNativeContextMenu);
    return () => document.removeEventListener("contextmenu", preventNativeContextMenu);
  }, []);

  useEffect(() => {
    const updateOnlineState = () => {
      const online = isBrowserOnline();
      setIsOnline(online);
      if (online) setAppError("");
    };

    window.addEventListener("online", updateOnlineState);
    window.addEventListener("offline", updateOnlineState);
    updateOnlineState();

    return () => {
      window.removeEventListener("online", updateOnlineState);
      window.removeEventListener("offline", updateOnlineState);
    };
  }, []);

  useEffect(() => {
    const size = isAuthenticated
      ? { width: 1280, height: 800, minWidth: 960, minHeight: 600, resizable: true }
      : { width: 860, height: 540, minWidth: 860, minHeight: 540, resizable: false };

    resizeDesktopWindow(size.width, size.height, size.minWidth, size.minHeight, size.resizable).catch(() => {
      // Browser preview and restricted desktop contexts can ignore window resizing.
    });
  }, [isAuthenticated]);

  const loadData = useCallback(async (includeAdminData = false) => {
    const devMockActive = Boolean(import.meta.env.DEV) && isMockMode;
    if (!devMockActive && !isBrowserOnline()) {
      setIsOnline(false);
      throw new Error("No hay conexión a internet.");
    }

    setDataLoading(true);
    setAppError("");
    try {
      const [nextCatalogos, nextCatalogosAdmin, nextRegistros] = await Promise.all([
        fetchCatalogos(),
        fetchCatalogosAdmin(),
        fetchRegistros(),
      ]);
      setCatalogos(nextCatalogos);
      setCatalogosAdmin(nextCatalogosAdmin);
      setRegistros(nextRegistros);
      if (includeAdminData) {
        const [nextProfiles, nextCycleSummaries] = await Promise.all([
          fetchProfiles(),
          fetchCycleSummaries(),
        ]);
        setProfiles(nextProfiles);
        setCycleSummaries(nextCycleSummaries);
      } else {
        setProfiles([]);
        setCycleSummaries([]);
      }
    } catch (err) {
      setAppError(err instanceof Error ? err.message : "No se pudieron cargar los datos.");
      throw err;
    } finally {
      setDataLoading(false);
    }
  }, []);

  useEffect(() => {
    let active = true;

    Promise.all([
      getCurrentAccount(),
      loadSavedLoginCredentials().catch(() => null),
    ])
      .then(async ([currentAccount, savedCredentials]) => {
        if (!active) return;
        setSavedLoginCredentials(savedCredentials);
        if (!currentAccount) {
          setIsAuthenticated(false);
          return;
        }

        setAccount(currentAccount);
        applyAccountDivision(currentAccount);
        setIsAuthenticated(true);
        await loadData(currentAccount.role === "admin");
      })
      .catch(err => {
        if (!active) return;
        setAppError(err instanceof Error ? err.message : "No se pudo recuperar la sesión.");
        setIsAuthenticated(false);
      })
      .finally(() => {
        if (active) setInitializing(false);
      });

    return () => {
      active = false;
    };
  }, [applyAccountDivision, loadData]);

  const handleLogin = useCallback(async (email: string, password: string, rememberCredentials: boolean) => {
    const devMockActive = Boolean(import.meta.env.DEV) && isMockMode;
    if (!devMockActive && !isOnline) throw new Error("No hay conexión a internet.");

    setAppError("");
    try {
      await signInAdmin(email, password);
      setLoginLoading(true);
      const currentAccount = await getCurrentAccount();
      if (!currentAccount) throw new Error("No se pudo abrir la sesión.");
      applyAccountDivision(currentAccount);
      await loadData(currentAccount.role === "admin");
      setAccount(currentAccount);
      setIsAuthenticated(true);

      try {
        if (!isMockMode && rememberCredentials) {
          const credentials = { email, password };
          await saveLoginCredentials(credentials);
          setSavedLoginCredentials(credentials);
        } else if (!isMockMode) {
          await clearSavedLoginCredentials();
          setSavedLoginCredentials(null);
        }
      } catch {
        showTitlebarToast("info", "No se pudieron guardar las credenciales en este equipo.");
      }
    } catch (error) {
      throw new Error(getLoginErrorMessage(error));
    } finally {
      setLoginLoading(false);
    }
  }, [applyAccountDivision, isOnline, loadData, showTitlebarToast]);

  const handlePasswordRecoveryRequest = useCallback(async (email: string) => {
    if (!isOnline) throw new Error("No hay conexion a internet.");
    await requestPasswordRecovery(email);
  }, [isOnline]);

  const handlePasswordRecoveryVerification = useCallback(async (email: string, recoveryInput: string) => {
    if (!isOnline) throw new Error("No hay conexion a internet.");
    await verifyPasswordRecoveryInput(email, recoveryInput);
  }, [isOnline]);

  const handlePasswordRecoveryReset = useCallback(async (email: string, password: string) => {
    if (!isOnline) throw new Error("No hay conexion a internet.");
    await updatePasswordFromRecovery(password);
    setAccount(previous => ({ ...previous, email, password: "" }));
  }, [isOnline]);

  const handleClearSavedLoginCredentials = useCallback(async () => {
    await clearSavedLoginCredentials();
    setSavedLoginCredentials(null);
  }, []);

  const addRegistro = useCallback(async (r: RegistroMicrofilm) => {
    if (!catalogos) throw new Error("Los catálogos todavía no están cargados.");
    try {
      const payload: RegistroMicrofilm = {
        ...r,
        division: r.division ?? activeDivision,
      };
      const created = await createRegistroRecord(payload, catalogos);
      setRegistros(prev => [created, ...prev]);
      notifyDatabaseSuccess("Expediente guardado", `${created.nombreAlumno} se guardó en Base de Datos.`);
    } catch (err) {
      notifyDatabaseError(err, "No se pudo guardar el registro.");
      throw err;
    }
  }, [activeDivision, catalogos, notifyDatabaseError, notifyDatabaseSuccess]);

  const updateRegistro = useCallback(async (updated: RegistroMicrofilm) => {
    if (!catalogos) throw new Error("Los catálogos todavía no están cargados.");
    try {
      const payload: RegistroMicrofilm = {
        ...updated,
        division: updated.division ?? activeDivision,
      };
      const saved = await updateRegistroRecord(payload, catalogos);
      setRegistros(prev => prev.map(item => (item.id === saved.id ? saved : item)));
      notifyDatabaseSuccess("Cambios guardados", `${saved.nombreAlumno} se actualizó en Base de Datos.`);
    } catch (err) {
      notifyDatabaseError(err, "No se pudo actualizar el registro.");
      throw err;
    }
  }, [activeDivision, catalogos, notifyDatabaseError, notifyDatabaseSuccess]);

  const bulkUpdateRegistros = useCallback(async (ids: string[], changes: RegistroMicrofilmBulkChanges) => {
    try {
      const updatedIds = await bulkUpdateRegistrosRecord(ids, changes);
      const updatedIdSet = new Set(updatedIds);
      setRegistros(prev =>
        prev.map(reg => (updatedIdSet.has(reg.id) ? { ...reg, ...changes } : reg))
      );
      notifyDatabaseSuccess("Cambios guardados", `${updatedIds.length} registros se actualizaron en Base de Datos.`);
    } catch (err) {
      notifyDatabaseError(err, "No se pudieron actualizar los registros.");
      throw err;
    }
  }, [notifyDatabaseError, notifyDatabaseSuccess]);

  const deleteRegistro = useCallback(async (id: string) => {
    const reg = registros.find(item => item.id === id);
    try {
      await deleteRegistroRecord(id);
      setRegistros(prev => prev.filter(item => item.id !== id));
      notifyDatabaseSuccess(
        "Registro eliminado",
        reg ? `${reg.nombreAlumno} se eliminó de Base de Datos.` : "El expediente se eliminó de Base de Datos."
      );
    } catch (err) {
      notifyDatabaseError(err, "No se pudo eliminar el registro.");
      throw err;
    }
  }, [notifyDatabaseError, notifyDatabaseSuccess, registros]);

  const refreshCoreData = useCallback(async () => {
    const devMockActive = Boolean(import.meta.env.DEV) && isMockMode;
    if (!devMockActive && !isBrowserOnline()) {
      setIsOnline(false);
      throw new Error("No hay conexión a internet.");
    }

    setDataLoading(true);
    setAppError("");
    try {
      const [nextCatalogos, nextCatalogosAdmin, nextRegistros] = await Promise.all([
        fetchCatalogos(),
        fetchCatalogosAdmin(),
        fetchRegistros(),
      ]);
      setCatalogos(nextCatalogos);
      setCatalogosAdmin(nextCatalogosAdmin);
      setRegistros(nextRegistros);
    } catch (err) {
      setAppError(err instanceof Error ? err.message : "No se pudieron actualizar los datos.");
      throw err;
    } finally {
      setDataLoading(false);
    }
  }, []);

  const refreshProfiles = useCallback(async () => {
    if (account.role !== "admin") return;
    const nextProfiles = await fetchProfiles();
    setProfiles(nextProfiles);
  }, [account.role]);

  const refreshCycleSummaries = useCallback(async () => {
    if (account.role !== "admin") return;
    const nextCycleSummaries = await fetchCycleSummaries();
    setCycleSummaries(nextCycleSummaries);
  }, [account.role]);

  const handleCreateUnidad = useCallback(async (unidad: UnidadAcademica) => {
    const unitTitle = activeDivision === "licenciatura" ? "Facultad" : "Preparatoria";
    try {
      await createUnidad({ ...unidad, division: unidad.division ?? activeDivision });
      await refreshCoreData();
      notifyDatabaseSuccess(`${unitTitle} guardada`, `${unidad.clave} - ${unidad.nombre}`);
    } catch (err) {
      notifyDatabaseError(err, `No se pudo guardar la ${unitTitle.toLowerCase()}.`);
      throw err;
    }
  }, [activeDivision, notifyDatabaseError, notifyDatabaseSuccess, refreshCoreData]);

  const handleUpdateUnidad = useCallback(async (unidad: UnidadAcademica) => {
    const unitTitle = activeDivision === "licenciatura" ? "Facultad" : "Preparatoria";
    try {
      await updateUnidad({ ...unidad, division: unidad.division ?? activeDivision });
      await refreshCoreData();
      notifyDatabaseSuccess(`${unitTitle} actualizada`, `${unidad.clave} - ${unidad.nombre}`);
    } catch (err) {
      notifyDatabaseError(err, `No se pudo actualizar la ${unitTitle.toLowerCase()}.`);
      throw err;
    }
  }, [activeDivision, notifyDatabaseError, notifyDatabaseSuccess, refreshCoreData]);

  const handleDeleteUnidad = useCallback(async (unidad: UnidadAcademica) => {
    const unitTitle = activeDivision === "licenciatura" ? "Facultad" : "Preparatoria";
    const unitNoun = activeDivision === "licenciatura" ? "la facultad" : "la preparatoria";
    try {
      await deleteUnidad(unidad.clave);
      await refreshCoreData();
      notifyDatabaseSuccess(`${unitTitle} eliminada`, `${unidad.clave} - ${unidad.nombre}`);
    } catch (err) {
      const message = getCatalogDeleteErrorMessage(err, unitNoun);
      notifyDatabaseError(new Error(message), message);
      throw new Error(message);
    }
  }, [activeDivision, notifyDatabaseError, notifyDatabaseSuccess, refreshCoreData]);

  const handleCreateManagedUser = useCallback(async (input: {
    email: string;
    displayName: string;
    role: ManagedRole;
    division: AccesoDivision;
    asignaciones?: UsuarioAsignacion[];
  }) => {
    try {
      const created = await createManagedUser(input);
      setProfiles(prev => [created, ...prev.filter(profile => profile.id !== created.id)]);
      notifyDatabaseSuccess("Usuario creado", `${created.displayName} podrá iniciar sesión con la contraseña inicial.`);
    } catch (err) {
      notifyDatabaseError(err, "No se pudo crear el usuario.");
      throw err;
    }
  }, [notifyDatabaseError, notifyDatabaseSuccess]);

  const handleUpdateManagedProfile = useCallback(async (
    id: string,
    changes: {
      displayName?: string;
      role?: ManagedRole;
      division?: AccesoDivision;
      active?: boolean;
      asignaciones?: UsuarioAsignacion[];
    }
  ) => {
    try {
      const { asignaciones: nextAsignaciones, ...profileChanges } = changes;
      const updated = await updateProfileRoleActive(id, profileChanges);
      let savedAsignaciones = updated.asignaciones;
      if (nextAsignaciones !== undefined) {
        savedAsignaciones = await saveUsuarioAsignaciones(id, nextAsignaciones);
      }
      const mergedProfile: ManagedProfile = {
        ...updated,
        asignaciones: savedAsignaciones ?? profiles.find(p => p.id === id)?.asignaciones ?? [],
      };
      setProfiles(prev => prev.map(profile => (profile.id === mergedProfile.id ? mergedProfile : profile)));
      notifyDatabaseSuccess("Usuario actualizado", mergedProfile.displayName);
      if (account.id === mergedProfile.id) {
        const nextAcc: Account = {
          ...account,
          displayName: mergedProfile.displayName,
          role: mergedProfile.role,
          division: mergedProfile.division,
          asignaciones: mergedProfile.asignaciones,
        };
        setAccount(nextAcc);
        applyAccountDivision(nextAcc);
      }
    } catch (err) {
      notifyDatabaseError(err, "No se pudo actualizar el usuario.");
      throw err;
    }
  }, [account, applyAccountDivision, notifyDatabaseError, notifyDatabaseSuccess, profiles]);

  const handleDeleteManagedUser = useCallback(async (profile: ManagedProfile) => {
    if (profile.id === account.id) {
      throw new Error("No puedes eliminar tu propio perfil.");
    }

    try {
      await deleteManagedUser(profile.id);
      setProfiles(previous => previous.filter(item => item.id !== profile.id));
      notifyDatabaseSuccess("Usuario eliminado", profile.displayName);
    } catch (err) {
      notifyDatabaseError(err, "No se pudo eliminar el usuario.");
      throw err;
    }
  }, [account.id, notifyDatabaseError, notifyDatabaseSuccess]);

  const handleDeletePreviousCycle = useCallback(async (cicloAnioFin: number) => {
    try {
      const deletedCount = await deleteCycleRegistrosRecord(cicloAnioFin, activeDivision);
      const [nextRegistros, nextCycleSummaries] = await Promise.all([
        fetchRegistros(),
        fetchCycleSummaries(),
      ]);
      setRegistros(nextRegistros);
      setCycleSummaries(nextCycleSummaries);
      notifyDatabaseSuccess("Ciclo eliminado", `${deletedCount} expedientes se borraron de Base de Datos.`);
    } catch (err) {
      notifyDatabaseError(err, "No se pudo borrar el ciclo.");
      throw err;
    }
  }, [activeDivision, notifyDatabaseError, notifyDatabaseSuccess]);

  const handleExportBackupXlsx = useCallback(async () => {
    try {
      const backup = await exportFullDatabaseBackup();
      await exportFullBackupXlsx(backup.registros, backup.unidades);
      notifyDatabaseSuccess("Respaldo Excel generado", `${backup.registros.length} expedientes exportados.`);
    } catch (err) {
      notifyDatabaseError(err, "No se pudo generar el respaldo Excel.");
      throw err;
    }
  }, [notifyDatabaseError, notifyDatabaseSuccess]);

  const handleExportBackupJson = useCallback(async () => {
    try {
      const backup = await exportFullDatabaseBackup();
      await exportFullBackupJson(backup);
      notifyDatabaseSuccess("Respaldo JSON generado", `${backup.registros.length} expedientes respaldados.`);
    } catch (err) {
      notifyDatabaseError(err, "No se pudo generar el respaldo JSON.");
      throw err;
    }
  }, [notifyDatabaseError, notifyDatabaseSuccess]);

  const handleExportBackupSql = useCallback(async () => {
    try {
      const [backup, profilesList] = await Promise.all([
        exportFullDatabaseBackup(),
        profiles.length > 0 ? Promise.resolve(profiles) : fetchProfiles().catch(() => []),
      ]);
      await exportFullBackupSql(backup, profilesList);
      notifyDatabaseSuccess("Respaldo SQL generado", `${backup.registros.length} expedientes exportados en .sql.`);
    } catch (err) {
      notifyDatabaseError(err, "No se pudo generar el respaldo SQL.");
      throw err;
    }
  }, [notifyDatabaseError, notifyDatabaseSuccess, profiles]);

  const handleRestoreBackupJson = useCallback(async (backup: DatabaseBackupPayload) => {
    try {
      const result = await restoreFullDatabaseBackup(backup);
      await loadData(account.role === "admin");
      notifyDatabaseSuccess(
        "Respaldo restaurado",
        `${result.unidadesRestored} unidades y ${result.registrosRestored} expedientes sincronizados.`
      );
    } catch (err) {
      notifyDatabaseError(err, "No se pudo restaurar el respaldo JSON.");
      throw err;
    }
  }, [account.role, loadData, notifyDatabaseError, notifyDatabaseSuccess]);

  const handleAccountUpdate = useCallback(async (nextAccount: Account) => {
    try {
      await updateCurrentAccount(nextAccount);
      setAccount(prev => ({ ...prev, displayName: nextAccount.displayName, password: "" }));
      notifyDatabaseSuccess("Cuenta actualizada", "Los cambios de la cuenta se guardaron correctamente.");
    } catch (err) {
      notifyDatabaseError(err, "No se pudo guardar la cuenta.");
      throw err;
    }
  }, [notifyDatabaseError, notifyDatabaseSuccess]);

  const handleLogout = useCallback(async () => {
    setLogoutLoading(true);
    setAppError("");
    try {
      await Promise.all([
        signOutAdmin(),
        new Promise(resolve => window.setTimeout(resolve, 450)),
      ]);
      setIsAuthenticated(false);
      setAccount({ displayName: "Administración", email: "", password: "" });
      setRegistros([]);
      setProfiles([]);
      setCycleSummaries([]);
      setCatalogos(undefined);
      setCatalogosAdmin(undefined);
      setDashboardTab("microfilm");
    } catch (err) {
      setAppError(err instanceof Error ? err.message : "No se pudo cerrar la sesión.");
    } finally {
      setLogoutLoading(false);
    }
  }, []);

  const toggleTheme = useCallback(() => {
    setTheme(value => (value === "dark" ? "light" : "dark"));
  }, []);

  const titlebarRefreshLabel: Record<AdminTab, string> = {
    microfilm: "Actualizar expedientes",
    metricas: "Actualizar métricas",
    catalogos: "Actualizar catálogos",
    usuarios: "Actualizar usuarios",
    mantenimiento: "Actualizar ciclos",
  };

  const handleTitlebarRefresh = useCallback(async () => {
    if (titlebarRefreshing) return;
    setTitlebarRefreshing(true);
    try {
      if (dashboardTab === "usuarios") {
        await refreshProfiles();
      } else if (dashboardTab === "mantenimiento") {
        await refreshCycleSummaries();
      } else {
        await refreshCoreData();
      }
      showTitlebarToast("success", "Datos actualizados");
    } catch (err) {
      notifyDatabaseError(err, "No se pudieron actualizar los datos.");
    } finally {
      setTitlebarRefreshing(false);
    }
  }, [
    dashboardTab,
    notifyDatabaseError,
    refreshCoreData,
    refreshCycleSummaries,
    refreshProfiles,
    showTitlebarToast,
    titlebarRefreshing,
  ]);

  if (initializing) {
    return (
      <div className="h-screen bg-background text-foreground overflow-hidden">
        <StatusScreen
          title="Preparando el sistema"
          message="Estamos verificando tu sesión y preparando la conexión con la base de datos."
        />
      </div>
    );
  }

  if (logoutLoading) {
    return (
      <div className="h-screen bg-background text-foreground overflow-hidden flex flex-col">
        <AppTitleBar seamless theme={theme} uiScale={uiScale} showUiScaleControl={isTauriRuntime()} toast={titlebarToast} onToggleTheme={toggleTheme} onUiScaleChange={applyUiScale} />
        <div className="flex-1 min-h-0">
          <StatusScreen
            title="Cerrando sesión"
            message="Estamos cerrando tu sesión y limpiando la información temporal del panel."
          />
        </div>
      </div>
    );
  }

  const effectiveOnline = isOnline || (Boolean(import.meta.env.DEV) && isMockMode);

  if (!isAuthenticated) {
    if (!effectiveOnline) {
      return (
        <div className="h-screen bg-background text-foreground overflow-hidden relative">
          <StatusScreen
            mode="offline"
            title="Sin conexión a internet"
            message="No podemos conectar con la Base de Datos en este momento. Revisa tu conexión y vuelve a intentarlo."
            actionLabel="Reintentar"
            onAction={() => setIsOnline(isBrowserOnline())}
          />
          <AppTitleBar compact floating theme={theme} uiScale={uiScale} showUiScaleControl={isTauriRuntime()} toast={titlebarToast} onToggleTheme={toggleTheme} onUiScaleChange={applyUiScale} />
        </div>
      );
    }

    if (loginLoading) {
      return (
        <div className="h-screen bg-background text-foreground overflow-hidden relative">
          <StatusScreen
            title="Cargando información"
            message="Inicio de sesión correcto. Estamos descargando catálogos, expedientes y métricas antes de abrir el panel."
          />
          <AppTitleBar compact floating theme={theme} uiScale={uiScale} showUiScaleControl={isTauriRuntime()} toast={titlebarToast} onToggleTheme={toggleTheme} onUiScaleChange={applyUiScale} />
        </div>
      );
    }

    return (
      <div className="h-screen bg-background text-foreground overflow-hidden relative">
        <LoginScreen
          account={account}
          savedCredentials={savedLoginCredentials}
          onLogin={handleLogin}
          onNotify={showTitlebarToast}
          onRequestPasswordRecovery={handlePasswordRecoveryRequest}
          onVerifyPasswordRecovery={handlePasswordRecoveryVerification}
          onResetPassword={handlePasswordRecoveryReset}
          onClearSavedCredentials={handleClearSavedLoginCredentials}
        />
        <AppTitleBar compact floating theme={theme} uiScale={uiScale} showUiScaleControl={isTauriRuntime()} toast={titlebarToast} onToggleTheme={toggleTheme} onUiScaleChange={applyUiScale} />
        {appError && (
          <div className="absolute left-1/2 bottom-5 -translate-x-1/2 rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-600 dark:border-red-500/20 dark:bg-red-950/20">
            {appError}
          </div>
        )}
      </div>
    );
  }

  return (
    <div className="h-screen bg-background text-foreground overflow-hidden flex flex-col">
      <AppTitleBar
        seamless
        theme={theme}
        uiScale={uiScale}
        showUiScaleControl={isTauriRuntime()}
        toast={titlebarToast}
        onToggleTheme={toggleTheme}
        onUiScaleChange={applyUiScale}
        refreshAction={effectiveOnline ? {
          label: titlebarRefreshLabel[dashboardTab],
          loading: titlebarRefreshing,
          disabled: dataLoading,
          onRefresh: handleTitlebarRefresh,
        } : undefined}
      />
      <div className="flex-1 min-h-0">
        {effectiveOnline ? (
          <>
            <AppErrorBoundary>
              <AdminDashboard
                registros={registrosDivision}
                catalogos={catalogosDivision}
                catalogosAdmin={catalogosAdminDivision}
                allUnidades={catalogosAdmin?.unidades ?? catalogos?.unidades ?? UNIDADES_ACADEMICAS}
                division={activeDivision}
                onDivisionChange={handleDivisionChange}
                onUpdate={updateRegistro}
                onBulkUpdate={bulkUpdateRegistros}
                onDelete={deleteRegistro}
                onAdd={addRegistro}
                onCreateUnidad={handleCreateUnidad}
                onUpdateUnidad={handleUpdateUnidad}
                onDeleteUnidad={handleDeleteUnidad}
                profiles={profiles}
                cycleSummaries={cycleSummariesDivision}
                onCreateUser={handleCreateManagedUser}
                onUpdateProfile={handleUpdateManagedProfile}
                onDeleteUser={handleDeleteManagedUser}
                onDeletePreviousCycle={handleDeletePreviousCycle}
                onExportBackupXlsx={handleExportBackupXlsx}
                onExportBackupJson={handleExportBackupJson}
                onExportBackupSql={handleExportBackupSql}
                onRestoreBackupJson={handleRestoreBackupJson}
                account={account}
                onAccountUpdate={handleAccountUpdate}
                onLogout={handleLogout}
                onToast={showTitlebarToast}
                tab={dashboardTab}
                onTabChange={setDashboardTab}
              />
            </AppErrorBoundary>
            {dataLoading && (
              <div className="fixed right-4 bottom-4 rounded-lg border border-border bg-card px-3 py-2 text-xs text-muted-foreground shadow-sm">
                Sincronizando con Base de Datos...
              </div>
            )}
          </>
        ) : (
          <StatusScreen
            mode="offline"
            title="La app está sin conexión"
            message="El panel necesita internet para consultar y guardar expedientes. Cuando vuelva la conexión podrás continuar trabajando."
            actionLabel="Reintentar conexión"
            onAction={() => setIsOnline(isBrowserOnline())}
          />
        )}
        {appError && (
          <div className="fixed left-1/2 bottom-4 -translate-x-1/2 rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-600 shadow-sm dark:border-red-500/20 dark:bg-red-950/20">
            {appError}
          </div>
        )}
      </div>
    </div>
  );
}
