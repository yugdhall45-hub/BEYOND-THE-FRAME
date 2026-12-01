import { NextResponse } from "next/server";
import { getCurrentUser, getNotifications, markNotificationsRead } from "@/lib/data";

export async function GET() {
  try {
    const user = await getCurrentUser();
    if (!user) {
      return NextResponse.json({ notifications: [], unread_count: 0 });
    }
    const notifications = await getNotifications(user.id);
    const unread_count = notifications.filter((n) => !n.is_read).length;
    return NextResponse.json({ notifications, unread_count });
  } catch (err) {
    console.error("GET /api/notifications error:", err);
    return NextResponse.json({ error: "Failed to load notifications." }, { status: 500 });
  }
}

export async function PATCH(request: Request) {
  try {
    const user = await getCurrentUser();
    if (!user) {
      return NextResponse.json({ error: "Authentication required." }, { status: 401 });
    }
    let notificationId: string | undefined;
    try {
      const body = await request.json();
      if (body?.id) notificationId = String(body.id);
    } catch {
      // Mark all read
    }
    await markNotificationsRead(user.id, notificationId);
    return NextResponse.json({ ok: true });
  } catch (err) {
    console.error("PATCH /api/notifications error:", err);
    return NextResponse.json({ error: "Failed to update notifications." }, { status: 500 });
  }
}
