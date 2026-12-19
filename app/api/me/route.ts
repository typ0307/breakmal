import { NextResponse } from "next/server";
import { currentOwnerId, googleConfigured } from "@/lib/auth";
import { dbConfigured } from "@/lib/db";

export async function GET() {
  return NextResponse.json({
    authenticated: Boolean(await currentOwnerId()),
    googleConfigured: googleConfigured(),
    dbConfigured: dbConfigured(),
  });
}
