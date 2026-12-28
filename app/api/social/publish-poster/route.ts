import { NextRequest, NextResponse } from "next/server";
import { connectMongoDB } from "@/lib/mongodb";
import { CustomTournamentModel } from "@/lib/models";
import { uploadQrToR2IfConfigured } from "@/lib/r2-storage";
import { checkRateLimit } from "@/lib/security-shield";

export async function POST(req: NextRequest) {
  const limited = checkRateLimit(req, "social_poster", 15, 60_000);
  if (limited) return limited;

  try {
    const body = await req.json();
    const { tournamentId, posterDataUrl, title, mode, startsIn, formDeadline } = body as {
      tournamentId?: string;
      posterDataUrl?: string;
      title?: string;
      mode?: string;
      startsIn?: string;
      formDeadline?: string;
    };

    if (!tournamentId || !posterDataUrl) {
      return NextResponse.json({ error: "tournamentId and posterDataUrl required." }, { status: 400 });
    }

    const posterUrl = await uploadQrToR2IfConfigured(posterDataUrl, "posters", tournamentId);
    const isMongo = await connectMongoDB();
    let existingFbPostId = "";
    if (isMongo) {
      const existing = await CustomTournamentModel.findOne({ tournamentId }).lean();
      existingFbPostId = String(existing?.fbPostId || "");
      await CustomTournamentModel.updateOne({ tournamentId }, { $set: { posterUrl } });
    }

    const pageToken = process.env.META_PAGE_ACCESS_TOKEN?.trim() || "";
    const fbPageId = process.env.META_FB_PAGE_ID?.trim() || "";
    const igUserId = process.env.META_IG_USER_ID?.trim() || "";

    if (!pageToken || (!fbPageId && !igUserId) || !posterUrl.startsWith("http")) {
      return NextResponse.json({
        ok: true,
        posterUrl,
        socialConfigured: false,
        message: !posterUrl.startsWith("http")
          ? "Poster generated! Configure R2 + META_PAGE_ACCESS_TOKEN in Vercel for auto-upload to FB & IG."
          : "Poster saved to R2! Add META_PAGE_ACCESS_TOKEN, META_FB_PAGE_ID, META_IG_USER_ID in Vercel for auto FB & IG Post + Story.",
      });
    }

    const caption = [
      `🔥 ${title || "FREE FIRE TOURNAMENT"} (${mode || "4v4 Squad"})`,
      `⏰ Match Time: ${startsIn || "11:30 AM"}`,
      formDeadline ? `📝 Form Closes: ${formDeadline}` : "",
      `⏱️ 5-Min Max Wait • Mobile Only • 12-Digit UTR Verified`,
      `📲 App Link in IG Bio (@uk_02__bloody_): https://scrimsync-red.vercel.app/ScrimSync.apk`,
      `🎮 Join now on ScrimSync! #FreeFire #ScrimSync #Esports`,
    ]
      .filter(Boolean)
      .join("\n");

    let newFbPostId = "";
    let fbStoryId = "";
    let newIgMediaId = "";
    let igStoryId = "";
    const errors: string[] = [];

    // 1. Delete old FB Page post if editing an existing live tournament
    if (existingFbPostId && fbPageId) {
      try {
        await fetch(
          `https://graph.facebook.com/v21.0/${existingFbPostId}?access_token=${encodeURIComponent(pageToken)}`,
          { method: "DELETE" }
        );
      } catch {
        // Non-fatal if already deleted
      }
    }

    // 2. Publish FB Page Photo Post + Story
    if (fbPageId) {
      try {
        const fbRes = await fetch(`https://graph.facebook.com/v21.0/${fbPageId}/photos`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ url: posterUrl, caption, access_token: pageToken }),
        });
        const fbData = await fbRes.json();
        if (fbData?.id) newFbPostId = String(fbData.id);
        else errors.push(`FB Post: ${fbData?.error?.message || "failed"}`);

        const storyRes = await fetch(`https://graph.facebook.com/v21.0/${fbPageId}/photo_stories`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ url: posterUrl, access_token: pageToken }),
        });
        const storyData = await storyRes.json();
        if (storyData?.post_id || storyData?.id) {
          fbStoryId = String(storyData.post_id || storyData.id);
        } else {
          errors.push(`FB Story: ${storyData?.error?.message || "failed"}`);
        }
      } catch (e) {
        errors.push(`FB error: ${String(e)}`);
      }
    }

    // 3. Publish IG Feed Post + IG Story
    if (igUserId) {
      try {
        const igContainer = await fetch(`https://graph.facebook.com/v21.0/${igUserId}/media`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ image_url: posterUrl, caption, access_token: pageToken }),
        }).then((r) => r.json());
        if (igContainer?.id) {
          const pub = await fetch(`https://graph.facebook.com/v21.0/${igUserId}/media_publish`, {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ creation_id: igContainer.id, access_token: pageToken }),
          }).then((r) => r.json());
          if (pub?.id) newIgMediaId = String(pub.id);
        }

        const igStoryContainer = await fetch(`https://graph.facebook.com/v21.0/${igUserId}/media`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            image_url: posterUrl,
            media_type: "STORIES",
            access_token: pageToken,
          }),
        }).then((r) => r.json());
        if (igStoryContainer?.id) {
          const pubS = await fetch(`https://graph.facebook.com/v21.0/${igUserId}/media_publish`, {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ creation_id: igStoryContainer.id, access_token: pageToken }),
          }).then((r) => r.json());
          if (pubS?.id) igStoryId = String(pubS.id);
        }
      } catch (e) {
        errors.push(`IG error: ${String(e)}`);
      }
    }

    if (isMongo) {
      await CustomTournamentModel.updateOne(
        { tournamentId },
        { $set: { posterUrl, fbPostId: newFbPostId, igMediaId: newIgMediaId } }
      );
    }

    return NextResponse.json({
      ok: true,
      socialConfigured: true,
      posterUrl,
      fbPostId: newFbPostId,
      fbStoryId,
      igMediaId: newIgMediaId,
      igStoryId,
      errors,
    });
  } catch {
    return NextResponse.json({ error: "Failed to publish poster." }, { status: 400 });
  }
}
