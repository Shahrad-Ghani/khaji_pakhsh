import { auth } from "@/lib/auth";
import { toNextJsHandler } from "better-auth/next-js";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const handlers = toNextJsHandler(auth);

const allowedPostPaths = new Set([
  "/api/auth/sign-in/email",
  "/api/auth/sign-out",
]);

function notFound() {
  return Response.json(
    { error: "Not found" },
    {
      status: 404,
      headers: { "Cache-Control": "no-store" },
    }
  );
}

export async function GET() {
  return notFound();
}

export async function POST(request: Request) {
  const pathname = new URL(request.url).pathname;

  if (!allowedPostPaths.has(pathname)) {
    return notFound();
  }

  return handlers.POST(request);
}
