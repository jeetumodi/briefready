import { NextResponse, connection } from "next/server";
import { buildHealthStatus } from "@/lib/pipeline/health";

export async function GET() {
  await connection();
  const health = buildHealthStatus();
  return NextResponse.json(health, {
    status: 200,
    headers: {
      "Cache-Control": "no-store",
    },
  });
}
