import type { IncomingMessage, ServerResponse } from "http";
import { getExpressApp } from "../../server/app.ts";

export const config = {
  api: {
    bodyParser: false,
  },
};

export default async function handler(req: IncomingMessage, res: ServerResponse) {
  const app = await getExpressApp();
  app(req as never, res as never);
}
