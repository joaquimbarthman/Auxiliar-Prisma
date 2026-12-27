import { profileViewLimiter } from "../security.js";
import { isUUIDv4 } from "../storage/installation-id.js";

export function registerVisitorRoutes(
  app,
  uidGeral,
  { getSupabaseVisitorCount, registerSupabaseVisitor },
) {
  app.get("/api/uid-geral", (req, res) => {
    return res.json({
      uidGeral,
    });
  });

  app.post("/api/profile-view", profileViewLimiter, async (req, res) => {
    const { uidUnico } = req.body;

    if (!uidUnico || !isUUIDv4(uidUnico)) {
      return res.status(400).json({
        success: false,
        error:
          "UID inválido ou ausente. O cliente deve enviar um UUID v4 válido.",
      });
    }
    try {
      const isNewVisitor = await registerSupabaseVisitor(uidUnico);

      const uniqueVisitors = await getSupabaseVisitorCount();
      console.log(
        isNewVisitor ? "Novo visitante registrado" : "Visitante ja existente",
      );
      return res.json({
        success: true,
        isNewVisitor,
        uniqueVisitors,
      });
    } catch (err) {
      console.error("Erro ao registrar visualização no banco:", err.message);

      return res.status(503).json({
        success: false,
        error: "Não foi possível consultar o banco de visualizações.",
      });
    }
  });

  app.get("/api/profile-views", async (req, res) => {
    try {
      const uniqueVisitors = await getSupabaseVisitorCount();
      return res.json({
        uniqueVisitors,
      });
    } catch (err) {
      console.error("Erro ao consultar visualizações:", err.message);
      return res.status(503).json({
        error: "Não foi possível consultar as visualizações.",
      });
    }
  });
}
