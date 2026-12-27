import fs from "node:fs";
import { randomUUID } from "node:crypto";

export function isUUIDv4(uid) {
  return /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(
    uid,
  );
}

const VIEWS_FILE = new URL("../views.json", import.meta.url);

function loadUidGeral() {
  try {
    if (fs.existsSync(VIEWS_FILE)) {
      const data = JSON.parse(fs.readFileSync(VIEWS_FILE, "utf8"));
      if (data?.uidGeral && isUUIDv4(data.uidGeral)) {
        return data.uidGeral;
      }
    }
  } catch (err) {
    console.error("Erro ao carregar uidGeral:", err.message);
  }
  return null;
}

function saveUidGeral(uidGeral) {
  try {
    fs.writeFileSync(
      VIEWS_FILE,
      JSON.stringify(
        {
          uidGeral,
        },
        null,
        2,
      ),
      "utf8",
    );
  } catch (err) {
    console.error("Erro ao salvar uidGeral:", err.message);
  }
}

// Carrega o UID existente

export function initializeInstallationId() {
  const uidGeral = loadUidGeral() || randomUUID();
  // Rewrite legacy files with only the installation identifier.
  saveUidGeral(uidGeral);
  return uidGeral;
}
