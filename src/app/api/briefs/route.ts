import { NextResponse } from "next/server";
import { SaveBriefPayloadSchema } from "@/lib/supabase/briefs-schema";
import { getSupabaseServerClient } from "@/lib/supabase/server";

export async function GET() {
  const supabase = await getSupabaseServerClient();
  if (!supabase) {
    return NextResponse.json(
      {
        error:
          "Saved history requires Supabase configuration. Guest mode remains active without login.",
        code: "SUPABASE_UNCONFIGURED",
      },
      { status: 503 },
    );
  }

  const {
    data: { user },
    error: authError,
  } = await supabase.auth.getUser();

  if (authError || !user) {
    return NextResponse.json(
      {
        error: "Sign in to view your saved briefs.",
        code: "UNAUTHORIZED",
      },
      { status: 401 },
    );
  }

  const { data, error } = await supabase
    .from("briefs")
    .select(
      "id, user_id, title, raw_text, analysis_json, editable_brief_json, deliverables_json, questions_json, created_at, updated_at",
    )
    .eq("user_id", user.id)
    .order("updated_at", { ascending: false })
    .limit(50);

  if (error) {
    return NextResponse.json(
      {
        error: "Unable to load saved briefs.",
        code: "DB_READ_FAILED",
      },
      { status: 500 },
    );
  }

  return NextResponse.json({ briefs: data ?? [] }, { status: 200 });
}

export async function POST(request: Request) {
  const supabase = await getSupabaseServerClient();
  if (!supabase) {
    return NextResponse.json(
      {
        error:
          "Saved history requires Supabase configuration. Guest mode remains active without login.",
        code: "SUPABASE_UNCONFIGURED",
      },
      { status: 503 },
    );
  }

  const {
    data: { user },
    error: authError,
  } = await supabase.auth.getUser();

  if (authError || !user) {
    return NextResponse.json(
      {
        error: "Sign in to save briefs to history.",
        code: "UNAUTHORIZED",
      },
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

  const parsed = SaveBriefPayloadSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      {
        error: "Invalid brief payload.",
        code: "INVALID_PAYLOAD",
      },
      { status: 400 },
    );
  }

  const { data, error } = await supabase
    .from("briefs")
    .insert({
      user_id: user.id,
      title: parsed.data.title,
      raw_text: parsed.data.raw_text,
      analysis_json: parsed.data.analysis_json,
      editable_brief_json: parsed.data.editable_brief_json,
      deliverables_json: parsed.data.deliverables_json,
      questions_json: parsed.data.questions_json,
    })
    .select(
      "id, user_id, title, raw_text, analysis_json, editable_brief_json, deliverables_json, questions_json, created_at, updated_at",
    )
    .single();

  if (error) {
    return NextResponse.json(
      {
        error: "Failed to save brief.",
        code: "DB_INSERT_FAILED",
      },
      { status: 500 },
    );
  }

  return NextResponse.json({ brief: data }, { status: 201 });
}
