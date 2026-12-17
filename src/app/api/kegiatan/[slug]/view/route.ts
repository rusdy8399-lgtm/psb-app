import { NextRequest, NextResponse } from "next/server";
import { db } from "@/lib/db";
import { kegiatan } from "@/lib/db/schema";
import { eq, or, sql } from "drizzle-orm";

export const dynamic = "force-dynamic";

const BOT_UA_PATTERN =
  /(bot|crawler|spider|slurp|googlebot|bingbot|yandex|duckduckbot|baiduspider|facebookexternalhit|twitterbot|whatsapp|telegrambot|lighthouse|pagespeed|headlesschrome)/i;

const NO_STORE_HEADERS = {
  "Cache-Control": "no-store, max-age=0",
};

function resolveSlugParam(rawSlug: string): string {
  try {
    return decodeURIComponent(rawSlug).trim();
  } catch {
    return rawSlug.trim();
  }
}

export async function GET(
  _req: NextRequest,
  { params }: { params: Promise<{ slug: string }> }
) {
  try {
    const { slug } = await params;
    const slugOrId = resolveSlugParam(slug);
    if (!slugOrId) {
      return NextResponse.json({ error: "Invalid slug" }, { status: 400, headers: NO_STORE_HEADERS });
    }

    const item = await db.query.kegiatan.findFirst({
      where: or(eq(kegiatan.slug, slugOrId), eq(kegiatan.id, slugOrId)),
      columns: { views: true },
    });

    if (!item) {
      return NextResponse.json({ error: "Kegiatan not found" }, { status: 404, headers: NO_STORE_HEADERS });
    }

    return NextResponse.json(
      { views: item.views ?? 0 },
      { headers: NO_STORE_HEADERS }
    );
  } catch {
    return NextResponse.json(
      { error: "Failed to fetch view count" },
      { status: 500, headers: NO_STORE_HEADERS }
    );
  }
}

export async function POST(
  req: NextRequest,
  { params }: { params: Promise<{ slug: string }> }
) {
  try {
    const { slug } = await params;
    const slugOrId = resolveSlugParam(slug);
    if (!slugOrId) {
      return NextResponse.json({ error: "Invalid slug" }, { status: 400, headers: NO_STORE_HEADERS });
    }

    const userAgent = req.headers.get("user-agent") || "";
    const isBot = BOT_UA_PATTERN.test(userAgent);

    if (isBot) {
      const existing = await db.query.kegiatan.findFirst({
        where: or(eq(kegiatan.slug, slugOrId), eq(kegiatan.id, slugOrId)),
        columns: { views: true },
      });
      if (!existing) {
        return NextResponse.json({ error: "Kegiatan not found" }, { status: 404, headers: NO_STORE_HEADERS });
      }
      return NextResponse.json(
        { views: existing.views ?? 0 },
        { headers: NO_STORE_HEADERS }
      );
    }

    const updated = await db
      .update(kegiatan)
      .set({
        views: sql`coalesce(${kegiatan.views}, 0) + 1`,
      })
      .where(or(eq(kegiatan.slug, slugOrId), eq(kegiatan.id, slugOrId)))
      .returning({ views: kegiatan.views });

    if (!updated.length) {
      return NextResponse.json({ error: "Kegiatan not found" }, { status: 404, headers: NO_STORE_HEADERS });
    }

    return NextResponse.json(
      { views: updated[0].views ?? 0 },
      { headers: NO_STORE_HEADERS }
    );
  } catch {
    return NextResponse.json(
      { error: "Failed to update view count" },
      { status: 500, headers: NO_STORE_HEADERS }
    );
  }
}

