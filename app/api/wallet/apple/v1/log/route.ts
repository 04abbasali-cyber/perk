const MAX_BYTES = 8 * 1024;

/** Apple Wallet posts its error messages here. Anyone can call it, so only a small body is logged. */
export async function POST(req: Request) {
  try {
    const text = (await req.text()).slice(0, MAX_BYTES);
    const body = JSON.parse(text);
    console.log("[applepass-log]", JSON.stringify(body?.logs ?? body).slice(0, 2000));
  } catch {
    /* ignore */
  }
  return new Response(null, { status: 200 });
}
