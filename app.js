import express from "express";
import cors from "cors";
import { configureSecurity, globalLimiter } from "./security.js";
import { registerStatusRoute } from "./routes/status.js";
import { registerVisitorRoutes } from "./routes/visitors.js";

export function createApp({ config, activity, uidGeral, visitors }) {
  const app = express();
  app.disable("x-powered-by");
  configureSecurity(app);

  const allowedDomains = new Set(config.allowedOrigins);
  if (!config.isProduction) {
    allowedDomains.add("http://127.0.0.1:5500");
    allowedDomains.add("http://localhost:5500");
  }

  const corsOptions = {
    origin: function (origin, callback) {
      if (!origin) {
        return callback(null, true);
      }
      if (allowedDomains.has(origin)) {
        return callback(null, true);
      }
      console.warn(`CORS bloqueado para: ${origin}`);
      const corsError = new Error("Não permitido por CORS");
      corsError.status = 403;
      return callback(corsError);
    },
    methods: ["GET", "POST", "OPTIONS"],
    allowedHeaders: ["Content-Type"],
    credentials: false,
  };

  app.use(cors(corsOptions));
  app.options("{*splat}", cors(corsOptions));
  app.use(globalLimiter);

  app.use(express.json({ limit: "32kb" }));
  app.use(express.urlencoded({ extended: true, limit: "32kb" }));

  app.use((req, res, next) => {
    res.setHeader("X-Content-Type-Options", "nosniff");
    res.setHeader("Referrer-Policy", "no-referrer");
    res.setHeader(
      "Permissions-Policy",
      "camera=(), microphone=(), geolocation=()",
    );
    next();
  });

  registerVisitorRoutes(app, uidGeral, visitors);
  registerStatusRoute(app, activity);

  app.use((err, req, res, next) => {
    if (err instanceof SyntaxError && err.status === 400 && "body" in err) {
      return res.status(400).json({
        error: "JSON invalido",
      });
    }
    if (err.status === 403) {
      return res.status(403).json({
        error: "Origem nao permitida",
      });
    }
    console.error("Erro nao tratado na API:", err);
    return res.status(500).json({
      error: "Erro interno do servidor",
    });
  });

  return app;
}
