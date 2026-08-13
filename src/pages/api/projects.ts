/**
 * Projects API — Server-side project operations
 * POST /api/projects/duplicate — Duplicate a project
 * POST /api/projects/publish  — Publish to community
 */
export const prerender = false;

import type { APIRoute } from 'astro';

export const POST: APIRoute = async ({ request, url }) => {
  try {
    const { createClient } = await import('@supabase/supabase-js');

    // Use anon key + auth header for user-scoped operations
    const authHeader = request.headers.get('Authorization');
    if (!authHeader) {
      return new Response(JSON.stringify({ error: 'Unauthorized' }), {
        status: 401,
        headers: { 'Content-Type': 'application/json' },
      });
    }

    const supabase = createClient(
      import.meta.env.PUBLIC_SUPABASE_URL,
      import.meta.env.PUBLIC_SUPABASE_ANON_KEY,
      { global: { headers: { Authorization: authHeader } } }
    );

    const { data: { user } } = await supabase.auth.getUser();
    if (!user) {
      return new Response(JSON.stringify({ error: 'Unauthorized' }), {
        status: 401,
        headers: { 'Content-Type': 'application/json' },
      });
    }

    const body = await request.json();
    const action = body.action;

    if (action === 'duplicate') {
      const { projectId } = body;
      if (!projectId) {
        return new Response(JSON.stringify({ error: 'projectId required' }), {
          status: 400,
          headers: { 'Content-Type': 'application/json' },
        });
      }

      // Fetch original
      const { data: original } = await supabase
        .from('projects')
        .select('*')
        .eq('id', projectId)
        .eq('owner_id', user.id)
        .single();

      if (!original) {
        return new Response(JSON.stringify({ error: 'Project not found' }), {
          status: 404,
          headers: { 'Content-Type': 'application/json' },
        });
      }

      // Create duplicate
      const { data: duplicate, error } = await supabase.from('projects').insert({
        owner_id: user.id,
        name: `${original.name} (copy)`,
        description: original.description,
        design_json: original.design_json,
        canvas_width: original.canvas_width,
        canvas_height: original.canvas_height,
        unit: original.unit,
        line_width: original.line_width,
        background_type: original.background_type,
        tags: original.tags,
        difficulty: original.difficulty,
        status: 'draft',
        folder_id: original.folder_id,
      }).select().single();

      if (error) {
        return new Response(JSON.stringify({ error: error.message }), {
          status: 500,
          headers: { 'Content-Type': 'application/json' },
        });
      }

      return new Response(JSON.stringify({ project: duplicate }), {
        status: 200,
        headers: { 'Content-Type': 'application/json' },
      });
    }

    if (action === 'publish') {
      const { projectId, title, description, tags } = body;
      if (!projectId || !title) {
        return new Response(JSON.stringify({ error: 'projectId and title required' }), {
          status: 400,
          headers: { 'Content-Type': 'application/json' },
        });
      }

      const { data: project } = await supabase
        .from('projects')
        .select('design_json')
        .eq('id', projectId)
        .eq('owner_id', user.id)
        .single();

      if (!project) {
        return new Response(JSON.stringify({ error: 'Project not found' }), {
          status: 404,
          headers: { 'Content-Type': 'application/json' },
        });
      }

      const { data: published, error } = await supabase.from('public_designs').insert({
        project_id: projectId,
        published_by: user.id,
        title,
        description: description || null,
        design_json: project.design_json,
        tags: tags || [],
      }).select().single();

      if (error) {
        return new Response(JSON.stringify({ error: error.message }), {
          status: 500,
          headers: { 'Content-Type': 'application/json' },
        });
      }

      // Update project visibility
      await supabase.from('projects').update({ visibility: 'public' }).eq('id', projectId);

      return new Response(JSON.stringify({ design: published }), {
        status: 200,
        headers: { 'Content-Type': 'application/json' },
      });
    }

    return new Response(JSON.stringify({ error: 'Unknown action' }), {
      status: 400,
      headers: { 'Content-Type': 'application/json' },
    });
  } catch (err: any) {
    return new Response(JSON.stringify({ error: err.message || 'Internal error' }), {
      status: 500,
      headers: { 'Content-Type': 'application/json' },
    });
  }
};
