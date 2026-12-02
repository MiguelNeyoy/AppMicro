function isTauriRuntime(): boolean {
  return typeof window !== "undefined" && "__TAURI_INTERNALS__" in window;
}

function downloadSqlInBrowser(filename: string, contents: string) {
  const blob = new Blob([contents], { type: "application/sql;charset=utf-8;" });
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement("a");

  anchor.href = url;
  anchor.download = filename;
  anchor.click();

  URL.revokeObjectURL(url);
}

export async function saveSqlFile(filename: string, sqlText: string): Promise<void> {
  if (!isTauriRuntime()) {
    downloadSqlInBrowser(filename, sqlText);
    return;
  }

  const [{ save }, { writeTextFile }] = await Promise.all([
    import("@tauri-apps/plugin-dialog"),
    import("@tauri-apps/plugin-fs"),
  ]);

  const filePath = await save({
    defaultPath: filename,
    filters: [{ name: "SQL", extensions: ["sql"] }],
  });

  if (!filePath) return;

  await writeTextFile(filePath, sqlText);
}
