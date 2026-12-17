import { NextResponse } from "next/server";

export async function GET() {
  const clientKey = process.env.TOSS_CLIENT_KEY ?? "";
  return NextResponse.json({ clientKey });
}
