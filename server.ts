import "dotenv/config";
import express from "express";
import path from "path";
import { createServer as createViteServer } from "vite";
import { getExpressApp, runNotificationAndOfferScheduler } from "./server/app.ts";
import { UPLOADS_DIR } from "./server/db.ts";

const PORT = Number(process.env.PORT) || 3000;

async function startServer(): Promise<void> {
  const app = await getExpressApp();

  if (!process.env.VERCEL) {
    app.use("/uploads", express.static(UPLOADS_DIR));
  }

  if (process.env.NODE_ENV === "production") {
    const distPath = path.resolve(process.cwd(), "dist");
    app.use("/src/assets", express.static(path.join(distPath, "src/assets")));
    app.use(express.static(distPath));
    app.get("*", (_req, res) => {
      res.sendFile(path.join(distPath, "index.html"));
    });
  } else {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: "spa",
    });
    app.use(vite.middlewares);
  }

  const schedulerTimer = setInterval(() => {
    runNotificationAndOfferScheduler().catch((err) => {
      console.error("Background scheduler tick error:", err);
    });
  }, 30_000);
  schedulerTimer.unref?.();

  app.listen(PORT, "0.0.0.0", () => {
    console.log(`100KSOON Gaming Store running at http://localhost:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error("Failed to start server:", err);
  process.exit(1);
});
