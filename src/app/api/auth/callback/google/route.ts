import { NextRequest, NextResponse } from "next/server";
import { GET as callbackHandler } from "@/app/api/auth/google/callback/route";

export const dynamic = "force-dynamic";

/**
 * CALLBACK GOOGLE — JALUR TERDAFTAR DI GOOGLE CLOUD (v1.3.53).
 *
 * Google Cloud Console pemilik mendaftarkan Authorized redirect URI:
 *   https://agsi-v-3-0.vercel.app/api/auth/callback/google
 * (bentuk baku NextAuth). Alur OAuth AGSI kini SELALU memakai URL ini
 * (lihat oauthCallbackUrl() di src/lib/google-auth.ts).
 *
 * File ini GERBANG YANG SAMA dengan /api/auth/google/callback (logika
 * lengkap ada di sana — file ini hanya meneruskan) supaya:
 *  - URI lama yang terdaftar di proyek Google lain tetap berfungsi, dan
 *  - tautan/dokumentasi lama tidak putus.
 */
export async function GET(req: NextRequest): Promise<NextResponse> {
  return callbackHandler(req);
}
