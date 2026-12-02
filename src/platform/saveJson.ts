function isTauriRuntime(): boolean {
  return typeof window !== "undefined" && "__TAURI_INTERNALS__" in window;
}

function downloadJsonInBrowser(filename: string, contents: string) {
  const blob = new Blob([contents], { type: "application/json;charset=utf-8;" });
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement("a");

  anchor.href = url;
  anchor.download = filename;
  anchor.click();

  URL.revokeObjectURL(url);
}

export async function saveJsonFile(filename: string, jsonText: string): Promise<void> {
  if (!isTauriRuntime()) {
    downloadJsonInBrowser(filename, jsonText);
    return;
  }

  const [{ save }, { writeTextFile }] = await Promise.all([
    import("@tauri-apps/plugin-dialog"),
    import("@tauri-apps/plugin-fs"),
  ]);

  const filePath = await save({
    defaultPath: filename,
    filters: [{ name: "JSON", extensions: ["json"] }],
  });

  if (!filePath) return;

  await writeTextFile(filePath, jsonText);
}
