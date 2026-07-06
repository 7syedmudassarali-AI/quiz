export async function onRequestPost(context) {
  const { request, env } = context;

  const { sql, params } = await request.json();

  const result = await env.DB
    .prepare(sql)
    .bind(...(params || []))
    .all();

  return Response.json({
    success: true,
    result,
  });
}
