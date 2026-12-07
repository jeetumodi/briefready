import { NextResponse } from "next/server";
import { z } from "zod";
import { UpdateBriefPayloadSchema } from "@/lib/supabase/briefs-schema";
import { getSupabaseServerClient } from "@/lib/supabase/server";

const UuidSchema = z.string().uuid();

export async function PATCH(
  request: Request,
  context: { params: Promise<{ id: string }> },
) {
  const { id } = await context.params;
  if (!UuidSchema.safeParse(id).success) {
    return NextResponse.json(
      { error: "Invalid brief id.", code: "INVALID_ID" },
      { status: 400 },
    );
  }

  const supabase = await getSupabaseServerClient();
  if (!supabase) {
    return NextResponse.json(
      { error: "Supabase is not configured.", code: "SUPABASE_UNCONFIGURED" },
      { status: 503 },
    );
  }

  const {
    data: { user },
    error: authError,
  } = await supabase.auth.getUser();

  if (authError || !user) {
    return NextResponse.json(
      { error: "Sign in to update saved briefs.", code: "UNAUTHORIZED" },
      { status: 401 },
    );
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json(
      { error: "Invalid JSON payload.", code: "INVALID_JSON" },
      { status: 400 },
    );
  }

  const parsed = UpdateBriefPayloadSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: "Invalid update payload.", code: "INVALID_PAYLOAD" },
      { status: 400 },
    );
  }

  const { data, error } = await supabase
    .from("briefs")
    .update(parsed.data)
    .eq("id", id)
    .eq("user_id", user.id)
    .select(
      "id, user_id, title, raw_text, analysis_json, editable_brief_json, deliverables_json, questions_json, created_at, updated_at",
    )
    .single();

  if (error || !data) {
    return NextResponse.json(
      { error: "Unable to update brief.", code: "DB_UPDATE_FAILED" },
      { status: 404 },
    );
  }

  return NextResponse.json({ brief: data }, { status: 200 });
}

export async function DELETE(
  _request: Request,
  context: { params: Promise<{ id: string }> },
) {
  const { id } = await context.params;
  if (!UuidSchema.safeParse(id).success) {
    return NextResponse.json(
      { error: "Invalid brief id.", code: "INVALID_ID" },
      { status: 400 },
    );
  }

  const supabase = await getSupabaseServerClient();
  if (!supabase) {
    return NextResponse.json(
      { error: "Supabase is not configured.", code: "SUPABASE_UNCONFIGURED" },
      { status: 503 },
    );
  }

  const {
    data: { user },
    error: authError,
  } = await supabase.auth.getUser();

  if (authError || !user) {
    return NextResponse.json(
      { error: "Sign in to delete saved briefs.", code: "UNAUTHORIZED" },
      { status: 401 },
    );
  }

  const { error } = await supabase
    .from("briefs")
    .delete()
    .eq("id", id)
    .eq("user_id", user.id);

  if (error) {
    return NextResponse.json(
      { error: "Failed to delete brief.", code: "DB_DELETE_FAILED" },
      { status: 500 },
    );
  }

  return NextResponse.json({ deleted: true, id }, { status: 200 });
}
