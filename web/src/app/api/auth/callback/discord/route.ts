import { connection } from "next/server";
import { auth } from "@/lib/auth";

// Discord sends people back here. The library has more endpoints, but nothing else needs to be public.
export async function GET(request: Request) {
  await connection(); // run for each request, never at build time
  return auth.handler(request);
}
